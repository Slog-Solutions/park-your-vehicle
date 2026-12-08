import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import mongoose from 'mongoose';
import ParkingSpace from '../../models/ParkingSpace.js';
import SystemConfig from '../../models/SystemConfig.js';
import * as availabilityService from '../../services/availabilityService.js';
import {
  extractVehicleCategories,
  resolveVehicleCategory,
} from '../../config/vehicleCategories.js';
import {
  getParkingAvailability,
  getVehicleAvailability,
  resolveParkingVenue,
  searchAvailableParkings,
} from '../../services/parkingAvailability.service.js';
import {
  askParkingInsights,
  isParkingInsightsQuery,
} from '../../services/parkingInsightsChat.service.js';
import {
  clearParkingContext,
  getParkingContext,
  updateParkingContext,
} from '../../services/conversationContext.service.js';
import { respond } from '../../services/ai.service.js';

describe('Phase 1 — Vehicle Category Resolver', () => {
  it('resolves 2W, 4W, and HEAVY aliases to canonical DB categories', () => {
    expect(resolveVehicleCategory('scooter')).toBe('twoWheeler');
    expect(resolveVehicleCategory('How many scooty slots?')).toBe('twoWheeler');
    expect(resolveVehicleCategory('2W')).toBe('twoWheeler');
    expect(resolveVehicleCategory('car parking')).toBe('fourWheeler');
    expect(resolveVehicleCategory('4 wheeler')).toBe('fourWheeler');
    expect(resolveVehicleCategory('carks')).toBe('fourWheeler');
    expect(resolveVehicleCategory('truck')).toBe('heavyWheeler');
    expect(resolveVehicleCategory('heavy vehicle')).toBe('heavyWheeler');
  });

  it('does not classify generic "vehicle" or multi-category text as a single category', () => {
    expect(resolveVehicleCategory('how many vehicle slots')).toBeNull();
    expect(resolveVehicleCategory('bikes or cars')).toBeNull();
    expect(extractVehicleCategories('bikes or cars')).toEqual(['twoWheeler', 'fourWheeler']);
  });
});

