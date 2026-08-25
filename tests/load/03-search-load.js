// Phase 2, test #3 — Search load.
// Goal: find how the geo search ($geoNear in parking.controller.js / parkingSearch.service.js)
// behaves under ramping concurrent load. This is the most likely first bottleneck —
// a 2dsphere index exists (ParkingSpace.js) but query shape/filters still matter.
//
// LOCALHOST ONLY — this ramps to 200 VUs, far above the production-safe ceiling.
//
// Run:
//   k6 run -e BASE_URL=http://localhost:5000 tests/load/03-search-load.js
//   k6 run -e BASE_URL=http://localhost:5000 --out json=docs/production-readiness/evidence/load/03-search-load.json tests/load/03-search-load.js

import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL, IS_PROD_TARGET, THRESHOLDS } from './lib/config.js';

if (IS_PROD_TARGET) {
  throw new Error('03-search-load.js ramps to 200 VUs — refusing to run against production.');
}

export const options = {
  stages: [
    { duration: '1m', target: 50 },
    { duration: '2m', target: 200 },
    { duration: '5m', target: 200 }, // hold
    { duration: '1m', target: 0 },
  ],
  thresholds: THRESHOLDS.search,
};

// A spread of Indian metro coordinates — avoids the "single clustered point"
// trap noted in the plan (Phase 0, step 3) that makes $geoNear unrealistically fast.
const CENTERS = [
  { lat: 28.6139, lng: 77.2090 }, // Delhi
  { lat: 19.0760, lng: 72.8777 }, // Mumbai
  { lat: 12.9716, lng: 77.5946 }, // Bengaluru
  { lat: 13.0827, lng: 80.2707 }, // Chennai
  { lat: 22.5726, lng: 88.3639 }, // Kolkata
];

function jitter(v) {
  return v + (Math.random() - 0.5) * 0.2; // ~±11km jitter
}

export default function () {
  const c = CENTERS[Math.floor(Math.random() * CENTERS.length)];
  const lat = jitter(c.lat);
  const lng = jitter(c.lng);

  const res = http.get(
    `${BASE_URL}/api/parking?lat=${lat}&lng=${lng}&radius=5000`,
    { tags: { name: 'parking_search' } }
  );

  check(res, {
    'search: status 200': (r) => r.status === 200,
  });

  sleep(Math.random() * 2);
}
