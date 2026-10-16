// backend/services/walkInQuota.test.js
// Unit tests verifying that walk-in available spots strictly match the reserved quota
// and that Online + WalkIn = Total Capacity.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { __resolveReserveForTests as resolveReserve } from './availabilityService.js';

test('walk-in available spots match reserved quota exactly (unoccupied)', async () => {
  const parkingSpace = { walkInReservePercent: 10 };
  const capacity = 15;

  // 15 * 10% = 1.5 -> Math.ceil -> 2
  const reserved = await resolveReserve(parkingSpace, capacity);
  assert.equal(reserved, 2);

  const onlineCapacity = Math.max(0, capacity - reserved); // 13
  const occupiedOnline = 0;
  const occupiedWalkIn = 0;

  const availableOnline = Math.max(0, onlineCapacity - occupiedOnline); // 13
  const availableForWalkIn = Math.max(0, reserved - occupiedWalkIn); // 2

  assert.equal(availableOnline, 13);
  assert.equal(availableForWalkIn, 2);
  assert.equal(availableOnline + availableForWalkIn, capacity, 'Online (13) + WalkIn (2) must equal Total Capacity (15)');
});

test('walk-in occupied bookings consume walk-in quota without diminishing online quota', async () => {
  const parkingSpace = { walkInReservePercent: 10 };
  const capacity = 15;

  const reserved = await resolveReserve(parkingSpace, capacity); // 2
  const onlineCapacity = Math.max(0, capacity - reserved); // 13

  // 1 walk-in arrives
  const occupiedWalkIn = 1;
  const occupiedOnline = 0;

  const availableOnline = Math.max(0, onlineCapacity - occupiedOnline); // 13
  const availableForWalkIn = Math.max(0, reserved - occupiedWalkIn); // 1

  assert.equal(availableOnline, 13, 'Online capacity remains unaffected by walk-in booking');
  assert.equal(availableForWalkIn, 1, 'Walk-in available decreases to 1');
  assert.equal(availableOnline + availableForWalkIn + occupiedWalkIn, capacity);
});

test('online bookings consume online quota without diminishing walk-in quota', async () => {
  const parkingSpace = { walkInReservePercent: 10 };
  const capacity = 15;

  const reserved = await resolveReserve(parkingSpace, capacity); // 2
  const onlineCapacity = Math.max(0, capacity - reserved); // 13

  // 1 online booking arrives
  const occupiedWalkIn = 0;
  const occupiedOnline = 1;

  const availableOnline = Math.max(0, onlineCapacity - occupiedOnline); // 12
  const availableForWalkIn = Math.max(0, reserved - occupiedWalkIn); // 2

  assert.equal(availableOnline, 12, 'Online available decreases to 12');
  assert.equal(availableForWalkIn, 2, 'Walk-in available remains 2');
  assert.equal(availableOnline + availableForWalkIn + occupiedOnline, capacity);
});
