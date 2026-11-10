// backend/tests/unit/availabilityService.test.js
// Unit tests for resolveReserve() in services/availabilityService.js
import { describe, it, expect, vi, afterEach } from 'vitest';
import SystemConfig from '../../models/SystemConfig.js';
import { __resolveReserveForTests as resolveReserve } from '../../services/availabilityService.js';

// A parking space with no per-space override — exercises the global-config fallback path.
const spaceNoOverride = { walkInReservePercent: null };
const CAPACITY = 20; // > 1, so the capacity<=1 short-circuit doesn't apply

describe('availabilityService — resolveReserve()', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses supplied SystemConfig directly and never queries DB', async () => {
    const findOne = vi.spyOn(SystemConfig, 'findOne').mockImplementation(async () => {
      throw new Error('SystemConfig.findOne should NOT be called when config is already supplied');
    });

    const config = { globalWalkInReservePercent: 20, globalWalkInReserveMinSlots: 2 };
    const reserved = await resolveReserve(spaceNoOverride, CAPACITY, config);

    expect(findOne).not.toHaveBeenCalled();
    expect(reserved).toBe(Math.max(2, Math.round(CAPACITY * 0.2))); // 4
  });

  it('queries SystemConfig exactly once when config is omitted (undefined)', async () => {
    const findOne = vi.spyOn(SystemConfig, 'findOne').mockResolvedValue({
      globalWalkInReservePercent: 10,
      globalWalkInReserveMinSlots: 1,
    });

    const reserved = await resolveReserve(spaceNoOverride, CAPACITY);

    expect(findOne).toHaveBeenCalledTimes(1);
    expect(reserved).toBe(Math.max(1, Math.round(CAPACITY * 0.1))); // 2
  });

  it('reuses resolved null config without re-querying SystemConfig', async () => {
    const findOne = vi.spyOn(SystemConfig, 'findOne').mockImplementation(async () => {
      throw new Error('SystemConfig.findOne should NOT be re-queried when null was already resolved by the caller');
    });

    const reserved = await resolveReserve(spaceNoOverride, CAPACITY, null);

    expect(findOne).not.toHaveBeenCalled();
    expect(reserved).toBe(Math.max(1, Math.round(CAPACITY * 0.1))); // 2
  });

  it('queries SystemConfig at most once total when reusing resolved config across multiple calls', async () => {
    const findOne = vi.spyOn(SystemConfig, 'findOne').mockResolvedValue(null);

    const config = await SystemConfig.findOne();
    const spaces = [spaceNoOverride, spaceNoOverride, spaceNoOverride];
    const vehicleTypesPerSpace = 3;

    for (const space of spaces) {
      await resolveReserve(space, CAPACITY, config);
      for (let i = 0; i < vehicleTypesPerSpace; i++) {
        await resolveReserve(space, CAPACITY, config);
      }
    }

    expect(findOne).toHaveBeenCalledTimes(1);
  });

  it('short-circuits on per-space walkInReservePercent override without touching SystemConfig', async () => {
    const findOne = vi.spyOn(SystemConfig, 'findOne').mockImplementation(async () => {
      throw new Error('SystemConfig.findOne should never be called when the space has its own override');
    });

    const spaceWithOverride = { walkInReservePercent: 25 };
    const reserved = await resolveReserve(spaceWithOverride, CAPACITY, undefined);

    expect(findOne).not.toHaveBeenCalled();
    expect(reserved).toBe(Math.round(CAPACITY * 0.25)); // 5
  });

  it('short-circuits to 0 when capacity <= 1 without touching SystemConfig', async () => {
    const findOne = vi.spyOn(SystemConfig, 'findOne').mockImplementation(async () => {
      throw new Error('SystemConfig.findOne should never be called when capacity <= 1');
    });

    expect(await resolveReserve(spaceNoOverride, 1, undefined)).toBe(0);
    expect(await resolveReserve(spaceNoOverride, 0, null)).toBe(0);
    expect(findOne).not.toHaveBeenCalled();
  });

  it('returns 0 with no minimum floor when globalWalkInReservePercent is 0', async () => {
    vi.spyOn(SystemConfig, 'findOne').mockResolvedValue({
      globalWalkInReservePercent: 0,
      globalWalkInReserveMinSlots: 1,
    });

    const reserved = await resolveReserve(spaceNoOverride, CAPACITY, undefined);
    expect(reserved).toBe(0);
  });
});