describe('Phase 1 — Live Vehicle Availability Service & Routing', () => {
  const venueA = {
    _id: new mongoose.Types.ObjectId('65f000000000000000000001'),
    parkingId: 'PYV-VENUEA',
    title: 'Venue A',
    isOnline: true,
    isDeleted: false,
    status: 'active',
    totalSpots: 120,
    vehicleSpots: { twoWheeler: 100, fourWheeler: 20, heavyWheeler: 0 },
  };

  const venueB = {
    _id: new mongoose.Types.ObjectId('65f000000000000000000002'),
    parkingId: 'PYV-VENUEB',
    title: 'Central Plaza Parking',
    isOnline: true,
    isDeleted: false,
    status: 'active',
    totalSpots: 50,
    vehicleSpots: { twoWheeler: 30, fourWheeler: 20, heavyWheeler: 0 },
  };

  const venueC = {
    _id: new mongoose.Types.ObjectId('65f000000000000000000003'),
    parkingId: 'PYV-VENUEC',
    title: 'Central Market Parking',
    isOnline: true,
    isDeleted: false,
    status: 'active',
    totalSpots: 40,
    vehicleSpots: { twoWheeler: 20, fourWheeler: 20, heavyWheeler: 0 },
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
  });

  afterEach(() => {
    Object.defineProperty(mongoose.connection, 'readyState', {
      configurable: true,
      value: originalReadyState,
    });
    vi.restoreAllMocks();
  });

  it('returns live 2W availability using getAvailability', async () => {
    vi.spyOn(availabilityService, 'getAvailability').mockResolvedValue({
      parking: venueA,
      capacity: 100,
      occupied: 65,
      available: 35,
    });

    const res = await getVehicleAvailability({ space: venueA, vehicleType: 'scooter' });
    expect(res.source).toBe('mongodb_live');
    expect(res.vehicle_type).toBe('twoWheeler');
    expect(res.vehicle_code).toBe('2W');
    expect(res.total_slots).toBe(100);
    expect(res.occupied_slots).toBe(65);
    expect(res.available_slots).toBe(35);
    expect(res.availability_status).toBe('available');
    expect(res.as_of).toMatch(/\+05:30$/);
  });

  it('represents zero availability explicitly as "full"', async () => {
    vi.spyOn(availabilityService, 'getAvailability').mockResolvedValue({
      parking: venueA,
      capacity: 20,
      occupied: 20,
      available: 0,
    });

    const res = await getVehicleAvailability({ space: venueA, vehicleType: 'car' });
    expect(res.available_slots).toBe(0);
    expect(res.availability_status).toBe('full');
  });

  it('marks unconfigured vehicle categories as unsupported instead of 0/full', async () => {
    const res = await getVehicleAvailability({ space: venueA, vehicleType: 'truck' });
    expect(res.supported).toBe(false);
    expect(res.availability_status).toBe('unsupported');
  });

  it('returns all supported categories when no category is specified', async () => {
    vi.spyOn(availabilityService, 'getAvailability').mockImplementation(async (_space, opts) => {
      if (opts.vehicleType === 'twoWheeler') {
        return { capacity: 100, occupied: 65, available: 35 };
      }
      return { capacity: 20, occupied: 12, available: 8 };
    });

    const res = await getParkingAvailability({ space: venueA });
    expect(res.has_category_breakdown).toBe(true);
    expect(res.categories).toHaveLength(2);
    expect(res.total_slots).toBe(120);
    expect(res.occupied_slots).toBe(77);
    expect(res.available_slots).toBe(43);
  });

  it('detects ambiguous venue names instead of guessing', async () => {
    vi.spyOn(ParkingSpace, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([venueB, venueC]),
      }),
    });

    const res = await resolveParkingVenue({ query: 'Central parking slots' });
    expect(res.status).toBe('ambiguous');
    expect(res.candidates).toHaveLength(2);
  });

  it('routes current scooter availability question to mongodb_live without calling ML', async () => {
    vi.spyOn(ParkingSpace, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([venueA]),
      }),
    });
    vi.spyOn(availabilityService, 'getAvailability').mockResolvedValue({
      parking: venueA,
      capacity: 100,
      occupied: 65,
      available: 35,
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const res = await askParkingInsights('How many scooter slots are available at Venue A?');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(res.success).toBe(true);
    expect(res.source).toBe('mongodb_live');
    expect(res.intent).toBe('vehicle_availability');
    expect(res.data.vehicle_type).toBe('twoWheeler');
    expect(res.data.available_slots).toBe(35);
    expect(res.card?.type).toBe('vehicle_availability_card');
    expect(res.answer).toContain('35');
  });

  it('routes capacity question to vehicle_capacity intent', async () => {
    vi.spyOn(ParkingSpace, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([venueA]),
      }),
    });
    vi.spyOn(availabilityService, 'getAvailability').mockResolvedValue({
      parking: venueA,
      capacity: 20,
      occupied: 5,
      available: 15,
    });

    const res = await askParkingInsights('What is the total car parking capacity at Venue A?');
    expect(res.success).toBe(true);
    expect(res.intent).toBe('vehicle_capacity');
    expect(res.source).toBe('mongodb_live');
    expect(res.data.total_slots).toBe(20);
  });

  it('returns LIVE_DATA_UNAVAILABLE when MongoDB is disconnected instead of fabricating ML fallback', async () => {
    Object.defineProperty(mongoose.connection, 'readyState', {
      configurable: true,
      get: () => 0,
    });

    const res = await askParkingInsights('How many car slots are available at Venue A?');
    expect(res.success).toBe(false);
    expect(res.error?.code).toBe('LIVE_DATA_UNAVAILABLE');
    expect(res.source).toBe('mongodb_live');
  });

  it('protects support queries from being captured by parking insights', () => {
    expect(isParkingInsightsQuery('payment failed and money deducted')).toBe(false);
    expect(isParkingInsightsQuery('How many scooter slots are available at Venue A?')).toBe(true);
    expect(isParkingInsightsQuery('Find parking venues where scooters are available')).toBe(true);
  });

  it('searches across active venues in batch, filters by vehicle category & minimumAvailable, and sorts deterministically', async () => {
    const spaces = [
      { ...venueA, address: { city: 'Dehradun' }, pricing: { hourly: { twoWheeler: { slabs: [{ price: 15 }] } } } },
      { ...venueB, address: { city: 'Dehradun' }, pricing: { hourly: { twoWheeler: { slabs: [{ price: 20 }] } } } },
      { ...venueC, address: { city: 'Haridwar' }, pricing: {} },
    ];
    vi.spyOn(ParkingSpace, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue(spaces),
      }),
    });

    const batchSpy = vi.spyOn(availabilityService, 'getAvailabilityForSpaces').mockResolvedValue(
      new Map([
        [venueA._id.toString(), { capacity: 120, occupied: 80, available: 40, vehicleAvailability: { twoWheeler: 35, fourWheeler: 5 }, vehicleOccupied: { twoWheeler: 65, fourWheeler: 15 } }],
        [venueB._id.toString(), { capacity: 50, occupied: 10, available: 40, vehicleAvailability: { twoWheeler: 25, fourWheeler: 15 }, vehicleOccupied: { twoWheeler: 5, fourWheeler: 5 } }],
        [venueC._id.toString(), { capacity: 40, occupied: 40, available: 0, vehicleAvailability: { twoWheeler: 0, fourWheeler: 0 }, vehicleOccupied: { twoWheeler: 20, fourWheeler: 20 } }],
      ])
    );

    const res = await askParkingInsights('Find venues with at least 20 two-wheeler slots');
    expect(batchSpy).toHaveBeenCalledTimes(1);
    expect(res.success).toBe(true);
    expect(res.intent).toBe('parking_search');
    expect(res.source).toBe('mongodb_live');
    expect(res.data.total_matches).toBe(2);
    expect(res.data.results.map((r) => r.parking_name)).toEqual(['Venue A', 'Central Plaza Parking']);
    expect(res.data.results[0].hourly_rate).toBe(15);
    expect(res.card?.type).toBe('parking_search_results_card');
  });

  it('returns explicit empty-results state when no venues meet search criteria', async () => {
    vi.spyOn(ParkingSpace, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([venueA]),
      }),
    });
    vi.spyOn(availabilityService, 'getAvailabilityForSpaces').mockResolvedValue(
      new Map([
        [venueA._id.toString(), { capacity: 120, occupied: 120, available: 0, vehicleAvailability: { twoWheeler: 0, fourWheeler: 0, heavyWheeler: 0 }, vehicleOccupied: { twoWheeler: 100, fourWheeler: 20, heavyWheeler: 0 } }],
      ])
    );

    const res = await searchAvailableParkings({ vehicleType: 'heavy', minimumAvailable: 1 });
    expect(res.total_matches).toBe(0);
    expect(res.results).toEqual([]);

    const chatRes = await askParkingInsights('Are there any venues with available heavy-vehicle parking?');
    expect(chatRes.success).toBe(true);
    expect(chatRes.intent).toBe('parking_search');
    expect(chatRes.data.results).toEqual([]);
    expect(chatRes.card?.type).toBe('parking_search_results_card');
  });

  it('returns authoritative venue information and represents missing fields honestly', async () => {
    const detailedVenue = {
      ...venueA,
      registrationType: 'permanent',
      amenities: ['cctv', 'security'],
      pinkParking: false,
      parkingType: 'private',
      pricing: {
        hourly: {
          twoWheeler: { slabs: [{ price: 15 }] },
          fourWheeler: { slabs: [{ price: 40 }] },
        },
      },
    };
    vi.spyOn(ParkingSpace, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([detailedVenue]),
      }),
    });

    const res = await askParkingInsights('What are the parking charges and opening hours at Venue A?');
    expect(res.success).toBe(true);
    expect(res.intent).toBe('venue_information');
    expect(res.source).toBe('venue_database');
    expect(res.data.address).toBe('Not listed in app data');
    expect(res.data.supported_categories).toHaveLength(2);
    expect(res.data.supported_categories[0].hourly_rate).toBe('₹15/hr');
    expect(res.card?.type).toBe('venue_information_card');
  });

  it('compares two named venues on a consistent live timestamp and metric', async () => {
    vi.spyOn(ParkingSpace, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([venueA, venueB]),
      }),
    });
    vi.spyOn(availabilityService, 'getAvailabilityForSpaces').mockResolvedValue(
      new Map([
        [venueA._id.toString(), { capacity: 120, occupied: 70, available: 50, vehicleAvailability: { fourWheeler: 8 }, vehicleOccupied: { fourWheeler: 12 } }],
        [venueB._id.toString(), { capacity: 50, occupied: 10, available: 40, vehicleAvailability: { fourWheeler: 15 }, vehicleOccupied: { fourWheeler: 5 } }],
      ])
    );

    const res = await askParkingInsights('Compare Venue A and Central Plaza Parking for car parking');
    expect(res.success).toBe(true);
    expect(res.intent).toBe('parking_comparison');
    expect(res.source).toBe('mongodb_live');
    expect(res.as_of).toMatch(/\+05:30$/);
    expect(res.data.items).toHaveLength(2);
    expect(res.data.items[0].parking_name).toBe('Central Plaza Parking');
    expect(res.data.items[0].available_slots).toBe(15);
    expect(res.card?.type).toBe('parking_comparison_card');
  });
});

