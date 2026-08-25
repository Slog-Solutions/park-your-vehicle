// Shared login helper — mirrors POST /api/auth/login (backend/routes/auth.routes.js).
// Localhost use only; do not import this into any script run against production
// (see docs/production-readiness/00-PLAN.md section 2, rule 2 — never POST auth to prod).

import http from 'k6/http';
import { check } from 'k6';
import { BASE_URL } from './config.js';

export function login(email, password) {
  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email, password }),
    { headers: { 'Content-Type': 'application/json' }, tags: { name: 'auth_login' } }
  );

  check(res, {
    'login: status 200': (r) => r.status === 200,
    'login: has token': (r) => {
      try {
        return !!JSON.parse(r.body).token;
      } catch {
        return false;
      }
    },
  });

  if (res.status !== 200) return null;
  try {
    return JSON.parse(res.body).token;
  } catch {
    return null;
  }
}

export function authHeaders(token) {
  return { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } };
}
