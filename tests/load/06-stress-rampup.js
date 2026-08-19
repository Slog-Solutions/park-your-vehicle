// Phase 2, test #6 — Stress / ramp-up to failure.
// Goal: find the breaking point. Ramp until p95 crosses the fail threshold or the
// error rate exceeds 1%, and record the VU count / RPS where that happens.
//
// LOCALHOST ONLY. This is deliberately meant to break the server — never point it
// at production (see docs/production-readiness/00-PLAN.md section 2).
//
// Run:
//   k6 run -e BASE_URL=http://localhost:5000 --out json=docs/production-readiness/evidence/load/06-stress.json tests/load/06-stress-rampup.js
//
// After the run: read the JSON summary (or the k6 end-of-run summary) for the
// stage at which thresholds first failed — that stage's target VU count is your
// "Tested Maximum" row in sections/17-capacity.md.

import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL, IS_PROD_TARGET } from './lib/config.js';

if (IS_PROD_TARGET) {
  throw new Error('06-stress-rampup.js ramps to 1000 VUs — refusing to run against production.');
}

export const options = {
  stages: [
    { duration: '1m', target: 100 },
    { duration: '2m', target: 100 },
    { duration: '1m', target: 250 },
    { duration: '2m', target: 250 },
    { duration: '1m', target: 500 },
    { duration: '2m', target: 500 },
    { duration: '1m', target: 1000 },
    { duration: '2m', target: 1000 },
    { duration: '2m', target: 0 },
  ],
  thresholds: {
    // Non-aborting thresholds so the run completes all stages and you can see
    // exactly where things degrade, rather than k6 cutting the test short.
    http_req_duration: ['p(95)<2000'],
    http_req_failed: ['rate<0.05'],
  },
};

// Mixed realistic traffic: mostly reads, some search, matching production's
// expected shape (browsing >> booking). Adjust weights once Phase 1's journey
// data shows the real mix.
export default function () {
  const roll = Math.random();

  if (roll < 0.5) {
    const r = http.get(`${BASE_URL}/api/parking`, { tags: { name: 'parking_list' } });
    check(r, { 'list 200': (res) => res.status === 200 });
  } else if (roll < 0.85) {
    const r = http.get(
      `${BASE_URL}/api/parking?lat=28.6139&lng=77.2090&radius=5000`,
      { tags: { name: 'parking_search' } }
    );
    check(r, { 'search 200': (res) => res.status === 200 });
  } else {
    const r = http.get(`${BASE_URL}/api/health`, { tags: { name: 'health' } });
    check(r, { 'health 200': (res) => res.status === 200 });
  }

  sleep(Math.random());
}
