import http from 'k6/http';
import { sleep, check } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 10 },  // Ramp up to 10 users
    { duration: '30s', target: 25 },  // Ramp up to 25 users
    { duration: '30s', target: 50 },  // Ramp up to 50 users
    { duration: '30s', target: 100 }, // Ramp up to 100 users
    { duration: '60s', target: 100 }, // Stay at 100 users
    { duration: '30s', target: 0 },   // Ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<2000'], // 95% of requests must complete below 2.0s
    http_req_failed: ['rate<0.05'],    // http errors should be less than 5% during stress
  },
};

const BASE_URL = __ENV.TARGET_URL || 'http://host.docker.internal:5000';

export default function () {
  const responses = http.batch([
    ['GET', `${BASE_URL}/api/health`, null, { tags: { name: 'Health' } }],
    ['GET', `${BASE_URL}/api/parking?page=1&limit=20`, null, { tags: { name: 'ParkingSearch' } }],
  ]);

  for (const res of responses) {
    check(res, {
      'status is 200': (r) => r.status === 200,
    });
  }

  sleep(1);
}
