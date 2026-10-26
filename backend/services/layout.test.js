import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSlotsFromLevels } from './layout.service.js';
import { slotLabel, groupCount } from '../utils/slotLabels.js';
import { findCrossTypeOverlaps } from '../utils/layoutGeometry.js';

const strip = (id, g, type = 'slotStrip') => ({ id, type, x: 0, y: 0, w: 100, h: 400, slotGroup: g });
const lvl = (id, name, elements, order = 0) => ({ id, name, order, elements });

test('slot labels: prefix, padding, separator, custom', () => {
  assert.equal(slotLabel({ prefix: 'A', start: 1, pad: 2 }, 0), 'A-01');
  assert.equal(slotLabel({ prefix: 'B', start: 10, pad: 3, separator: '' }, 2), 'B012');
  assert.equal(slotLabel({ prefix: '', start: 1, pad: 0 }, 4), '5');
  assert.equal(slotLabel({ customLabel: 'VIP-1' }, 0), 'VIP-1');
});

test('group counts per element type', () => {
  assert.equal(groupCount({ type: 'slotStrip', slotGroup: { count: 7 } }), 7);
  assert.equal(groupCount({ type: 'slotGrid', slotGroup: { rows: 3, cols: 4 } }), 12);
  assert.equal(groupCount({ type: 'slot', slotGroup: { count: 99 } }), 1);
});

test('builds slots with stable keys, level-scoped codes, disabled cells skipped', () => {
  const { slots, problems } = buildSlotsFromLevels([
    lvl('l1', 'L1', [
      strip('a', { prefix: 'A', start: 1, pad: 2, count: 4, vehicleType: 'fourWheeler', disabled: [2] }),
      { id: 'wall', type: 'rect', x: 0, y: 0, w: 10, h: 10 },
    ]),
    lvl('l2', 'L2', [strip('a2', { prefix: 'A', start: 1, pad: 2, count: 2, vehicleType: 'twoWheeler' })], 1),
  ]);
  assert.deepEqual(problems, []);
  assert.deepEqual(slots.map((s) => s.code), ['L1-A-01', 'L1-A-02', 'L1-A-04', 'L2-A-01', 'L2-A-02']);
  assert.equal(slots[2].key, 'a:3');
  assert.equal(slots[3].vehicleType, 'twoWheeler');
});

test('duplicate codes, missing vehicle type and duplicate level names are reported', () => {
  const { problems } = buildSlotsFromLevels([
    lvl('l1', 'L1', [
      strip('a', { prefix: 'A', start: 1, count: 2, vehicleType: 'fourWheeler' }),
      strip('b', { prefix: 'A', start: 2, count: 2, vehicleType: 'fourWheeler' }),
      strip('c', { prefix: 'C', start: 1, count: 2 }),
    ]),
    lvl('l2', 'l1', [], 1),
  ]);
  assert.ok(problems.some((p) => p.includes('L1-A-02')));
  assert.ok(problems.some((p) => p.includes('vehicle type')));
  assert.ok(problems.some((p) => p.includes('Two levels')));
});

test('cross-type overlap: same spot, different vehicle types is flagged', () => {
  const a = strip('a', { prefix: 'A', start: 1, count: 10, vehicleType: 'twoWheeler' }); // x:0-100, y:0-400
  const b = { ...strip('b', { prefix: 'B', start: 1, count: 10, vehicleType: 'fourWheeler' }), x: 20, y: 20 }; // overlaps a
  const c = { ...strip('c', { prefix: 'C', start: 1, count: 10, vehicleType: 'fourWheeler' }), x: 500, y: 500 }; // far away
  const d = strip('d', { prefix: 'D', start: 1, count: 10, vehicleType: 'twoWheeler' }); // same spot as a, SAME type — not a conflict

  assert.deepEqual(findCrossTypeOverlaps([a, b, c]).map((x) => [x.aType, x.bType]), [['twoWheeler', 'fourWheeler']]);
  assert.equal(findCrossTypeOverlaps([a, c]).length, 0); // far apart
  assert.equal(findCrossTypeOverlaps([a, d]).length, 0); // same type, overlap is between buyers' own duplicate mistake, not a type clash
  assert.equal(findCrossTypeOverlaps([a]).length, 0);
});

test('overlap on one level does not block a different level occupying the same coordinates', () => {
  const twoW = strip('a', { prefix: 'A', start: 1, count: 5, vehicleType: 'twoWheeler' });
  const fourW = strip('b', { prefix: 'A', start: 1, count: 5, vehicleType: 'fourWheeler' }); // same x/y, different level below
  const { problems } = buildSlotsFromLevels([
    lvl('l1', 'L1', [twoW]),
    lvl('l2', 'L2', [fourW], 1),
  ]);
  assert.deepEqual(problems, []);
});

test('publish is blocked with a clear message when two vehicle types overlap on the same level', () => {
  const twoW = strip('a', { prefix: 'A', start: 1, count: 5, vehicleType: 'twoWheeler' });
  const fourW = { ...strip('b', { prefix: 'B', start: 1, count: 5, vehicleType: 'fourWheeler' }), x: 10, y: 10 };
  const { problems } = buildSlotsFromLevels([lvl('l1', 'L1', [twoW, fourW])]);
  assert.ok(problems.some((p) => p.includes('Lane A (2-Wheeler)') && p.includes('Lane B (4-Wheeler)') && p.includes('L1')));
});

test('capacity comparison: per vehicle type, and total-only for older spaces', async () => {
  const { compareCapacity } = await import('./layout.service.js');
  const perType = compareCapacity(
    { vehicleSpots: { twoWheeler: 10, fourWheeler: 20, heavyWheeler: 0 }, totalSpots: 30 },
    { twoWheeler: 10, fourWheeler: 57, heavyWheeler: 2 }
  );
  assert.deepEqual(perType.mismatches, [
    { vehicleType: 'fourWheeler', registered: 20, designed: 57 },
    { vehicleType: 'heavyWheeler', registered: 0, designed: 2 },
  ]);
  const ok = compareCapacity(
    { vehicleSpots: { twoWheeler: 10, fourWheeler: 20, heavyWheeler: 0 } },
    { twoWheeler: 10, fourWheeler: 20, heavyWheeler: 0 }
  );
  assert.equal(ok.mismatches.length, 0);
  const legacy = compareCapacity({ vehicleSpots: {}, totalSpots: 15 }, { twoWheeler: 5, fourWheeler: 12, heavyWheeler: 0 });
  assert.deepEqual(legacy.mismatches, [{ vehicleType: 'all', registered: 15, designed: 17 }]);
});
