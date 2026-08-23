// backend/middlewares/performanceProfiler.js
//
// Part 1 (global request profiler) + Part 11 (request correlation) + the
// per-request CPU slice of Part 13. DEV-only — a no-op pass-through when
// PERF_CONFIG.enabled is false (see instrumentation/config.js), so this is
// always safe to leave mounted.
//
// Does not change any response body, header the client relies on, or status
// code. It adds ONE response header (X-Request-ID) and reads byte counts by
// wrapping res.write/res.end — it does not alter what's written.

import crypto from 'node:crypto';
import { PERF_CONFIG } from '../instrumentation/config.js';
import { perfContext, newRequestStore } from '../instrumentation/context.js';
import { recordRequest } from '../instrumentation/collector.js';
import { perfLogger } from '../instrumentation/perfLogger.js';
import { httpRequestDuration, httpRequestsTotal } from '../instrumentation/metrics.js';

function resolveRoutePath(req) {
  // Prefer the matched Express route pattern (e.g. "/api/parking/:id") over
  // the literal URL, per the task's explicit instruction — this is read
  // AFTER the route has matched, in the finish handler, since req.route is
  // only populated once Express has resolved the handler.
  const base = req.baseUrl || '';
  const routePath = req.route?.path;
  if (routePath) {
    return (base + (routePath === '/' ? '' : routePath)) || '/';
  }
  // Fallback for requests that never matched a route (404s) — use the path
  // without the query string so we don't fragment stats per query value.
  return req.path || req.originalUrl.split('?')[0];
}

export function performanceProfiler(req, res, next) {
  if (!PERF_CONFIG.enabled) return next();

  const requestId = req.headers['x-request-id'] || crypto.randomUUID();
  res.setHeader('X-Request-ID', requestId);

  const startNs = process.hrtime.bigint();
  const cpuStart = process.cpuUsage();
  let responseBytes = 0;

  // Track bytes written without altering what's sent — Content-Length isn't
  // always set (chunked responses), so this is the only reliable way to
  // measure actual payload size (Part 8 / Part 1's "response=4.2MB").
  const originalWrite = res.write.bind(res);
  const originalEnd = res.end.bind(res);
  res.write = function tracked(chunk, ...rest) {
    if (chunk) responseBytes += Buffer.byteLength(chunk, typeof rest[0] === 'string' ? rest[0] : undefined);
    return originalWrite(chunk, ...rest);
  };
  res.end = function trackedEnd(chunk, ...rest) {
    if (chunk) responseBytes += Buffer.byteLength(chunk, typeof rest[0] === 'string' ? rest[0] : undefined);
    return originalEnd(chunk, ...rest);
  };

  // Response-send timing: wraps res.json() specifically (every route in this
  // codebase responds via res.json), timing the whole call — JSON.stringify
  // plus handing the buffer to res.send()/res.end(). That's a combined
  // "serialize + write to socket buffer" number, not pure JSON.stringify in
  // isolation; labeled as such wherever it's reported. Synchronous, so this
  // wrap changes no timing semantics of the response itself — same bytes,
  // same order, same return value.
  let responseSendMs = 0;
  const originalJson = res.json.bind(res);
  res.json = function trackedJson(body) {
    const jsonStartNs = process.hrtime.bigint();
    try {
      return originalJson(body);
    } finally {
      responseSendMs += Number(process.hrtime.bigint() - jsonStartNs) / 1e6;
    }
  };

  const store = newRequestStore({ requestId, method: req.method, route: null });

  perfContext.run(store, () => {
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      const cpuUsage = process.cpuUsage(cpuStart); // delta for THIS request only
      const cpuMs = (cpuUsage.user + cpuUsage.system) / 1000;
      const route = resolveRoutePath(req);
      store.route = route;

      const mongoTotalMs = store.mongoQueries.reduce((a, q) => a + q.durationMs, 0);
      const appMs = Math.max(0, durationMs - mongoTotalMs);
      // Residual application-side processing/calculation time: everything
      // that is neither waiting on Mongo nor building/writing the response.
      // Floored at 0 — summed parallel Mongo queries can occasionally exceed
      // wall-clock duration (see docs/performance/API_PERFORMANCE_REPORT.md §9),
      // which would otherwise show as a nonsensical negative residual.
      const applicationProcessingMs = Math.max(0, durationMs - mongoTotalMs - responseSendMs);

      recordRequest({
        method: req.method,
        route,
        statusCode: res.statusCode,
        durationMs: Math.round(durationMs * 100) / 100,
        mongoQueries: store.mongoQueries,
        cpuMs: Math.round(cpuMs * 100) / 100,
        responseBytes,
        requestId,
        spans: store.spans || {},
        responseSendMs: Math.round(responseSendMs * 100) / 100,
        applicationProcessingMs: Math.round(applicationProcessingMs * 100) / 100,
        poolWaitMs: Math.round((store.poolWaitMs || 0) * 100) / 100,
      });

      const labels = { method: req.method, route, status: String(res.statusCode) };
      httpRequestDuration.observe(labels, durationMs);
      httpRequestsTotal.inc(labels);

      if (PERF_CONFIG.mongoQueryLogging) {
        perfLogger.info(
          {
            requestId,
            method: req.method,
            route,
            status: res.statusCode,
            durationMs: Math.round(durationMs * 100) / 100,
            mongoMs: Math.round(mongoTotalMs * 100) / 100,
            appMs: Math.round(appMs * 100) / 100,
            cpuMs: Math.round(cpuMs * 100) / 100,
            mongoQueryCount: store.mongoQueries.length,
            responseBytes,
            spans: store.spans || {},
            responseSendMs: Math.round(responseSendMs * 100) / 100,
            applicationProcessingMs: Math.round(applicationProcessingMs * 100) / 100,
            poolWaitMs: Math.round((store.poolWaitMs || 0) * 100) / 100,
          },
          `[REQ ${requestId}] ${req.method} ${route} status=${res.statusCode} duration=${Math.round(durationMs)}ms mongo=${Math.round(mongoTotalMs)}ms app=${Math.round(appMs)}ms response=${(responseBytes / 1024).toFixed(1)}KB`
        );
      }
    });

    next();
  });
}

export default performanceProfiler;
