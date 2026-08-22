// backend/instrumentation/collector.js
//
// In-memory DEV performance collector (Part 5/6/7/8/9/10 of the spec). Pure
// data structure + math — no Express, no Mongoose. Everything is bounded
// (ring buffers / capped arrays) so a long-running dev server doesn't leak
// memory. Nothing here is persisted; a server restart clears it, and
// GET /api/debug/performance/reset clears it on demand.

import { PERF_CONFIG, classifySlowness } from './config.js';

// route key -> { durations:number[], mongoDurations:number[], errorCount, statuses:Map, ... }
const endpointStats = new Map();

// Bounded ring buffers for the detail views.
const slowQueryLog = []; // Part 4/9
const n1Log = []; // Part 7
const largeResultLog = []; // Part 8
const largeResponseLog = []; // Part 8

// shape ("collection.op(sortedFilterKeys)") -> { count, totalMs, maxMs, minMs, collection, op }
// Updated on EVERY recorded Mongo query, not just slow ones — this is what
// answers "top N slowest queries by operation/model/query shape" without
// needing a full unbounded per-query log (memory stays O(distinct shapes),
// not O(queries)).
const queryShapeStats = new Map();

function push(buf, item, max) {
  buf.push(item);
  if (buf.length > max) buf.splice(0, buf.length - max);
}

function routeKey(method, route) {
  return `${method} ${route}`;
}

function ensureEndpoint(key) {
  let e = endpointStats.get(key);
  if (!e) {
    e = {
      durations: [],
      appDurations: [],
      mongoDurationsPerRequest: [],
      mongoQueryCountsPerRequest: [],
      cpuMsPerRequest: [],
      responseBytes: [],
      // Fine-grained breakdown (the /api/parking c=75->c=100 deep-dive):
      spanDurations: {}, // span name -> number[] (e.g. 'availabilityService')
      responseSendDurations: [],
      applicationProcessingDurations: [],
      poolWaitDurations: [],
      requestCount: 0,
      errorCount: 0,
      statusCounts: {},
      mongoQueryTotal: 0,
      mongoTotalDurationMs: 0,
      slowQueryCount: 0,
      n1Count: 0,
      firstSeen: Date.now(),
      lastSeen: null,
    };
    endpointStats.set(key, e);
  }
  return e;
}

function percentile(sortedArr, p) {
  if (sortedArr.length === 0) return 0;
  const idx = Math.min(sortedArr.length - 1, Math.ceil((p / 100) * sortedArr.length) - 1);
  return sortedArr[Math.max(0, idx)];
}

function summarize(arr) {
  if (arr.length === 0) return { avg: 0, p50: 0, p95: 0, p99: 0, max: 0, min: 0 };
  const sorted = [...arr].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  return {
    avg: Math.round((sum / sorted.length) * 100) / 100,
    p50: percentile(sorted, 50),
    p95: percentile(sorted, 95),
    p99: percentile(sorted, 99),
    max: sorted[sorted.length - 1],
    min: sorted[0],
  };
}

/**
 * Called once per finished HTTP request by the profiler middleware.
 */