describe('Phase 4 — Conversation Context & Multi-Turn Follow-ups', () => {
  const venueA = {
    _id: new mongoose.Types.ObjectId('65f000000000000000000001'),
    parkingId: 'PYV-VENUEA',
    title: 'Venue A',
    isOnline: true,
    isDeleted: false,
    status: 'active',
    totalSpots: 120,
    vehicleSpots: { twoWheeler: 100, fourWheeler: 20, heavyWheeler: 0 },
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
  });

  afterEach(async () => {
    Object.defineProperty(mongoose.connection, 'readyState', {
      configurable: true,
      value: originalReadyState,
    });
    await clearParkingContext('sess_user_a');
    await clearParkingContext('sess_user_b');
    vi.restoreAllMocks();
  });

  it('scopes context per session and supports partial updates and reset', async () => {
    await updateParkingContext('sess_user_a', {
      parking_id: 'PYV-VENUEA',
      parking_name: 'Venue A',
      vehicle_type: 'twoWheeler',
      time_mode: 'current',
    });
    await updateParkingContext('sess_user_b', {
      parking_id: 'PYV-VENUEB',
      vehicle_type: 'fourWheeler',
    });

    const ctxA = await getParkingContext('sess_user_a');
    const ctxB = await getParkingContext('sess_user_b');
    expect(ctxA.parking_id).toBe('PYV-VENUEA');
    expect(ctxB.parking_id).toBe('PYV-VENUEB');

    await clearParkingContext('sess_user_a');
    expect((await getParkingContext('sess_user_a')).parking_id).toBeNull();
    expect((await getParkingContext('sess_user_b')).parking_id).toBe('PYV-VENUEB');
  });

  it('resolves "What about cars?" using previous venue and switches to 4W live availability', async () => {
    vi.spyOn(ParkingSpace, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([venueA]),
      }),
    });
    vi.spyOn(ParkingSpace, 'findOne').mockReturnValue({
      lean: vi.fn().mockResolvedValue(venueA),
    });
    vi.spyOn(availabilityService, 'getAvailability').mockImplementation(async (_space, opts) => {
      if (opts.vehicleType === 'twoWheeler') return { capacity: 100, occupied: 65, available: 35 };
      return { capacity: 20, occupied: 12, available: 8 };
    });

    const turn1 = await respond('How many scooter slots are available at Venue A?', 'sess_user_a');
    expect(turn1.parkingId).toBe('PYV-VENUEA');
    expect(turn1.data.available_slots).toBe(35);

    const turn2 = await respond('What about cars?', 'sess_user_a');
    expect(turn2.parkingId).toBe('PYV-VENUEA');
    expect(turn2.source).toBe('mongodb_live');
    expect(turn2.data.vehicle_type).toBe('fourWheeler');
    expect(turn2.data.available_slots).toBe(8);
  });

  it('switches to ML prediction mode for "What about tomorrow at 6 PM?" and labels it as an estimate', async () => {
    vi.spyOn(ParkingSpace, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([venueA]),
      }),
    });
    vi.spyOn(availabilityService, 'getAvailability').mockResolvedValue({
      capacity: 100,
      occupied: 65,
      available: 35,
    });

    await respond('How many scooter slots are available at Venue A?', 'sess_user_a');

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        answer: 'Tomorrow (Sunday) at 6 PM: ~72% occupancy.',
        intent: 'occupancy',
        confidence: 'high',
        parking_id: 'PYV-VENUEA',
      }),
    });

    const turn3 = await respond('What about tomorrow at 6 PM?', 'sess_user_a');
    expect(turn3.source).toBe('ml_prediction');
    expect(turn3.parkingId).toBe('PYV-VENUEA');
    expect(turn3.answer).toMatch(/prediction|estimate/i);
  });
});

