import http from 'k6/http';
import { sleep, check } from 'k6';

export const options = {
  vus: 5,
  duration: '60s',
  thresholds: {
    http_req_duration: ['p(95)<1000'], // 95% of requests must complete below 1.0s
    http_req_failed: ['rate<0.01'],    // http errors should be less than 1%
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
