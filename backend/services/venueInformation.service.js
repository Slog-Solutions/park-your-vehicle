/**
 * venueInformation.service.js
 * ===========================
 * Authoritative static/administrative venue metadata & multi-venue live
 * comparison service for the chatbot.
 *
 * Reads only maintained ParkingSpace fields and never fabricates missing data.
 */

import mongoose from 'mongoose';
import ParkingSpace from '../models/ParkingSpace.js';
import SystemConfig from '../models/SystemConfig.js';
import { getAvailabilityForSpaces } from './availabilityService.js';
import {
  CANONICAL_VEHICLE_TYPES,
  getVehicleCategoryMeta,
} from '../config/vehicleCategories.js';
import { formatIstTimestamp } from './parkingAvailability.service.js';

const ACTIVE_VENUE_FILTER = {
  isDeleted: { $ne: true },
  isOnline: true,
  status: { $in: ['submitted', 'approved', 'active'] },
};

function formatHourlyPricing(slabs) {
  if (!Array.isArray(slabs) || slabs.length === 0) return null;
  const first = slabs[0];
  if (typeof first?.price !== 'number') return null;
  return `₹${first.price}/hr`;
}

function formatAddress(addr) {
  if (!addr) return null;
  const parts = [addr.street, addr.city, addr.state, addr.zipCode, addr.country]
    .map((p) => (p ? String(p).trim() : ''))
    .filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : null;
}

/**
 * Build authoritative venue information object from a ParkingSpace document.
 */
export function buildVenueInfoPayload(space) {
  const supportedCategories = [];
  for (const vt of CANONICAL_VEHICLE_TYPES) {
    const spots = space?.vehicleSpots?.[vt];
    if (typeof spots === 'number' && spots > 0) {
      const meta = getVehicleCategoryMeta(vt);
      supportedCategories.push({
        vehicle_type: vt,
        vehicle_code: meta.code,
        vehicle_label: meta.label,
        capacity: spots,
        hourly_rate: formatHourlyPricing(space?.pricing?.hourly?.[vt]?.slabs),
        day_rate:
          typeof space?.pricing?.day?.[vt] === 'number'
            ? `₹${space.pricing.day[vt]}/day`
            : null,
        weekly_pass:
          typeof space?.pricing?.pass?.weekly?.[vt] === 'number'
            ? `₹${space.pricing.pass.weekly[vt]}/wk`
            : null,
        monthly_pass:
          typeof space?.pricing?.pass?.monthly?.[vt] === 'number'
            ? `₹${space.pricing.pass.monthly[vt]}/mo`
            : null,
      });
    }
  }

  let operatingHours = 'Not listed in app data';
  if (space.registrationType === 'duration' && (space.startDateTime || space.endDateTime)) {
    const startStr = space.startDateTime ? new Date(space.startDateTime).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—';
    const endStr = space.endDateTime ? new Date(space.endDateTime).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—';
    operatingHours = `Active window: ${startStr} to ${endStr}`;
  } else if (space.registrationType === 'permanent') {
    operatingHours = 'Permanent listing (no fixed daily open/close hours stored in app data)';
  }

  const restrictions = [];
  if (space.pinkParking) {
    restrictions.push('Pink Parking (Women-only priority space)');
  }
  if (space.parkingType) {
    restrictions.push(`${String(space.parkingType).charAt(0).toUpperCase() + String(space.parkingType).slice(1)} facility`);
  }

  return {
    parking_id: space.parkingId || space._id.toString(),
    mongo_id: space._id.toString(),
    parking_name: space.title,
    address: formatAddress(space.address) || 'Not listed in app data',
    total_capacity: Number(space.totalSpots ?? 0),
    supported_categories: supportedCategories,
    operating_hours: operatingHours,
    amenities: Array.isArray(space.amenities) ? space.amenities : [],
    restrictions,
    discount_percent: typeof space.discount === 'number' && space.discount > 0 ? space.discount : 0,
    late_fee_per_hour: typeof space.lateFeePerHour === 'number' && space.lateFeePerHour > 0 ? space.lateFeePerHour : null,
    rating: typeof space.rating === 'number' && space.rating > 0 ? space.rating : null,
    source: 'venue_database',
  };
}