export function recordRequest({
  method,
  route,
  statusCode,
  durationMs,
  mongoQueries, // array of per-query records for this request
  cpuMs,
  responseBytes,
  requestId,
  spans = {}, // { [spanName]: cumulativeMs } — see instrumentation/span.js
  responseSendMs = 0,
  applicationProcessingMs,
  poolWaitMs = 0,
}) {
  const key = routeKey(method, route);
  const e = ensureEndpoint(key);

  const mongoTotalMs = mongoQueries.reduce((a, q) => a + q.durationMs, 0);
  const appMs = Math.max(0, durationMs - mongoTotalMs);
  const slowInReq = mongoQueries.filter((q) => q.durationMs >= PERF_CONFIG.slowQueryMs).length;
  const resolvedAppProcessingMs = applicationProcessingMs ?? Math.max(0, durationMs - mongoTotalMs - responseSendMs);

  push(e.durations, durationMs, PERF_CONFIG.maxSamplesPerRoute);
  push(e.appDurations, appMs, PERF_CONFIG.maxSamplesPerRoute);
  push(e.mongoDurationsPerRequest, mongoTotalMs, PERF_CONFIG.maxSamplesPerRoute);
  push(e.mongoQueryCountsPerRequest, mongoQueries.length, PERF_CONFIG.maxSamplesPerRoute);
  push(e.cpuMsPerRequest, cpuMs, PERF_CONFIG.maxSamplesPerRoute);
  push(e.responseBytes, responseBytes, PERF_CONFIG.maxSamplesPerRoute);
  push(e.responseSendDurations, responseSendMs, PERF_CONFIG.maxSamplesPerRoute);
  push(e.applicationProcessingDurations, resolvedAppProcessingMs, PERF_CONFIG.maxSamplesPerRoute);
  push(e.poolWaitDurations, poolWaitMs, PERF_CONFIG.maxSamplesPerRoute);
  for (const [spanName, spanMs] of Object.entries(spans)) {
    if (!e.spanDurations[spanName]) e.spanDurations[spanName] = [];
    push(e.spanDurations[spanName], spanMs, PERF_CONFIG.maxSamplesPerRoute);
  }

  e.requestCount += 1;
  e.lastSeen = Date.now();
  e.statusCounts[statusCode] = (e.statusCounts[statusCode] || 0) + 1;
  if (statusCode >= 500) e.errorCount += 1;
  e.mongoQueryTotal += mongoQueries.length;
  e.mongoTotalDurationMs += mongoTotalMs;
  e.slowQueryCount += slowInReq;

  // ── N+1 / excessive query count (Part 7) ──────────────────────────────
  if (mongoQueries.length >= PERF_CONFIG.excessiveQueryCount) {
    e.n1Count += 1;
    push(n1Log, {
      type: 'EXCESSIVE_QUERY_COUNT',
      requestId,
      route: key,
      queryCount: mongoQueries.length,
      totalMongoMs: Math.round(mongoTotalMs * 100) / 100,
      slowestQuery: mongoQueries.reduce((a, b) => (b.durationMs > (a?.durationMs ?? -1) ? b : a), null),
      timestamp: Date.now(),
    }, PERF_CONFIG.maxN1Log);
  }

  // ── Repeated identical query shape inside one request (Part 7) ───────
  const shapeCounts = new Map();
  for (const q of mongoQueries) {
    shapeCounts.set(q.shape, (shapeCounts.get(q.shape) || 0) + 1);
  }
  for (const [shape, count] of shapeCounts.entries()) {
    if (count > 1) {
      push(n1Log, {
        type: 'REPEATED_QUERY_SHAPE',
        requestId,
        route: key,
        shape,
        repeatCount: count,
        timestamp: Date.now(),
      }, PERF_CONFIG.maxN1Log);
    }
  }

  // ── Large response (Part 8) ───────────────────────────────────────────
  const respThresholds = PERF_CONFIG.largeResponseBytesThresholds;
  if (responseBytes >= respThresholds[0]) {
    push(largeResponseLog, {
      route: key,
      requestId,
      responseBytes,
      tier: responseBytes >= respThresholds[1] ? '>5MB' : '>1MB',
      durationMs,
      timestamp: Date.now(),
    }, PERF_CONFIG.maxN1Log);
  }
}

/**
 * Called once per Mongo operation (from the mongoose exec patch).
 */
export function recordMongoQuery(entry) {
  const slowness = classifySlowness(entry.durationMs);
  const record = { ...entry, classification: slowness };

  // Per-shape aggregate — every query, not just slow ones (Part: top-10 slowest
  // queries by operation/model/shape). O(distinct shapes) memory, not O(queries).
  let shapeStat = queryShapeStats.get(entry.shape);
  if (!shapeStat) {
    shapeStat = { collection: entry.collection, op: entry.op, shape: entry.shape, count: 0, totalMs: 0, maxMs: 0, minMs: Infinity };
    queryShapeStats.set(entry.shape, shapeStat);
  }
  shapeStat.count += 1;
  shapeStat.totalMs += entry.durationMs;
  if (entry.durationMs > shapeStat.maxMs) shapeStat.maxMs = entry.durationMs;
  if (entry.durationMs < shapeStat.minMs) shapeStat.minMs = entry.durationMs;

  if (entry.durationMs >= PERF_CONFIG.slowQueryMs) {
    push(slowQueryLog, record, PERF_CONFIG.maxSlowQueryLog);
  }

  const thresholds = PERF_CONFIG.largeResultThresholds;
  if (typeof entry.docsReturned === 'number' && entry.docsReturned >= thresholds[0]) {
    push(largeResultLog, {
      collection: entry.collection,
      op: entry.op,
      docsReturned: entry.docsReturned,
      tier: entry.docsReturned >= thresholds[2] ? '>1000' : entry.docsReturned >= thresholds[1] ? '>500' : '>100',
      durationMs: entry.durationMs,
      requestId: entry.requestId,
      route: entry.route,
      timestamp: Date.now(),
    }, PERF_CONFIG.maxN1Log);
  }

  return record;
}

/**
 * Bottleneck classification per Part 5 (Case A/B/C) + Part 18 taxonomy.
 * Purely arithmetic over already-collected averages — no assumptions.
 */
