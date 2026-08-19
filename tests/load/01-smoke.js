// Phase 2, test #1 — Smoke test.
// Goal: prove the harness and target are wired correctly before running anything heavier.
// Safe for production (1 VU, well under the 5-VU/10s ceiling in lib/config.js).
//
// Run:
//   k6 run -e BASE_URL=http://localhost:5000 tests/load/01-smoke.js
//   k6 run -e BASE_URL=https://parking.slogsolutions.com tests/load/01-smoke.js   (read-only, safe)

import http from 'k6/http';
import { check, sleep } from 'k6';
import { BASE_URL } from './lib/config.js';

export const options = {
  vus: 1,
  duration: '30s',
  thresholds: {
    http_req_duration: ['p(95)<1000'],
    http_req_failed: ['rate<0.01'],
  },
};

export default function () {
  const health = http.get(`${BASE_URL}/api/health`, { tags: { name: 'health' } });
  check(health, {
    'health: status 200': (r) => r.status === 200,
    'health: ok true': (r) => {
      try { return JSON.parse(r.body).ok === true; } catch { return false; }
    },
  });

  const ready = http.get(`${BASE_URL}/api/health/ready`, { tags: { name: 'health_ready' } });
  check(ready, {
    'ready: status 200': (r) => r.status === 200,
  });

  const parking = http.get(`${BASE_URL}/api/parking`, { tags: { name: 'parking_list' } });
  check(parking, {
    'parking list: status 200': (r) => r.status === 200,
  });

  sleep(1);
}
