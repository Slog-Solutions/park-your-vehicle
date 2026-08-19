// Shared config for all k6 scripts. Every script imports BASE_URL from here
// instead of hardcoding a host — this is the one place that must be re-checked
// before ever pointing a script at production.
//
// Run with, e.g.:
//   k6 run -e BASE_URL=http://localhost:5000 tests/load/01-smoke.js
//
// The production-safe subset (Phase 7 of the plan) must only ever use
// PROD_SAFE_MAX_VUS / PROD_SAFE_DURATION below — do not override them ad hoc.

export const BASE_URL = __ENV.BASE_URL || 'http://localhost:5000';

export const IS_PROD_TARGET = BASE_URL.includes('parking.slogsolutions.com');

// Hard ceiling for anything run against production. See
// docs/production-readiness/00-PLAN.md section 2 for why these numbers exist.
export const PROD_SAFE_MAX_VUS = 5;
export const PROD_SAFE_DURATION = '10s';

export function assertSafeForTarget(requestedVUs, requestedDuration) {
  if (!IS_PROD_TARGET) return;
  if (requestedVUs > PROD_SAFE_MAX_VUS) {
    throw new Error(
      `Refusing to run ${requestedVUs} VUs against production. ` +
      `Max allowed is ${PROD_SAFE_MAX_VUS}. See docs/production-readiness/00-PLAN.md section 2.`
    );
  }
}

export const THRESHOLDS = {
  read: {
    http_req_duration: ['p(95)<300', 'p(99)<800'],
    http_req_failed: ['rate<0.001'],
  },
  search: {
    http_req_duration: ['p(95)<500', 'p(99)<1500'],
    http_req_failed: ['rate<0.001'],
  },
  write: {
    http_req_duration: ['p(95)<800', 'p(99)<2000'],
    http_req_failed: ['rate<0.01'],
  },
};
