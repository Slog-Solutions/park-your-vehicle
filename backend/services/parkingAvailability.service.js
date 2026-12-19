/**
 * parkingAvailability.service.js
 * ==============================
 * Authoritative live availability & venue-resolution service for the chatbot.
 *
 * Reuses `getAvailability` from `availabilityService.js` as the single source
 * of truth so chatbot counts always match the booking/hold capacity gates.
 */

import mongoose from 'mongoose';
import ParkingSpace from '../models/ParkingSpace.js';
import SystemConfig from '../models/SystemConfig.js';
import { getAvailability, getAvailabilityForSpaces } from './availabilityService.js';
import { getParkingSpaces } from './parkingSearch.service.js';
import {
  CANONICAL_VEHICLE_TYPES,
  getVehicleCategoryMeta,
  resolveVehicleCategory,
} from '../config/vehicleCategories.js';
import { stringSimilarity } from './vehicleEntityResolver.service.js';

const ACTIVE_VENUE_FILTER = {
  isDeleted: { $ne: true },
  isOnline: true,
  status: { $in: ['submitted', 'approved', 'active'] },
};

const STOPWORDS = new Set([
  'parking', 'paid', 'space', 'spaces', 'spot', 'spots', 'slot', 'slots',
  'hub', 'center', 'centre', 'venue', 'the', 'and', 'for', 'in', 'at', 'of',
  'on', 'is', 'are', 'how', 'many', 'what', 'when', 'where', 'which', 'can',
  'park', 'my', 'available', 'availability', 'free', 'empty', 'open', 'left',
  'remaining', 'occupied', 'full', 'capacity', 'total', 'right', 'now', 'today',
  '2w', '4w', 'bike', 'bikes', 'scooter', 'scooters', 'scooty', 'car', 'cars',
  'two', 'four', 'wheeler', 'wheelers', 'heavy', 'vehicle', 'vehicles',
]);

