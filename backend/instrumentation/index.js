// backend/instrumentation/index.js
//
// Single entry point wired into backend/index.js. Two calls:
//   setupInstrumentation()        — call once, early, before the server starts
//   attachInstrumentationPostConnect() — call once mongoose has connected
//
// Everything is a no-op when PERF_CONFIG.enabled is false (production, or
// PERFORMANCE_PROFILING=false), so it is always safe to leave these two
// calls in place.

import { PERF_CONFIG } from './config.js';
import { patchMongooseInstrumentation } from './mongoosePatch.js';
import { startEventLoopMonitor, attachPoolMonitoring } from './systemMetrics.js';
import { startMetrics } from './metrics.js';
import { perfLogger } from './perfLogger.js';

export { PERF_CONFIG };
export { performanceProfiler } from '../middlewares/performanceProfiler.js';
export { default as debugPerformanceRoutes } from '../routes/debugPerformance.routes.js';
export { metricsHandler } from './metrics.js';

export function setupInstrumentation() {
  if (!PERF_CONFIG.enabled) {
    if (PERF_CONFIG.isProduction) {
      // Deliberately quiet in production — this should be invisible there.
      return;
    }
    console.log('[instrumentation] PERFORMANCE_PROFILING is disabled — profiling layer inactive.');
    return;
  }

  patchMongooseInstrumentation();
  startEventLoopMonitor();
  startMetrics();

  perfLogger.info(
    {
      slowQueryMs: PERF_CONFIG.slowQueryMs,
      excessiveQueryCount: PERF_CONFIG.excessiveQueryCount,
      mongoQueryLogging: PERF_CONFIG.mongoQueryLogging,
      debugRoutesEnabled: PERF_CONFIG.debugRoutesEnabled,
      metricsEnabled: PERF_CONFIG.metricsEnabled,
    },
    '[instrumentation] performance profiling layer active (DEV only)'
  );
}

/** Call once MongoDB is actually connected — pool monitoring needs a live client. */
export function attachInstrumentationPostConnect() {
  if (!PERF_CONFIG.enabled) return;
  attachPoolMonitoring();
}
