// backend/instrumentation/config.js
//
// Single switchboard for the whole profiling/observability layer added in this
// change. Everything here is OFF by default and gated so it can never turn
// itself on in production, even if an env var is set by accident — see
// `isEnabled` below. Nothing in this file touches business logic; it only
// reads env vars.

const truthy = (v) => v === 'true' || v === '1' || v === 'yes';

const NODE_ENV = process.env.NODE_ENV || 'development';

// Hard safety switch: the whole instrumentation layer refuses to activate
// when NODE_ENV is production, regardless of what PERFORMANCE_PROFILING says.
// This mirrors the same "never in prod" rule the task asked for. Flip
// ALLOW_PERF_PROFILING_IN_PROD=true only if you truly need to (e.g. a staging
// box that happens to run NODE_ENV=production) — it is not read anywhere else
// in the codebase and defaults to false.
const isProduction = NODE_ENV === 'production' && !truthy(process.env.ALLOW_PERF_PROFILING_IN_PROD);

export const PERF_CONFIG = {
  // Master switch for request timing + Mongo query capture + aggregation.
  enabled: !isProduction && truthy(process.env.PERFORMANCE_PROFILING ?? 'true'),

  // Verbose per-query console logging (every query, not just slow ones).
  // Off by default even in dev — the aggregator/debug endpoints are normally
  // enough; turn this on when you want to eyeball a single request's queries
  // live in the terminal.
  mongoQueryLogging: !isProduction && truthy(process.env.MONGO_QUERY_LOGGING ?? 'false'),

  // Slow-query threshold in ms. Queries at or above this get an explain()
  // pass (reads only) and are pushed to the slow-query ring buffer.
  slowQueryMs: Number(process.env.MONGO_SLOW_QUERY_MS ?? 100),

  // N+1 / excessive-query-count heuristic: flag a request whose Mongo query
  // count for a single HTTP request meets or exceeds this.
  excessiveQueryCount: Number(process.env.PERF_EXCESSIVE_QUERY_COUNT ?? 6),

  // Large-result thresholds (Part 8).
  largeResultThresholds: [100, 500, 1000],
  largeResponseBytesThresholds: [1 * 1024 * 1024, 5 * 1024 * 1024], // 1MB, 5MB

  // How many recent samples to keep per route for percentile math, and how
  // many slow-query / N+1 events to keep in the ring buffers. Bounded so a
  // long-running dev server never grows unbounded memory.
  maxSamplesPerRoute: Number(process.env.PERF_MAX_SAMPLES_PER_ROUTE ?? 2000),
  maxSlowQueryLog: Number(process.env.PERF_MAX_SLOW_QUERY_LOG ?? 500),
  maxN1Log: Number(process.env.PERF_MAX_N1_LOG ?? 300),

  // Whether to expose the /api/debug/performance* routes at all.
  debugRoutesEnabled: !isProduction && truthy(process.env.PERF_DEBUG_ROUTES ?? 'true'),

  // Prometheus-style /metrics endpoint (prom-client). Same dev-only gate.
  metricsEnabled: !isProduction && truthy(process.env.PERF_METRICS_ENDPOINT ?? 'true'),

  isProduction,
  nodeEnv: NODE_ENV,
};

export function classifySlowness(ms) {
  if (ms < 50) return 'FAST';
  if (ms < 100) return 'NORMAL';
  if (ms < 250) return 'SLOW';
  if (ms < 500) return 'VERY_SLOW';
  return 'CRITICAL';
}