describe('Phase 5 — Booking Guidance & Safe Handoff', () => {
  const venueA = {
    _id: new mongoose.Types.ObjectId('65f000000000000000000001'),
    parkingId: 'PYV-VENUEA',
    title: 'Venue A',
    isOnline: true,
    isDeleted: false,
    status: 'active',
    totalSpots: 120,
    vehicleSpots: { twoWheeler: 100, fourWheeler: 20, heavyWheeler: 0 },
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
  });

  afterEach(() => {
    Object.defineProperty(mongoose.connection, 'readyState', {
      configurable: true,
      value: originalReadyState,
    });
    vi.restoreAllMocks();
  });

  it('answers booking guidance without creating a reservation', async () => {
    const res = await askParkingInsights('How do I book a slot here?');
    expect(res.success).toBe(true);
    expect(res.intent).toBe('booking_guidance');
    expect(res.answer).toMatch(/revalidates live slot availability/i);
  });

  it('revalidates live availability before returning a booking handoff card', async () => {
    vi.spyOn(ParkingSpace, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([venueA]),
      }),
    });
    vi.spyOn(availabilityService, 'getAvailability').mockResolvedValue({
      parking: venueA,
      capacity: 20,
      occupied: 12,
      available: 8,
    });

    const res = await askParkingInsights('Book one of the available car slots at Venue A');
    expect(res.success).toBe(true);
    expect(res.intent).toBe('booking_handoff');
    expect(res.data.can_proceed).toBe(true);
    expect(res.data.handoff_url).toBe(`/parking-details/${venueA._id.toString()}?vehicleType=fourWheeler`);
    expect(res.card?.type).toBe('booking_handoff_card');
  });

  it('blocks handoff when live availability is 0', async () => {
    vi.spyOn(ParkingSpace, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([venueA]),
      }),
    });
    vi.spyOn(availabilityService, 'getAvailability').mockResolvedValue({
      parking: venueA,
      capacity: 20,
      occupied: 20,
      available: 0,
    });

    const res = await askParkingInsights('Book a car slot at Venue A');
    expect(res.success).toBe(true);
    expect(res.intent).toBe('booking_handoff');
    expect(res.data.can_proceed).toBe(false);
    expect(res.card).toBeUndefined();
    expect(res.answer).toMatch(/0 available slots/i);
  });
});

