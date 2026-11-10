// backend/tests/unit/layout.service.test.js
// Unit tests for layout slot building, cross-type overlap detection, and capacity comparison
import { describe, it, expect } from 'vitest';
import { buildSlotsFromLevels, compareCapacity } from '../../services/layout.service.js';
import { slotLabel, groupCount } from '../../utils/slotLabels.js';
import { findCrossTypeOverlaps } from '../../utils/layoutGeometry.js';

const strip = (id, g, type = 'slotStrip') => ({ id, type, x: 0, y: 0, w: 100, h: 400, slotGroup: g });
const lvl = (id, name, elements, order = 0) => ({ id, name, order, elements });

describe('Layout Service & Geometry', () => {
  it('formats slot labels with prefix, padding, separator, and custom label', () => {
    expect(slotLabel({ prefix: 'A', start: 1, pad: 2 }, 0)).toBe('A-01');
    expect(slotLabel({ prefix: 'B', start: 10, pad: 3, separator: '' }, 2)).toBe('B012');
    expect(slotLabel({ prefix: '', start: 1, pad: 0 }, 4)).toBe('5');
    expect(slotLabel({ customLabel: 'VIP-1' }, 0)).toBe('VIP-1');
  });

  it('calculates group counts per element type', () => {
    expect(groupCount({ type: 'slotStrip', slotGroup: { count: 7 } })).toBe(7);
    expect(groupCount({ type: 'slotGrid', slotGroup: { rows: 3, cols: 4 } })).toBe(12);
    expect(groupCount({ type: 'slot', slotGroup: { count: 99 } })).toBe(1);
  });

  it('builds slots with stable keys, level-scoped codes, and skips disabled cells', () => {
    const { slots, problems } = buildSlotsFromLevels([
      lvl('l1', 'L1', [
        strip('a', { prefix: 'A', start: 1, pad: 2, count: 4, vehicleType: 'fourWheeler', disabled: [2] }),
        { id: 'wall', type: 'rect', x: 0, y: 0, w: 10, h: 10 },
      ]),
      lvl('l2', 'L2', [strip('a2', { prefix: 'A', start: 1, pad: 2, count: 2, vehicleType: 'twoWheeler' })], 1),
    ]);

    expect(problems).toEqual([]);
    expect(slots.map((s) => s.code)).toEqual(['L1-A-01', 'L1-A-02', 'L1-A-04', 'L2-A-01', 'L2-A-02']);
    expect(slots[2].key).toBe('a:3');
    expect(slots[3].vehicleType).toBe('twoWheeler');
  });

  it('reports duplicate codes, missing vehicle type, and duplicate level names', () => {
    const { problems } = buildSlotsFromLevels([
      lvl('l1', 'L1', [
        strip('a', { prefix: 'A', start: 1, count: 2, vehicleType: 'fourWheeler' }),
        strip('b', { prefix: 'A', start: 2, count: 2, vehicleType: 'fourWheeler' }),
        strip('c', { prefix: 'C', start: 1, count: 2 }),
      ]),
      lvl('l2', 'l1', [], 1),
    ]);

    expect(problems.some((p) => p.includes('L1-A-02'))).toBe(true);
    expect(problems.some((p) => p.includes('vehicle type'))).toBe(true);
    expect(problems.some((p) => p.includes('Two levels'))).toBe(true);
  });

  it('flags cross-type overlap when different vehicle types share space', () => {
    const a = strip('a', { prefix: 'A', start: 1, count: 10, vehicleType: 'twoWheeler' });
    const b = { ...strip('b', { prefix: 'B', start: 1, count: 10, vehicleType: 'fourWheeler' }), x: 20, y: 20 };
    const c = { ...strip('c', { prefix: 'C', start: 1, count: 10, vehicleType: 'fourWheeler' }), x: 500, y: 500 };
    const d = strip('d', { prefix: 'D', start: 1, count: 10, vehicleType: 'twoWheeler' });

    expect(findCrossTypeOverlaps([a, b, c]).map((x) => [x.aType, x.bType])).toEqual([
      ['twoWheeler', 'fourWheeler'],
    ]);
    expect(findCrossTypeOverlaps([a, c])).toHaveLength(0);
    expect(findCrossTypeOverlaps([a, d])).toHaveLength(0);
    expect(findCrossTypeOverlaps([a])).toHaveLength(0);
  });

  it('allows overlapping coordinates on separate levels', () => {
    const twoW = strip('a', { prefix: 'A', start: 1, count: 5, vehicleType: 'twoWheeler' });
    const fourW = strip('b', { prefix: 'A', start: 1, count: 5, vehicleType: 'fourWheeler' });
    const { problems } = buildSlotsFromLevels([
      lvl('l1', 'L1', [twoW]),
      lvl('l2', 'L2', [fourW], 1),
    ]);

    expect(problems).toEqual([]);
  });

  it('blocks publish with a clear message when two vehicle types overlap on the same level', () => {
    const twoW = strip('a', { prefix: 'A', start: 1, count: 5, vehicleType: 'twoWheeler' });
    const fourW = { ...strip('b', { prefix: 'B', start: 1, count: 5, vehicleType: 'fourWheeler' }), x: 10, y: 10 };
    const { problems } = buildSlotsFromLevels([lvl('l1', 'L1', [twoW, fourW])]);

    expect(
      problems.some((p) => p.includes('Lane A (2-Wheeler)') && p.includes('Lane B (4-Wheeler)') && p.includes('L1'))
    ).toBe(true);
  });

  it('compares capacity per vehicle type and total-only for legacy spaces', () => {
    const perType = compareCapacity(
      { vehicleSpots: { twoWheeler: 10, fourWheeler: 20, heavyWheeler: 0 }, totalSpots: 30 },
      { twoWheeler: 10, fourWheeler: 57, heavyWheeler: 2 }
    );
    expect(perType.mismatches).toEqual([
      { vehicleType: 'fourWheeler', registered: 20, designed: 57 },
      { vehicleType: 'heavyWheeler', registered: 0, designed: 2 },
    ]);

    const ok = compareCapacity(
      { vehicleSpots: { twoWheeler: 10, fourWheeler: 20, heavyWheeler: 0 } },
      { twoWheeler: 10, fourWheeler: 20, heavyWheeler: 0 }
    );
    expect(ok.mismatches).toHaveLength(0);

    const legacy = compareCapacity(
      { vehicleSpots: {}, totalSpots: 15 },
      { twoWheeler: 5, fourWheeler: 12, heavyWheeler: 0 }
    );
    expect(legacy.mismatches).toEqual([{ vehicleType: 'all', registered: 15, designed: 17 }]);
  });
});

