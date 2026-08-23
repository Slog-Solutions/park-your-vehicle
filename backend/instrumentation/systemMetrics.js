// backend/instrumentation/systemMetrics.js
//
// Part 13 (event loop lag, CPU, memory) + the connection-pool-contention
// angle of Part 16 Q10. Started once at boot when profiling is enabled;
// read on demand by the debug endpoints.

import { monitorEventLoopDelay } from 'node:perf_hooks';
import mongoose from 'mongoose';
import { PERF_CONFIG } from './config.js';
import { perfLogger } from './perfLogger.js';
import { getStore } from './context.js';

let histogram = null;

// Connection-pool checkout wait times, sampled from the MongoDB driver's own
// pool-monitoring events. A checkout that takes non-trivial time to resolve
// under concurrency is the direct, measured signal for "is the pool the
// bottleneck" (Part 16 Q10) — this is not inferred, it is what the driver
// itself reports.
const poolWaitSamplesMs = [];
const MAX_POOL_SAMPLES = 5000;
let poolCheckOutStarts = 0;
let poolCheckOutFailures = 0;
let poolSize = { min: null, max: null };

export function startEventLoopMonitor() {
  if (!PERF_CONFIG.enabled) return;
  if (histogram) return; // already started
  histogram = monitorEventLoopDelay({ resolution: 10 });
  histogram.enable();
  perfLogger.info('[instrumentation] event loop delay monitor started');
}

export function getEventLoopSnapshot() {
  if (!histogram) return null;
  // perf_hooks reports nanoseconds — convert to ms for readability.
  const ns = (n) => Math.round((n / 1e6) * 100) / 100;
  return {
    mean: ns(histogram.mean),
    p50: ns(histogram.percentile(50)),
    p95: ns(histogram.percentile(95)),
    p99: ns(histogram.percentile(99)),
    max: ns(histogram.max),
    min: ns(histogram.min),
  };
}

export function getProcessSnapshot() {
  const mem = process.memoryUsage();
  return {
    memory: {
      rssMB: Math.round((mem.rss / 1024 / 1024) * 100) / 100,
      heapUsedMB: Math.round((mem.heapUsed / 1024 / 1024) * 100) / 100,
      heapTotalMB: Math.round((mem.heapTotal / 1024 / 1024) * 100) / 100,
      externalMB: Math.round((mem.external / 1024 / 1024) * 100) / 100,
    },
    cpu: process.cpuUsage(), // cumulative since process start, microseconds
    uptimeSec: Math.round(process.uptime()),
  };
}

/**
 * Attaches MongoDB driver connection-pool monitoring so we can answer
 * "does concurrency cause pool contention" with real numbers instead of a
 * guess. Safe to call multiple times — no-ops after the first successful
 * attach. Called lazily once mongoose has a live connection.
 */
export function attachPoolMonitoring() {
  if (!PERF_CONFIG.enabled) return;
  try {
    const client = mongoose.connection?.getClient?.();
    if (!client || client.__perfPoolMonitorAttached) return;
    client.__perfPoolMonitorAttached = true;

    client.on('connectionPoolCreated', (ev) => {
      poolSize = {
        min: ev.options?.minPoolSize ?? null,
        max: ev.options?.maxPoolSize ?? null,
      };
    });
    client.on('connectionCheckOutStarted', () => {
      poolCheckOutStarts += 1;
    });
    client.on('connectionCheckOutFailed', () => {
      poolCheckOutFailures += 1;
    });
    // The driver doesn't hand us a ready-made "wait time", and checkout
    // events carry no shared correlation id between start and completion
    // (unlike commandStarted/Succeeded, which share a requestId) — so we
    // pair them via a FIFO queue. Under heavy concurrent load with many
    // interleaved checkouts this pairing can occasionally mismatch which
    // start goes with which completion; treat per-request attribution below
    // as a reasonable estimate, not an exact trace. Good enough to answer
    // "does concurrency cause pool contention" and, per-request, "roughly
    // how much of this request's time was checkout wait vs the rest."
    //
    // The ALS store is captured at checkOutStarted time (still inside the
    // originating exec() call's async lineage) and carried through the FIFO
    // entry — NOT re-read at checkedOut time, which may fire from a
    // different async context.
    const pending = [];
    client.on('connectionCheckOutStarted', () => {
      pending.push({ startNs: process.hrtime.bigint(), store: getStore() });
    });
    client.on('connectionCheckedOut', () => {
      const entry = pending.shift();
      if (entry !== undefined) {
        const waitMs = Number(process.hrtime.bigint() - entry.startNs) / 1e6;
        poolWaitSamplesMs.push(waitMs);
        if (poolWaitSamplesMs.length > MAX_POOL_SAMPLES) poolWaitSamplesMs.shift();
        if (entry.store) {
          entry.store.poolWaitMs = (entry.store.poolWaitMs || 0) + waitMs;
        }
      }
    });

    perfLogger.info('[instrumentation] MongoDB connection-pool monitoring attached');
  } catch (err) {
    perfLogger.warn({ err: err.message }, '[instrumentation] could not attach pool monitoring');
  }
}

export function getPoolSnapshot() {
  const sorted = [...poolWaitSamplesMs].sort((a, b) => a - b);
  const pct = (p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)] : 0);
  return {
    configuredPoolSize: poolSize,
    checkOutStarted: poolCheckOutStarts,
    checkOutFailed: poolCheckOutFailures,
    checkOutWaitMs: {
      samples: sorted.length,
      avg: sorted.length ? Math.round((sorted.reduce((a, b) => a + b, 0) / sorted.length) * 100) / 100 : 0,
      p95: Math.round(pct(95) * 100) / 100,
      max: sorted.length ? Math.round(sorted[sorted.length - 1] * 100) / 100 : 0,
    },
  };
}
