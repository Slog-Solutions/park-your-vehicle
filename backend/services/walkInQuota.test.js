import test from 'node:test';
import assert from 'node:assert/strict';

test('walk-in quota and online separation math', () => {
  const capacity = 15;
  const reservePercent = 10;
  const reserved = Math.max(1, Math.ceil(capacity * (reservePercent / 100))); // 2
  assert.equal(reserved, 2);

  const onlineCapacity = Math.max(0, capacity - reserved); // 13
  assert.equal(onlineCapacity, 13);

  // Scenario 1: Empty parking lot
  let occupiedWalkIn = 0;
  let occupiedOnline = 0;
  let totalOccupied = occupiedWalkIn + occupiedOnline; // 0

  let onlineAvailable = Math.max(0, Math.min(onlineCapacity - occupiedOnline, capacity - totalOccupied));
  let walkInQuotaAvailable = Math.max(0, reserved - occupiedWalkIn);
  let physicalFree = Math.max(0, capacity - totalOccupied);

  assert.equal(onlineAvailable, 13);
  assert.equal(walkInQuotaAvailable, 2);
  assert.equal(physicalFree, 15);

  // Scenario 2: 1 online booking check-in
  occupiedOnline = 1;
  totalOccupied = occupiedWalkIn + occupiedOnline; // 1

  onlineAvailable = Math.max(0, Math.min(onlineCapacity - occupiedOnline, capacity - totalOccupied));
  walkInQuotaAvailable = Math.max(0, reserved - occupiedWalkIn);
  physicalFree = Math.max(0, capacity - totalOccupied);

  assert.equal(onlineAvailable, 12);
  assert.equal(walkInQuotaAvailable, 2);
  assert.equal(physicalFree, 14);

  // Scenario 3: 1 walk-in entry
  occupiedWalkIn = 1;
  totalOccupied = occupiedWalkIn + occupiedOnline; // 2

  onlineAvailable = Math.max(0, Math.min(onlineCapacity - occupiedOnline, capacity - totalOccupied));
  walkInQuotaAvailable = Math.max(0, reserved - occupiedWalkIn);
  physicalFree = Math.max(0, capacity - totalOccupied);

  assert.equal(onlineAvailable, 12);
  assert.equal(walkInQuotaAvailable, 1);
  assert.equal(physicalFree, 13);

  // Scenario 4: All online slots filled (13 online, 0 walkin)
  occupiedOnline = 13;
  occupiedWalkIn = 0;
  totalOccupied = 13;

  onlineAvailable = Math.max(0, Math.min(onlineCapacity - occupiedOnline, capacity - totalOccupied));
  walkInQuotaAvailable = Math.max(0, reserved - occupiedWalkIn);
  physicalFree = Math.max(0, capacity - totalOccupied);

  assert.equal(onlineAvailable, 0);
  assert.equal(walkInQuotaAvailable, 2);
  assert.equal(physicalFree, 2);
});
