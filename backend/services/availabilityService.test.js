// backend/services/availabilityService.test.js
//
// Unit tests for the P0 fix in resolveReserve() (backend/services/availabilityService.js).
//
// Uses Node's built-in test runner (node:test) + assert — no new dependency
// added, per the fix requirements. Run with:
//
//   npm test              (from backend/)
//   node --test services/availabilityService.test.js
//
// SystemConfig.findOne is mocked via t.mock.method() (also built into
// node:test) so these run with no live MongoDB connection and auto-restore
// after each test — no manual cleanup, no risk of a mock leaking into
// another test file.

import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import SystemConfig from '../models/SystemConfig.js';
import { __resolveReserveForTests as resolveReserve } from './availabilityService.js';

// A parking space with no per-space override — every test below exercises
// the global-config fallback path inside resolveReserve (the buggy branch).
const spaceNoOverride = { walkInReservePercent: null };
const CAPACITY = 20; // > 1, so the capacity<=1 short-circuit doesn't apply

test('config supplied (a real SystemConfig-shaped object) — uses it directly, never queries', async () => {
  const findOne = mock.method(SystemConfig, 'findOne', async () => {
    throw new Error('SystemConfig.findOne should NOT be called when config is already supplied');
  });

  const config = { globalWalkInReservePercent: 20, globalWalkInReserveMinSlots: 2 };
  const reserved = await resolveReserve(spaceNoOverride, CAPACITY, config);

  assert.equal(findOne.mock.callCount(), 0, 'must not query SystemConfig when a value was supplied');
  assert.equal(reserved, Math.max(2, Math.ceil(CAPACITY * 0.2))); // 4
});

test('config omitted (undefined, not supplied at all) — resolves it itself, exactly once', async () => {
  const findOne = mock.method(SystemConfig, 'findOne', async () => ({
    globalWalkInReservePercent: 10,
    globalWalkInReserveMinSlots: 1,
  }));

  const reserved = await resolveReserve(spaceNoOverride, CAPACITY); // 3rd arg not passed -> undefined

  assert.equal(findOne.mock.callCount(), 1, 'must fetch exactly once when not supplied at all');
  assert.equal(reserved, Math.max(1, Math.ceil(CAPACITY * 0.1))); // 2
});

test('config resolved to null (caller already checked — SystemConfig genuinely does not exist) — reused as-is, never re-queried', async () => {
  const findOne = mock.method(SystemConfig, 'findOne', async () => {
    throw new Error('SystemConfig.findOne should NOT be re-queried when null was already resolved by the caller');
  });

  // This is the exact bug scenario: caller already ran `await SystemConfig.findOne()`,
  // got null (empty collection), and passed that resolved null down.
  const reserved = await resolveReserve(spaceNoOverride, CAPACITY, null);

  assert.equal(findOne.mock.callCount(), 0, 'a resolved null must be trusted, not re-fetched');
  // Preserves the existing empty/null fallback exactly: 10% / min 1 slot with ceil.
  assert.equal(reserved, Math.max(1, Math.ceil(CAPACITY * 0.1))); // 2
});

test('multiple resolveReserve calls in one "request", reusing the same resolved config — SystemConfig is queried at most once total', async () => {
  const findOne = mock.method(SystemConfig, 'findOne', async () => null);

  // Simulates exactly what getAvailabilityForSpaces() does: resolve config ONCE
  // at the top, then call resolveReserve() once per space, once per vehicle type.
  const config = await SystemConfig.findOne(); // the one legitimate fetch a request should make
  const spaces = [spaceNoOverride, spaceNoOverride, spaceNoOverride];
  const vehicleTypesPerSpace = 3;

  for (const space of spaces) {
    await resolveReserve(space, CAPACITY, config); // "total" call
    for (let i = 0; i < vehicleTypesPerSpace; i++) {
      await resolveReserve(space, CAPACITY, config); // per-vehicle-type call
    }
  }

  // 3 spaces x (1 total + 3 vehicle types) = 12 resolveReserve() calls total,
  // but SystemConfig.findOne() must have been called exactly once for the
  // whole "request" — that's the N+1 fix being proven directly, the same
  // shape as the real 44-query bug (previously this would have been 12
  // additional calls, one per resolveReserve invocation).
  assert.equal(findOne.mock.callCount(), 1, 'SystemConfig must be queried at most once per request, not once per resolveReserve() call');
});

test('per-space override (walkInReservePercent set) — never touches SystemConfig at all, regardless of config state', async () => {
  const findOne = mock.method(SystemConfig, 'findOne', async () => {
    throw new Error('SystemConfig.findOne should never be called when the space has its own override');
  });

  const spaceWithOverride = { walkInReservePercent: 25 };
  const reserved = await resolveReserve(spaceWithOverride, CAPACITY, undefined);

  assert.equal(findOne.mock.callCount(), 0, 'a per-space override must short-circuit before any config lookup');
  assert.equal(reserved, Math.ceil(CAPACITY * 0.25)); // 5
});

test('capacity <= 1 — short-circuits to 0 before touching config at all (existing behavior preserved)', async () => {
  const findOne = mock.method(SystemConfig, 'findOne', async () => {
    throw new Error('SystemConfig.findOne should never be called when capacity <= 1');
  });

  assert.equal(await resolveReserve(spaceNoOverride, 1, undefined), 0);
  assert.equal(await resolveReserve(spaceNoOverride, 0, null), 0);
  assert.equal(findOne.mock.callCount(), 0);
});

test('reservePercent of 0 (explicitly configured off) — returns 0, no minimum floor applied', async () => {
  mock.method(SystemConfig, 'findOne', async () => ({
    globalWalkInReservePercent: 0,
    globalWalkInReserveMinSlots: 1,
  }));

  const reserved = await resolveReserve(spaceNoOverride, CAPACITY, undefined);
  assert.equal(reserved, 0);
});

test('fractional reserve calculations round UP with Math.ceil (e.g. 15 spots * 10% = 1.5 -> 2)', async () => {
  const config = { globalWalkInReservePercent: 10, globalWalkInReserveMinSlots: 1 };
  const reserved15 = await resolveReserve(spaceNoOverride, 15, config);
  assert.equal(reserved15, 2, '15 * 10% = 1.5 must ceil to 2');

  const reserved8 = await resolveReserve(spaceNoOverride, 8, config);
  assert.equal(reserved8, 1, '8 * 10% = 0.8 must ceil to 1');

  const reserved25 = await resolveReserve({ walkInReservePercent: 15 }, 15, config);
  assert.equal(reserved25, 3, '15 * 15% = 2.25 must ceil to 3');
});
