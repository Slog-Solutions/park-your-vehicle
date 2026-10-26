import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OPERATOR_ROUTE_PERMISSIONS,
  OPERATOR_SELF_ROUTES,
  buildRouteKey,
  resolveOperatorRoute,
} from '../constants/operatorRouteMap.js';
import {
  DEFAULT_OPERATOR_PERMISSIONS,
  OPERATOR_PERMISSION_KEYS,
} from '../constants/operatorPermissions.js';
import { toOperatorDTO } from '../utils/operatorDto.js';
import { createOperatorSchema } from '../schemas/operator/index.js';

test('default operator permissions are exactly parking.operate', () => {
  assert.deepEqual([...DEFAULT_OPERATOR_PERMISSIONS], ['parking.operate']);
});

test('every allowlisted route maps to a known permission', () => {
  for (const [route, perm] of Object.entries(OPERATOR_ROUTE_PERMISSIONS)) {
    assert.ok(OPERATOR_PERMISSION_KEYS.includes(perm), `${route} -> ${perm}`);
  }
});

test('payouts, kyc, coupons, auth profile and operator management are never allowlisted', () => {
  const forbidden = ['/api/payouts', '/api/kyc', '/api/coupon', '/api/operators', '/api/auth/select-role', '/api/auth/delete-account'];
  const keys = [...Object.keys(OPERATOR_ROUTE_PERMISSIONS), ...OPERATOR_SELF_ROUTES];
  for (const k of keys) for (const f of forbidden) assert.ok(!k.includes(f), `${k} contains ${f}`);
  assert.ok(!keys.includes('PATCH /api/auth/me'));
});

test('route key builder normalises /api/bookings and trailing slashes', () => {
  assert.equal(buildRouteKey({ method: 'get', baseUrl: '/api/bookings', route: { path: '/provider-bookings' } }), 'GET /api/booking/provider-bookings');
  assert.equal(buildRouteKey({ method: 'POST', baseUrl: '/api/parking', route: { path: '/' } }), 'POST /api/parking');
  assert.equal(buildRouteKey({ method: 'GET', baseUrl: '/api/tickets', route: undefined }), null);
});

test('resolveOperatorRoute: unknown / self / permission', () => {
  assert.equal(resolveOperatorRoute(null).kind, 'unknown');
  assert.equal(resolveOperatorRoute('GET /api/payouts/seller/balance').kind, 'unknown');
  assert.equal(resolveOperatorRoute('GET /api/auth/me').kind, 'self');
  assert.deepEqual(resolveOperatorRoute('PATCH /api/parking/:id/online'), { kind: 'permission', permission: 'parking.operate' });
});

test('operator DTO never exposes secrets', () => {
  const dto = toOperatorDTO({
    _id: '1', name: 'A', username: 'a', password: 'hash', tokenVersion: 3, otp: '1', resetPasswordToken: 'x',
    isActive: true, operatorPermissions: ['parking.operate'], operatorProfile: {},
  });
  for (const k of ['password', 'tokenVersion', 'otp', 'resetPasswordToken']) assert.ok(!(k in dto));
});

test('create schema rejects unknown fields, bad usernames and unknown permissions', () => {
  const ok = { name: 'Ravi Kumar', username: 'Ravi.K', permissions: ['parking.operate'] };
  const parsed = createOperatorSchema.safeParse(ok);
  assert.ok(parsed.success);
  assert.equal(parsed.data.username, 'ravi.k');
  assert.ok(!createOperatorSchema.safeParse({ ...ok, role: 'seller' }).success);
  assert.ok(!createOperatorSchema.safeParse({ ...ok, operatorOf: '507f1f77bcf86cd799439011' }).success);
  assert.ok(!createOperatorSchema.safeParse({ ...ok, username: 'a b' }).success);
  assert.ok(!createOperatorSchema.safeParse({ ...ok, permissions: ['payouts.all'] }).success);
  assert.ok(!createOperatorSchema.safeParse({ ...ok, password: 'short1' }).success);
});