describe('Phase 6 — Future Predictions & Category Limitations', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('labels future vehicle-specific queries as estimates and discloses category-count limitation', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        answer: 'Tomorrow at 6 PM: ~75% overall occupancy.',
        intent: 'slots_full_check',
        confidence: 'high',
        parking_id: 'PYV-VENUEA',
      }),
    });

    const res = await askParkingInsights('Will Venue A have car parking available tomorrow at 6 PM?');
    expect(res.source).toBe('ml_prediction');
    expect(res.card?.type).toBe('future_prediction_card');
    expect(res.card?.limitation).toMatch(/four-wheeler \(4W\) free-slot counts are not available/i);
    expect(res.answer).toMatch(/ML estimate, not guaranteed or live availability/i);
    expect(res.answer).toMatch(/not available/i);
  });
});

describe('Phase 7 — Hardening, Error Handling & Privacy-Safe Observability', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('handles unexpected DB exceptions gracefully without throwing or fabricating data', async () => {
    vi.spyOn(mongoose.connection, 'readyState', 'get').mockReturnValue(1);
    vi.spyOn(ParkingSpace, 'find').mockImplementation(() => {
      throw new Error('MongoDB socket timeout');
    });

    const res = await askParkingInsights('How many scooter slots are available at Venue A?');
    expect(res.success).toBe(false);
    expect(res.intent).toBe('error');
    expect(res.error?.code).toBe('INTERNAL_ERROR');
    expect(res.answer).toMatch(/could not complete/i);
  });
});
