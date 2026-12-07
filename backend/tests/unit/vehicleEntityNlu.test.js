import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import mongoose from 'mongoose';
import ParkingSpace from '../../models/ParkingSpace.js';
import SystemConfig from '../../models/SystemConfig.js';
import * as availabilityService from '../../services/availabilityService.js';
import * as parkingSearchService from '../../services/parkingSearch.service.js';
import { resolveVehicleEntity } from '../../services/vehicleEntityResolver.service.js';
import { understandParkingQuery } from '../../services/queryUnderstanding.service.js';
import { createIsolatedNluClassifier } from '../../services/nluClassifier.service.js';
import { clearParkingContext } from '../../services/conversationContext.service.js';
import { respond } from '../../services/ai.service.js';

describe('Section 10 — Vehicle Entity Resolver (Catalogue + Fuzzy + Ambiguity)', () => {
  it.each([
    ['Activa', '2W', 'Honda Activa'],
    ['Honda Activa', '2W', 'Honda Activa'],
    ['Activa 6G', '2W', 'Honda Activa'],
    ['Jupiter', '2W', 'TVS Jupiter'],
    ['Scooty', '2W', null],
    ['Splendor', '2W', 'Hero Splendor'],
    ['Pulsar', '2W', 'Bajaj Pulsar'],
    ['Swift', '4W', 'Maruti Swift'],
    ['Maruti Swift', '4W', 'Maruti Swift'],
    ['Thar', '4W', 'Mahindra Thar'],
  ])('resolves "%s" -> %s', (input, expectedCat, expectedModel) => {
    const res = resolveVehicleEntity(input);
    expect(res.status).toBe('resolved');
    expect(res.parking_category).toBe(expectedCat);
    if (expectedModel) {
      expect(res.canonical_name).toBe(expectedModel);
    }
  });

  it('handles verified fuzzy misspellings without mangling', () => {
    expect(resolveVehicleEntity('Actva').canonical_name).toBe('Honda Activa');
    expect(resolveVehicleEntity('Actva').resolution_method).toBe('fuzzy_match');
    expect(resolveVehicleEntity('Jupitr').canonical_name).toBe('TVS Jupiter');
    expect(resolveVehicleEntity('Splendour').canonical_name).toBe('Hero Splendor');
  });

  it('never defaults unknown, ambiguous, or manufacturer-only inputs to 4W', () => {
    const unknown = resolveVehicleEntity('Can I park my Unknown model?');
    expect(unknown.parking_category).toBe('UNKNOWN');
    expect(unknown.canonical_db_category).toBeNull();

    const honda = resolveVehicleEntity('Is Honda parking available?');
    expect(honda.status).toBe('ambiguous_manufacturer');
    expect(honda.parking_category).toBe('UNKNOWN');

    const tata = resolveVehicleEntity('Tata');
    expect(tata.status).toBe('ambiguous_manufacturer');
    expect(tata.parking_category).toBe('UNKNOWN');

    const gadi = resolveVehicleEntity('gadi parking available?');
    expect(gadi.status).toBe('ambiguous');
    expect(gadi.parking_category).toBe('UNKNOWN');
  });
});

describe('Section 10 — Independent Intent & Entity Combination Tests', () => {
  it.each([
    ['Is Activa parking available?', 'vehicle_availability', '2W'],
    ['Activa parking charges?', 'vehicle_pricing', '2W'],
    ['Find parking for my Jupiter', 'parking_search', '2W'],
    ['Swift parking available?', 'vehicle_availability', '4W'],
    ['What is the rate for a Thar?', 'vehicle_pricing', '4W'],
    ['Activa space after two days', 'future_prediction', '2W'],
    ['What is the scooter prive?', 'vehicle_pricing', '2W'],
    ['Tell me scooter space in the Aakash Parking.', 'vehicle_availability', '2W'],
    ['Car parking kal available hogi?', 'future_prediction', '4W'],
    ['Scooty ka kya charge hai?', 'vehicle_pricing', '2W'],
  ])('understands "%s" -> intent=%s, category=%s', (msg, expectedIntent, expectedCat) => {
    const nlu = understandParkingQuery(msg);
    expect(nlu.intent).toBe(expectedIntent);
    expect(nlu.entities.vehicle.parking_category).toBe(expectedCat);
  });
});

