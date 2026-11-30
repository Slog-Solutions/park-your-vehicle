// backend/tests/unit/walkInQuota.test.js
// Unit tests for walk-in quota vs online capacity separation calculations
import { describe, it, expect } from 'vitest';

describe('Walk-in Quota and Online Separation Math', () => {
  it('computes onlineAvailable, walkInQuotaAvailable, and physicalFree accurately across occupancy states', () => {
    const capacity = 15;
    const reservePercent = 10;
    const reserved = Math.max(1, Math.ceil(capacity * (reservePercent / 100))); // 2
    expect(reserved).toBe(2);

    const onlineCapacity = Math.max(0, capacity - reserved); // 13
    expect(onlineCapacity).toBe(13);

    const compute = (occupiedWalkIn, occupiedOnline) => {
      const totalOccupied = occupiedWalkIn + occupiedOnline;
      return {
        onlineAvailable: Math.max(0, Math.min(onlineCapacity - occupiedOnline, capacity - totalOccupied)),
        walkInQuotaAvailable: Math.max(0, reserved - occupiedWalkIn),
        physicalFree: Math.max(0, capacity - totalOccupied),
      };
    };

    // Scenario 1: Empty parking lot
    expect(compute(0, 0)).toEqual({
      onlineAvailable: 13,
      walkInQuotaAvailable: 2,
      physicalFree: 15,
    });

    // Scenario 2: 1 online booking check-in
    expect(compute(0, 1)).toEqual({
      onlineAvailable: 12,
      walkInQuotaAvailable: 2,
      physicalFree: 14,
    });

    // Scenario 3: 1 walk-in entry
    expect(compute(1, 1)).toEqual({
      onlineAvailable: 12,
      walkInQuotaAvailable: 1,
      physicalFree: 13,
    });

    // Scenario 4: All online slots filled (13 online, 0 walk-in)
    expect(compute(0, 13)).toEqual({
      onlineAvailable: 0,
      walkInQuotaAvailable: 2,
      physicalFree: 2,
    });
  });
});

