// backend/tests/unit/constants.test.js
import { describe, it, expect } from 'vitest';
import BOOKING_STATUS from '../../constants/bookingStatus.js';
import PAYMENT_STATUS from '../../constants/paymentStatus.js';
import REFUND_STATUS from '../../constants/refundStatus.js';
import ROLES from '../../constants/roles.js';
import OPERATOR_PERMISSIONS, {
  OPERATOR_PERMISSION_KEYS,
  DEFAULT_OPERATOR_PERMISSIONS,
} from '../../constants/operatorPermissions.js';
import {
  OPERATOR_ROUTE_PERMISSIONS,
  OPERATOR_SELF_ROUTES,
  buildRouteKey,
  resolveOperatorRoute,
} from '../../constants/operatorRouteMap.js';

describe('Constants Test Suite', () => {
  it('should verify BOOKING_STATUS frozen object and entries', () => {
    expect(BOOKING_STATUS.PENDING).toBe('pending');
    expect(BOOKING_STATUS.CONFIRMED).toBe('confirmed');
    expect(BOOKING_STATUS.CANCELLED).toBe('cancelled');
    expect(BOOKING_STATUS.COMPLETED).toBe('completed');
    expect(BOOKING_STATUS.EXPIRED).toBe('expired');
    expect(Object.isFrozen(BOOKING_STATUS)).toBe(true);
  });

  it('should verify PAYMENT_STATUS frozen object and entries', () => {
    expect(PAYMENT_STATUS.PENDING).toBe('pending');
    expect(PAYMENT_STATUS.PAID).toBe('paid');
    expect(PAYMENT_STATUS.FAILED).toBe('failed');
    expect(PAYMENT_STATUS.REFUNDED).toBe('refunded');
    expect(PAYMENT_STATUS.PARTIALLY_REFUNDED).toBe('partially_refunded');
    expect(Object.isFrozen(PAYMENT_STATUS)).toBe(true);
  });

  it('should verify REFUND_STATUS frozen object and entries', () => {
    expect(REFUND_STATUS.NONE).toBe('none');
    expect(REFUND_STATUS.INITIATED).toBe('initiated');
    expect(REFUND_STATUS.COMPLETED).toBe('completed');
    expect(REFUND_STATUS.FAILED).toBe('failed');
    expect(Object.isFrozen(REFUND_STATUS)).toBe(true);
  });

  it('should verify ROLES frozen object and entries', () => {
    expect(ROLES.BUYER).toBe('buyer');
    expect(ROLES.SELLER).toBe('seller');
    expect(ROLES.ADMIN).toBe('admin');
    expect(ROLES.CAPTAIN).toBe('captain');
    expect(ROLES.OPERATOR).toBe('operator');
    expect(Object.isFrozen(ROLES)).toBe(true);
  });

  it('should verify OPERATOR_PERMISSIONS catalog and keys', () => {
    expect(Array.isArray(OPERATOR_PERMISSIONS)).toBe(true);
    expect(Object.isFrozen(OPERATOR_PERMISSIONS)).toBe(true);
    expect(OPERATOR_PERMISSIONS.length).toBeGreaterThan(0);

    expect(OPERATOR_PERMISSION_KEYS).toContain('parking.operate');
    expect(OPERATOR_PERMISSION_KEYS).toContain('parking.edit');
    expect(OPERATOR_PERMISSION_KEYS).toContain('parking.register');
    expect(OPERATOR_PERMISSION_KEYS).toContain('bookings.operate');
    expect(OPERATOR_PERMISSION_KEYS).toContain('payments.collect');

    expect(DEFAULT_OPERATOR_PERMISSIONS).toEqual(['parking.operate']);
  });

  describe('Operator Route Map and Helpers', () => {
    it('should verify OPERATOR_ROUTE_PERMISSIONS mapping', () => {
      expect(OPERATOR_ROUTE_PERMISSIONS['GET /api/parking/my-spaces']).toBe('parking.operate');
      expect(OPERATOR_ROUTE_PERMISSIONS['PUT /api/parking/:id']).toBe('parking.edit');
      expect(OPERATOR_ROUTE_PERMISSIONS['POST /api/parking']).toBe('parking.register');
      expect(OPERATOR_ROUTE_PERMISSIONS['POST /api/payment/create-qr']).toBe('payments.collect');
      expect(Object.isFrozen(OPERATOR_ROUTE_PERMISSIONS)).toBe(true);
    });

    it('should verify OPERATOR_SELF_ROUTES', () => {
      expect(OPERATOR_SELF_ROUTES).toContain('GET /api/auth/me');
      expect(OPERATOR_SELF_ROUTES).toContain('POST /api/auth/operator/change-password');
      expect(OPERATOR_SELF_ROUTES).toContain('POST /api/users/delete-token');
      expect(Object.isFrozen(OPERATOR_SELF_ROUTES)).toBe(true);
    });

    it('should buildRouteKey correctly for standard and legacy /api/bookings routes', () => {
      expect(buildRouteKey({})).toBeNull();
      expect(buildRouteKey({ route: {} })).toBeNull();

      const req1 = {
        method: 'get',
        baseUrl: '/api/parking',
        route: { path: '/my-spaces' },
      };
      expect(buildRouteKey(req1)).toBe('GET /api/parking/my-spaces');

      const req2 = {
        method: 'post',
        baseUrl: '/api/bookings',
        route: { path: '/:id/verify-otp' },
      };
      expect(buildRouteKey(req2)).toBe('POST /api/booking/:id/verify-otp');

      const reqRoot = {
        method: 'get',
        baseUrl: '/api/parking',
        route: { path: '/' },
      };
      expect(buildRouteKey(reqRoot)).toBe('GET /api/parking');
    });

    it('should resolveOperatorRoute correctly', () => {
      expect(resolveOperatorRoute(null)).toEqual({ kind: 'unknown' });
      expect(resolveOperatorRoute('')).toEqual({ kind: 'unknown' });

      expect(resolveOperatorRoute('GET /api/auth/me')).toEqual({ kind: 'self' });
      expect(resolveOperatorRoute('POST /api/auth/operator/change-password')).toEqual({ kind: 'self' });

      expect(resolveOperatorRoute('GET /api/parking/my-spaces')).toEqual({
        kind: 'permission',
        permission: 'parking.operate',
      });
      expect(resolveOperatorRoute('POST /api/parking')).toEqual({
        kind: 'permission',
        permission: 'parking.register',
      });

      expect(resolveOperatorRoute('DELETE /api/unknown/secret')).toEqual({ kind: 'unknown' });
    });
  });
});

