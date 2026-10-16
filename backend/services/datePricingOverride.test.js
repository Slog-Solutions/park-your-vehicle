// backend/services/datePricingOverride.test.js
// Unit tests for updating pricing for a selected date / date range.

import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import ParkingSpace from '../models/ParkingSpace.js';
import { updateParkingSpace } from './parking.service.js';
import { getApplicablePricing } from './parkingSearch.service.js';

const mockUser = { _id: '66f111111111111111111111', role: 'seller' };

test('updateParkingSpace sets a date_range pricing override for a selected date without corrupting base pricing', async () => {
  const basePricing = {
    hourly: {
      twoWheeler: { slabs: [{ fromHour: 0, toHour: 24, rate: 20 }] },
      fourWheeler: { slabs: [{ fromHour: 0, toHour: 24, rate: 50 }] },
      heavyWheeler: { slabs: [{ fromHour: 0, toHour: 24, rate: 100 }] },
    },
    day: { twoWheeler: 150, fourWheeler: 400, heavyWheeler: 800 },
  };

  const specialPricing = {
    hourly: {
      twoWheeler: { slabs: [{ fromHour: 0, toHour: 24, rate: 40 }] },
      fourWheeler: { slabs: [{ fromHour: 0, toHour: 24, rate: 100 }] },
      heavyWheeler: { slabs: [{ fromHour: 0, toHour: 24, rate: 200 }] },
    },
    day: { twoWheeler: 300, fourWheeler: 800, heavyWheeler: 1500 },
  };

  const existingSpace = {
    _id: '66f222222222222222222222',
    owner: mockUser._id,
    title: 'Test Space',
    pricing: basePricing,
    pricingOverrides: [],
    photos: [],
    toObject() { return { ...this }; }
  };

  mock.method(ParkingSpace, 'findById', async () => existingSpace);

  let capturedUpdate = null;
  mock.method(ParkingSpace, 'findByIdAndUpdate', async (id, update) => {
    capturedUpdate = update.$set;
    return {
      ...existingSpace,
      ...capturedUpdate,
      toObject() { return { ...this }; }
    };
  });

  const result = await updateParkingSpace({
    id: existingSpace._id,
    user: mockUser,
    body: {
      date: '2026-10-25',
      pricing: specialPricing,
    },
    protocol: 'http',
    host: 'localhost:5000'
  });

  // 1. Verify pricingOverrides was populated with the date_range
  assert.ok(capturedUpdate.pricingOverrides, 'pricingOverrides must be set in update');
  assert.equal(capturedUpdate.pricingOverrides.length, 1);
  const override = capturedUpdate.pricingOverrides[0];
  assert.equal(override.type, 'date_range');
  assert.equal(new Date(override.startDateTime).toISOString(), '2026-10-25T00:00:00.000Z');
  assert.equal(new Date(override.endDateTime).toISOString(), '2026-10-25T23:59:59.999Z');
  assert.deepEqual(override.pricing, specialPricing);

  // 2. Verify body.pricing did NOT overwrite default base pricing
  assert.equal(capturedUpdate.pricing, undefined, 'Base pricing must NOT be overwritten when updating a specific date');

  // 3. Test that search resolver picks special pricing on 2026-10-25, and base pricing on 2026-10-26
  const updatedSpaceObj = {
    ...existingSpace,
    pricingOverrides: capturedUpdate.pricingOverrides
  };

  const pricingOnSpecialDay = getApplicablePricing(updatedSpaceObj, '2026-10-25T12:00:00.000Z');
  assert.equal(pricingOnSpecialDay.hourly.fourWheeler.slabs[0].rate, 100, 'Must apply special rate on selected date');

  const pricingOnRegularDay = getApplicablePricing(updatedSpaceObj, '2026-10-26T12:00:00.000Z');
  assert.equal(pricingOnRegularDay.hourly.fourWheeler.slabs[0].rate, 50, 'Must apply base rate on other dates');
});

test('updateParkingSpace replaces existing override when updating the same date', async () => {
  const existingSpace = {
    _id: '66f222222222222222222222',
    owner: mockUser._id,
    title: 'Test Space',
    pricing: {},
    pricingOverrides: [
      {
        type: 'date_range',
        startDateTime: new Date('2026-10-25T00:00:00.000Z'),
        endDateTime: new Date('2026-10-25T23:59:59.999Z'),
        pricing: { hourlyRate: 50 }
      }
    ],
    photos: [],
    toObject() { return { ...this }; }
  };

  mock.method(ParkingSpace, 'findById', async () => existingSpace);

  let capturedUpdate = null;
  mock.method(ParkingSpace, 'findByIdAndUpdate', async (id, update) => {
    capturedUpdate = update.$set;
    return {
      ...existingSpace,
      ...capturedUpdate,
      toObject() { return { ...this }; }
    };
  });

  await updateParkingSpace({
    id: existingSpace._id,
    user: mockUser,
    body: {
      date: '2026-10-25',
      pricing: { hourlyRate: 90 }
    },
    protocol: 'http',
    host: 'localhost:5000'
  });

  assert.equal(capturedUpdate.pricingOverrides.length, 1, 'Should replace, not duplicate override for same date');
  assert.equal(capturedUpdate.pricingOverrides[0].pricing.hourlyRate, 90);
});

test('updateParkingSpace handles startDate and endDate multi-day range', async () => {
  const existingSpace = {
    _id: '66f222222222222222222222',
    owner: mockUser._id,
    title: 'Test Space',
    pricing: {},
    pricingOverrides: [],
    photos: [],
    toObject() { return { ...this }; }
  };

  mock.method(ParkingSpace, 'findById', async () => existingSpace);

  let capturedUpdate = null;
  mock.method(ParkingSpace, 'findByIdAndUpdate', async (id, update) => {
    capturedUpdate = update.$set;
    return {
      ...existingSpace,
      ...capturedUpdate,
      toObject() { return { ...this }; }
    };
  });

  await updateParkingSpace({
    id: existingSpace._id,
    user: mockUser,
    body: {
      startDate: '2026-10-25',
      endDate: '2026-10-27',
      pricing: { festivalRate: 200 }
    },
    protocol: 'http',
    host: 'localhost:5000'
  });

  assert.equal(capturedUpdate.pricingOverrides.length, 1);
  assert.equal(new Date(capturedUpdate.pricingOverrides[0].startDateTime).toISOString(), '2026-10-25T00:00:00.000Z');
  assert.equal(new Date(capturedUpdate.pricingOverrides[0].endDateTime).toISOString(), '2026-10-27T23:59:59.999Z');
});
