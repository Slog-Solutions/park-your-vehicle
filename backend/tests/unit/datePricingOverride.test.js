// backend/tests/unit/datePricingOverride.test.js
// Unit tests for date-specific pricing override boundaries and array updates
import { describe, it, expect } from 'vitest';

describe('Date-Specific Pricing Override Logic', () => {
  it('produces full-day UTC boundaries for date-specific pricing overrides', () => {
    const dateStr = '2026-10-25';
    const start = new Date(`${dateStr}T00:00:00.000Z`);
    const end = new Date(`${dateStr}T23:59:59.999Z`);

    expect(start.toISOString()).toBe('2026-10-25T00:00:00.000Z');
    expect(end.toISOString()).toBe('2026-10-25T23:59:59.999Z');
    expect(end.getTime()).toBeGreaterThan(start.getTime());
  });

  it('preserves existing base pricing and other dates when adding/replacing an override', () => {
    const existingOverrides = [
      {
        type: 'date_range',
        startDateTime: new Date('2026-10-20T00:00:00.000Z'),
        endDateTime: new Date('2026-10-20T23:59:59.999Z'),
        pricing: { hourly: { twoWheeler: { rate: 30 } } },
      },
    ];

    const newDate = '2026-10-25';
    const newStart = new Date(`${newDate}T00:00:00.000Z`);
    const newEnd = new Date(`${newDate}T23:59:59.999Z`);

    const updated = [
      ...existingOverrides.filter((o) => o.startDateTime.getTime() !== newStart.getTime()),
      {
        type: 'date_range',
        startDateTime: newStart,
        endDateTime: newEnd,
        pricing: { hourly: { twoWheeler: { rate: 50 }, fourWheeler: { rate: 100 } } },
      },
    ];

    expect(updated).toHaveLength(2);
    expect(updated[0].pricing.hourly.twoWheeler.rate).toBe(30);
    expect(updated[1].pricing.hourly.twoWheeler.rate).toBe(50);
  });

  it('cleanly removes the override matching a target day', () => {
    const targetDate = new Date('2026-10-20T12:00:00.000Z');
    const targetTime = targetDate.getTime();

    const overrides = [
      {
        type: 'date_range',
        startDateTime: new Date('2026-10-20T00:00:00.000Z'),
        endDateTime: new Date('2026-10-20T23:59:59.999Z'),
        pricing: { hourly: { twoWheeler: { rate: 30 } } },
      },
      {
        type: 'date_range',
        startDateTime: new Date('2026-10-25T00:00:00.000Z'),
        endDateTime: new Date('2026-10-25T23:59:59.999Z'),
        pricing: { hourly: { twoWheeler: { rate: 50 } } },
      },
    ];

    const filtered = overrides.filter((o) => {
      if (o.type !== 'date_range') return true;
      const s = o.startDateTime.getTime();
      const e = o.endDateTime.getTime();
      return !(targetTime >= s && targetTime <= e);
    });

    expect(filtered).toHaveLength(1);
    expect(filtered[0].pricing.hourly.twoWheeler.rate).toBe(50);
  });
});

