// backend/tests/unit/reservePercent.test.js
// Unit tests for Math.ceil reserve quota rounding in services/availabilityService.js
import { describe, it, expect } from 'vitest';
import { resolveReserve } from '../../services/availabilityService.js';

describe('availabilityService — resolveReserve() quota math', () => {
  it('uses Math.ceil: 15 capacity with 10% reserve equals 2 spots', async () => {
    const parking = { totalSpots: 15, walkInReservePercent: 10 };
    const res = await resolveReserve(parking, 15, null);
    expect(res).toBe(2);
  });

  it('calculates exact integer percentage: 10 capacity with 10% reserve equals 1 spot', async () => {
    const parking = { totalSpots: 10, walkInReservePercent: 10 };
    const res = await resolveReserve(parking, 10, null);
    expect(res).toBe(1);
  });

  it('rounds up fractional spots: 25 capacity with 15% reserve equals 4 spots', async () => {
    const parking = { totalSpots: 25, walkInReservePercent: 15 };
    const res = await resolveReserve(parking, 25, null);
    expect(res).toBe(4);
  });

  it('prefers per-space override over SystemConfig default', async () => {
    const config = { walkInReservePercent: 10 };
    const parking = { totalSpots: 20, walkInReservePercent: 20 };
    const res = await resolveReserve(parking, 20, config);
    expect(res).toBe(4);
  });

  it('short-circuits to 0 when capacity <= 1', async () => {
    const parking = { totalSpots: 1, walkInReservePercent: 50 };
    const res = await resolveReserve(parking, 1, null);
    expect(res).toBe(0);
  });
});

