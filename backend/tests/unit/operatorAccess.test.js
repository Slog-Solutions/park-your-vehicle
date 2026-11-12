// backend/tests/unit/operatorAccess.test.js
// Unit tests for operator permissions, route map allowlist, DTO sanitization, and creation schema
import { describe, it, expect } from 'vitest';
import {
  OPERATOR_ROUTE_PERMISSIONS,
  OPERATOR_SELF_ROUTES,
  buildRouteKey,
  resolveOperatorRoute,
} from '../../constants/operatorRouteMap.js';
import {
  DEFAULT_OPERATOR_PERMISSIONS,
  OPERATOR_PERMISSION_KEYS,
} from '../../constants/operatorPermissions.js';
import { toOperatorDTO } from '../../utils/operatorDto.js';
import { createOperatorSchema } from '../../schemas/operator/index.js';

describe('Operator Access Control & Schemas', () => {
  it('sets default operator permissions to exactly parking.operate', () => {
    expect([...DEFAULT_OPERATOR_PERMISSIONS]).toEqual(['parking.operate']);
  });

  it('maps every allowlisted route to a known permission key', () => {
    for (const [, perm] of Object.entries(OPERATOR_ROUTE_PERMISSIONS)) {
      expect(OPERATOR_PERMISSION_KEYS).toContain(perm);
    }
  });

  it('never allowlists payouts, kyc, coupons, auth profile, or operator management routes', () => {
    const forbidden = [
      '/api/payouts',
      '/api/kyc',
      '/api/coupon',
      '/api/operators',
      '/api/auth/select-role',
      '/api/auth/delete-account',
    ];
    const keys = [...Object.keys(OPERATOR_ROUTE_PERMISSIONS), ...OPERATOR_SELF_ROUTES];

    for (const k of keys) {
      for (const f of forbidden) {
        expect(k.includes(f)).toBe(false);
      }
    }
    expect(keys).not.toContain('PATCH /api/auth/me');
  });

  it('normalises /api/bookings and trailing slashes in buildRouteKey', () => {
    expect(
      buildRouteKey({ method: 'get', baseUrl: '/api/bookings', route: { path: '/provider-bookings' } })
    ).toBe('GET /api/booking/provider-bookings');
    expect(
      buildRouteKey({ method: 'POST', baseUrl: '/api/parking', route: { path: '/' } })
    ).toBe('POST /api/parking');
    expect(
      buildRouteKey({ method: 'GET', baseUrl: '/api/tickets', route: undefined })
    ).toBeNull();
  });

  it('resolves operator routes into unknown, self, or permission kinds', () => {
    expect(resolveOperatorRoute(null).kind).toBe('unknown');
    expect(resolveOperatorRoute('GET /api/payouts/seller/balance').kind).toBe('unknown');
    expect(resolveOperatorRoute('GET /api/auth/me').kind).toBe('self');
    expect(resolveOperatorRoute('PATCH /api/parking/:id/online')).toEqual({
      kind: 'permission',
      permission: 'parking.operate',
    });
  });

  it('never exposes secret fields in toOperatorDTO', () => {
    const dto = toOperatorDTO({
      _id: '1',
      name: 'A',
      username: 'a',
      password: 'hash',
      tokenVersion: 3,
      otp: '1',
      resetPasswordToken: 'x',
      isActive: true,
      operatorPermissions: ['parking.operate'],
      operatorProfile: {},
    });

    for (const k of ['password', 'tokenVersion', 'otp', 'resetPasswordToken']) {
      expect(k in dto).toBe(false);
    }
  });

  it('rejects unknown fields, invalid usernames, weak passwords, and unknown permissions in createOperatorSchema', () => {
    const ok = { name: 'Ravi Kumar', username: 'Ravi.K', permissions: ['parking.operate'] };
    const parsed = createOperatorSchema.safeParse(ok);

    expect(parsed.success).toBe(true);
    expect(parsed.data.username).toBe('ravi.k');
    expect(createOperatorSchema.safeParse({ ...ok, role: 'seller' }).success).toBe(false);
    expect(
      createOperatorSchema.safeParse({ ...ok, operatorOf: '507f1f77bcf86cd799439011' }).success
    ).toBe(false);
    expect(createOperatorSchema.safeParse({ ...ok, username: 'a b' }).success).toBe(false);
    expect(createOperatorSchema.safeParse({ ...ok, permissions: ['payouts.all'] }).success).toBe(false);
    expect(createOperatorSchema.safeParse({ ...ok, password: 'short1' }).success).toBe(false);
  });
});

