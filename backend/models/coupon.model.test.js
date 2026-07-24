import { describe, it, expect } from 'vitest';
import { Coupon } from './coupon.model.js';

// These construct plain (unsaved) documents — instance methods here are pure
// logic with no DB access, so no database connection is needed to test them.
const makeCoupon = (overrides = {}) =>
  new Coupon({
    code: 'SAVE10',
    discountType: 'percentage',
    discountValue: 10,
    validFrom: new Date('2020-01-01'),
    validTill: new Date('2999-01-01'),
    isActive: true,
    ...overrides,
  });

describe('Coupon.isValidNow', () => {
  it('is valid when active and within the validity window', () => {
    expect(makeCoupon().isValidNow()).toBe(true);
  });

  it('is invalid when isActive is false', () => {
    expect(makeCoupon({ isActive: false }).isValidNow()).toBe(false);
  });

  it('is invalid before validFrom', () => {
    const coupon = makeCoupon({ validFrom: new Date('2999-01-01'), validTill: new Date('2999-06-01') });
    expect(coupon.isValidNow()).toBe(false);
  });

  it('is invalid after validTill', () => {
    const coupon = makeCoupon({ validFrom: new Date('2000-01-01'), validTill: new Date('2000-06-01') });
    expect(coupon.isValidNow()).toBe(false);
  });
});

describe('Coupon.isUsedByVehicle', () => {
  it('is false when the vehicle has not used the coupon', () => {
    const coupon = makeCoupon({ usedBy: [] });
    expect(coupon.isUsedByVehicle('MH12AB1234')).toBe(false);
  });

  it('is true when the vehicle already used the coupon (case-insensitive)', () => {
    const coupon = makeCoupon({ usedBy: [{ vehicleNumber: 'MH12AB1234' }] });
    expect(coupon.isUsedByVehicle('mh12ab1234')).toBe(true);
  });
});

describe('Coupon.isUsageLimitReached', () => {
  it('is false when there is no usage limit', () => {
    expect(makeCoupon({ usageLimit: null, usedCount: 500 }).isUsageLimitReached()).toBe(false);
  });

  it('is true once usedCount reaches the limit', () => {
    expect(makeCoupon({ usageLimit: 5, usedCount: 5 }).isUsageLimitReached()).toBe(true);
  });

  it('is false while under the limit', () => {
    expect(makeCoupon({ usageLimit: 5, usedCount: 4 }).isUsageLimitReached()).toBe(false);
  });
});

describe('Coupon.calculateDiscount', () => {
  it('caps a percentage discount at maxDiscountAmount', () => {
    const coupon = makeCoupon({ discountType: 'percentage', discountValue: 50, maxDiscountAmount: 30 });
    expect(coupon.calculateDiscount(1000)).toBe(30);
  });

  it('applies an uncapped percentage discount', () => {
    const coupon = makeCoupon({ discountType: 'percentage', discountValue: 10, maxDiscountAmount: null });
    expect(coupon.calculateDiscount(200)).toBe(20);
  });

  it('applies a flat discount regardless of amount', () => {
    const coupon = makeCoupon({ discountType: 'flat', discountValue: 25 });
    expect(coupon.calculateDiscount(1000)).toBe(25);
  });
});

describe('Coupon.validateCoupon', () => {
  it('throws when the coupon is expired', () => {
    const coupon = makeCoupon({ validFrom: new Date('2000-01-01'), validTill: new Date('2000-06-01') });
    expect(() => coupon.validateCoupon('MH12AB1234', 100)).toThrow('Coupon expired');
  });

  it('throws when the vehicle already used the coupon', () => {
    const coupon = makeCoupon({ usedBy: [{ vehicleNumber: 'MH12AB1234' }] });
    expect(() => coupon.validateCoupon('MH12AB1234', 100)).toThrow('already used');
  });

  it('throws when the order is below minimumOrderAmount', () => {
    const coupon = makeCoupon({ minimumOrderAmount: 500 });
    expect(() => coupon.validateCoupon('MH12AB1234', 100)).toThrow('Minimum order amount');
  });

  it('returns true for a valid, unused, sufficiently large order', () => {
    const coupon = makeCoupon({ minimumOrderAmount: 50 });
    expect(coupon.validateCoupon('MH12AB1234', 100)).toBe(true);
  });
});