export function formatIstTimestamp(date = new Date()) {
  const istMs = date.getTime() + 5.5 * 60 * 60 * 1000;
  const d = new Date(istMs);
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}+05:30`
  );
}

function cleanText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const VENUE_ALIASES = {
  akash: ['aakash', 'akash'],
  aakash: ['aakash', 'akash'],
  tapkeshwar: ['tapkeshwar', 'tepkeshver', 'tepkeshwar', 'tapkeshvar'],
  tepkeshver: ['tapkeshwar', 'tepkeshver', 'tepkeshwar', 'tapkeshvar'],
  tepkeshwar: ['tapkeshwar', 'tepkeshver', 'tepkeshwar', 'tapkeshvar'],
  tapkeshvar: ['tapkeshwar', 'tepkeshver', 'tepkeshwar', 'tapkeshvar'],
};

function expandAliasTokens(tokens) {
  const expanded = new Set(tokens);
  for (const t of tokens) {
    if (VENUE_ALIASES[t]) {
      for (const alt of VENUE_ALIASES[t]) expanded.add(alt);
    }
  }
  return Array.from(expanded);
}

function extractMeaningfulTokens(str) {
  const base = cleanText(str)
    .split(' ')
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
  return expandAliasTokens(base);
}

function hasConfiguredCategorySpots(space, vehicleType) {
  if (!space?.vehicleSpots) return false;
  const raw = space.vehicleSpots[vehicleType];
  return typeof raw === 'number' && raw > 0;
}

/**
 * Resolve a single active parking venue from query text, explicit parkingName,
 * or conversation contextParkingId.
 *
 * Returns:
 *   { status: 'matched', space }
 *   { status: 'ambiguous', candidates: Array<{ parking_id, mongo_id, parking_name }> }
 *   { status: 'not_found' }
 *   { status: 'db_unavailable' }
 */
export async function resolveParkingVenue({ query = '', parkingName = null, contextParkingId = null } = {}) {
  if (mongoose.connection.readyState !== 1) {
    return { status: 'db_unavailable' };
  }

  const searchText = [parkingName, query].filter(Boolean).join(' ').trim();
  const cleanedSearch = cleanText(searchText);

  // 1. Direct parkingId (e.g. PYV-APG9YB) or 24-hex Mongo _id match in query/override
  const pyvMatch = searchText.match(/\bPYV-[A-Z0-9]{4,8}\b/i);
  if (pyvMatch) {
    const byCode = await ParkingSpace.findOne({
      ...ACTIVE_VENUE_FILTER,
      parkingId: pyvMatch[0].toUpperCase(),
    }).lean();
    if (byCode) return { status: 'matched', space: byCode };
  }

  const hexMatch = searchText.match(/\b[a-f0-9]{24}\b/i);
  if (hexMatch && mongoose.Types.ObjectId.isValid(hexMatch[0])) {
    const byId = await ParkingSpace.findOne({
      ...ACTIVE_VENUE_FILTER,
      _id: hexMatch[0],
    }).lean();
    if (byId) return { status: 'matched', space: byId };
  }

  // 2. Fetch active venues and score title/token matches
  const spaces = await ParkingSpace.find(ACTIVE_VENUE_FILTER)
    .select('_id parkingId title description address totalSpots vehicleSpots slotMode walkInReservePercent pricing discount lateFeePerHour amenities pinkParking parkingType registrationType startDateTime endDateTime rating status isOnline')
    .lean();

  if (spaces.length > 0 && cleanedSearch) {
    const queryTokens = new Set(extractMeaningfulTokens(searchText));
    const scored = [];

    for (const space of spaces) {
      const titleClean = cleanText(space.title);
      if (!titleClean) continue;

      let score = 0;
      if (cleanedSearch === titleClean) {
        score = 1000 + titleClean.length;
      } else if (new RegExp(`(?:^|\\s)${titleClean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|\\s)`).test(cleanedSearch)) {
        score = 500 + titleClean.length;
      } else {
        const titleTokens = extractMeaningfulTokens(space.title);
        if (titleTokens.length > 0 && queryTokens.size > 0) {
          let overlap = 0;
          let fuzzyScore = 0;
          for (const t of titleTokens) {
            if (queryTokens.has(t)) {
              overlap++;
            } else if (t.length >= 5) {
              for (const qt of queryTokens) {
                if (qt.length >= 5) {
                  const sim = stringSimilarity(t, qt);
                  if (sim >= 0.8) {
                    fuzzyScore = Math.max(fuzzyScore, Math.round(sim * 85));
                  }
                }
              }
            }
          }
          if (overlap > 0) {
            const ratio = overlap / titleTokens.length;
            score = overlap * 100 + Math.round(ratio * 50);
          } else if (fuzzyScore > 0) {
            score = fuzzyScore;
          }
        }
      }

      if (score > 0) {
        scored.push({ space, score });
      }
    }

    if (scored.length > 0) {
      scored.sort((a, b) => b.score - a.score);
      const top = scored[0];
      // Ambiguity check: another venue has nearly identical score and isn't a clear substring winner
      const tied = scored.filter((item) => top.score - item.score <= 10 && top.score < 500);
      if (tied.length > 1) {
        return {
          status: 'ambiguous',
          candidates: tied.slice(0, 5).map((t) => ({
            parking_id: t.space.parkingId || t.space._id.toString(),
            mongo_id: t.space._id.toString(),
            parking_name: t.space.title,
          })),
        };
      }
      return { status: 'matched', space: top.space };
    }
  }

  // 3. Fallback to conversation contextParkingId if query didn't name a venue
  if (contextParkingId) {
    const ctxQuery = mongoose.Types.ObjectId.isValid(contextParkingId)
      ? { ...ACTIVE_VENUE_FILTER, _id: contextParkingId }
      : { ...ACTIVE_VENUE_FILTER, parkingId: String(contextParkingId).toUpperCase() };
    const ctxSpace = await ParkingSpace.findOne(ctxQuery).lean();
    if (ctxSpace) return { status: 'matched', space: ctxSpace };
  }

  return { status: 'not_found' };
}

/**
 * Get live availability for a single parking venue and a specific vehicle category.
 */
export async function getVehicleAvailability({ parkingId, space: spaceArg = null, vehicleType, atTime = null } = {}) {
  if (mongoose.connection.readyState !== 1) {
    const err = new Error('Live database unavailable');
    err.code = 'LIVE_DATA_UNAVAILABLE';
    throw err;
  }

  const canonical = resolveVehicleCategory(vehicleType);
  if (!canonical) {
    const err = new Error(`Unsupported or unspecified vehicle type: ${vehicleType}`);
    err.code = 'UNKNOWN_VEHICLE_CATEGORY';
    throw err;
  }

  let space = spaceArg;
  if (!space && parkingId) {
    const q = mongoose.Types.ObjectId.isValid(parkingId)
      ? { ...ACTIVE_VENUE_FILTER, _id: parkingId }
      : { ...ACTIVE_VENUE_FILTER, parkingId: String(parkingId).toUpperCase() };
    space = await ParkingSpace.findOne(q).lean();
  }
  if (!space) {
    const err = new Error('Parking space not found');
    err.code = 'VENUE_NOT_FOUND';
    throw err;
  }

  const meta = getVehicleCategoryMeta(canonical);
  const now = atTime ? new Date(atTime) : new Date();
  const asOf = formatIstTimestamp(now);
  const parkingCode = space.parkingId || space._id.toString();

  if (!hasConfiguredCategorySpots(space, canonical)) {
    return {
      parking_id: parkingCode,
      mongo_id: space._id.toString(),
      parking_name: space.title,
      vehicle_type: canonical,
      vehicle_code: meta.code,
      vehicle_label: meta.label,
      supported: false,
      total_slots: 0,
      occupied_slots: 0,
      available_slots: 0,
      availability_status: 'unsupported',
      as_of: asOf,
      source: 'mongodb_live',
    };
  }

  const config = await SystemConfig.findOne().lean();
  const avail = await getAvailability(space, {
    vehicleType: canonical,
    start: now,
    end: now,
    config,
  });

  const totalSlots = Number(avail?.capacity ?? 0);
  const occupiedSlots = Number(avail?.occupied ?? 0);
  const availableSlots = Number(avail?.available ?? 0);

  return {
    parking_id: parkingCode,
    mongo_id: space._id.toString(),
    parking_name: space.title,
    vehicle_type: canonical,
    vehicle_code: meta.code,
    vehicle_label: meta.label,
    supported: true,
    total_slots: totalSlots,
    occupied_slots: occupiedSlots,
    available_slots: availableSlots,
    availability_status: availableSlots > 0 ? 'available' : 'full',
    as_of: asOf,
    source: 'mongodb_live',
  };
}

/**
 * Get live availability for a parking venue across all supported vehicle categories.
 */
export async function getParkingAvailability({ parkingId, space: spaceArg = null, atTime = null } = {}) {
  if (mongoose.connection.readyState !== 1) {
    const err = new Error('Live database unavailable');
    err.code = 'LIVE_DATA_UNAVAILABLE';
    throw err;
  }

  let space = spaceArg;
  if (!space && parkingId) {
    const q = mongoose.Types.ObjectId.isValid(parkingId)
      ? { ...ACTIVE_VENUE_FILTER, _id: parkingId }
      : { ...ACTIVE_VENUE_FILTER, parkingId: String(parkingId).toUpperCase() };
    space = await ParkingSpace.findOne(q).lean();
  }
  if (!space) {
    const err = new Error('Parking space not found');
    err.code = 'VENUE_NOT_FOUND';
    throw err;
  }

  const now = atTime ? new Date(atTime) : new Date();
  const asOf = formatIstTimestamp(now);
  const parkingCode = space.parkingId || space._id.toString();
  const config = await SystemConfig.findOne().lean();

  const supportedTypes = CANONICAL_VEHICLE_TYPES.filter((vt) => hasConfiguredCategorySpots(space, vt));

  if (supportedTypes.length === 0) {
    const totalAvail = await getAvailability(space, { start: now, end: now, config });
    const totalSlots = Number(totalAvail?.capacity ?? space.totalSpots ?? 0);
    const occupiedSlots = Number(totalAvail?.occupied ?? 0);
    const availableSlots = Number(totalAvail?.available ?? 0);

    return {
      parking_id: parkingCode,
      mongo_id: space._id.toString(),
      parking_name: space.title,
      has_category_breakdown: false,
      total_slots: totalSlots,
      occupied_slots: occupiedSlots,
      available_slots: availableSlots,
      availability_status: availableSlots > 0 ? 'available' : 'full',
      categories: [],
      as_of: asOf,
      source: 'mongodb_live',
    };
  }

  const categoryResults = await Promise.all(
    supportedTypes.map(async (vt) => {
      const meta = getVehicleCategoryMeta(vt);
      const avail = await getAvailability(space, {
        vehicleType: vt,
        start: now,
        end: now,
        config,
      });
      const total = Number(avail?.capacity ?? 0);
      const occupied = Number(avail?.occupied ?? 0);
      const available = Number(avail?.available ?? 0);
      return {
        vehicle_type: vt,
        vehicle_code: meta.code,
        vehicle_label: meta.label,
        total_slots: total,
        occupied_slots: occupied,
        available_slots: available,
        availability_status: available > 0 ? 'available' : 'full',
      };
    })
  );

  const totalSlots = categoryResults.reduce((acc, c) => acc + c.total_slots, 0);
  const occupiedSlots = categoryResults.reduce((acc, c) => acc + c.occupied_slots, 0);
  const availableSlots = categoryResults.reduce((acc, c) => acc + c.available_slots, 0);

  return {
    parking_id: parkingCode,
    mongo_id: space._id.toString(),
    parking_name: space.title,
    has_category_breakdown: true,
    total_slots: totalSlots,
    occupied_slots: occupiedSlots,
    available_slots: availableSlots,
    availability_status: availableSlots > 0 ? 'available' : 'full',
    categories: categoryResults,
    as_of: asOf,
    source: 'mongodb_live',
  };
}

function extractVerifiedFirstHourPrice(space, canonical) {
  if (!canonical) return null;
  const slabs = space?.pricing?.hourly?.[canonical]?.slabs;
  if (!Array.isArray(slabs) || slabs.length === 0) return null;
  const price = slabs[0]?.price;
  return typeof price === 'number' && Number.isFinite(price) ? price : null;
}

/**
 * Search active parking venues with available capacity (used in Phase 2+).
 */
export async function searchAvailableParkings({
  vehicleType = null,
  minimumAvailable = 1,
  limit = 10,
  offset = 0,
  city = null,
  area = null,
  amenities = [],
  pinkParking = false,
  sortBy = null,
  atTime = null,
} = {}) {
  if (mongoose.connection.readyState !== 1) {
    const err = new Error('Live database unavailable');
    err.code = 'LIVE_DATA_UNAVAILABLE';
    throw err;
  }

  const canonical = vehicleType ? resolveVehicleCategory(vehicleType) : null;
  const now = atTime ? new Date(atTime) : new Date();
  const asOf = formatIstTimestamp(now);
  const safeLimit = Math.max(1, Math.min(25, Number(limit) || 10));
  const safeOffset = Math.max(0, Number(offset) || 0);
  const minAvail = Math.max(1, Number(minimumAvailable) || 1);

  const dbFilter = { ...ACTIVE_VENUE_FILTER };
  if (city && String(city).trim()) {
    dbFilter['address.city'] = { $regex: String(city).trim(), $options: 'i' };
  }
  if (area && String(area).trim()) {
    const areaRegex = { $regex: String(area).trim(), $options: 'i' };
    dbFilter.$or = [
      { title: areaRegex },
      { 'address.street': areaRegex },
      { 'address.city': areaRegex },
    ];
  }
  if (Array.isArray(amenities) && amenities.length > 0) {
    dbFilter.amenities = { $all: amenities };
  }
  if (pinkParking === true) {
    dbFilter.pinkParking = true;
  }

  const spaces = await ParkingSpace.find(dbFilter)
    .select('_id parkingId title address totalSpots vehicleSpots slotMode walkInReservePercent pricing amenities pinkParking parkingType')
    .lean();

  if (!spaces.length) {
    return {
      as_of: asOf,
      source: 'mongodb_live',
      total_matches: 0,
      pagination: { limit: safeLimit, offset: safeOffset, next_cursor: null },
      results: [],
    };
  }

  const config = await SystemConfig.findOne().lean();
  const availMap = await getAvailabilityForSpaces(spaces, { start: now, end: now, config });

  const allMatches = [];
  for (const space of spaces) {
    const avail = availMap.get(space._id.toString());
    if (!avail) continue;

    if (canonical) {
      if (!hasConfiguredCategorySpots(space, canonical)) continue;
      const free = Number(avail.vehicleAvailability?.[canonical] ?? 0);
      const total = Number(space.vehicleSpots?.[canonical] ?? 0);
      const occupied = Number(avail.vehicleOccupied?.[canonical] ?? 0);
      if (free < minAvail) continue;
      allMatches.push({
        parking_id: space.parkingId || space._id.toString(),
        mongo_id: space._id.toString(),
        parking_name: space.title,
        city: space.address?.city || null,
        address: [space.address?.street, space.address?.city].filter(Boolean).join(', ') || null,
        vehicle_type: canonical,
        vehicle_code: getVehicleCategoryMeta(canonical)?.code || canonical,
        total_slots: total,
        occupied_slots: occupied,
        available_slots: free,
        amenities: Array.isArray(space.amenities) ? space.amenities : [],
        pink_parking: Boolean(space.pinkParking),
        hourly_rate: extractVerifiedFirstHourPrice(space, canonical),
      });
    } else {
      const free = Number(avail.available ?? 0);
      if (free < minAvail) continue;
      allMatches.push({
        parking_id: space.parkingId || space._id.toString(),
        mongo_id: space._id.toString(),
        parking_name: space.title,
        city: space.address?.city || null,
        address: [space.address?.street, space.address?.city].filter(Boolean).join(', ') || null,
        vehicle_type: null,
        vehicle_code: null,
        total_slots: Number(avail.capacity ?? 0),
        occupied_slots: Number(avail.occupied ?? 0),
        available_slots: free,
        amenities: Array.isArray(space.amenities) ? space.amenities : [],
        pink_parking: Boolean(space.pinkParking),
        hourly_rate:
          sortBy === 'price_asc'
            ? extractVerifiedFirstHourPrice(space, 'fourWheeler') ??
              extractVerifiedFirstHourPrice(space, 'twoWheeler') ??
              extractVerifiedFirstHourPrice(space, 'heavy')
            : null,
      });
    }
  }

  let filteredMatches = allMatches;
  if (sortBy === 'price_asc') {
    const priced = allMatches.filter((m) => typeof m.hourly_rate === 'number');
    filteredMatches = priced.length > 0 ? priced : allMatches;
    filteredMatches.sort(
      (a, b) =>
        (a.hourly_rate ?? Number.MAX_SAFE_INTEGER) - (b.hourly_rate ?? Number.MAX_SAFE_INTEGER) ||
        b.available_slots - a.available_slots ||
        a.parking_name.localeCompare(b.parking_name)
    );
  } else {
    filteredMatches.sort((a, b) => b.available_slots - a.available_slots || a.parking_name.localeCompare(b.parking_name));
  }

  const page = filteredMatches.slice(safeOffset, safeOffset + safeLimit);
  const nextCursor = safeOffset + safeLimit < filteredMatches.length ? String(safeOffset + safeLimit) : null;

  return {
    as_of: asOf,
    source: 'mongodb_live',
    total_matches: filteredMatches.length,
    pagination: {
      limit: safeLimit,
      offset: safeOffset,
      next_cursor: nextCursor,
    },
    results: page,
  };
}

/**
 * Nearby geospatial parking search reusing parkingSearch.service.js (getParkingSpaces).
 */
export async function searchNearbyParkings({
  lat,
  lng,
  vehicleType = null,
  amenities = [],
  pinkParking = false,
  sortBy = null,
  radius = 10000,
  limit = 10,
} = {}) {
  if (mongoose.connection.readyState !== 1) {
    const err = new Error('Live database unavailable');
    err.code = 'LIVE_DATA_UNAVAILABLE';
    throw err;
  }

  const canonical = vehicleType ? resolveVehicleCategory(vehicleType) : null;
  const now = new Date();
  const asOf = formatIstTimestamp(now);
  const radiiToTry = [...new Set([Number(radius) || 10000, 25000, 50000])];
  const hasFilters = (Array.isArray(amenities) && amenities.length > 0) || pinkParking === true || sortBy === 'price_asc';
  const fetchLimit = hasFilters ? Math.max(limit, 50) : limit;

  let results = [];
  let usedRadius = radiiToTry[0];

  for (const r of radiiToTry) {
    usedRadius = r;
    const searchRes = await getParkingSpaces({
      query: {
        lat: String(lat),
        lng: String(lng),
        radius: String(r),
        ...(canonical ? { vehicleType: canonical } : {}),
        onlyAvailable: 'true',
        limit: String(fetchLimit),
      },
    });

    const spaces = Array.isArray(searchRes?.data)
      ? searchRes.data
      : Array.isArray(searchRes?.parkingSpaces)
      ? searchRes.parkingSpaces
      : [];
    const matched = [];

    for (const space of spaces) {
      if (Array.isArray(amenities) && amenities.length > 0) {
        const spaceAmenities = Array.isArray(space.amenities) ? space.amenities : [];
        if (!amenities.every((a) => spaceAmenities.includes(a))) continue;
      }
      if (pinkParking === true && space.pinkParking !== true) {
        continue;
      }

      if (canonical) {
        if (!hasConfiguredCategorySpots(space, canonical)) continue;
        const total = Number(space.vehicleSpots?.[canonical] ?? 0);
        const free = Number(space.availableVehicleSpots?.[canonical] ?? space.vehicleAvailability?.[canonical] ?? 0);
        const occupied = Math.max(0, total - free);
        if (free <= 0) continue;
        matched.push({
          parking_id: space.parkingId || space._id?.toString(),
          mongo_id: space._id?.toString(),
          parking_name: space.title,
          city: space.address?.city || null,
          address: [space.address?.street, space.address?.city].filter(Boolean).join(', ') || null,
          amenities: Array.isArray(space.amenities) ? space.amenities : [],
          pink_parking: Boolean(space.pinkParking),
          vehicle_type: canonical,
          vehicle_code: getVehicleCategoryMeta(canonical)?.code || canonical,
          total_slots: total,
          occupied_slots: occupied,
          available_slots: free,
          hourly_rate: extractVerifiedFirstHourPrice(space, canonical),
        });
      } else {
        const total = Number(space.totalSpots ?? 0);
        const free = Number(space.availableSpots ?? 0);
        const occupied = Math.max(0, total - free);
        if (free <= 0) continue;
        matched.push({
          parking_id: space.parkingId || space._id?.toString(),
          mongo_id: space._id?.toString(),
          parking_name: space.title,
          city: space.address?.city || null,
          address: [space.address?.street, space.address?.city].filter(Boolean).join(', ') || null,
          amenities: Array.isArray(space.amenities) ? space.amenities : [],
          pink_parking: Boolean(space.pinkParking),
          vehicle_type: null,
          vehicle_code: null,
          total_slots: total,
          occupied_slots: occupied,
          available_slots: free,
          hourly_rate:
            extractVerifiedFirstHourPrice(space, 'fourWheeler') ??
            extractVerifiedFirstHourPrice(space, 'twoWheeler') ??
            null,
        });
      }
    }

    if (matched.length > 0) {
      results = matched;
      break;
    }
  }

  if (sortBy === 'price_asc') {
    results.sort((a, b) => {
      const pa = typeof a.hourly_rate === 'number' ? a.hourly_rate : Number.POSITIVE_INFINITY;
      const pb = typeof b.hourly_rate === 'number' ? b.hourly_rate : Number.POSITIVE_INFINITY;
      if (pa !== pb) return pa - pb;
      return b.available_slots - a.available_slots;
    });
  }

  return {
    as_of: asOf,
    source: 'mongodb_live',
    search_radius_km: Math.round(usedRadius / 1000),
    total_matches: results.length,
    results: results.slice(0, limit),
  };
}
