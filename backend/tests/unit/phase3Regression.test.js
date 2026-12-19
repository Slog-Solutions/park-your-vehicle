import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import mongoose from 'mongoose';
import ParkingSpace from '../../models/ParkingSpace.js';
import SystemConfig from '../../models/SystemConfig.js';
import * as availabilityService from '../../services/availabilityService.js';
import * as parkingSearchService from '../../services/parkingSearch.service.js';
import { clearParkingContext } from '../../services/conversationContext.service.js';
import { respond } from '../../services/ai.service.js';

describe('Phase 3 — End-to-End Regression Suite', () => {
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

  const unvalidatedVenue = {
    _id: new mongoose.Types.ObjectId('6a5e036badf01b71d3c99205'),
    parkingId: 'PYV-HRJ3UY',
    title: 'Slog Demo Alt',
    address: { city: 'Dehradun' },
    isOnline: true,
    isDeleted: false,
    status: 'active',
    totalSpots: 20,
    vehicleSpots: { twoWheeler: 10, fourWheeler: 10, heavyWheeler: 0 },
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
        lean: vi.fn().mockResolvedValue([aakash, unvalidatedVenue]),
      }),
    });
    vi.spyOn(ParkingSpace, 'findOne').mockImplementation((q) => ({
      lean: vi.fn().mockResolvedValue(
        q?.parkingId === 'PYV-HRJ3UY' ? unvalidatedVenue : aakash
      ),
    }));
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
    await clearParkingContext('p3_sess_live');
    await clearParkingContext('p3_sess_ctx');
    await clearParkingContext('p3_sess_unval');
    vi.restoreAllMocks();
  });

  it('Live availability: scooter -> car -> total spaces', async () => {
    const r1 = await respond('Is scooter parking available at Aakash?', 'p3_sess_live');
    expect(r1.source).toBe('mongodb_live');
    expect(r1.data.vehicle_type).toBe('twoWheeler');
    expect(r1.data.available_slots).toBe(15);

    const r2 = await respond('What about car?', 'p3_sess_live');
    expect(r2.source).toBe('mongodb_live');
    expect(r2.data.vehicle_type).toBe('fourWheeler');
    expect(r2.data.available_slots).toBe(8);

    const r3 = await respond('How many total spaces are free?', 'p3_sess_live');
    expect(r3.source).toBe('mongodb_live');
    expect(r3.data.available_slots).toBe(23);
  });

  it('Future predictions: overall occupancy, category limitation, Sunday full check, and off-peak', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        answer: 'Overall occupancy estimate: ~68% occupied.',
        intent: 'occupancy',
        confidence: 'high',
        parking_id: 'PYV-J4CLNR',
      }),
    });

    const f1 = await respond('What will occupancy be tomorrow?', 'p3_sess_live');
    expect(f1.source).toBe('ml_prediction');
    expect(f1.card?.type).toBe('future_prediction_card');
    expect(f1.card?.forecast_for).toBeTruthy();

    const f2 = await respond('How many scooter slots will be free after two days?', 'p3_sess_live');
    expect(f2.source).toBe('ml_prediction');
    expect(f2.card?.limitation).toMatch(/two-wheeler \(2W\) free-slot counts are not available/i);
    expect(f2.answer).toMatch(/not available/i);

    const f3 = await respond('Will Aakash be full on Sunday?', 'p3_sess_live');
    expect(f3.source).toBe('ml_prediction');

    const f4 = await respond('Which time will be less crowded?', 'p3_sess_live');
    expect(f4.source).toBe('ml_prediction');
  });

  it('Venue discovery: near me with location', async () => {
    vi.spyOn(parkingSearchService, 'getParkingSpaces').mockResolvedValue({
      parkingSpaces: [{ ...aakash, availableVehicleSpots: { twoWheeler: 15, fourWheeler: 8 } }],
    });

    const d1 = await respond('Find scooter parking near me.', 'p3_sess_live', null, {
      location: { lat: 30.3165, lng: 78.0322 },
    });
    expect(d1.source).toBe('mongodb_live');
    expect(d1.data.results[0].available_slots).toBe(15);

    const d2 = await respond('Show car parking near me.', 'p3_sess_live', null, {
      location: { lat: 30.3165, lng: 78.0322 },
    });
    expect(d2.source).toBe('mongodb_live');
    expect(d2.data.results[0].available_slots).toBe(8);
  });

  it('Pricing and information: scooter price & CCTV check', async () => {
    await respond('Aakash', 'p3_sess_live');
    const p1 = await respond('What is the scooter price?', 'p3_sess_live');
    expect(p1.source).toBe('venue_database');
    expect(p1.data.hourly_rate).toBe('₹15/hr');

    const a1 = await respond('Does Aakash have CCTV?', 'p3_sess_live');
    expect(a1.source).toBe('venue_database');
    expect(a1.answer).toMatch(/cctv/i);
  });

  it('Multi-turn context: car -> scooter -> after two days', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        answer: 'Expected overall occupancy: ~65%.',
        intent: 'occupancy',
        confidence: 'high',
        parking_id: 'PYV-J4CLNR',
      }),
    });

    const c1 = await respond('Is car parking available at Aakash?', 'p3_sess_ctx');
    expect(c1.source).toBe('mongodb_live');
    expect(c1.data.vehicle_type).toBe('fourWheeler');

    const c2 = await respond('What about scooter?', 'p3_sess_ctx');
    expect(c2.source).toBe('mongodb_live');
    expect(c2.data.vehicle_type).toBe('twoWheeler');
    expect(c2.parkingId).toBe('PYV-J4CLNR');

    const c3 = await respond('And after two days?', 'p3_sess_ctx');
    expect(c3.source).toBe('ml_prediction');
    expect(c3.parkingId).toBe('PYV-J4CLNR');
  });

  it('Rejects unvalidated model (PYV-HRJ3UY) for future forecast and offers current live availability separately', async () => {
    const res = await respond('What will occupancy be tomorrow?', 'p3_sess_unval', null, {});
    // First select PYV-HRJ3UY in context
    await respond('PYV-HRJ3UY', 'p3_sess_unval');
    const futureRes = await respond('What will occupancy be tomorrow?', 'p3_sess_unval');
    expect(futureRes.source).toBe('ml_prediction');
    expect(futureRes.error?.code).toBe('PREDICTION_UNAVAILABLE');
    expect(futureRes.answer).toMatch(/Current Live Availability.*NOT a future forecast/i);
    expect(futureRes.data.current_live_snapshot).toBeTruthy();
    expect(res.card?.type).toBe('vehicle_choice_card');
  });
});
