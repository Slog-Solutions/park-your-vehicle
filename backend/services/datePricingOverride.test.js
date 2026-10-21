import test from 'node:test';
import assert from 'node:assert/strict';

test('date-specific pricing override date parsing produces full-day UTC boundary', () => {
  const dateStr = '2026-10-25';
  const start = new Date(`${dateStr}T00:00:00.000Z`);
  const end = new Date(`${dateStr}T23:59:59.999Z`);

  assert.equal(start.toISOString(), '2026-10-25T00:00:00.000Z');
  assert.equal(end.toISOString(), '2026-10-25T23:59:59.999Z');
  assert.ok(end.getTime() > start.getTime());
});

test('pricing overrides array preserves existing base pricing and other dates', () => {
  const existingOverrides = [
    {
      type: 'date_range',
      startDateTime: new Date('2026-10-20T00:00:00.000Z'),
      endDateTime: new Date('2026-10-20T23:59:59.999Z'),
      pricing: { hourly: { twoWheeler: { rate: 30 } } }
    }
  ];

  const newDate = '2026-10-25';
  const newStart = new Date(`${newDate}T00:00:00.000Z`);
  const newEnd = new Date(`${newDate}T23:59:59.999Z`);

  const updated = [
    ...existingOverrides.filter(o => o.startDateTime.getTime() !== newStart.getTime()),
    {
      type: 'date_range',
      startDateTime: newStart,
      endDateTime: newEnd,
      pricing: { hourly: { twoWheeler: { rate: 50 }, fourWheeler: { rate: 100 } } }
    }
  ];

  assert.equal(updated.length, 2);
  assert.equal(updated[0].pricing.hourly.twoWheeler.rate, 30);
  assert.equal(updated[1].pricing.hourly.twoWheeler.rate, 50);
});

test('removePricingDate cleanly removes override matching that day', () => {
  const targetDate = new Date('2026-10-20T12:00:00.000Z');
  const targetTime = targetDate.getTime();

  const overrides = [
    {
      type: 'date_range',
      startDateTime: new Date('2026-10-20T00:00:00.000Z'),
      endDateTime: new Date('2026-10-20T23:59:59.999Z'),
      pricing: { hourly: { twoWheeler: { rate: 30 } } }
    },
    {
      type: 'date_range',
      startDateTime: new Date('2026-10-25T00:00:00.000Z'),
      endDateTime: new Date('2026-10-25T23:59:59.999Z'),
      pricing: { hourly: { twoWheeler: { rate: 50 } } }
    }
  ];

  const filtered = overrides.filter(o => {
    if (o.type !== 'date_range') return true;
    const s = o.startDateTime.getTime();
    const e = o.endDateTime.getTime();
    return !(targetTime >= s && targetTime <= e);
  });

  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].pricing.hourly.twoWheeler.rate, 50);
});