function classifyBottleneck(e, summary) {
  if (e.requestCount === 0) return 'NEEDS INVESTIGATION';

  const avgTotal = summary.total.avg;
  const avgMongo = summarize(e.mongoDurationsPerRequest).avg;
  const avgApp = summarize(e.appDurations).avg;
  const avgQueries = e.mongoQueryTotal / e.requestCount;
  const avgBytes = e.responseBytes.reduce((a, b) => a + b, 0) / (e.responseBytes.length || 1);

  if (avgTotal < 50) return 'FAST';

  const mongoShare = avgTotal > 0 ? avgMongo / avgTotal : 0;
  const appShare = avgTotal > 0 ? avgApp / avgTotal : 0;

  if (avgQueries >= PERF_CONFIG.excessiveQueryCount) return 'QUERY-COUNT-BOUND';
  if (avgBytes >= PERF_CONFIG.largeResponseBytesThresholds[0]) return 'NETWORK/PAYLOAD-BOUND';
  if (mongoShare >= 0.6) return 'DB-BOUND';
  if (appShare >= 0.6 && avgApp >= 50) return 'CPU-BOUND';
  if (avgTotal < 250) return 'NORMAL';
  return 'NEEDS INVESTIGATION';
}

export function getEndpointSummary() {
  const out = [];
  for (const [key, e] of endpointStats.entries()) {
    const total = summarize(e.durations);
    const app = summarize(e.appDurations);
    const mongo = summarize(e.mongoDurationsPerRequest);
    const cpu = summarize(e.cpuMsPerRequest);
    const bytes = summarize(e.responseBytes);
    const avgQueriesPerRequest = e.requestCount ? Math.round((e.mongoQueryTotal / e.requestCount) * 100) / 100 : 0;
    const responseSend = summarize(e.responseSendDurations);
    const applicationProcessing = summarize(e.applicationProcessingDurations);
    const poolWait = summarize(e.poolWaitDurations);
    const spans = {};
    for (const [name, arr] of Object.entries(e.spanDurations)) {
      spans[name] = summarize(arr);
    }

    const summary = {
      route: key,
      requests: e.requestCount,
      errors: e.errorCount,
      statusCounts: e.statusCounts,
      total,
      applicationTime: app,
      // Fine-grained breakdown, additive to the two above (not a re-derivation
      // of them) — see docs/performance/API_PERFORMANCE_REPORT.md §20.
      applicationProcessingTime: applicationProcessing,
      responseSendTime: responseSend,
      poolWaitTime: poolWait,
      spans,
      mongo: {
        queriesPerRequestAvg: avgQueriesPerRequest,
        totalQueries: e.mongoQueryTotal,
        durationPerRequest: mongo,
        avgMs: e.mongoQueryTotal ? Math.round((e.mongoTotalDurationMs / e.mongoQueryTotal) * 100) / 100 : 0,
        totalMs: Math.round(e.mongoTotalDurationMs * 100) / 100,
        slowQueryCount: e.slowQueryCount,
      },
      cpu,
      responseBytes: bytes,
      n1FlagCount: e.n1Count,
      firstSeen: e.firstSeen,
      lastSeen: e.lastSeen,
    };
    summary.bottleneck = classifyBottleneck(e, summary);
    out.push(summary);
  }

  // Sort per Part 6: p95, then p99, then avg, then Mongo time.
  out.sort((a, b) =>
    b.total.p95 - a.total.p95 ||
    b.total.p99 - a.total.p99 ||
    b.total.avg - a.total.avg ||
    b.mongo.totalMs - a.mongo.totalMs
  );

  return out;
}

export function getSlowQueries() {
  return [...slowQueryLog].sort((a, b) => b.durationMs - a.durationMs);
}

/**
 * Top N slowest Mongo query shapes (grouped by collection.op(filterKeys)),
 * ranked by average duration — a shape hit once at 3000ms outranks a shape
 * hit 500 times at 60ms, which is what "slowest" should mean here (as
 * opposed to "highest total time contribution", which favors high-frequency
 * shapes instead). count/max/min/totalMs are included so frequency and
 * total-time contribution are both still visible, not hidden by the sort.
 */
export function getTopSlowQueryShapes(n = 10) {
  return [...queryShapeStats.values()]
    .map((s) => ({
      collection: s.collection,
      op: s.op,
      shape: s.shape,
      count: s.count,
      avgMs: Math.round((s.totalMs / s.count) * 100) / 100,
      maxMs: Math.round(s.maxMs * 100) / 100,
      minMs: Math.round(s.minMs * 100) / 100,
      totalMs: Math.round(s.totalMs * 100) / 100,
    }))
    .sort((a, b) => b.avgMs - a.avgMs)
    .slice(0, n);
}

export function getN1Findings() {
  return [...n1Log].reverse();
}

export function getLargeResults() {
  return [...largeResultLog].reverse();
}

export function getLargeResponses() {
  return [...largeResponseLog].reverse();
}

export function resetAll() {
  endpointStats.clear();
  slowQueryLog.length = 0;
  n1Log.length = 0;
  largeResultLog.length = 0;
  largeResponseLog.length = 0;
  queryShapeStats.clear();
}

export const _internal = { summarize, routeKey };
