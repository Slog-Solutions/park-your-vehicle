import { describe, it, expect } from 'vitest';
import { calculatePrice, calculateFee } from './pricing.js';

describe('calculatePrice', () => {
  const baseParking = { pricePerHour: 20, priceParking: 15 };

  it('falls back to pricePerHour * hours when no pricing config exists', () => {
    const price = calculatePrice({
      parking: baseParking,
      vehicleType: 'fourWheeler',
      durationType: 'hourly',
      startTime: '2026-01-01T10:00:00Z',
      endTime: '2026-01-01T13:00:00Z',
    });
    expect(price).toBe(60); // 3 hours * 20
  });

  it('falls back to priceParking when pricePerHour is not set', () => {
    const price = calculatePrice({
      parking: { priceParking: 15 },
      vehicleType: 'fourWheeler',
      durationType: 'hourly',
      startTime: '2026-01-01T10:00:00Z',
      endTime: '2026-01-01T12:00:00Z',
    });
    expect(price).toBe(30); // 2 hours * 15 — this is the fallback controllers/booking.js used to drop
  });

  it('applies fixed-price hourly slabs', () => {
    const parking = {
      pricing: {
        hourly: {
          fourWheeler: {
            slabs: [{ fromHour: 0, toHour: 2, price: 50, type: 'fixed' }],
          },
        },
      },
    };
    const price = calculatePrice({
      parking,
      vehicleType: 'fourWheeler',
      durationType: 'hourly',
      startTime: '2026-01-01T10:00:00Z',
      endTime: '2026-01-01T11:00:00Z', // 1 hour, within the 0-2 slab
    });
    expect(price).toBe(50);
  });

  it('applies incremental hourly slabs proportionally to hours used', () => {
    const parking = {
      pricing: {
        hourly: {
          twoWheeler: {
            slabs: [{ fromHour: 0, toHour: 5, price: 10, type: 'increment' }],
          },
        },
      },
    };
    const price = calculatePrice({
      parking,
      vehicleType: 'twoWheeler',
      durationType: 'hourly',
      startTime: '2026-01-01T10:00:00Z',
      endTime: '2026-01-01T13:00:00Z', // 3 hours
    });
    expect(price).toBe(30); // 3 hours * 10/hr
  });

  it('prices by day when durationType is "day"', () => {
    const parking = { pricing: { day: { fourWheeler: 100 } } };
    const price = calculatePrice({
      parking,
      vehicleType: 'fourWheeler',
      durationType: 'day',
      startTime: '2026-01-01T00:00:00Z',
      endTime: '2026-01-03T00:00:00Z', // 48 hours = 2 days
    });
    expect(price).toBe(200);
  });

  it('prices a pass by passType + vehicleType', () => {
    const parking = { pricing: { pass: { weekly: { twoWheeler: 300 } } } };
    const price = calculatePrice({
      parking,
      vehicleType: 'twoWheeler',
      durationType: 'pass',
      passType: 'weekly',
      startTime: '2026-01-01T00:00:00Z',
      endTime: '2026-01-08T00:00:00Z',
    });
    expect(price).toBe(300);
  });

  it('never charges for less than 1 hour', () => {
    const price = calculatePrice({
      parking: { pricePerHour: 20 },
      vehicleType: 'fourWheeler',
      durationType: 'hourly',
      startTime: '2026-01-01T10:00:00Z',
      endTime: '2026-01-01T10:10:00Z', // 10 minutes
    });
    expect(price).toBe(20); // rounded up to 1 hour minimum
  });
});

describe('calculateFee', () => {
  it('returns an all-zero breakdown when no fee config is given', () => {
    expect(calculateFee(null)).toEqual({
      originalAmount: 0,
      discountType: 'flat',
      discountValue: 0,
      discountAmount: 0,
      finalAmount: 0,
    });
  });

  it('applies a flat discount', () => {
    const result = calculateFee({ amount: 50, discountType: 'flat', discountValue: 10 });
    expect(result.finalAmount).toBe(40);
    expect(result.discountAmount).toBe(10);
  });

  it('applies a percentage discount', () => {
    const result = calculateFee({ amount: 200, discountType: 'percentage', discountValue: 25 });
    expect(result.discountAmount).toBe(50);
    expect(result.finalAmount).toBe(150);
  });

  it('never returns a negative final amount', () => {
    const result = calculateFee({ amount: 10, discountType: 'flat', discountValue: 999 });
    expect(result.finalAmount).toBe(0);
  });
});