/**
 * Compare two or more specific parking venues on a consistent live timestamp & metric.
 */
function extractHourlyRateNum(space, vehicleType) {
  const tryCat = (cat) => {
    const slabPrice = space?.pricing?.hourly?.[cat]?.slabs?.[0]?.price;
    if (typeof slabPrice === 'number' && Number.isFinite(slabPrice)) return slabPrice;
    const flatHourly = space?.pricing?.[cat]?.hourly;
    if (typeof flatHourly === 'number' && Number.isFinite(flatHourly)) return flatHourly;
    return null;
  };
  if (vehicleType) return tryCat(vehicleType);
  return tryCat('fourWheeler') ?? tryCat('twoWheeler') ?? null;
}

function formatHourlyRateLabel(rateNum) {
  return typeof rateNum === 'number' && Number.isFinite(rateNum) ? `₹${rateNum}/hr` : null;
}

function buildComparisonRecommendation(items, lang = 'en') {
  if (!Array.isArray(items) || items.length < 2) return null;
  const best = items[0];
  const second = items[1];
  const reasons = [];

  if (
    typeof best.hourly_rate_num === 'number' &&
    typeof second.hourly_rate_num === 'number' &&
    best.hourly_rate_num < second.hourly_rate_num
  ) {
    reasons.push(
      lang === 'hi'
        ? `kam kiraya (${best.hourly_rate} vs ${second.hourly_rate})`
        : `lower price (${best.hourly_rate} vs ${second.hourly_rate})`
    );
  } else if (typeof best.hourly_rate_num === 'number' && second.hourly_rate_num === null) {
    reasons.push(
      lang === 'hi'
        ? `clear rate (${best.hourly_rate})`
        : `clearer pricing (${best.hourly_rate})`
    );
  }

  if (best.amenity_count > second.amenity_count) {
    reasons.push(
      lang === 'hi'
        ? `zyada suvidhayein (${best.amenity_count} vs ${second.amenity_count})`
        : `more amenities (${best.amenity_count} vs ${second.amenity_count})`
    );
  }

  if (best.available_slots > second.available_slots) {
    reasons.push(
      lang === 'hi'
        ? `zyada khali slots (${best.available_slots} vs ${second.available_slots})`
        : `more free slots (${best.available_slots} vs ${second.available_slots})`
    );
  }

  if (reasons.length === 0) {
    return lang === 'hi'
      ? `${best.parking_name} aur ${second.parking_name} price, suvidhaon aur live availability mein lagbhag barabar hain.`
      : `${best.parking_name} and ${second.parking_name} are closely matched on price, amenities, and live availability.`;
  }
  return lang === 'hi'
    ? `${best.parking_name} overall behtar hai — ${reasons.join(', ')}.`
    : `${best.parking_name} is better overall — ${reasons.join(', ')}.`;
}