describe('Section 10 — End-to-End Entity-Aware Flows & Fixes', () => {
  const aakash = {
    _id: new mongoose.Types.ObjectId('6ac878d5647b9ff0e6022e7c'),
    parkingId: 'PYV-J4CLNR',
    title: 'Aakash Parking',
    address: { city: 'Dehradun', street: 'Rajpur Road' },
    isOnline: true,
    isDeleted: false,
    status: 'active',
    totalSpots: 70,
    vehicleSpots: { twoWheeler: 20, fourWheeler: 50, heavyWheeler: 0 },
    amenities: ['cctv', 'security'],
    registrationType: 'permanent',
    pricing: {
      hourly: {
        twoWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 1, type: 'fixed' }] },
        fourWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 1, type: 'fixed' }] },
      },
    },
  };

  const slog = {
    _id: new mongoose.Types.ObjectId('6a5e1370369c3a2fb6cb426f'),
    parkingId: 'PYV-YDWLV3',
    title: 'Slog Parking',
    address: { city: 'Dehradun', street: 'Sewla Khurd' },
    isOnline: true,
    isDeleted: false,
    status: 'active',
    totalSpots: 31,
    vehicleSpots: { twoWheeler: 15, fourWheeler: 15, heavyWheeler: 30 },
    amenities: ['security', 'cctv', 'covered'],
    registrationType: 'permanent',
    pricing: {
      hourly: {
        twoWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 1, type: 'fixed' }] },
        fourWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 1, type: 'fixed' }] },
      },
    },
  };

  const tapkeshwar = {
    _id: new mongoose.Types.ObjectId('69df7b342d001553d9bb878a'),
    parkingId: 'PYV-APG9YB',
    title: 'Shri Tepkeshver Mahadev Mandir (Tapkeshwar Parking)',
    address: { city: 'Dehradun', street: 'Tapkeshwar' },
    isOnline: true,
    isDeleted: false,
    status: 'active',
    totalSpots: 520,
    vehicleSpots: { twoWheeler: 500, fourWheeler: 20, heavyWheeler: 0 },
    registrationType: 'permanent',
    pricing: {
      hourly: {
        twoWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 10, type: 'fixed' }] },
        fourWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 30, type: 'fixed' }] },
      },
    },
  };

  const isbtSpot = {
    _id: new mongoose.Types.ObjectId('6a0ebd9dbf272e71a5fa1bf4'),
    parkingId: 'PYV-4TJPEK',
    title: 'ISBT Parking Hub',
    address: { city: 'Dehradun', street: 'ISBT Road' },
    isOnline: true,
    isDeleted: false,
    status: 'active',
    totalSpots: 20,
    vehicleSpots: { twoWheeler: 10, fourWheeler: 10, heavyWheeler: 0 },
    registrationType: 'permanent',
    pricing: {
      hourly: {
        twoWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 10, type: 'fixed' }] },
        fourWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 20, type: 'fixed' }] },
      },
    },
  };

  let originalReadyState;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-01T06:00:00.000Z'));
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
        lean: vi.fn().mockResolvedValue([aakash, slog, tapkeshwar, isbtSpot]),
      }),
    });
    vi.spyOn(ParkingSpace, 'findOne').mockReturnValue({
      lean: vi.fn().mockResolvedValue(aakash),
    });
    vi.spyOn(availabilityService, 'getAvailability').mockImplementation(async (space, opts) => {
      if (opts?.vehicleType === 'twoWheeler') {
        const cap = space.vehicleSpots?.twoWheeler || 10;
        return { capacity: cap, occupied: 0, available: cap };
      }
      if (opts?.vehicleType === 'fourWheeler') {
        const cap = space.vehicleSpots?.fourWheeler || 10;
        return { capacity: cap, occupied: 0, available: cap };
      }
      return { capacity: space.totalSpots, occupied: 0, available: space.totalSpots };
    });
    vi.spyOn(availabilityService, 'getAvailabilityForSpaces').mockResolvedValue(
      new Map([
        [aakash._id.toString(), { capacity: 70, occupied: 0, available: 70, vehicleAvailability: { twoWheeler: 20, fourWheeler: 50 }, vehicleOccupied: { twoWheeler: 0, fourWheeler: 0 } }],
        [slog._id.toString(), { capacity: 31, occupied: 0, available: 31, vehicleAvailability: { twoWheeler: 15, fourWheeler: 15 }, vehicleOccupied: { twoWheeler: 0, fourWheeler: 0 } }],
        [tapkeshwar._id.toString(), { capacity: 520, occupied: 0, available: 520, vehicleAvailability: { twoWheeler: 500, fourWheeler: 20 }, vehicleOccupied: { twoWheeler: 0, fourWheeler: 0 } }],
        [isbtSpot._id.toString(), { capacity: 20, occupied: 0, available: 20, vehicleAvailability: { twoWheeler: 10, fourWheeler: 10 }, vehicleOccupied: { twoWheeler: 0, fourWheeler: 0 } }],
      ])
    );
  });

  afterEach(async () => {
    vi.useRealTimers();
    Object.defineProperty(mongoose.connection, 'readyState', {
      configurable: true,
      value: originalReadyState,
    });
    await clearParkingContext('nlu_sess_1');
    await clearParkingContext('nlu_sess_2');
    vi.restoreAllMocks();
  });

  it('handles Activa -> Jupiter -> What is the price? multi-turn flow', async () => {
    const t1 = await respond('Is Activa parking available at Aakash?', 'nlu_sess_1');
    expect(t1.source).toBe('mongodb_live');
    expect(t1.data.vehicle_type).toBe('twoWheeler');
    expect(t1.data.available_slots).toBe(20);

    const t2 = await respond('What about Jupiter?', 'nlu_sess_1');
    expect(t2.source).toBe('mongodb_live');
    expect(t2.parkingId).toBe('PYV-J4CLNR');
    expect(t2.data.vehicle_type).toBe('twoWheeler');

    const t3 = await respond('What is the price?', 'nlu_sess_1');
    expect(t3.matchedIntent).toBe('parking_insight:vehicle_pricing');
    expect(t3.data.hourly_rate).toBe('₹1/hr');
    expect(t3.card).toBeTruthy();
  });

  it('fixes "Tepkeshwar Parking" resolution, "scooter prive" typo, and "Slog operating hours"', async () => {
    const tep = await respond('Tepkeshwar Parking.', 'nlu_sess_2');
    expect(tep.matchedIntent).toBe('parking_insight:venue_resolution');
    expect(tep.parkingId).toBe('PYV-APG9YB');

    await respond('Slog Parking', 'nlu_sess_2');
    const prive = await respond('What is the scooter prive?', 'nlu_sess_2');
    expect(prive.matchedIntent).toBe('parking_insight:vehicle_pricing');
    expect(prive.data.hourly_rate).toBe('₹1/hr');

    const hrs = await respond('Slog Parking operating hours.', 'nlu_sess_2');
    expect(hrs.matchedIntent).toBe('parking_insight:venue_hours');
    expect(hrs.card).toBeTruthy();
    expect(hrs.answer).toMatch(/contact the parking facility/i);
  });

  it('filters cheapest car parking in Dehradun and sorts by price ascending', async () => {
    const res = await respond('Find me the cheapest parking in Dehradun for car.', 'nlu_sess_2');
    expect(res.matchedIntent).toBe('parking_insight:parking_search');
    expect(res.data.results[0].hourly_rate).toBe(1);
    expect(res.data.results[res.data.results.length - 1].hourly_rate).toBe(30);

    const cheapRes = await respond('tell me cheap car parking in dehradun', 'nlu_sess_2');
    expect(cheapRes.matchedIntent).toBe('parking_insight:parking_search');
    expect(cheapRes.data.pagination.limit).toBe(5);
    expect(cheapRes.data.results.length).toBeLessThanOrEqual(5);
    expect(cheapRes.data.results[0].hourly_rate).toBe(1);
    expect(cheapRes.answer).toMatch(/Top \d+ cheapest/i);
  });

  it('asks 2W or 4W with clickable options for "cheap parking in dehradun", then supports switching 4W -> 2W via structured action', async () => {
    const askVehicle = await respond('cheap parking in dehradun', 'nlu_sess_choice');
    expect(askVehicle.matchedIntent).toBe('parking_insight:parking_search');
    expect(askVehicle.parkingId).toBeNull();
    expect(askVehicle.card?.type).toBe('vehicle_choice_card');
    expect(askVehicle.card?.search_id).toBeTruthy();
    expect(askVehicle.card?.options).toHaveLength(2);
    expect(askVehicle.card?.options[0].value).toBe('2 wheeler');
    expect(askVehicle.card?.options[1].value).toBe('4 wheeler');

    const searchId = askVehicle.card.search_id;

    // Click 4-Wheeler via structured UI action
    const after4W = await respond('4 wheeler', 'nlu_sess_choice', null, {
      action: {
        action: 'select_vehicle_for_search',
        vehicleType: 'fourWheeler',
        searchType: 'parking_recommendations',
        searchId,
      },
    });
    expect(after4W.matchedIntent).toBe('parking_insight:parking_search');
    expect(after4W.parkingId).toBeNull();
    expect(after4W.card?.type).toBe('parking_search_results_card');
    expect(after4W.data.vehicle_type).toBe('fourWheeler');
    expect(after4W.data.pagination.limit).toBe(5);

    // Click 2-Wheeler on the SAME earlier card -> must repeat Dehradun search for 2W, NOT Aakash availability
    const after2W = await respond('2 wheeler', 'nlu_sess_choice', null, {
      action: {
        action: 'select_vehicle_for_search',
        vehicleType: 'twoWheeler',
        searchType: 'parking_recommendations',
        searchId,
      },
    });
    expect(after2W.matchedIntent).toBe('parking_insight:parking_search');
    expect(after2W.parkingId).toBeNull();
    expect(after2W.card?.type).toBe('parking_search_results_card');
    expect(after2W.data.vehicle_type).toBe('twoWheeler');
    expect(after2W.data.pagination.limit).toBe(5);
    expect(after2W.data.results.length).toBeLessThanOrEqual(5);
    expect(after2W.data.results[0].hourly_rate).toBe(1);
  });

  it('resolves pending location clarification when user replies "ISBT"', async () => {
    const askLoc = await respond('Scooter parking near me', 'nlu_sess_2');
    expect(askLoc.error?.code).toBe('LOCATION_REQUIRED');

    const afterIsbt = await respond('ISBT', 'nlu_sess_2');
    expect(afterIsbt.matchedIntent).toBe('parking_insight:nearby_parking_search');
    expect(afterIsbt.source).toBe('mongodb_live');
  });

  it('asks clarification for ambiguous manufacturer ("Honda") instead of guessing 4W', async () => {
    const res = await respond('Is Honda parking available at Aakash?', 'nlu_sess_2');
    expect(res.answer).toMatch(/2W.*4W/i);
    expect(res.data?.parking_category).toBe('UNKNOWN');
  });

  it('classifies amenity discovery vs venue-specific amenity queries even with venue in context', () => {
    const withCtx = { parking_id: 'PYV-J4CLNR' };

    const q1 = understandParkingQuery('Find parking with EV charging in Dehradun', withCtx);
    expect(q1.intent).toBe('parking_search');
    expect(q1.entities.city).toBe('Dehradun');
    expect(q1.entities.amenities).toEqual(['charging']);
    expect(q1.vehicle_type).toBeNull();

    const q2 = understandParkingQuery('parking slot with ev charging facility', withCtx);
    expect(q2.intent).toBe('parking_search');
    expect(q2.entities.amenities).toEqual(['charging']);
    expect(q2.vehicle_type).toBeNull();

    const q3 = understandParkingQuery('parling with ev chargin', withCtx);
    expect(q3.intent).toBe('parking_search');
    expect(q3.entities.amenities).toEqual(['charging']);

    const q4 = understandParkingQuery('Show parking with CCTV', withCtx);
    expect(q4.intent).toBe('parking_search');
    expect(q4.entities.amenities).toEqual(['cctv']);

    const q5 = understandParkingQuery('Cheapest parking with EV charging', withCtx);
    expect(q5.intent).toBe('parking_search');
    expect(q5.entities.amenities).toEqual(['charging']);
    expect(q5.entities.sort_by).toBe('price_asc');

    const q6 = understandParkingQuery('Does Aakash Parking have EV charging?', withCtx);
    expect(q6.intent).toBe('venue_amenities');
    expect(q6.entities.amenities).toEqual(['charging']);

    const q7 = understandParkingQuery('What facilities does Aakash have?', withCtx);
    expect(q7.intent).toBe('venue_amenities');

    const q8 = understandParkingQuery('parking in dehradun for ev charging', withCtx);
    expect(q8.intent).toBe('parking_search');
    expect(q8.entities.city).toBe('Dehradun');
    expect(q8.entities.amenities).toEqual(['charging']);

    const q9 = understandParkingQuery('ev charging in dehradun', withCtx);
    expect(q9.intent).toBe('parking_search');
    expect(q9.entities.city).toBe('Dehradun');
    expect(q9.entities.amenities).toEqual(['charging']);
  });

  it('runs all 10 EV charging & amenity discovery regression cases end-to-end', async () => {
    const evVenue1 = {
      _id: new mongoose.Types.ObjectId(),
      parkingId: 'PYV-EV0001',
      title: 'ISBT EV Hub',
      address: { city: 'Dehradun', street: 'ISBT Road' },
      isOnline: true,
      isDeleted: false,
      status: 'active',
      totalSpots: 20,
      vehicleSpots: { twoWheeler: 10, fourWheeler: 10, heavyWheeler: 0 },
      amenities: ['charging', 'cctv', 'covered'],
      pricing: {
        hourly: {
          twoWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 15, type: 'fixed' }] },
          fourWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 30, type: 'fixed' }] },
        },
      },
    };
    const evVenue2 = {
      _id: new mongoose.Types.ObjectId(),
      parkingId: 'PYV-EV0002',
      title: 'Clock Tower EV Plaza',
      address: { city: 'Dehradun', street: 'Rajpur Road' },
      isOnline: true,
      isDeleted: false,
      status: 'active',
      totalSpots: 16,
      vehicleSpots: { twoWheeler: 8, fourWheeler: 8, heavyWheeler: 0 },
      amenities: ['charging', 'security'],
      pricing: {
        hourly: {
          twoWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 10, type: 'fixed' }] },
          fourWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 20, type: 'fixed' }] },
        },
      },
    };
    const allVenues = [aakash, slog, evVenue1, evVenue2];

    ParkingSpace.find.mockImplementation((filter = {}) => ({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue(
          allVenues.filter((v) => {
            if (filter['address.city']?.$regex && !new RegExp(filter['address.city'].$regex, 'i').test(v.address?.city || '')) {
              return false;
            }
            if (filter.amenities?.$all) {
              return filter.amenities.$all.every((a) => (v.amenities || []).includes(a));
            }
            return true;
          })
        ),
      }),
    }));

    availabilityService.getAvailabilityForSpaces.mockResolvedValue(
      new Map([
        [aakash._id.toString(), { capacity: 70, occupied: 0, available: 70, vehicleAvailability: { twoWheeler: 20, fourWheeler: 50 }, vehicleOccupied: { twoWheeler: 0, fourWheeler: 0 } }],
        [slog._id.toString(), { capacity: 31, occupied: 0, available: 31, vehicleAvailability: { twoWheeler: 15, fourWheeler: 15 }, vehicleOccupied: { twoWheeler: 0, fourWheeler: 0 } }],
        [evVenue1._id.toString(), { capacity: 20, occupied: 0, available: 20, vehicleAvailability: { twoWheeler: 10, fourWheeler: 10 }, vehicleOccupied: { twoWheeler: 0, fourWheeler: 0 } }],
        [evVenue2._id.toString(), { capacity: 16, occupied: 0, available: 16, vehicleAvailability: { twoWheeler: 8, fourWheeler: 8 }, vehicleOccupied: { twoWheeler: 0, fourWheeler: 0 } }],
      ])
    );

    // 1. Find EV charging parking in Dehradun -> multiple matching venues
    const r1 = await respond('Find EV charging parking in Dehradun', 'ev_sess');
    expect(r1.matchedIntent).toBe('parking_insight:parking_search');
    expect(r1.data.results.map((x) => x.parking_id)).toEqual(['PYV-EV0001', 'PYV-EV0002']);

    // 2. Parking with charging -> amenity-based search
    const r2 = await respond('Parking with charging', 'ev_sess');
    expect(r2.matchedIntent).toBe('parking_insight:parking_search');
    expect(r2.data.amenities).toEqual(['charging']);

    // 3. Parling with EV chargin -> same intent after normalization
    const r3 = await respond('Parling with EV chargin', 'ev_sess');
    expect(r3.matchedIntent).toBe('parking_insight:parking_search');
    expect(r3.data.amenities).toEqual(['charging']);

    // 4. Cheapest EV charging parking -> charging filter + ascending price
    const r4 = await respond('Cheapest EV charging parking', 'ev_sess');
    expect(r4.matchedIntent).toBe('parking_insight:parking_search');
    expect(r4.data.results[0].parking_id).toBe('PYV-EV0002');
    expect(r4.data.results[0].hourly_rate).toBe(20);

    // 5. Does Aakash have charging? -> Aakash-specific amenities
    const r5 = await respond('Does Aakash have charging?', 'ev_sess');
    expect(r5.matchedIntent).toBe('parking_insight:venue_amenities');
    expect(r5.parkingId).toBe('PYV-J4CLNR');

    // 6. Show parking with CCTV -> CCTV venue search
    const r6 = await respond('Show parking with CCTV', 'ev_sess');
    expect(r6.matchedIntent).toBe('parking_insight:parking_search');
    expect(r6.data.amenities).toEqual(['cctv']);
    expect(r6.data.results.map((x) => x.parking_id)).toContain('PYV-EV0001');

    // 7. Find EV charging parking for car -> charging + 4W filter
    const r7 = await respond('Find EV charging parking for car', 'ev_sess');
    expect(r7.matchedIntent).toBe('parking_insight:parking_search');
    expect(r7.data.vehicle_type).toBe('fourWheeler');
    expect(r7.data.amenities).toEqual(['charging']);

    // 8. Find EV charging parking, vehicle unspecified -> no automatic 4W assumption
    const r8 = await respond('Find EV charging parking', 'ev_sess');
    expect(r8.matchedIntent).toBe('parking_insight:parking_search');
    expect(r8.data.vehicle_type).toBeNull();

    // 9. Previous context contains Aakash; user asks for EV venues -> multi-venue search, not Aakash-only
    await respond('Is car parking available at Aakash?', 'ev_sess_ctx');
    const r9 = await respond('parking slot with ev charging facility', 'ev_sess_ctx');
    expect(r9.matchedIntent).toBe('parking_insight:parking_search');
    expect(r9.parkingId).toBeNull();
    expect(r9.data.results.length).toBe(2);

    // 10. No venues have charging -> honest no-results response
    ParkingSpace.find.mockImplementation(() => ({
      select: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }),
    }));
    const r10 = await respond('Find EV charging parking in Dehradun', 'ev_sess');
    expect(r10.matchedIntent).toBe('parking_insight:parking_search');
    expect(r10.data.total_matches).toBe(0);
    expect(r10.answer).toMatch(/No active parking venues.*EV Charging/i);
  });

  it('routes "tell me pink parking in dehradun for my suv" to parking_search with pinkParking=true and 4W filter', async () => {
    const pinkVenue = {
      _id: new mongoose.Types.ObjectId(),
      parkingId: 'PYV-PINK01',
      title: 'Rajpur Pink Plaza',
      address: { city: 'Dehradun', street: 'Rajpur Road' },
      isOnline: true,
      isDeleted: false,
      status: 'active',
      pinkParking: true,
      totalSpots: 20,
      vehicleSpots: { twoWheeler: 10, fourWheeler: 10, heavyWheeler: 0 },
      amenities: ['security', 'cctv'],
      pricing: {
        hourly: {
          twoWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 10, type: 'fixed' }] },
          fourWheeler: { slabs: [{ fromHour: 0, toHour: 1, price: 25, type: 'fixed' }] },
        },
      },
    };
    const nonPinkVenue = { ...aakash, pinkParking: false };
    const venues = [nonPinkVenue, pinkVenue];

    ParkingSpace.find.mockImplementation((filter = {}) => ({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue(
          venues.filter((v) => {
            if (filter['address.city']?.$regex && !new RegExp(filter['address.city'].$regex, 'i').test(v.address?.city || '')) {
              return false;
            }
            if (filter.pinkParking === true && v.pinkParking !== true) {
              return false;
            }
            return true;
          })
        ),
      }),
    }));

    availabilityService.getAvailabilityForSpaces.mockResolvedValue(
      new Map([
        [nonPinkVenue._id.toString(), { capacity: 70, occupied: 0, available: 70, vehicleAvailability: { twoWheeler: 20, fourWheeler: 50 }, vehicleOccupied: { twoWheeler: 0, fourWheeler: 0 } }],
        [pinkVenue._id.toString(), { capacity: 20, occupied: 0, available: 20, vehicleAvailability: { twoWheeler: 10, fourWheeler: 10 }, vehicleOccupied: { twoWheeler: 0, fourWheeler: 0 } }],
      ])
    );

    const res = await respond('tell me pink parking in dehradun for my suv', 'pink_sess');
    expect(res.matchedIntent).toBe('parking_insight:parking_search');
    expect(res.parkingId).toBeNull();
    expect(res.data.vehicle_type).toBe('fourWheeler');
    expect(res.data.pink_parking).toBe(true);
    expect(res.data.results.map((r) => r.parking_id)).toEqual(['PYV-PINK01']);

    const singleVenue = await respond('Does Aakash Parking have pink parking?', 'pink_sess');
    expect(singleVenue.matchedIntent).toBe('parking_insight:venue_amenities');
    expect(singleVenue.parkingId).toBe('PYV-J4CLNR');
  });

  it('expands nearby search radius up to 50km and falls back to city prompt if none within 50km', async () => {
    const getSpacesSpy = vi.spyOn(parkingSearchService, 'getParkingSpaces').mockImplementation(async ({ query }) => {
      if (query.radius === '25000') {
        return {
          parkingSpaces: [
            {
              ...aakash,
              availableSpots: 70,
            },
          ],
        };
      }
      return { parkingSpaces: [] };
    });

    const nearRes = await respond('parking near me', 'near_sess', null, {
      location: { lat: 30.3165, lng: 78.0322 },
    });
    expect(nearRes.matchedIntent).toBe('parking_insight:nearby_parking_search');
    expect(nearRes.card?.type).toBe('parking_search_results_card');
    expect(nearRes.data.results[0].parking_id).toBe('PYV-J4CLNR');
    expect(nearRes.data.results[0].hourly_rate).toBe(1);
    expect(getSpacesSpy).toHaveBeenCalledWith(expect.objectContaining({ query: expect.objectContaining({ radius: '10000' }) }));
    expect(getSpacesSpy).toHaveBeenCalledWith(expect.objectContaining({ query: expect.objectContaining({ radius: '25000' }) }));

    // When nothing is within 50km, prompts for city/area and resolves "Dehradun" on next turn
    getSpacesSpy.mockResolvedValue({ parkingSpaces: [] });
    const farRes = await respond('parking near me', 'far_sess', null, {
      location: { lat: 28.6139, lng: 77.209 },
    });
    expect(farRes.matchedIntent).toBe('parking_insight:nearby_parking_search');
    expect(farRes.answer).toMatch(/within 50 km/i);
    expect(farRes.context?.pending_clarification?.type).toBe('location_for_search');

    const cityReply = await respond('Dehradun', 'far_sess');
    expect(cityReply.matchedIntent).toBe('parking_insight:nearby_parking_search');
    expect(cityReply.card?.type).toBe('parking_search_results_card');
    expect(cityReply.data.results.length).toBeGreaterThan(0);
  });

  it('routes future date queries ("decemeber 4", "3 december") through the unified vehicle -> location -> top 5 -> venue name -> prediction card -> time flow', async () => {
    // When vehicle is given ("car") without venue/location, asks for location
    const q1 = await respond('car parking for decemeber 4', 'future_date_sess');
    expect(q1.matchedIntent).toBe('parking_insight:parking_search');
    expect(q1.context?.pending_clarification?.type).toBe('location_for_search');

    // When neither vehicle nor location is given, asks 2W/4W with clickable options first, then location
    const q2 = await respond('parking in dehradun for 5 december', 'future_flow_sess');
    expect(q2.matchedIntent).toBe('parking_insight:parking_search');
    expect(q2.card?.type).toBe('vehicle_choice_card');
    expect(q2.card?.intent).toBe('parking_search');

    const afterVehicle = await respond('4 wheeler', 'future_flow_sess', null, {
      action: {
        action: 'select_vehicle_for_search',
        vehicleType: 'fourWheeler',
        searchType: 'parking_recommendations',
        searchId: q2.card.search_id,
      },
    });
    expect(afterVehicle.matchedIntent).toBe('parking_insight:parking_search');
    expect(afterVehicle.context?.pending_clarification?.type).toBe('location_for_search');

    // Mock FastAPI ML service for date-only prediction + time follow-up
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        answer: '📊 **ISBT Parking Hub** — Estimated weekend occupancy is moderate (around 22%).',
        intent: 'occupancy',
        confidence: 'high',
        parking_id: 'PYV-ISBT01',
      }),
    });

    const afterLoc = await respond('ISBT', 'future_flow_sess');
    expect(afterLoc.card?.type).toBe('parking_search_results_card');
    expect(afterLoc.data.results.length).toBeGreaterThan(0);
    expect(afterLoc.data.results.length).toBeLessThanOrEqual(5);
    expect(afterLoc.answer).toMatch(/just tell me the name/i);
    expect(afterLoc.card?.follow_up_prompt).toMatch(/just tell me the name/i);

    const chosenName = afterLoc.data.results[0].parking_name;
    const afterVenue = await respond(chosenName, 'future_flow_sess');
    expect(afterVenue.source).toBe('ml_prediction');
    expect(afterVenue.card?.type).toBe('future_prediction_card');
    expect(afterVenue.answer).toMatch(/\*\*Low\*\*/i);
    expect(afterVenue.answer).not.toMatch(/22%/);
    expect(afterVenue.answer).not.toMatch(/Generated/i);
    expect(afterVenue.answer).not.toMatch(/nearest parking from/i);
    expect(afterVenue.answer).toMatch(/estimated prediction/i);
    expect(afterVenue.answer).toMatch(/exact time/i);
    expect(afterVenue.context?.pending_clarification?.type).toBe('time_for_prediction');

    const afterTime = await respond('5 pm', 'future_flow_sess');
    expect(afterTime.source).toBe('ml_prediction');
    expect(afterTime.data.forecast_for).toMatch(/17:00 IST/);
    expect(afterTime.context?.pending_clarification).toBeNull();

    fetchSpy.mockRestore();
  });

  it('asks vehicle then location for plain "dehradun parking" and returns top 5 options', async () => {
    const q1 = await respond('dehradun parking', 'plain_city_sess');
    expect(q1.matchedIntent).toBe('parking_insight:parking_search');
    expect(q1.card?.type).toBe('vehicle_choice_card');

    const afterVehicle = await respond('2 wheeler', 'plain_city_sess', null, {
      action: {
        action: 'select_vehicle_for_search',
        vehicleType: 'twoWheeler',
        searchType: 'parking_recommendations',
        searchId: q1.card.search_id,
      },
    });
    expect(afterVehicle.matchedIntent).toBe('parking_insight:parking_search');
    expect(afterVehicle.context?.pending_clarification?.type).toBe('location_for_search');

    const afterLoc = await respond('ISBT', 'plain_city_sess');
    expect(afterLoc.parkingId).toBeNull();
    expect(afterLoc.card?.type).toBe('parking_search_results_card');
    expect(afterLoc.data.results.length).toBeGreaterThan(0);
    expect(afterLoc.data.results.length).toBeLessThanOrEqual(5);

    const afterDate = await respond('for december 3', 'plain_city_sess');
    expect(afterDate.parkingId).toBeNull();
    expect(afterDate.card?.type).toBe('parking_search_results_card');
  });

  it('handles nearby EV charging, "near isbt only" follow-up, and "cheap prices list" without confusion', () => {
    const evNearby = understandParkingQuery('tell me ev charging spots near me i am in dehradun isbt');
    expect(evNearby.intent).toBe('nearby_parking_search');
    expect(evNearby.entities.city).toBe('Dehradun');
    expect(evNearby.entities.location_query).toBe('isbt');
    expect(evNearby.entities.amenities).toEqual(['charging']);

    const followUp = understandParkingQuery('near isbt only', {
      active_search: {
        city: 'Dehradun',
        sort_by: 'price_asc',
        amenities: [],
        pink_parking: false,
      },
    });
    expect(followUp.intent).toBe('nearby_parking_search');
    expect(followUp.entities.location_query).toBe('isbt');
    expect(followUp.entities.city).toBe('Dehradun');
    expect(followUp.entities.sort_by).toBe('price_asc');

    const cheapList = understandParkingQuery('tell me all the cheap prices list of dehradun car');
    expect(cheapList.intent).toBe('parking_search');
    expect(cheapList.entities.city).toBe('Dehradun');
    expect(cheapList.entities.sort_by).toBe('price_asc');
    expect(cheapList.vehicle_type).toBe('fourWheeler');
  });

  it('auto-trains the zero-LLM TF-IDF classifier on new paraphrases', () => {
    const clf = createIsolatedNluClassifier('D:/Projects/slog/PYV/park-your-vehicle/backend/data/__nonexistent_test_nlu.json');
    const learnRes = clf.addTrainingExample('where can i plug my zero emission ride in doon', 'parking_search', {
      persist: false,
    });
    expect(learnRes.added).toBe(true);

    const pred = clf.classify('where to plug zero emission ride around doon');
    expect(pred.intent).toBe('parking_search');
    expect(pred.confidence).toBeGreaterThan(0.5);
  });

  it('ignores stale session parking_id for city-wide future query "parking in dehradun for 5 december"', async () => {
    // Seed session with a prior venue in context (e.g. Aakash / Dehradun)
    await respond('how many car slots at aakash parking', 'stale_ctx_future_sess');
    const res = await respond('parking in dehradun for 5 december', 'stale_ctx_future_sess');
    expect(res.matchedIntent).toBe('parking_insight:parking_search');
    expect(res.parkingId).toBeNull();
    expect(res.answer).toMatch(/which area or landmark/i);
    expect(res.answer).not.toMatch(/unavailable right now/i);
  });

  it('normalizes "decemebrr" typo to future_prediction and shows prediction card when user types a listed venue name + time', async () => {
    const typoQ = understandParkingQuery('parking in dehradun for 8 decemebrr');
    expect(typoQ.intent).toBe('future_prediction');
    expect(typoQ.date_time.target_date_iso).toBe('2026-12-08');

    // Simulate top-5 venue list -> user types "Aakash Parking" -> user types "5 pm"
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        intent: 'occupancy',
        parking_id: 'PYV-J4CLNR',
        answer: 'Predicted occupancy at 2026-12-01: 78% (High)',
      }),
    });

    const listRes = await respond('dehradun parking', 'list_to_pred_sess');
    await respond('4 wheeler', 'list_to_pred_sess', null, {
      action: {
        action: 'select_vehicle_for_search',
        vehicleType: 'fourWheeler',
        searchType: 'parking_recommendations',
        searchId: listRes.card.search_id,
      },
    });
    const venuesRes = await respond('ISBT', 'list_to_pred_sess');
    expect(venuesRes.answer).toMatch(/just tell me the name/i);
    expect(venuesRes.card?.follow_up_prompt).toMatch(/just tell me the name/i);

    const afterVenue = await respond('Aakash Parking', 'list_to_pred_sess');
    expect(afterVenue.source).toBe('ml_prediction');
    expect(afterVenue.card?.type).toBe('future_prediction_card');
    expect(afterVenue.answer).toMatch(/booking your slot in advance through the app/i);
    expect(afterVenue.answer).not.toMatch(/arriving early/i);

    const afterTime = await respond('5 pm', 'list_to_pred_sess');
    expect(afterTime.source).toBe('ml_prediction');
    expect(afterTime.card?.type).toBe('future_prediction_card');
    expect(afterTime.data.forecast_for).toMatch(/17:00 IST/);

    fetchSpy.mockRestore();
  });

  it('answers specific amenity/pink-parking questions with direct Yes/No text for both follow-ups and direct venue queries', async () => {
    // Follow-up with venue in context
    const general = await respond('facilities in Aakash Parking', 'specific_amenity_sess');
    expect(general.card?.type).toBe('venue_information_card');

    const followUpEv = await respond('is ev charging available?', 'specific_amenity_sess');
    expect(followUpEv.matchedIntent).toBe('parking_insight:venue_amenities');
    expect(followUpEv.card).toBeNull();
    expect(followUpEv.answer).toMatch(/^(Yes|No), \*\*EV Charging\*\* is (not )?available at \*\*Aakash Parking\*\*/i);

    const directPink = await respond('is pink parking available in Aakash Parking?', 'direct_pink_sess');
    expect(directPink.matchedIntent).toBe('parking_insight:venue_amenities');
    expect(directPink.card).toBeNull();
    expect(directPink.answer).toMatch(/^(Yes|No), \*\*Pink Parking\*\* is (not )?available at \*\*Aakash Parking\*\*/i);
  });

  it('compares venues on "which is better <A> or <B>" even when a venue title has parenthetical tags like "(Test)"', async () => {
    const q = understandParkingQuery('which is better aakash parking or new era parking');
    expect(q.intent).toBe('parking_comparison');

    const newEraVenue = {
      _id: new mongoose.Types.ObjectId(),
      parkingId: 'PYV-NEWERA',
      title: 'New era parking (Test)',
      address: { city: 'Dehradun', street: 'Rajpur Road' },
      isOnline: true,
      status: 'active',
      totalSpots: 20,
      vehicleSpots: { twoWheeler: 14, fourWheeler: 6 },
      pricing: { twoWheeler: { hourly: 1 }, fourWheeler: { hourly: 1 } },
      amenities: ['charging'],
    };
    const aakashVenue = {
      _id: new mongoose.Types.ObjectId(),
      parkingId: 'PYV-J4CLNR',
      title: 'Aakash Parking',
      address: { city: 'Dehradun', street: 'ISBT Flyover' },
      isOnline: true,
      status: 'active',
      totalSpots: 170,
      vehicleSpots: { twoWheeler: 100, fourWheeler: 50 },
      pricing: { twoWheeler: { hourly: 1 }, fourWheeler: { hourly: 1 } },
      amenities: ['cctv', 'security'],
    };

    const findSpy = vi.spyOn(ParkingSpace, 'find').mockImplementation(() => ({
      select: () => ({
        lean: async () => [aakashVenue, newEraVenue],
      }),
    }));
    const batchSpy = vi.spyOn(availabilityService, 'getAvailabilityForSpaces').mockResolvedValue(
      new Map([
        [aakashVenue._id.toString(), { capacity: 170, occupied: 1, available: 169, vehicleAvailability: { twoWheeler: 99, fourWheeler: 50 }, vehicleOccupied: { twoWheeler: 1, fourWheeler: 0 } }],
        [newEraVenue._id.toString(), { capacity: 20, occupied: 0, available: 20, vehicleAvailability: { twoWheeler: 14, fourWheeler: 6 }, vehicleOccupied: { twoWheeler: 0, fourWheeler: 0 } }],
      ])
    );

    const res = await respond('which is better aakash parking or new era parking', 'compare_better_sess');
    expect(res.matchedIntent).toBe('parking_insight:parking_comparison');
    expect(res.card?.type).toBe('parking_comparison_card');
    expect(res.card?.comparison?.length).toBe(2);
    expect(res.card?.comparison?.[0]?.is_best_overall).toBe(true);
    expect(res.card?.recommendation).toMatch(/better overall/i);

    const shortRes = await respond('which is better in aakash and new era parking', 'compare_better_sess');
    expect(shortRes.matchedIntent).toBe('parking_insight:parking_comparison');
    expect(shortRes.card?.type).toBe('parking_comparison_card');
    expect(shortRes.card?.comparison?.length).toBe(2);

    findSpy.mockRestore();
    batchSpy.mockRestore();
  });

  it('returns vehicle-tailored booking guidance with direct booking button for "how to book <venue>"', async () => {
    await respond('how many car slots at aakash parking', 'book_guide_sess');
    const res = await respond('how to book aakash parking', 'book_guide_sess');
    expect(res.matchedIntent).toBe('parking_insight:booking_guidance');
    expect(res.card?.type).toBe('booking_guidance_card');
    expect(res.card?.vehicle_type).toBe('fourWheeler');
    expect(res.card?.handoff_url).toMatch(/\/parking-details\/.*\?vehicleType=fourWheeler/);
    expect(res.card?.cta_label).toMatch(/Book 4W at Aakash Parking/i);
    expect(res.card?.steps?.length).toBe(3);
  });

  it('supports Hinglish across booking, cheapest search, comparison, amenities, future predictions, and clean fallback', async () => {
    const qBook = understandParkingQuery('car ki parking ko book kaise kare');
    expect(qBook.intent).toBe('booking_guidance');
    expect(qBook.vehicle_type).toBe('fourWheeler');

    const qCheap = understandParkingQuery('sasti car parking konsi hai dehradun mein');
    expect(qCheap.intent).toBe('parking_search');
    expect(qCheap.entities.city).toBe('Dehradun');
    expect(qCheap.entities.sort_by).toBe('price_asc');
    expect(qCheap.vehicle_type).toBe('fourWheeler');

    const qComp = understandParkingQuery('aakash parking and new era parking m achi konsi hai');
    expect(qComp.intent).toBe('parking_comparison');

    const qListComp = understandParkingQuery('konsi achi hai inme se', {
      last_search_results: [
        { parking_id: 'PYV-J4CLNR', parking_name: 'Aakash Parking' },
        { parking_id: 'PYV-CENFYZ', parking_name: 'Dehradun T11' },
      ],
    });
    expect(qListComp.intent).toBe('parking_comparison');

    const qAmen = understandParkingQuery('kya yahan ev charging suvidha hai?');
    expect(qAmen.intent).toBe('venue_amenities');
    expect(qAmen.entities.amenities).toEqual(['charging']);

    const qFuture = understandParkingQuery('somwar ko bheed hogi kya');
    expect(qFuture.intent).toBe('future_prediction');

    // Clean Hinglish & English clarification fallback without greeting hallucination on "hai"
    const unkHi = await respond('yeh random baat hai samjhao', 'unk_hi_sess');
    expect(unkHi.matchedIntent).toBe('fallback');
    expect(unkHi.answer).toMatch(/samajh nahi aaya/i);

    const unkEn = await respond('blabla xyzzy unknown query', 'unk_en_sess');
    expect(unkEn.matchedIntent).toBe('fallback');
    expect(unkEn.answer).toMatch(/didn't quite understand/i);
  });

  it('replies in Hinglish when the user asks in Hinglish across search, amenities, comparison, and booking', async () => {
    // 1. Hinglish city + date + Scorpio -> asks area in Hinglish
    const cityQ = await respond('scorpio parking 5 december ko dehradun m', 'hi_reply_sess');
    expect(cityQ.answer).toMatch(/kis area ya landmark ke paas/i);

    // 2. Hinglish cheapest search -> Hinglish follow-up prompt
    const cheapHi = await respond('sasti car parking konsi hai dehradun mein', 'hi_cheap_sess');
    expect(cheapHi.card?.follow_up_prompt).toMatch(/Agar upar di gayi kisi parking/i);

    // 3. Hinglish Yes/No amenity check
    await respond('facilities in Aakash Parking', 'hi_amen_sess');
    const amenHi = await respond('kya yahan ev charging hai?', 'hi_amen_sess');
    expect(amenHi.answer).toMatch(/^(Haan|Nahi), \*\*EV Charging\*\*/i);

    // 4. Hinglish booking guidance with venue in context
    const bookHi = await respond('car ki parking ko book kaise kare', 'hi_amen_sess');
    expect(bookHi.card?.type).toBe('booking_guidance_card');
    expect(bookHi.card?.title).toMatch(/Book Kaise Karein/i);
    expect(bookHi.card?.cta_label).toMatch(/par 4W Book Karein/i);
  });

  it('selects a listed venue with "yes <venue>" and parenthetical "(Test)" instead of repeating the search list', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        intent: 'occupancy',
        parking_id: 'PYV-SHANKAR',
        answer: 'Predicted occupancy: 45% (Moderate)',
      }),
    });

    const shankarVenue = {
      _id: new mongoose.Types.ObjectId(),
      parkingId: 'PYV-SHANKAR',
      title: 'shankar parking (Test)',
      address: { city: 'Dehradun', street: 'Rajpur Road' },
      isOnline: true,
      status: 'active',
      totalSpots: 15,
      vehicleSpots: { twoWheeler: 10, fourWheeler: 5 },
      pricing: { twoWheeler: { hourly: 1 }, fourWheeler: { hourly: 1 } },
      amenities: ['charging'],
    };

    const findSpy = vi.spyOn(ParkingSpace, 'find').mockImplementation(() => ({
      select: () => ({
        lean: async () => [shankarVenue],
      }),
    }));
    const findOneSpy = vi.spyOn(ParkingSpace, 'findOne').mockImplementation(() => ({
      lean: async () => shankarVenue,
    }));
    const batchSpy = vi.spyOn(availabilityService, 'getAvailabilityForSpaces').mockResolvedValue(
      new Map([
        [shankarVenue._id.toString(), { capacity: 15, occupied: 0, available: 15, vehicleAvailability: { twoWheeler: 10, fourWheeler: 5 }, vehicleOccupied: { twoWheeler: 0, fourWheeler: 0 } }],
      ])
    );

    const listRes = await respond('show only ev charging parking in dehradun for 4 wheeler', 'yes_venue_sess');
    expect(listRes.card?.type).toBe('parking_search_results_card');
    expect(listRes.data.vehicle_type).toBe('fourWheeler');

    const selected = await respond('yes shankar parking', 'yes_venue_sess');
    expect(selected.card?.type).toBe('future_prediction_card');
    expect(selected.parkingId).toBe('PYV-SHANKAR');

    fetchSpy.mockRestore();
    findSpy.mockRestore();
    findOneSpy.mockRestore();
    batchSpy.mockRestore();
  });

  it('answers "is it safe" and "is there a camera" using CCTV/security data or diplomatic fallback', async () => {
    const safeVenue = {
      _id: new mongoose.Types.ObjectId(),
      parkingId: 'PYV-SAFE01',
      title: 'Aakash Parking',
      address: { city: 'Dehradun', street: 'ISBT' },
      isOnline: true,
      status: 'active',
      totalSpots: 100,
      vehicleSpots: { twoWheeler: 50, fourWheeler: 50 },
      amenities: ['cctv', 'security'],
    };
    const basicVenue = {
      _id: new mongoose.Types.ObjectId(),
      parkingId: 'PYV-BASIC1',
      title: 'Shri Tepkeshver Mahadev Mandir',
      address: { city: 'Dehradun', street: 'Tapkeshwar' },
      isOnline: true,
      status: 'active',
      totalSpots: 500,
      vehicleSpots: { fourWheeler: 500 },
      amenities: [],
    };

    const findSpy = vi.spyOn(ParkingSpace, 'find').mockImplementation((filter = {}) => ({
      select: () => ({
        lean: async () => (filter.$or ? [basicVenue] : [safeVenue, basicVenue]),
      }),
    }));
    const findOneSpy = vi.spyOn(ParkingSpace, 'findOne').mockImplementation((filter = {}) => ({
      lean: async () => (filter.parkingId === 'PYV-BASIC1' ? basicVenue : safeVenue),
    }));
    const batchSpy = vi.spyOn(availabilityService, 'getAvailabilityForSpaces').mockResolvedValue(
      new Map([
        [basicVenue._id.toString(), { capacity: 500, occupied: 0, available: 500, vehicleAvailability: { fourWheeler: 500 }, vehicleOccupied: { fourWheeler: 0 } }],
      ])
    );

    // 1. Search yields single venue (basicVenue with no CCTV/security) -> diplomatic safety answer + No CCTV
    const startSearch = await respond('parking in dehradun', 'safety_sess');
    await respond('4 wheeler', 'safety_sess', null, {
      action: {
        action: 'select_vehicle_for_search',
        vehicleType: 'fourWheeler',
        searchType: 'parking_recommendations',
        searchId: startSearch.card.search_id,
      },
    });
    const oneList = await respond('tapkeshwar', 'safety_sess');
    expect(oneList.data.results.length).toBe(1);

    const safeBasic = await respond('is it safe', 'safety_sess');
    expect(safeBasic.matchedIntent).toBe('parking_insight:venue_amenities');
    expect(safeBasic.answer).toMatch(/active verified venue on ParkYourVehicle/i);

    const camBasic = await respond('is there a camera', 'safety_sess');
    expect(camBasic.matchedIntent).toBe('parking_insight:venue_amenities');
    expect(camBasic.answer).toMatch(/No, \*\*CCTV\*\* is not available/i);

    // 2. Venue with CCTV + Security -> positive safety answer
    const safeRes = await respond('is Aakash Parking safe?', 'safety_yes_sess');
    expect(safeRes.matchedIntent).toBe('parking_insight:venue_amenities');
    expect(safeRes.answer).toMatch(/Yes, \*\*Aakash Parking\*\* has safety measures listed.*CCTV \/ Camera.*Security/i);

    findSpy.mockRestore();
    findOneSpy.mockRestore();
    batchSpy.mockRestore();
  });

  it('uses local validated *_stats.json fallback when FastAPI/Python ML is offline for today prediction', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('ECONNREFUSED'));
    const res = await respond('What will occupancy look like tomorrow at Aakash Parking?', 'local_stats_fallback_sess');
    expect(res.source).toBe('ml_prediction');
    expect(res.card?.type).toBe('future_prediction_card');
    expect(res.error).toBeNull();
    fetchSpy.mockRestore();
  });

  it('routes any listed venue name ("new era parking") into prediction using the search date (2026-12-10)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        intent: 'occupancy',
        parking_id: 'PYV-J4CLNR',
        answer: 'Predicted occupancy on 2026-12-10: 32% (Low)',
      }),
    });

    const newEra = {
      _id: new mongoose.Types.ObjectId(),
      parkingId: 'PYV-J4CLNR',
      title: 'New era parking (Test)',
      address: { city: 'Dehradun', street: 'Rajpur Road' },
      isOnline: true,
      status: 'active',
      totalSpots: 20,
      vehicleSpots: { twoWheeler: 14, fourWheeler: 6 },
      pricing: { twoWheeler: { hourly: 1 }, fourWheeler: { hourly: 1 } },
      amenities: ['charging'],
    };

    const findSpy = vi.spyOn(ParkingSpace, 'find').mockImplementation(() => ({
      select: () => ({
        lean: async () => [newEra],
      }),
    }));
    const findOneSpy = vi.spyOn(ParkingSpace, 'findOne').mockImplementation(() => ({
      lean: async () => newEra,
    }));
    const batchSpy = vi.spyOn(availabilityService, 'getAvailabilityForSpaces').mockResolvedValue(
      new Map([
        [newEra._id.toString(), { capacity: 20, occupied: 0, available: 20, vehicleAvailability: { twoWheeler: 14, fourWheeler: 6 }, vehicleOccupied: { twoWheeler: 0, fourWheeler: 0 } }],
      ])
    );

    const listRes = await respond('tell me about cheap ev charging parking for the scorpio in december 10', 'ev_date_follow_sess');
    expect(listRes.card?.type).toBe('parking_search_results_card');

    const follow = await respond('new era parking', 'ev_date_follow_sess');
    expect(follow.source).toBe('ml_prediction');
    expect(follow.card?.type).toBe('future_prediction_card');
    expect(follow.data?.forecast_for).toMatch(/2026-12-10/);

    fetchSpy.mockRestore();
    findSpy.mockRestore();
    findOneSpy.mockRestore();
    batchSpy.mockRestore();
  });
});
