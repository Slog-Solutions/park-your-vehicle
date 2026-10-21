import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveReserve } from './availabilityService.js';

test('reserve quota uses Math.ceil: 15 capacity with 10% reserve equals 2 spots', async () => {
  const parking = { totalSpots: 15, walkInReservePercent: 10 };
  const res = await resolveReserve(parking, 15, null);
  assert.equal(res, 2, '15 * 0.10 = 1.5 -> Math.ceil is 2');
});

test('reserve quota: 10 capacity with 10% reserve equals 1 spot', async () => {
  const parking = { totalSpots: 10, walkInReservePercent: 10 };
  const res = await resolveReserve(parking, 10, null);
  assert.equal(res, 1, '10 * 0.10 = 1.0 -> 1');
});

test('reserve quota: 25 capacity with 15% reserve equals 4 spots', async () => {
  const parking = { totalSpots: 25, walkInReservePercent: 15 };
  const res = await resolveReserve(parking, 25, null);
  assert.equal(res, 4, '25 * 0.15 = 3.75 -> Math.ceil is 4');
});

test('reserve quota: per-space override overrides SystemConfig default', async () => {
  const config = { walkInReservePercent: 10 };
  const parking = { totalSpots: 20, walkInReservePercent: 20 };
  const res = await resolveReserve(parking, 20, config);
  assert.equal(res, 4, '20 * 0.20 = 4');
});

test('reserve quota: capacity <= 1 short-circuits to 0', async () => {
  const parking = { totalSpots: 1, walkInReservePercent: 50 };
  const res = await resolveReserve(parking, 1, null);
  assert.equal(res, 0);
});