export async function compareParkingVenues({ spaces, vehicleType = null, atTime = null, lang = 'en' } = {}) {
  if (mongoose.connection.readyState !== 1) {
    const err = new Error('Live database unavailable');
    err.code = 'LIVE_DATA_UNAVAILABLE';
    throw err;
  }

  if (!Array.isArray(spaces) || spaces.length < 2) {
    return null;
  }

  const now = atTime ? new Date(atTime) : new Date();
  const asOf = formatIstTimestamp(now);
  const config = await SystemConfig.findOne().lean();
  const availMap = await getAvailabilityForSpaces(spaces, { start: now, end: now, config });
  const meta = vehicleType ? getVehicleCategoryMeta(vehicleType) : null;

  const items = spaces.map((space) => {
    const avail = availMap.get(space._id.toString());
    const amenities = Array.isArray(space.amenities) ? space.amenities.filter(Boolean) : [];
    const pinkParking = Boolean(space.pinkParking);
    const amenityCount = amenities.length + (pinkParking ? 1 : 0);
    const rateNum = extractHourlyRateNum(space, vehicleType);

    if (vehicleType) {
      const configured = typeof space?.vehicleSpots?.[vehicleType] === 'number' && space.vehicleSpots[vehicleType] > 0;
      const total = configured ? Number(space.vehicleSpots[vehicleType]) : 0;
      const available = configured ? Number(avail?.vehicleAvailability?.[vehicleType] ?? 0) : 0;
      const occupied = configured ? Number(avail?.vehicleOccupied?.[vehicleType] ?? 0) : 0;
      return {
        parking_id: space.parkingId || space._id.toString(),
        mongo_id: space._id.toString(),
        parking_name: space.title,
        city: space.address?.city || null,
        vehicle_type: vehicleType,
        vehicle_code: meta?.code || vehicleType,
        supported: configured,
        total_slots: total,
        occupied_slots: occupied,
        available_slots: available,
        hourly_rate_num: rateNum,
        hourly_rate: formatHourlyRateLabel(rateNum),
        amenities,
        pink_parking: pinkParking,
        amenity_count: amenityCount,
        is_best_overall: false,
      };
    }

    const total = Number(avail?.capacity ?? space.totalSpots ?? 0);
    const occupied = Number(avail?.occupied ?? 0);
    const available = Number(avail?.available ?? 0);
    return {
      parking_id: space.parkingId || space._id.toString(),
      mongo_id: space._id.toString(),
      parking_name: space.title,
      city: space.address?.city || null,
      vehicle_type: null,
      vehicle_code: null,
      supported: true,
      total_slots: total,
      occupied_slots: occupied,
      available_slots: available,
      hourly_rate_num: rateNum,
      hourly_rate: formatHourlyRateLabel(rateNum),
      amenities,
      pink_parking: pinkParking,
      amenity_count: amenityCount,
      is_best_overall: false,
    };
  });

  // Rank by: 1. Lowest Price -> 2. Most Amenities -> 3. Highest Live Availability
  items.sort((a, b) => {
    const priceA = typeof a.hourly_rate_num === 'number' ? a.hourly_rate_num : Number.POSITIVE_INFINITY;
    const priceB = typeof b.hourly_rate_num === 'number' ? b.hourly_rate_num : Number.POSITIVE_INFINITY;
    if (priceA !== priceB) return priceA - priceB;
    if (b.amenity_count !== a.amenity_count) return b.amenity_count - a.amenity_count;
    if (b.available_slots !== a.available_slots) return b.available_slots - a.available_slots;
    return a.parking_name.localeCompare(b.parking_name);
  });

  if (items.length > 0) {
    items[0].is_best_overall = true;
  }
  const recommendation = buildComparisonRecommendation(items, lang);

  return {
    as_of: asOf,
    source: 'mongodb_live',
    vehicle_type: vehicleType || null,
    recommendation,
    items,
  };
}

const GENERIC_CITY_WORDS = new Set([
  'dehradun', 'delhi', 'new delhi', 'noida', 'haridwar', 'rishikesh', 'mussoorie', 'haldwani', 'roorkee', 'bangalore', 'nainital', 'gangotri',
]);

/**
 * Find multiple named venues mentioned in a comparison query.
 */
export async function findMentionedVenuesForComparison(query) {
  if (mongoose.connection.readyState !== 1) return [];
  const lower = String(query || '').toLowerCase();
  const spaces = await ParkingSpace.find(ACTIVE_VENUE_FILTER)
    .select('_id parkingId title address totalSpots vehicleSpots slotMode walkInReservePercent pricing amenities pinkParking parkingType')
    .lean();

  const matched = [];
  for (const s of spaces) {
    const titleLower = String(s.title || '').toLowerCase().trim();
    const baseTitle = titleLower.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    const shortTitle = baseTitle.replace(/\b(?:parking|hub|plaza|lot|stand|space)\b/g, ' ').replace(/\s+/g, ' ').trim();
    const pidLower = String(s.parkingId || '').toLowerCase().trim();

    const matchesShort =
      shortTitle.length >= 4 &&
      !GENERIC_CITY_WORDS.has(shortTitle) &&
      new RegExp(`\\b${shortTitle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(lower);

    if (
      (titleLower && lower.includes(titleLower)) ||
      (baseTitle.length >= 4 && lower.includes(baseTitle)) ||
      matchesShort ||
      (pidLower && lower.includes(pidLower))
    ) {
      matched.push(s);
    }
  }
  return matched;
}
