import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import mongoose from 'mongoose';
import ParkingSpace from '../../models/ParkingSpace.js';
import SystemConfig from '../../models/SystemConfig.js';
import * as availabilityService from '../../services/availabilityService.js';
import * as parkingSearchService from '../../services/parkingSearch.service.js';
import { clearParkingContext } from '../../services/conversationContext.service.js';
import { extractDateTimeContext, understandParkingQuery } from '../../services/queryUnderstanding.service.js';
import { respond } from '../../services/ai.service.js';

describe('Phase 1 — Query Understanding & Date/Time Extraction', () => {
  it('classifies relative future dates and never treats them as live availability', () => {
    const fixedNow = new Date('2026-11-30T05:00:00.000Z'); // 10:30 IST
    const d2 = extractDateTimeContext('What will availability look like after two days?', fixedNow);
    expect(d2.time_mode).toBe('future');
    expect(d2.target_date_iso).toBe('2026-12-02');

    const d3 = extractDateTimeContext('How many slots in three days?', fixedNow);
    expect(d3.time_mode).toBe('future');
    expect(d3.target_date_iso).toBe('2026-12-03');

    const dat = extractDateTimeContext('Is parking available day after tomorrow at 6 PM?', fixedNow);
    expect(dat.time_mode).toBe('future');
    expect(dat.target_date_iso).toBe('2026-12-02');
    expect(dat.target_hour).toBe(18);

    const nlu = understandParkingQuery('What will availability look like after two days?');
    expect(nlu.intent).toBe('future_prediction');
  });

  it('extracts time ranges and Hinglish pricing intents', () => {
    const dt = extractDateTimeContext('Tomorrow 5 PM to 8 PM');
    expect(dt.time_mode).toBe('future');
    expect(dt.target_hour).toBe(17);
    expect(dt.target_end_hour).toBe(20);

    const nlu = understandParkingQuery('Scooter parking ka price kya hai?');
    expect(nlu.intent).toBe('vehicle_pricing');
    expect(nlu.vehicle_type).toBe('twoWheeler');
  });
});

