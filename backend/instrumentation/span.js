// backend/instrumentation/span.js
//
// A named sub-timer within a request — answers "how much of this request's
// total time was spent inside function X", for a specific named region, on
// top of the request-total / Mongo-total split the rest of the layer already
// gives. Added for the /api/parking deep-dive (c=75 -> c=100 investigation):
// the ask was specifically "time spent in availabilityService" as its own
// number, not lumped into either "Mongo time" or "everything else".
//
// Behavior-neutral by construction: withSpan() does not alter what `fn`
// returns or throws — it's a pure try/finally wrapper. When profiling is
// disabled (prod, or PERFORMANCE_PROFILING=false) it adds one extra function
// call and nothing else; no timer, no store write.

import { PERF_CONFIG } from './config.js';
import { getStore } from './context.js';

/**
 * @param {string} name - span label (e.g. 'availabilityService')
 * @param {() => Promise<any>} fn - the work to time and run, unchanged
 */
export async function withSpan(name, fn) {
  if (!PERF_CONFIG.enabled) return fn();

  const store = getStore();
  const startNs = process.hrtime.bigint();
  try {
    return await fn();
  } finally {
    if (store) {
      const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      store.spans = store.spans || {};
      store.spans[name] = (store.spans[name] || 0) + durationMs;
    }
  }
}