describe('Phase 1 — 11 Acceptance Conversations (Five-Venue Demo)', () => {
  const aakash = {
    _id: new mongoose.Types.ObjectId('6ac878d5647b9ff0e6022e7c'),
    parkingId: 'PYV-J4CLNR',
    title: 'Aakash Parking',
    address: { city: 'Dehradun' },
    isOnline: true,
    isDeleted: false,
    status: 'active',
    totalSpots: 40,
    vehicleSpots: { twoWheeler: 25, fourWheeler: 15, heavyWheeler: 0 },
    amenities: ['cctv', 'security'],
    registrationType: 'permanent',
    pricing: {
      hourly: {
        twoWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 15, type: 'fixed' }] },
        fourWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 40, type: 'fixed' }] },
      },
    },
  };

  const walia = {
    _id: new mongoose.Types.ObjectId('6a0bf1c379ca4be9e126ba74'),
    parkingId: 'PYV-LWNKZK',
    title: 'Walia Paid Parking',
    address: { city: 'Dehradun' },
    isOnline: true,
    isDeleted: false,
    status: 'active',
    totalSpots: 35,
    vehicleSpots: { twoWheeler: 20, fourWheeler: 15, heavyWheeler: 0 },
    amenities: ['covered'],
    registrationType: 'permanent',
    pricing: {
      hourly: {
        twoWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 20, type: 'fixed' }] },
        fourWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 50, type: 'fixed' }] },
      },
    },
  };

  let originalReadyState;

  beforeEach(() => {
    originalReadyState = mongoose.connection.readyState;
    Object.defineProperty(mongoose.connection, 'readyState', {
      configurable: true,
      get: () => 1,
    });
    vi.spyOn(SystemConfig, 'findOne').mockReturnValue({
      lean: vi.fn().mockResolvedValue(null),
    });
    vi.spyOn(ParkingSpace, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([aakash, walia]),
      }),
    });
    vi.spyOn(ParkingSpace, 'findOne').mockReturnValue({
      lean: vi.fn().mockResolvedValue(aakash),
    });
    vi.spyOn(availabilityService, 'getAvailability').mockImplementation(async (_space, opts) => {
      if (opts?.vehicleType === 'twoWheeler') return { capacity: 25, occupied: 10, available: 15 };
      if (opts?.vehicleType === 'fourWheeler') return { capacity: 15, occupied: 7, available: 8 };
      return { capacity: 40, occupied: 17, available: 23 };
    });
  });

  afterEach(async () => {
    Object.defineProperty(mongoose.connection, 'readyState', {
      configurable: true,
      value: originalReadyState,
    });
    await clearParkingContext('acc_sess_1');
    vi.restoreAllMocks();
  });

  it('1. "Hi" -> handled as greeting without parking analytics', async () => {
    const res = await respond('Hi', 'acc_sess_1');
    expect(res.matchedIntent).toBe('greeting');
  });

  it('2 & 3. "Scooter parking near me" & "Car parking near me" -> asks location if missing, uses geospatial search when provided', async () => {
    const noLoc = await respond('Scooter parking near me', 'acc_sess_1');
    expect(noLoc.matchedIntent).toBe('parking_insight:nearby_parking_search');
    expect(noLoc.error?.code).toBe('LOCATION_REQUIRED');

    const geoSpy = vi.spyOn(parkingSearchService, 'getParkingSpaces').mockResolvedValue({
      parkingSpaces: [{ ...aakash, availableVehicleSpots: { twoWheeler: 15, fourWheeler: 8 } }],
    });

    const withLoc2w = await respond('Scooter parking near me', 'acc_sess_1', null, {
      location: { lat: 30.3165, lng: 78.0322 },
    });
    expect(geoSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({ lat: '30.3165', lng: '78.0322', vehicleType: 'twoWheeler' }),
      })
    );
    expect(withLoc2w.data.results).toHaveLength(1);
    expect(withLoc2w.data.results[0].available_slots).toBe(15);

    const withLoc4w = await respond('Car parking near me', 'acc_sess_1', null, {
      location: { lat: 30.3165, lng: 78.0322 },
    });
    expect(withLoc4w.data.results[0].available_slots).toBe(8);
  });

  it('4. "Aakash" -> resolves venue into context concisely without dumping full analytics', async () => {
    const res = await respond('Aakash', 'acc_sess_1');
    expect(res.matchedIntent).toBe('parking_insight:venue_resolution');
    expect(res.parkingId).toBe('PYV-J4CLNR');
    expect(res.answer).toContain('Aakash Parking');
    expect(res.answer).not.toMatch(/Rush \/ Peak Hours/i);
  });

  it('5. "How much is scooter parking at Aakash?" -> returns only 2W price', async () => {
    const res = await respond('How much is scooter parking at Aakash?', 'acc_sess_1');
    expect(res.matchedIntent).toBe('parking_insight:vehicle_pricing');
    expect(res.data.vehicle_type).toBe('twoWheeler');
    expect(res.data.hourly_rate).toBe('₹15/hr');
    expect(res.answer).not.toContain('₹40/hr');
  });

  it('6 & 7. "Is car parking available at Aakash?" followed by "What about scooter?" preserves venue context', async () => {
    const t1 = await respond('Is car parking available at Aakash?', 'acc_sess_1');
    expect(t1.source).toBe('mongodb_live');
    expect(t1.data.vehicle_type).toBe('fourWheeler');
    expect(t1.data.available_slots).toBe(8);

    const t2 = await respond('What about scooter?', 'acc_sess_1');
    expect(t2.source).toBe('mongodb_live');
    expect(t2.parkingId).toBe('PYV-J4CLNR');
    expect(t2.data.vehicle_type).toBe('twoWheeler');
    expect(t2.data.available_slots).toBe(15);
  });

  it('8. "How many spaces are available at Aakash?" -> returns total + category breakdown', async () => {
    const res = await respond('How many spaces are available at Aakash?', 'acc_sess_1');
    expect(res.source).toBe('mongodb_live');
    expect(res.data.available_slots).toBe(23);
    expect(res.data.categories).toHaveLength(2);
  });

  it('9. "What facilities are available at Aakash?" -> returns amenities', async () => {
    const res = await respond('What facilities are available at Aakash?', 'acc_sess_1');
    expect(res.matchedIntent).toBe('parking_insight:venue_amenities');
    expect(res.answer).toContain('cctv');
  });

  it('10. "Compare Aakash and Walia Paid Parking" -> compares both venues consistently', async () => {
    vi.spyOn(availabilityService, 'getAvailabilityForSpaces').mockResolvedValue(
      new Map([
        [aakash._id.toString(), { capacity: 40, occupied: 17, available: 23 }],
        [walia._id.toString(), { capacity: 35, occupied: 5, available: 30 }],
      ])
    );
    const res = await respond('Compare Aakash Parking and Walia Paid Parking', 'acc_sess_1');
    expect(res.matchedIntent).toBe('parking_insight:parking_comparison');
    expect(res.data.items).toHaveLength(2);
  });

  it('11. "What will availability look like after two days?" -> classified as future query, never live', async () => {
    const res = await respond('What will availability look like after two days?', 'acc_sess_1');
    expect(res.source).toBe('ml_prediction');
    expect(res.matchedIntent).toBe('parking_insight:future_prediction');
  });
});
