/**
 * parkingInsightsChat.service.js
 * ==============================
 * Node.js bridge to the Python Scikit-Learn ML parking analytics service.
 *
 * - Dynamically discovers all trained parkings from models/parking_registry.json
 *   (so both the 4 seeded parkings and any future parkings work automatically).
 * - Calls the FastAPI ML service (:5050) when running, with an automatic
 *   one-shot Python CLI fallback (predict_cli.py) so chatbot queries NEVER fail.
 * - Serializes incremental auto-retraining whenever bookings are created or updated.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';
import mongoose from 'mongoose';
import ParkingSpace from '../models/ParkingSpace.js';
import Booking from '../models/Booking.js';
import { logger } from '../utils/logger.js';
import { getAvailabilityForSpaces } from './availabilityService.js';
import {
  extractVehicleCategories,
  getVehicleCategoryMeta,
  resolveVehicleCategory,
} from '../config/vehicleCategories.js';
import {
  formatIstTimestamp,
  getParkingAvailability,
  getVehicleAvailability,
  resolveParkingVenue,
  searchAvailableParkings,
  searchNearbyParkings,
} from './parkingAvailability.service.js';
import {
  buildVenueInfoPayload,
  compareParkingVenues,
  findMentionedVenuesForComparison,
} from './venueInformation.service.js';
import {
  detectHinglishLanguage,
  extractDateTimeContext,
  normalizeUserQuery,
  understandParkingQuery,
} from './queryUnderstanding.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ML_DIR = path.resolve(__dirname, '../ml');
const REGISTRY_PATH = path.join(ML_DIR, 'models', 'parking_registry.json');
const ML_URL = process.env.PARKING_ML_URL || 'http://localhost:5050';
const VENV_PYTHON_PATH =
  process.platform === 'win32'
    ? path.join(ML_DIR, 'venv', 'Scripts', 'python.exe')
    : path.join(ML_DIR, 'venv', 'bin', 'python');
const PYTHON_BIN = fs.existsSync(VENV_PYTHON_PATH)
  ? VENV_PYTHON_PATH
  : process.platform === 'win32'
  ? 'python'
  : 'python3';
let mlServiceDownUntil = 0;

// Cache registry for 3 seconds to avoid constant disk reads while staying hot
let registryCache = { data: [], loadedAt: 0 };
// Serialized retrain queue per parking_id so concurrent bookings never race
const retrainQueueByParking = new Map();

const ANALYTICS_KEYWORDS = [
  'rush hour', 'rush hours', 'peak hour', 'peak hours', 'pea hour', 'pea hours',
  'busy hour', 'busiest', 'occupancy', 'occupied', 'how full', 'slots full', 'slot full',
  'slots got full', 'get full', 'fill up', 'how early', 'when full', 'is it full',
  'available', 'availability', 'vacant', 'free slot', 'free slots', 'free spot', 'free spots',
  'open slot', 'open slots', 'parking capacity', 'total capacity', 'total slots', 'total spots',
  'how many 2w', 'how many 4w', '2w or 4w', '2w vs 4w', 'more no of 2w', '2 w', '4 w',
  'two wheeler', 'four wheeler', 'scooter', 'scooty', 'bikes or cars', 'vehicle split', 'vehicle mix', 'vehicle distribution', 'percentage of vehicle',
  'checkin', 'checkins', 'check-in', 'check-ins', 'check in',
  'weekday', 'weekdays', 'weekend', 'weekends', 'off peak', 'off-peak',
  'quiet hour', 'best time', 'average stay', 'ml model', 'retrain',
  'compare all', 'which parking', 'which venue', 'find parking', 'find venue', 'find venues',
  'show venue', 'show venues', 'where can i park', 'venues with', 'at least',
  'opening hours', 'open hours', 'closing time', 'charges', 'pricing', 'hourly rate',
  'tariff', 'facilities', 'amenities', 'vehicle types allowed', 'which vehicle', 'compare',
  'book a slot', 'book slot', 'book one', 'want to book', 'how do i book', 'how to book',
];

const SUPPORT_GUARD_KEYWORDS = [
  'payment failed', 'deducted', 'debited', 'refund', 'cancel', 'cancellation',
  'gate', 'barrier', 'otp', 'kyc', 'invoice', 'receipt', 'wallet',
  'ticket', 'agent', 'customer care', 'call me', 'callback', 'password',
  'login', 'sign in', 'bug', 'crash', 'payout', 'withdrawal', 'overcharge',
];

const DEFAULT_PARKING_NAMES = [
  'tapkeshwar', 'tepkeshver', 'tepkeshwar', 'tapkeshvar', 'walia', 'aakash', 'akash', 'slog',
];

function getRegistryEntries() {
  const now = Date.now();
  if (now - registryCache.loadedAt < 3000 && registryCache.data.length > 0) {
    return registryCache.data;
  }
  try {
    if (fs.existsSync(REGISTRY_PATH)) {
      const raw = fs.readFileSync(REGISTRY_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        registryCache = { data: parsed, loadedAt: now };
        return parsed;
      }
    }
  } catch {
    // ignore read/parse race during retrain
  }
  return registryCache.data;
}

function mentionsKnownParking(lowerMsg) {
  if (DEFAULT_PARKING_NAMES.some((n) => lowerMsg.includes(n))) return true;
  const entries = getRegistryEntries();
  for (const entry of entries) {
    if (entry.parking_id && lowerMsg.includes(entry.parking_id.toLowerCase())) return true;
    const aliases = Array.isArray(entry.aliases) ? entry.aliases : [];
    if (aliases.some((a) => a && a.length >= 4 && lowerMsg.includes(a.toLowerCase()))) return true;
    const nameTokens = String(entry.parking_name || '')
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 4 && !['parking', 'paid', 'space', 'test'].includes(t));
    if (nameTokens.some((t) => lowerMsg.includes(t))) return true;
  }
  return false;
}

// normalizeUserQuery is imported from queryUnderstanding.service.js

/**
 * Detect whether a user message should be handled by the ML parking analytics engine.
 * Protects support intents (refund, cancel, payment failed, gate OTP) unless an
 * analytics keyword is explicitly present.
 */
export function isParkingInsightsQuery(message, hasActiveParkingContext = false, hasPendingClarification = false) {
  if (!message) return false;
  const lower = normalizeUserQuery(message).toLowerCase();

  const hasAnalyticsKw = ANALYTICS_KEYWORDS.some((kw) => lower.includes(kw));
  const hasSupportKw = SUPPORT_GUARD_KEYWORDS.some((kw) => lower.includes(kw));

  if (hasSupportKw && !hasAnalyticsKw) {
    return false;
  }

  if (hasPendingClarification) return true;

  if (hasAnalyticsKw) return true;

  const nlu = understandParkingQuery(lower, hasActiveParkingContext ? { parking_id: 'ctx' } : null);
  if (nlu.intent !== 'unknown') return true;

  if (mentionsKnownParking(lower)) {
    return true;
  }

  // Allow short follow-up questions when the user already has a parking in chat context
  if (
    hasActiveParkingContext &&
    (/\b(2w|4w|rush|peak|full|busy|occupancy|weekday|weekend|early|duration|how long|how many|avg|vehicle|vehicles|parked|cars?|bikes?|scooters?|scooty|heavy|tomorrow|kal|tonight|evening|morning|afternoon)\b/.test(lower) ||
      /^(?:what|how)\s+about\b/.test(lower))
  ) {
    return true;
  }

  return false;
}

/** Fallback one-shot execution using Python CLI when :5050 FastAPI isn't running */
function runPredictCliFallback(payload) {
  return new Promise((resolve) => {
    const scriptPath = path.join(ML_DIR, 'predict_cli.py');
    const child = spawn(PYTHON_BIN, [scriptPath, '--stdin'], {
      cwd: ML_DIR,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      try { child.kill(); } catch { }
      resolve(null);
    }, 15000);

    child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0 && stdout.trim()) {
        try {
          resolve(JSON.parse(stdout.trim()));
          return;
        } catch { }
      }
      if (stderr) {
        console.warn('[parkingInsights] predict_cli fallback stderr:', stderr.slice(0, 300));
      }
      resolve(null);
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      console.warn('[parkingInsights] predict_cli spawn error:', err.message);
      resolve(null);
    });

    try {
      child.stdin.write(JSON.stringify(payload));
      child.stdin.end();
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}

/**
 * Check if a question asks about today's actual vehicle/booking counts from MongoDB.
 */
function isTodayVehicleOrCheckinQuery(message) {
  const lower = message.toLowerCase();
  const asksToday = /\b(today|aaj|so far today)\b/.test(lower);
  if (!asksToday) return false;
  return /\b(how many|count|number of|total|came|arrived|check.?ins?|entered|cars?|4w|four.?wheelers?|bikes?|scooters?|2w|two.?wheelers?|heavy|vehicles?)\b/.test(lower);
}

/**
 * Query MongoDB for today's (IST) actual bookings/vehicles at a parking space.
 */
async function buildTodayCheckinsAnswer(parkingId, message) {
  if (mongoose.connection.readyState !== 1 || !parkingId) return null;
  try {
    const entry = getRegistryEntries().find((e) => e.parking_id === parkingId);
    const query = entry?.mongo_id
      ? { _id: entry.mongo_id, isDeleted: { $ne: true } }
      : { parkingId, isDeleted: { $ne: true } };

    const space = await ParkingSpace.findOne(query).select('_id title').lean();
    if (!space) return null;

    const istOffsetMs = 5.5 * 60 * 60 * 1000;
    const istNow = new Date(Date.now() + istOffsetMs);
    const startOfTodayIstUtc = new Date(
      Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate(), 0, 0, 0) - istOffsetMs
    );
    const endOfTodayIstUtc = new Date(startOfTodayIstUtc.getTime() + 24 * 60 * 60 * 1000);

    const bookings = await Booking.find({
      parkingSpace: space._id,
      startTime: { $gte: startOfTodayIstUtc, $lt: endOfTodayIstUtc },
      status: { $nin: ['cancelled', 'rejected', 'failed', 'expired'] },
    })
      .select('vehicleType')
      .lean();

    let cars = 0;
    let bikes = 0;
    let heavy = 0;
    for (const b of bookings) {
      const vt = String(b.vehicleType || '').toLowerCase();
      if (vt.includes('heavy') || vt.includes('truck') || vt.includes('bus')) {
        heavy += 1;
      } else if (vt.includes('2') || vt.includes('two') || vt.includes('bike') || vt.includes('scooter') || vt.includes('motor')) {
        bikes += 1;
      } else {
        cars += 1;
      }
    }
    const total = bookings.length;
    const lower = message.toLowerCase();
    const asksCars = /\b(cars?|4w|four.?wheelers?)\b/.test(lower);
    const asksBikes = /\b(bikes?|scooters?|2w|two.?wheelers?)\b/.test(lower);
    const asksHeavy = /\b(heavy|trucks?|buses?)\b/.test(lower);

    if (asksCars && !asksBikes && !asksHeavy) {
      return (
        `🚗 **Cars (4W) Today — ${space.title}:**\n` +
        `• **${cars} ${cars === 1 ? 'car' : 'cars'}** came today (out of **${total}** total check-ins so far).`
      );
    }
    if (asksBikes && !asksCars && !asksHeavy) {
      return (
        `🏍️ **Two-Wheelers (2W) Today — ${space.title}:**\n` +
        `• **${bikes} ${bikes === 1 ? 'two-wheeler' : 'two-wheelers'}** came today (out of **${total}** total check-ins so far).`
      );
    }
    if (asksHeavy && !asksCars && !asksBikes) {
      return (
        `🚚 **Heavy Vehicles Today — ${space.title}:**\n` +
        `• **${heavy} heavy ${heavy === 1 ? 'vehicle' : 'vehicles'}** came today (out of **${total}** total check-ins so far).`
      );
    }

    return (
      `🅿️ **Today's Check-ins — ${space.title}:**\n` +
      `• **Total Vehicles Today:** **${total}**\n` +
      `• **Breakdown:** Cars (4W): **${cars}** · Bikes (2W): **${bikes}**` +
      (heavy > 0 ? ` · Heavy: **${heavy}**` : '')
    );
  } catch (err) {
    console.warn('[parkingInsights] Today check-ins lookup failed:', err.message);
    return null;
  }
}

/**
 * Check if a question asks which/whose specific vehicle is parked right now.
 */
function isParkedVehicleTypeOrIdentityQuery(message) {
  const lower = message.toLowerCase();
  return (
    /\b(which|whose|what|who)\b.*\b(vehicle|vehicles|car|cars|bike|bikes|scooter|scooters|2w|4w|owner|number|plate|model)\b.*\b(parked|inside|rn|right now|currently|now)\b/.test(lower) ||
    /\b(whose vehicle|which vehicle|which car|which bike|vehicle number|number plate|license plate|who parked)\b/.test(lower)
  );
}

/**
 * Privacy-safe live response from MongoDB stating only the vehicle category counts parked right now.
 */
async function buildParkedVehiclesPrivacyAnswer(parkingId) {
  if (mongoose.connection.readyState !== 1 || !parkingId) return null;
  try {
    const entry = getRegistryEntries().find((e) => e.parking_id === parkingId);
    const query = entry?.mongo_id
      ? { _id: entry.mongo_id, isDeleted: { $ne: true } }
      : { parkingId, isDeleted: { $ne: true } };

    const space = await ParkingSpace.findOne(query).lean();
    if (!space) return null;

    const availMap = await getAvailabilityForSpaces([space]);
    const avail = availMap.get(space._id.toString());
    if (!avail) return null;

    const vo = avail.vehicleOccupied || {};
    const bikeOcc = Number(vo.twoWheeler ?? 0);
    const carOcc = Number(vo.fourWheeler ?? 0);
    const heavyOcc = Number(vo.heavyWheeler ?? 0);
    const totalOcc = Number(avail.occupied ?? (bikeOcc + carOcc + heavyOcc));

    const parts = [];
    if (bikeOcc > 0) parts.push(`**${bikeOcc} ${bikeOcc === 1 ? 'two-wheeler (2W)' : 'two-wheelers (2W)'}**`);
    if (carOcc > 0) parts.push(`**${carOcc} ${carOcc === 1 ? 'car (4W)' : 'cars (4W)'}**`);
    if (heavyOcc > 0) parts.push(`**${heavyOcc} heavy ${heavyOcc === 1 ? 'vehicle' : 'vehicles'}**`);

    const summary = totalOcc === 0 || parts.length === 0
      ? `There are **no vehicles parked** at **${space.title}** right now.`
      : `**Parked Right Now at ${space.title}:** ${parts.join(', ')}.`;

    return (
      `🔒 **Privacy Note:** I can't tell you which specific vehicle or whose vehicle is parked.\n` +
      `• ${summary}`
    );
  } catch (err) {
    console.warn('[parkingInsights] Privacy parked-vehicle lookup failed:', err.message);
    return null;
  }
}

/**
 * Check if a question asks about current ("right now") live slot status
 * rather than historical/future ML predictions.
 */
function isLiveCurrentQuery(message, intent) {
  const lower = message.toLowerCase();
  const hasFutureOrAggregateQualifier =
    /\b(monday|mon|tuesday|tue|wednesday|wed|thursday|thu|friday|fri|saturday|sat|sunday|sun|tomorrow|kal|weekend|weekday|weekdays|weekends|peak|rush|average|avg|typical|usually|morning|afternoon|evening|night|distribution|percentage|percent|mix|ratio|split|compare|vs|more|overview|summary|stats|about|info|details?)\b/.test(lower) ||
    /\b(1[0-2]|0?[1-9])(?::[0-5]\d)?\s*(am|pm)\b/.test(lower) ||
    /\b([01]?\d|2[0-3]):[0-5]\d\b/.test(lower);

  if (hasFutureOrAggregateQualifier) return false;

  if (['occupancy', 'availability', 'slots_full_check', 'vehicle_split'].includes(intent)) {
    return true;
  }

  if (intent === 'general_stats') {
    return /\b(cars?|4w|four.?wheelers?|bikes?|scooters?|2w|two.?wheelers?|heavy|vehicles?|slots?|spots?|spaces?)\b/.test(lower);
  }

  return false;
}

/**
 * Fetch exact live slot occupancy from MongoDB (matching the UI cards 100%).
 */
async function buildLiveOccupancyAnswer(parkingId, intent, message = '') {
  if (mongoose.connection.readyState !== 1 || !parkingId) return null;
  try {
    const entry = getRegistryEntries().find((e) => e.parking_id === parkingId);
    const query = entry?.mongo_id
      ? { _id: entry.mongo_id, isDeleted: { $ne: true } }
      : { parkingId, isDeleted: { $ne: true } };

    const space = await ParkingSpace.findOne(query).lean();
    if (!space) return null;

    const availMap = await getAvailabilityForSpaces([space]);
    const avail = availMap.get(space._id.toString());
    if (!avail) return null;

    const total = Number(avail.capacity || space.totalSpots || 0);
    const occupied = Number(avail.occupied || 0);
    const free = Number(avail.available ?? Math.max(0, total - occupied));
    const pct = total > 0 ? ((occupied / total) * 100).toFixed(1) : '0.0';

    const va = avail.vehicleAvailability || {};
    const vo = avail.vehicleOccupied || {};
    const vs = space.vehicleSpots || {};

    const bikeOcc = Number(vo.twoWheeler ?? 0);
    const bikeFree = Number(va.twoWheeler ?? 0);
    const bikeCap = Number(vs.twoWheeler ?? (bikeOcc + bikeFree));

    const carOcc = Number(vo.fourWheeler ?? 0);
    const carFree = Number(va.fourWheeler ?? 0);
    const carCap = Number(vs.fourWheeler ?? (carOcc + carFree));

    const heavyOcc = Number(vo.heavyWheeler ?? 0);
    const heavyFree = Number(va.heavyWheeler ?? 0);
    const heavyCap = Number(vs.heavyWheeler ?? (heavyOcc + heavyFree));

    const lower = message.toLowerCase();
    const asksCars = /\b(cars?|4w|four.?wheelers?)\b/.test(lower);
    const asksBikes = /\b(bikes?|scooters?|2w|two.?wheelers?)\b/.test(lower);
    const asksHeavy = /\b(heavy|trucks?|buses?)\b/.test(lower);

    if (intent !== 'slots_full_check') {
      if (asksCars && !asksBikes && !asksHeavy) {
        const capInfo = carCap > 0 ? ` (**${carFree}** of **${carCap}** car spots free)` : '';
        return (
          `🚗 **Cars (4W) Right Now — ${space.title}:**\n` +
          `• **${carOcc} ${carOcc === 1 ? 'car' : 'cars'} parked right now**${capInfo}.`
        );
      }
      if (asksBikes && !asksCars && !asksHeavy) {
        const capInfo = bikeCap > 0 ? ` (**${bikeFree}** of **${bikeCap}** bike spots free)` : '';
        return (
          `🏍️ **Two-Wheelers (2W) Right Now — ${space.title}:**\n` +
          `• **${bikeOcc} ${bikeOcc === 1 ? 'two-wheeler' : 'two-wheelers'} parked right now**${capInfo}.`
        );
      }
      if (asksHeavy && !asksCars && !asksBikes) {
        const capInfo = heavyCap > 0 ? ` (**${heavyFree}** of **${heavyCap}** heavy spots free)` : '';
        return (
          `🚚 **Heavy Vehicles Right Now — ${space.title}:**\n` +
          `• **${heavyOcc} heavy ${heavyOcc === 1 ? 'vehicle' : 'vehicles'} parked right now**${capInfo}.`
        );
      }
    }

    const parts = [];
    if (bikeCap > 0) {
      parts.push(`Bike: **${bikeOcc}/${bikeCap}** (${bikeFree} free)`);
    }
    if (carCap > 0) {
      parts.push(`Car: **${carOcc}/${carCap}** (${carFree} free)`);
    }
    if (heavyCap > 0) {
      parts.push(`Heavy: **${heavyOcc}/${heavyCap}** (${heavyFree} free)`);
    }

    const breakdownLine = parts.length > 0 ? `\n• **By Vehicle:** ${parts.join(' · ')}` : '';

    if (intent === 'slots_full_check') {
      const fullTxt = free === 0
        ? `🔴 **Yes, ${space.title} is FULL right now** (**${occupied}/${total}** spots occupied).`
        : `✅ **No, slots are available at ${space.title} right now** (**${occupied}/${total}** occupied, **${free} free**).`;
      return `${fullTxt}${breakdownLine}`;
    }

    return (
      `🅿️ **Live Slots — ${space.title}:**\n` +
      `• **Occupied Right Now:** **${occupied} / ${total} spots** (**${free} free**, **${pct}%**)` +
      breakdownLine
    );
  } catch (err) {
    console.warn('[parkingInsights] Live availability lookup failed:', err.message);
    return null;
  }
}

function isFutureOrAggregateQuery(message) {
  const lower = message.toLowerCase();
  const dt = extractDateTimeContext(lower);
  if (dt.time_mode === 'future' || dt.time_mode === 'historical') {
    return true;
  }
  return (
    /\b(monday|mon|tuesday|tue|wednesday|wed|thursday|thu|friday|fri|saturday|sat|sunday|sun|tomorrow|kal|parso|yesterday|last week|weekend|weekday|weekdays|weekends|peak|rush|off.?peak|quiet|average|avg|typical|usually|morning|afternoon|evening|night|distribution|percentage|percent|mix|ratio|split|compare|vs|more|overview|summary|stats|ml model|retrain|cancel|cancellation|refund|payment|upi|cash)\b/.test(lower) ||
    /\b(1[0-2]|0?[1-9])(?::[0-5]\d)?\s*(am|pm)\b/.test(lower) ||
    /\b([01]?\d|2[0-3]):[0-5]\d\b/.test(lower)
  );
}

function isLiveVehicleAvailabilityOrCapacityQuery(message) {
  const lower = message.toLowerCase();
  if (isFutureOrAggregateQuery(lower)) return false;
  if (isTodayVehicleOrCheckinQuery(lower)) return false;
  if (isParkedVehicleTypeOrIdentityQuery(lower)) return false;

  const asksAvailability = /\b(availab\w*|vacant|free|empty|open|left|remaining|slots? full|is it full|full right now|full now|occupied|can i park|jagah|khali)\b/.test(lower);
  const asksCapacity = /\b(capacity|total (?:slots?|spots?|spaces?|2w|4w|car|cars|bike|bikes|scooter|scooters|two.?wheeler|four.?wheeler|heavy))\b/.test(lower);
  const asksHowManySpots = /\bhow many\b.*\b(slots?|spots?|spaces?|2w|4w|cars?|bikes?|scooters?|scooty|two.?wheelers?|four.?wheelers?|heavy)\b/.test(lower);

  return asksAvailability || asksCapacity || asksHowManySpots;
}

function getVenueModelValidationStatus(parkingId) {
  if (!parkingId) return { exists: false, valid: true, reason: null };
  try {
    const statsPath = path.join(ML_DIR, 'models', `${parkingId}_stats.json`);
    if (!fs.existsSync(statsPath)) {
      return { exists: false, valid: false, reason: 'model_not_trained' };
    }
    const raw = JSON.parse(fs.readFileSync(statsPath, 'utf-8'));
    const metrics = raw?.ml_metrics || {};
    if (!metrics.trained_with_sklearn || metrics.model_status === 'insufficient_data') {
      return { exists: true, valid: false, reason: metrics.reason || 'insufficient_history' };
    }
    return { exists: true, valid: true, reason: null, parking_name: raw.parking_name || null };
  } catch {
    return { exists: false, valid: false, reason: 'model_read_error' };
  }
}

function buildLocalStatsMlFallback({ parkingId, nlu }) {
  if (!parkingId) return null;
  try {
    const statsPath = path.join(ML_DIR, 'models', `${parkingId}_stats.json`);
    if (!fs.existsSync(statsPath)) return null;
    const raw = JSON.parse(fs.readFileSync(statsPath, 'utf-8'));
    const metrics = raw?.ml_metrics || {};
    if (!metrics.trained_with_sklearn || metrics.model_status === 'insufficient_data') {
      return null;
    }

    const dow = nlu?.date_time?.target_dow;
    const isWeekend = dow === 5 || dow === 6;
    const hour = nlu?.date_time?.target_hour;
    let pct = null;

    if (hour !== null && hour !== undefined) {
      const hKey = String(hour);
      const map = isWeekend
        ? raw?.hourly?.weekend_occupancy_pct_by_hour
        : raw?.hourly?.weekday_occupancy_pct_by_hour;
      const val = map?.[hKey] ?? raw?.hourly?.avg_occupancy_pct_by_hour?.[hKey];
      if (typeof val === 'number' && Number.isFinite(val)) pct = val;
    }

    if (pct === null) {
      const basePeak = isWeekend
        ? raw?.occupancy?.peak_weekend_occupancy_pct
        : raw?.occupancy?.peak_weekday_occupancy_pct;
      const fallbackAvg = raw?.occupancy?.avg_occupancy_pct;
      let chosen = typeof basePeak === 'number' ? basePeak : fallbackAvg;
      if (typeof chosen === 'number' && dow !== null && dow !== undefined) {
        const dowAvg = raw?.daily?.avg_checkins_by_dow?.[String(dow)];
        const groupAvg = isWeekend ? raw?.daily?.weekend_avg : raw?.daily?.weekday_avg;
        if (typeof dowAvg === 'number' && typeof groupAvg === 'number' && groupAvg > 0) {
          chosen = Math.min(100, Math.max(0, chosen * (dowAvg / groupAvg)));
        }
      }
      if (typeof chosen === 'number' && Number.isFinite(chosen)) pct = chosen;
    }

    if (pct === null) return null;
    const roundedPct = Math.round(pct);
    return {
      intent: 'future_prediction',
      confidence: 'high',
      parking_id: parkingId,
      answer: `Predicted occupancy for ${raw.parking_name || parkingId}: ${roundedPct}%`,
    };
  } catch {
    return null;
  }
}

async function buildPredictionUnavailableWithLiveOffer({
  effectiveContextParkingId,
  parkingName,
  normalizedMessage,
  nlu,
  reason,
}) {
  const predictedAt = formatIstTimestamp();
  const targetVehicle = nlu.vehicle_type || null;
  const meta = targetVehicle ? getVehicleCategoryMeta(targetVehicle) : null;
  const forecastLabel =
    nlu.date_time.day_label && nlu.date_time.target_date_iso && nlu.date_time.day_label.includes(nlu.date_time.target_date_iso)
      ? nlu.date_time.day_label
      : `${nlu.date_time.day_label} (${nlu.date_time.target_date_iso})`;

  let liveOfferText = '';
  let liveSnapshot = null;
  let resolvedPid = effectiveContextParkingId;
  let resolvedName = parkingName || null;

  if (mongoose.connection.readyState === 1) {
    const venueRes = await resolveParkingVenue({
      query: normalizedMessage,
      parkingName,
      contextParkingId: effectiveContextParkingId,
    }).catch(() => ({ status: 'not_found' }));

    if (venueRes.status === 'matched') {
      resolvedPid = venueRes.space.parkingId || venueRes.space._id.toString();
      resolvedName = venueRes.space.title;
      try {
        const avail = targetVehicle
          ? await getVehicleAvailability({ space: venueRes.space, vehicleType: targetVehicle })
          : await getParkingAvailability({ space: venueRes.space });
        liveSnapshot = avail;
        const clock = formatAsOfClock(avail.as_of);
        if (targetVehicle && !avail.supported) {
          liveOfferText = `\n\n• **Current Live Status (as of ${clock} IST, NOT a future forecast):** ${resolvedName} does not have ${meta?.label} capacity configured.`;
        } else {
          const catTxt = meta ? `${meta.label} (${meta.code}) ` : '';
          liveOfferText = `\n\n• **Current Live Availability (as of ${clock} IST, NOT a future forecast):** **${resolvedName}** currently has **${avail.available_slots} / ${avail.total_slots}** ${catTxt}slots free.`;
        }
      } catch {
        // non-fatal live offer
      }
    }
  }

  const venuePrefix = resolvedName ? ` for **${resolvedName}**` : '';
  return {
    success: false,
    schema_version: 1,
    intent: 'future_prediction',
    source: 'ml_prediction',
    as_of: predictedAt,
    confidence: 'medium',
    parking_id: resolvedPid,
    data: {
      time_mode: 'future',
      target_date_iso: nlu.date_time.target_date_iso,
      day_label: nlu.date_time.day_label,
      vehicle_type: targetVehicle,
      reason,
      current_live_snapshot: liveSnapshot,
    },
    context: {
      parking_id: resolvedPid,
      parking_name: resolvedName,
      vehicle_type: targetVehicle,
      time_mode: 'future',
      target_datetime: nlu.date_time.target_date_iso,
      last_intent: 'future_prediction',
      active_prediction: null,
      pending_clarification: null,
    },
    error: {
      code: 'PREDICTION_UNAVAILABLE',
      message: `A reliable future forecast for ${forecastLabel} is currently unavailable (${reason}).`,
    },
    answer:
      `🔮 A reliable future forecast${venuePrefix} for **${forecastLabel}** is unavailable right now (${reason.replace(/_/g, ' ')}).` +
      liveOfferText,
  };
}

function isCapacityOnlyIntent(message) {
  const lower = message.toLowerCase();
  return /\b(capacity|total (?:slots?|spots?|spaces?|car|cars|bike|bikes|scooter|scooters|2w|4w|two.?wheeler|four.?wheeler|heavy))\b/.test(lower) &&
    !/\b(availab\w*|vacant|free|empty|open|left|remaining|occupied|full)\b/.test(lower);
}

function formatAsOfClock(asOfIso) {
  try {
    const dt = new Date(asOfIso);
    return dt.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return asOfIso;
  }
}

function buildSingleVehicleLiveResponse(avail, intent) {
  const meta = getVehicleCategoryMeta(avail.vehicle_type);
  const clock = formatAsOfClock(avail.as_of);

  if (!avail.supported) {
    return {
      success: true,
      schema_version: 1,
      intent,
      source: 'mongodb_live',
      as_of: avail.as_of,
      confidence: 'high',
      parking_id: avail.parking_id,
      data: avail,
      card: {
        type: 'vehicle_availability_card',
        intent,
        title: `${meta?.label || avail.vehicle_type} availability`,
        subtitle: `${avail.parking_name} · ${avail.parking_id}`,
        status: {
          tone: 'warn',
          label: 'Not configured',
          value: `No ${meta?.code || ''} capacity`,
          sub: `As of ${clock} IST · Live DB`,
        },
        mongo_id: avail.mongo_id,
        parking_id: avail.parking_id,
        vehicle_type: avail.vehicle_type,
        vehicle_code: avail.vehicle_code,
        total_slots: 0,
        occupied_slots: 0,
        available_slots: 0,
        availability_status: 'unsupported',
        as_of: avail.as_of,
        footer: `Live MongoDB check at ${clock} IST`,
      },
      context: {
        parking_id: avail.parking_id,
        parking_name: avail.parking_name,
        vehicle_type: avail.vehicle_type,
        time_mode: 'current',
        target_datetime: null,
        last_intent: intent,
      },
      answer:
        `ℹ️ **${avail.parking_name}** does not have **${meta?.label || avail.vehicle_type} (${meta?.code || avail.vehicle_type})** capacity configured in the system (as of ${clock} IST).`,
    };
  }

  const isAvailable = avail.available_slots > 0;
  const tone = isAvailable ? (avail.available_slots <= 3 ? 'warn' : 'good') : 'bad';
  const statusLabel = isAvailable ? 'Available' : 'Full';

  let answer;
  if (intent === 'vehicle_capacity') {
    answer =
      `🅿️ **${meta.label} (${meta.code}) Capacity — ${avail.parking_name}:**\n` +
      `• **Total Capacity:** **${avail.total_slots}** ${meta.label.toLowerCase()} slots\n` +
      `• **Currently Occupied:** **${avail.occupied_slots}** | **Available Now:** **${avail.available_slots}**\n` +
      `• *Live as of ${clock} IST*`;
  } else if (!isAvailable) {
    answer =
      `🔴 **No ${meta.label} (${meta.code}) slots available — ${avail.parking_name}:**\n` +
      `• **Available:** **0 / ${avail.total_slots}** (**${avail.occupied_slots}** occupied)\n` +
      `• *Live as of ${clock} IST*`;
  } else {
    answer =
      `✅ **${avail.parking_name}** currently has **${avail.available_slots} ${meta.label.toLowerCase()} (${meta.code}) ${avail.available_slots === 1 ? 'slot' : 'slots'} available** (**${avail.occupied_slots}** occupied out of **${avail.total_slots}** total).\n` +
      `• *Live as of ${clock} IST*`;
  }

  return {
    success: true,
    schema_version: 1,
    intent,
    source: 'mongodb_live',
    as_of: avail.as_of,
    confidence: 'high',
    parking_id: avail.parking_id,
    data: avail,
    card: {
      type: 'vehicle_availability_card',
      intent,
      title: intent === 'vehicle_capacity' ? `${meta.label} capacity` : `${meta.label} availability`,
      subtitle: `${avail.parking_name} · ${avail.parking_id}`,
      status: {
        tone,
        label: statusLabel,
        value: `${avail.available_slots} of ${avail.total_slots} free`,
        sub: `As of ${clock} IST · Live DB`,
      },
      mongo_id: avail.mongo_id,
      parking_id: avail.parking_id,
      vehicle_type: avail.vehicle_type,
      vehicle_code: avail.vehicle_code,
      total_slots: avail.total_slots,
      occupied_slots: avail.occupied_slots,
      available_slots: avail.available_slots,
      availability_status: avail.availability_status,
      as_of: avail.as_of,
      footer: `Live MongoDB check at ${clock} IST`,
    },
    context: {
      parking_id: avail.parking_id,
      parking_name: avail.parking_name,
      vehicle_type: avail.vehicle_type,
      time_mode: 'current',
      target_datetime: null,
      last_intent: intent,
    },
    answer,
  };
}

function buildAllCategoriesLiveResponse(avail, intent) {
  const clock = formatAsOfClock(avail.as_of);
  const isAvailable = avail.available_slots > 0;
  const tone = isAvailable ? (avail.available_slots <= 3 ? 'warn' : 'good') : 'bad';

  const lines = [`🅿️ **Live Parking Availability — ${avail.parking_name}:**`];
  if (avail.has_category_breakdown && avail.categories.length > 0) {
    for (const c of avail.categories) {
      const icon = c.available_slots > 0 ? '✅' : '🔴';
      lines.push(
        `• ${icon} **${c.vehicle_label} (${c.vehicle_code}):** **${c.available_slots} free** / ${c.total_slots} total (${c.occupied_slots} occupied)`
      );
    }
  } else {
    lines.push(
      `• **Overall:** **${avail.available_slots} free** / ${avail.total_slots} total (${avail.occupied_slots} occupied)`
    );
    lines.push(`• *Category-specific (2W/4W) capacity breakdown is not configured for this venue.*`);
  }
  lines.push(`• *Live as of ${clock} IST*`);

  return {
    success: true,
    schema_version: 1,
    intent,
    source: 'mongodb_live',
    as_of: avail.as_of,
    confidence: 'high',
    parking_id: avail.parking_id,
    data: avail,
    card: {
      type: 'vehicle_availability_card',
      intent,
      title: intent === 'vehicle_capacity' ? 'Parking capacity' : 'Live availability',
      subtitle: `${avail.parking_name} · ${avail.parking_id}`,
      status: {
        tone,
        label: isAvailable ? 'Available' : 'Full',
        value: `${avail.available_slots} of ${avail.total_slots} free`,
        sub: `As of ${clock} IST · Live DB`,
      },
      total_slots: avail.total_slots,
      occupied_slots: avail.occupied_slots,
      available_slots: avail.available_slots,
      availability_status: avail.availability_status,
      categories: avail.categories,
      as_of: avail.as_of,
      footer: `Live MongoDB check at ${clock} IST`,
    },
    context: {
      parking_id: avail.parking_id,
      parking_name: avail.parking_name,
      vehicle_type: null,
      time_mode: 'current',
      target_datetime: null,
      last_intent: intent,
    },
    answer: lines.join('\n'),
  };
}

function extractMinimumAvailable(message) {
  const m = String(message || '').match(/(?:at\s+least|minimum|min|>=)\s*(\d+)|(\d+)\s*\+\s*(?:slots?|spots?|spaces?)/i);
  if (!m) return 1;
  const num = Number(m[1] || m[2]);
  return Number.isFinite(num) && num >= 1 ? num : 1;
}

function isParkingSearchQuery(message) {
  const lower = message.toLowerCase();
  if (isFutureOrAggregateQuery(lower)) return false;
  return (
    /\b(find|search|show|list|any|which)\b.*\b(venues?|parkings?|places?|locations?)\b/.test(lower) ||
    /\bwhere can i park\b/.test(lower) ||
    /\bvenues? with\b/.test(lower) ||
    /\bmost free\b.*\b(slots?|spots?|spaces?)\b/.test(lower)
  );
}

const AMENITY_DISPLAY_LABELS = {
  charging: 'EV Charging',
  cctv: 'CCTV',
  covered: 'Covered Parking',
  security: 'Security',
  wheelchair: 'Wheelchair Accessible',
  valet_parking: 'Valet Parking',
  concrete_surface: 'Concrete Surface',
  open_land: 'Open Land',
};

function formatAmenityLabels(amenities = []) {
  return (amenities || []).map((a) => AMENITY_DISPLAY_LABELS[a] || a);
}

function buildParkingSearchResponse(searchRes, vehicleType, minimumAvailable, opts = {}) {
  const clock = formatAsOfClock(searchRes.as_of);
  const meta = vehicleType ? getVehicleCategoryMeta(vehicleType) : null;
  const catLabel = meta ? `${meta.label.toLowerCase()} (${meta.code})` : 'parking';
  const cityLabel = opts.city ? ` in ${opts.city}` : '';
  const isPriceSorted = opts.sortBy === 'price_asc';
  const amenityLabels = formatAmenityLabels(opts.amenities);
  const featureParts = [
    ...(opts.pinkParking ? ['Pink Parking (Women-Only)'] : []),
    ...amenityLabels,
  ];
  const amenityText = featureParts.join(', ');

  const lang = opts.lang || 'en';
  const isHi = lang === 'hi';
  if (!searchRes.results.length) {
    const emptyTitle = amenityText
      ? `No ${amenityText} venues found${cityLabel}`
      : `No ${catLabel} venues found${cityLabel}`;
    const emptyAnswer = isHi
      ? (amenityText
        ? `🔍 Abhi${cityLabel} mein **${amenityText}** ke saath khali ${catLabel} parking nahi mili (as of ${clock} IST).`
        : `🔍 Abhi${cityLabel} mein kam se kam **${minimumAvailable} khali ${catLabel}** slot wali parking nahi mili (as of ${clock} IST).`)
      : (amenityText
        ? `🔍 No active parking venues${cityLabel} currently list **${amenityText}** with available ${catLabel} slots (as of ${clock} IST).`
        : `🔍 No active parking venues${cityLabel} currently have **at least ${minimumAvailable} ${catLabel} ${minimumAvailable === 1 ? 'slot' : 'slots'}** available (as of ${clock} IST).`);
    return {
      success: true,
      schema_version: 1,
      intent: 'parking_search',
      source: 'mongodb_live',
      as_of: searchRes.as_of,
      confidence: 'high',
      parking_id: null,
      data: {
        vehicle_type: vehicleType || null,
        minimum_available: minimumAvailable,
        amenities: opts.amenities || [],
        pink_parking: Boolean(opts.pinkParking),
        total_matches: 0,
        pagination: searchRes.pagination,
        results: [],
      },
      card: {
        type: 'parking_search_results_card',
        intent: 'parking_search',
        title: emptyTitle,
        subtitle: `Checked live availability at ${clock} IST`,
        vehicle_type: vehicleType || null,
        results: [],
        footer: `Live MongoDB search at ${clock} IST`,
      },
      answer: emptyAnswer,
    };
  }

  const amenityPrefix = amenityText ? `${amenityText} ` : '';
  const headerText = isPriceSorted
    ? `🔍 **Top ${searchRes.results.length} cheapest ${amenityPrefix}${catLabel} parking${cityLabel}** (${searchRes.total_matches} found, sorted by lowest hourly price · live as of ${clock} IST):`
    : `🔍 **${amenityText ? `${amenityText} ` : 'Venues with available '}${catLabel} parking${cityLabel}** (${searchRes.total_matches} found, live as of ${clock} IST):`;
  const lines = [headerText];
  for (const r of searchRes.results) {
    const cityTxt = r.city ? ` (${r.city})` : '';
    const priceTxt = r.hourly_rate !== null ? ` · ₹${r.hourly_rate}/hr` : '';
    const matchedAmenityTxt = amenityText ? ` · ${amenityText}` : '';
    lines.push(`• **${r.parking_name}**${cityTxt} — **${r.available_slots} free** / ${r.total_slots} total${priceTxt}${matchedAmenityTxt}`);
  }
  const followUpPrompt = isHi
    ? 'Agar upar di gayi kisi parking ki slot availability dekhni ho, toh bas uska naam bataiye — main bata dunga.'
    : 'If you want to check slot availability for any particular parking above, just tell me the name — I will tell you.';
  lines.push(`\n${followUpPrompt}`);

  const cardTitle = amenityText
    ? `${isPriceSorted ? `Top ${searchRes.results.length} Cheapest ` : ''}${amenityText} Parking${opts.city ? ` — ${opts.city}` : ''}`
    : meta
    ? `Available ${meta.label} (${meta.code}) Venues`
    : 'Available Parking Venues';

  return {
    success: true,
    schema_version: 1,
    intent: 'parking_search',
    source: 'mongodb_live',
    as_of: searchRes.as_of,
    confidence: 'high',
    parking_id: null,
    data: {
      vehicle_type: vehicleType || null,
      minimum_available: minimumAvailable,
      amenities: opts.amenities || [],
      pink_parking: Boolean(opts.pinkParking),
      total_matches: searchRes.total_matches,
      pagination: searchRes.pagination,
      results: searchRes.results,
    },
    card: {
      type: 'parking_search_results_card',
      intent: 'parking_search',
      title: cardTitle,
      subtitle: `${searchRes.total_matches} active ${searchRes.total_matches === 1 ? 'venue' : 'venues'} · Live as of ${clock} IST`,
      vehicle_type: vehicleType || null,
      results: searchRes.results,
      follow_up_prompt: followUpPrompt,
      footer: amenityText
        ? `Listed facilities from ParkYourVehicle venue database · Live check at ${clock} IST`
        : `Live MongoDB search at ${clock} IST`,
    },
    answer: lines.join('\n'),
  };
}

function isVenueInfoQuery(message) {
  const lower = message.toLowerCase();
  if (/\b(compare|vs)\b/.test(lower)) return false;
  return (
    /\b(charges?|pricing|price|tariff|fee|fees|rate|rates|opening hours?|open hours?|closing|timings?|address|location|amenities|facilities|allowed|restrictions?|pink parking)\b/.test(lower) ||
    /\bwhich vehicle types?\b/.test(lower)
  );
}

function isVenueComparisonQuery(message) {
  const lower = message.toLowerCase();
  return (
    (/\b(compare|comparison|vs|versus)\b/.test(lower) ||
      /\bwhich\s+(?:one\s+)?is\s+better\b/.test(lower) ||
      /\b(?:difference|better)\s+between\b/.test(lower)) &&
    !/\ball\s*4\b|\ball\s*four\b|\ball\s*parkings?\b/.test(lower)
  );
}

function buildVenueInfoResponse(info) {
  const lines = [`🏢 **${info.parking_name}** (\`${info.parking_id}\`)`];
  lines.push(`• **Address:** ${info.address}`);
  lines.push(`• **Hours:** ${info.operating_hours}`);
  if (info.supported_categories.length > 0) {
    const catSummary = info.supported_categories
      .map((c) => `${c.vehicle_label} (${c.vehicle_code}): ${c.capacity} spots${c.hourly_rate ? `, ${c.hourly_rate}` : ''}`)
      .join(' | ');
    lines.push(`• **Supported Vehicles & Rates:** ${catSummary}`);
  } else {
    lines.push(`• **Total Capacity:** ${info.total_capacity} spots (category breakdown not listed in app data)`);
  }
  if (info.amenities.length > 0) {
    lines.push(`• **Amenities:** ${info.amenities.join(', ')}`);
  }
  if (info.restrictions.length > 0) {
    lines.push(`• **Facility / Restrictions:** ${info.restrictions.join(' · ')}`);
  }

  return {
    success: true,
    schema_version: 1,
    intent: 'venue_information',
    source: 'venue_database',
    as_of: formatIstTimestamp(),
    confidence: 'high',
    parking_id: info.parking_id,
    data: info,
    card: {
      type: 'venue_information_card',
      intent: 'venue_information',
      title: info.parking_name,
      subtitle: `${info.parking_id} · Authoritative venue record`,
      venue_info: info,
      footer: 'Source: ParkYourVehicle venue database',
    },
    context: {
      parking_id: info.parking_id,
      parking_name: info.parking_name,
      vehicle_type: null,
      time_mode: 'static',
      target_datetime: null,
      last_intent: 'venue_information',
    },
    answer: lines.join('\n'),
  };
}

function buildVenueComparisonResponse(comp) {
  const clock = formatAsOfClock(comp.as_of);
  const meta = comp.vehicle_type ? getVehicleCategoryMeta(comp.vehicle_type) : null;
  const metricLabel = meta ? `${meta.label} (${meta.code})` : 'All Vehicles';
  const formattedItems = comp.items.map((item) => {
    const amenLabels = [
      ...(item.pink_parking ? ['Pink Parking'] : []),
      ...formatAmenityLabels(item.amenities || []),
    ];
    return {
      ...item,
      amenity_labels: amenLabels,
    };
  });

  const lines = [`⚖️ **Live Venue Comparison (${metricLabel})** — *ranked by Price · Amenities · Availability · as of ${clock} IST*:`];
  for (const item of formattedItems) {
    const rateTxt = item.hourly_rate ? ` · ${item.hourly_rate}` : '';
    const amenTxt = item.amenity_labels.length > 0 ? ` · Amenities: ${item.amenity_labels.join(', ')}` : ' · Amenities: None listed';
    const bestTag = item.is_best_overall ? ' [Best Overall]' : '';
    lines.push(`• **${item.parking_name}**${bestTag}${rateTxt}${amenTxt} — **${item.available_slots} free** / ${item.total_slots} total`);
  }
  if (comp.recommendation) {
    lines.push(`\n**Summary:** ${comp.recommendation}`);
  }

  return {
    success: true,
    schema_version: 1,
    intent: 'parking_comparison',
    source: 'mongodb_live',
    as_of: comp.as_of,
    confidence: 'high',
    parking_id: formattedItems[0]?.parking_id || null,
    data: { ...comp, items: formattedItems },
    card: {
      type: 'parking_comparison_card',
      intent: 'parking_comparison',
      title: `Venue Comparison (${metricLabel})`,
      subtitle: `Ranked by Price · Amenities · Availability · as of ${clock} IST`,
      comparison: formattedItems,
      recommendation: comp.recommendation || null,
      as_of: comp.as_of,
      footer: `Live MongoDB comparison at ${clock} IST`,
    },
    answer: lines.join('\n'),
  };
}

function isVehicleFollowUpQuery(message, hasContextParking) {
  if (!hasContextParking) return false;
  const lower = message.toLowerCase();
  if (isFutureOrAggregateQuery(lower)) return false;
  if (isTodayVehicleOrCheckinQuery(lower)) return false;
  if (isParkedVehicleTypeOrIdentityQuery(lower)) return false;
  if (isParkingSearchQuery(lower) || isVenueInfoQuery(lower)) return false;
  const cats = extractVehicleCategories(lower);
  if (cats.length !== 1) return false;
  return /\b(what about|how about|and|for)\b/i.test(lower) || lower.split(/\s+/).length <= 5;
}

function isBookingGuidanceQuery(message) {
  const lower = message.toLowerCase();
  return /\b(how do i book|how to book|booking process|how does booking work)\b/.test(lower);
}

function isBookingHandoffQuery(message) {
  const lower = message.toLowerCase();
  if (isBookingGuidanceQuery(lower)) return false;
  return (
    /\b(book|reserve)\b.*\b(slot|slots|spot|spots|space|spaces|one|car|bike|scooter|2w|4w|here|at|this)\b/.test(lower) ||
    /\b(i want to book|let me book|proceed to book|book now)\b/.test(lower)
  );
}

async function buildBookingGuidanceResponse({
  normalizedMessage = '',
  parkingName = null,
  contextParkingId = null,
  vehicleType = null,
  lang = 'en',
} = {}) {
  const isHi = lang === 'hi';
  const meta = vehicleType ? getVehicleCategoryMeta(vehicleType) : null;
  const catLabel = meta ? `${meta.label} (${meta.code})` : (isHi ? 'aapki gaadi' : 'your vehicle');
  const asOf = formatIstTimestamp();
  const clock = formatAsOfClock(asOf);

  let resolvedSpace = null;
  try {
    const venueRes = await resolveParkingVenue({
      query: normalizedMessage,
      parkingName,
      contextParkingId,
    });
    if (venueRes.status === 'matched') {
      resolvedSpace = venueRes.space;
    }
  } catch {
    // non-fatal: fall back to generic guidance
  }

  if (resolvedSpace) {
    const pid = resolvedSpace.parkingId || resolvedSpace._id.toString();
    const mongoId = resolvedSpace._id.toString();
    const venueTitle = resolvedSpace.title;
    const handoffUrl = vehicleType
      ? `/parking-details/${mongoId}?vehicleType=${encodeURIComponent(vehicleType)}`
      : `/parking-details/${mongoId}`;

    let avail = null;
    try {
      avail = await getParkingVehicleAvailability({
        parkingId: pid,
        vehicleType,
      });
    } catch {
      // non-fatal live snapshot
    }

    const info = buildVenueInfoPayload(resolvedSpace);
    const catInfo = vehicleType
      ? info.supported_categories.find((c) => c.vehicle_type === vehicleType)
      : info.supported_categories[0];
    const rateTxt = catInfo?.hourly_rate ? ` · ${catInfo.hourly_rate}` : '';
    const availTxt = avail
      ? ` · ${avail.available_slots}/${avail.total_slots} ${meta ? `${meta.label} (${meta.code}) ` : ''}slots free`
      : '';

    const ctaLabel = isHi
      ? (meta ? `${venueTitle} par ${meta.code} Book Karein` : `${venueTitle} par Book Karein`)
      : (meta ? `Book ${meta.code} at ${venueTitle}` : `Book at ${venueTitle}`);
    const steps = isHi
      ? [
          `Neeche **${ctaLabel}** button par tap karein${meta ? ` (**${catLabel}** pehle se select rahega)` : ''}.`,
          `Apni **date**, **start time**, aur **duration** (ya pass option) chunein.`,
          `Apni **${meta ? `${meta.code} ` : ''}gaadi ki details** bharein aur **Book** par tap karein — server live availability check karke aapka slot hold kar lega.`,
        ]
      : [
          `Tap **${ctaLabel}** below to open the venue booking page${meta ? ` with **${catLabel}** pre-selected` : ''}.`,
          `Select your **date**, **start time**, and **duration** (or pass option if needed).`,
          `Enter your **${meta ? `${meta.code} ` : ''}vehicle details** and tap **Book** — the server revalidates live availability and places a temporary hold while you complete payment.`,
        ];

    return {
      success: true,
      schema_version: 1,
      intent: 'booking_guidance',
      source: 'booking_guidance',
      as_of: asOf,
      confidence: 'high',
      parking_id: pid,
      data: {
        parking_id: pid,
        mongo_id: mongoId,
        parking_name: venueTitle,
        vehicle_type: vehicleType || null,
        handoff_url: handoffUrl,
        available_slots: avail?.available_slots ?? null,
        total_slots: avail?.total_slots ?? null,
      },
      card: {
        type: 'booking_guidance_card',
        intent: 'booking_guidance',
        title: isHi
          ? `Book Kaise Karein — ${venueTitle}${meta ? ` (${meta.code})` : ''}`
          : `How to Book — ${venueTitle}${meta ? ` (${meta.code})` : ''}`,
        subtitle: `${pid}${availTxt}${rateTxt}`,
        steps: steps.map((s) => s.replace(/\*\*/g, '')),
        handoff_url: handoffUrl,
        cta_label: ctaLabel,
        vehicle_type: vehicleType || null,
        mongo_id: mongoId,
        parking_id: pid,
        footer: isHi
          ? `Live availability ${clock} IST par check ki gayi · Slot server confirmation ke baad hi reserve hota hai.`
          : `Live availability checked as of ${clock} IST · A slot is reserved only after server confirmation.`,
      },
      context: {
        parking_id: pid,
        parking_name: venueTitle,
        vehicle_type: vehicleType || null,
        time_mode: 'static',
        target_datetime: null,
        last_intent: 'booking_guidance',
      },
      answer:
        (isHi
          ? `🅿️ **Book Kaise Karein — ${venueTitle}${meta ? ` (${meta.code})` : ''}:**\n`
          : `🅿️ **How to Book — ${venueTitle}${meta ? ` (${meta.code})` : ''}:**\n`) +
        steps.map((s, i) => `${i + 1}. ${s}`).join('\n') +
        (isHi
          ? `\n\n*Note: Slot sirf server confirmation ke baad hi reserve hota hai.*`
          : `\n\n*Note: Chatbot availability checks are informational only; a slot is reserved only after server confirmation.*`),
    };
  }

  return {
    success: true,
    schema_version: 1,
    intent: 'booking_guidance',
    source: 'booking_guidance',
    as_of: asOf,
    confidence: 'high',
    parking_id: contextParkingId,
    answer: isHi
      ? `🅿️ **Parking Book Kaise Karein${meta ? ` (${meta.code})` : ''}:**\n` +
        `1. Koi parking venue kholein (ya mujhse available parkings dikhane ko kahein).\n` +
        `2. **${catLabel}**, **date**, **start time**, aur **duration** chunein.\n` +
        `3. **Book** par tap karein — server live availability check karke payment ke dauran slot hold karega.\n\n` +
        `*Note: Slot sirf server confirmation ke baad hi reserve hota hai.*`
      : `🅿️ **How Hourly Booking Works${meta ? ` (${meta.code})` : ''}:**\n` +
        `1. Open a parking venue (or ask me to find available venues).\n` +
        `2. Choose **${catLabel}**, **date**, **start time**, and **duration**.\n` +
        `3. Tap **Book** — the server revalidates live slot availability and places a temporary hold while you complete payment.\n\n` +
        `*Note: Chatbot availability checks are informational only; a slot is reserved only after server confirmation.*`,
  };
}

function logChatbotTelemetry({ startedAt, result, fallbackPath = null }) {
  try {
    logger.info('[parkingInsightsChat] query_handled', {
      intent: result?.intent || 'unknown',
      source: result?.source || 'unknown',
      venue_resolved: Boolean(result?.parking_id),
      vehicle_category: result?.data?.vehicle_type || result?.context?.vehicle_type || null,
      duration_ms: Date.now() - startedAt,
      as_of: result?.as_of || null,
      error_code: result?.error?.code || null,
      fallback_path: fallbackPath,
    });
  } catch {
    // non-fatal telemetry
  }
}

/**
 * Ask the ML parking insights chatbot a natural-language question.
 */
export async function askParkingInsights(message, parkingName = null, contextParkingId = null, sessionContext = null, options = {}) {
  const startedAt = Date.now();
  const activeLang = detectHinglishLanguage(message, sessionContext);
  try {
    const res = await askParkingInsightsInternal(message, parkingName, contextParkingId, sessionContext, options);
    if (res && typeof res === 'object') {
      res.context = { ...(res.context || {}), lang: res.context?.lang || activeLang };
    }
    logChatbotTelemetry({ startedAt, result: res, fallbackPath: res?._fallbackPath || null });
    if (res && '_fallbackPath' in res) {
      delete res._fallbackPath;
    }
    return res;
  } catch (err) {
    const failRes = {
      success: false,
      schema_version: 1,
      intent: 'error',
      source: 'mongodb_live',
      as_of: formatIstTimestamp(),
      confidence: 'low',
      parking_id: null,
      error: {
        code: err?.code || 'INTERNAL_ERROR',
        message: 'Parking assistant encountered an error while checking data.',
      },
      answer: '⚠️ Sorry, I could not complete that parking check right now. Please try again in a moment.',
    };
    logChatbotTelemetry({ startedAt, result: failRes, fallbackPath: 'exception_guard' });
    return failRes;
  }
}

function buildVehiclePricingResponse(info, vehicleType) {
  if (vehicleType) {
    const meta = getVehicleCategoryMeta(vehicleType);
    const cat = info.supported_categories.find((c) => c.vehicle_type === vehicleType);
    if (!cat) {
      return {
        success: true,
        schema_version: 1,
        intent: 'vehicle_pricing',
        source: 'venue_database',
        as_of: formatIstTimestamp(),
        confidence: 'high',
        parking_id: info.parking_id,
        data: { parking_id: info.parking_id, parking_name: info.parking_name, vehicle_type: vehicleType, hourly_rate: null },
        context: {
          parking_id: info.parking_id,
          parking_name: info.parking_name,
          vehicle_type: vehicleType,
          time_mode: 'static',
          target_datetime: null,
          last_intent: 'vehicle_pricing',
        },
        answer: `ℹ️ **${info.parking_name}** does not have **${meta?.label || vehicleType} (${meta?.code || vehicleType})** pricing listed in app data.`,
      };
    }

    const rateParts = [];
    if (cat.hourly_rate) rateParts.push(`**${cat.hourly_rate}**`);
    if (cat.day_rate) rateParts.push(`Day: **${cat.day_rate}**`);
    if (cat.weekly_pass) rateParts.push(`Weekly: **${cat.weekly_pass}**`);
    if (cat.monthly_pass) rateParts.push(`Monthly: **${cat.monthly_pass}**`);

    const rateTxt = rateParts.length > 0 ? rateParts.join(' · ') : 'Not listed in app data';
    return {
      success: true,
      schema_version: 1,
      intent: 'vehicle_pricing',
      source: 'venue_database',
      as_of: formatIstTimestamp(),
      confidence: 'high',
      parking_id: info.parking_id,
      data: {
        parking_id: info.parking_id,
        parking_name: info.parking_name,
        vehicle_type: vehicleType,
        vehicle_code: cat.vehicle_code,
        hourly_rate: cat.hourly_rate,
        day_rate: cat.day_rate,
      },
      card: {
        type: 'venue_information_card',
        intent: 'vehicle_pricing',
        title: `${cat.vehicle_label} (${cat.vehicle_code}) Pricing`,
        subtitle: `${info.parking_name} · ${info.parking_id}`,
        status: {
          tone: 'info',
          label: `${cat.vehicle_code} Rate`,
          value: cat.hourly_rate || 'Not listed',
          sub: [cat.day_rate, cat.weekly_pass, cat.monthly_pass].filter(Boolean).join(' · ') || 'Hourly tariff',
        },
        footer: 'Source: ParkYourVehicle venue database',
      },
      context: {
        parking_id: info.parking_id,
        parking_name: info.parking_name,
        vehicle_type: vehicleType,
        time_mode: 'static',
        target_datetime: null,
        last_intent: 'vehicle_pricing',
        pending_clarification: null,
      },
      answer: `💰 **${cat.vehicle_label} (${cat.vehicle_code}) Pricing — ${info.parking_name}:** ${rateTxt}`,
    };
  }

  return buildVenueInfoResponse(info);
}

function buildVenueHoursResponse(info) {
  const hasHours = info.operating_hours && !/not listed|no fixed daily/i.test(info.operating_hours);
  const answer = hasHours
    ? `🕒 **Operating Hours — ${info.parking_name}:** ${info.operating_hours}`
    : `🕒 **Operating Hours — ${info.parking_name}:** I couldn't find verified daily opening/closing hours in the app's venue data. Please contact the parking facility to confirm its opening and closing times.`;
  return {
    success: true,
    schema_version: 1,
    intent: 'venue_hours',
    source: 'venue_database',
    as_of: formatIstTimestamp(),
    confidence: 'high',
    parking_id: info.parking_id,
    data: {
      parking_id: info.parking_id,
      parking_name: info.parking_name,
      operating_hours: info.operating_hours,
    },
    card: {
      type: 'venue_information_card',
      intent: 'venue_hours',
      title: `Operating Hours — ${info.parking_name}`,
      subtitle: `${info.parking_id} · Venue database`,
      status: {
        tone: hasHours ? 'good' : 'warn',
        label: hasHours ? 'Verified Hours' : 'Hours Not Listed',
        value: hasHours ? info.operating_hours : 'Contact facility',
      },
      footer: 'Source: ParkYourVehicle venue database',
    },
    context: {
      parking_id: info.parking_id,
      parking_name: info.parking_name,
      vehicle_type: null,
      time_mode: 'static',
      target_datetime: null,
      last_intent: 'venue_hours',
      pending_clarification: null,
    },
    answer,
  };
}

function buildVehicleClarificationResponse(vehicleEntity, intent, contextParkingId = null) {
  const isMfg = vehicleEntity.status === 'ambiguous_manufacturer';
  const prompt = isMfg
    ? `🤔 **${vehicleEntity.manufacturer}** makes both 2-wheelers and 4-wheelers. Could you tell me the model (e.g., *Activa* or *City*) or whether it is a **2W (scooter/bike)** or **4W (car)**?`
    : `🤔 I couldn't verify the parking category for **${vehicleEntity.vehicle_type || 'that vehicle'}**. Please specify whether it is a **2W (bike/scooter)**, **4W (car)**, or **heavy vehicle**.`;

  return {
    success: false,
    schema_version: 1,
    intent,
    source: 'nlu_clarification',
    as_of: formatIstTimestamp(),
    confidence: 'medium',
    parking_id: contextParkingId,
    data: {
      vehicle_entity: vehicleEntity,
      parking_category: 'UNKNOWN',
    },
    clarification: {
      type: 'vehicle_category',
      options: ['2W (Bike / Scooter)', '4W (Car / SUV)', 'Heavy Vehicle'],
    },
    context: {
      parking_id: contextParkingId,
      pending_clarification: {
        type: 'vehicle_for_query',
        intent,
      },
    },
    answer: prompt,
  };
}

function buildSafetyCheckResponse(info, space, lang = 'en') {
  const isHi = lang === 'hi';
  const amenities = Array.isArray(info.amenities) ? info.amenities : [];
  const hasCctv = amenities.includes('cctv');
  const hasSecurity = amenities.includes('security');
  const hasPink = Boolean(space?.pinkParking);

  const safetyFeatures = [];
  if (hasCctv) safetyFeatures.push('CCTV / Camera');
  if (hasSecurity) safetyFeatures.push('Security');
  if (hasPink) safetyFeatures.push('Pink Parking');

  let answer;
  if (safetyFeatures.length > 0) {
    const featTxt = safetyFeatures.join(', ');
    answer = isHi
      ? `Haan, **${info.parking_name}** par safety facilities available hain — **${featTxt}** listed hai.`
      : `Yes, **${info.parking_name}** has safety measures listed — **${featTxt}** ${safetyFeatures.length > 1 ? 'are' : 'is'} available.`;
  } else {
    answer = isHi
      ? `**${info.parking_name}** ke app data mein abhi **CCTV / Camera** ya dedicated **Security** specifically listed nahi hai, lekin yeh ParkYourVehicle par ek active verified venue hai. Booking se pehle venue details zaroor check kar lein.`
      : `Dedicated **CCTV / Camera** or **Security** is not specifically listed in the app data for **${info.parking_name}** right now, though it is an active verified venue on ParkYourVehicle. Please review the venue details before booking.`;
  }

  return {
    success: true,
    schema_version: 1,
    intent: 'venue_amenities',
    source: 'venue_database',
    as_of: formatIstTimestamp(),
    confidence: 'high',
    parking_id: info.parking_id,
    data: {
      parking_id: info.parking_id,
      parking_name: info.parking_name,
      amenities: info.amenities,
      pink_parking: hasPink,
      safety_features: safetyFeatures,
    },
    context: {
      parking_id: info.parking_id,
      parking_name: info.parking_name,
      vehicle_type: null,
      time_mode: 'static',
      target_datetime: null,
      last_intent: 'venue_amenities',
      pending_clarification: null,
    },
    answer,
  };
}

function buildSpecificAmenityCheckResponse(info, space, { amenities = [], pinkParking = false, lang = 'en' } = {}) {
  const isHi = lang === 'hi';
  const checks = [];
  if (pinkParking) {
    checks.push({
      key: 'pink_parking',
      label: 'Pink Parking',
      available: Boolean(space?.pinkParking),
    });
  }
  for (const key of amenities) {
    const label = formatAmenityLabels([key])[0] || key.replace(/_/g, ' ');
    checks.push({
      key,
      label,
      available: Array.isArray(info.amenities) && info.amenities.includes(key),
    });
  }

  let answer;
  if (checks.length === 1) {
    const item = checks[0];
    if (item.available) {
      answer = isHi
        ? `Haan, **${item.label}** **${info.parking_name}** par available hai.`
        : `Yes, **${item.label}** is available at **${info.parking_name}**.`;
    } else {
      const availableLabels = formatAmenityLabels(info.amenities || []);
      const availNote = availableLabels.length > 0
        ? (isHi
          ? `\n• **Available suvidhayein:** ${availableLabels.join(', ')}`
          : `\n• **Available amenities:** ${availableLabels.join(', ')}`)
        : '';
      answer = isHi
        ? `Nahi, **${item.label}** **${info.parking_name}** par available nahi hai.${availNote}`
        : `No, **${item.label}** is not available at **${info.parking_name}**.${availNote}`;
    }
  } else {
    const lines = checks.map(
      (c) => `• **${c.label}:** ${c.available ? (isHi ? 'Haan, available hai' : 'Yes, available') : (isHi ? 'Nahi, available nahi hai' : 'No, not available')}`
    );
    answer = `🏢 **${isHi ? 'Suvidha Check' : 'Amenity Check'} — ${info.parking_name}:**\n${lines.join('\n')}`;
  }

  return {
    success: true,
    schema_version: 1,
    intent: 'venue_amenities',
    source: 'venue_database',
    as_of: formatIstTimestamp(),
    confidence: 'high',
    parking_id: info.parking_id,
    data: {
      parking_id: info.parking_id,
      parking_name: info.parking_name,
      amenities: info.amenities,
      pink_parking: Boolean(space?.pinkParking),
      checks,
    },
    context: {
      parking_id: info.parking_id,
      parking_name: info.parking_name,
      vehicle_type: null,
      time_mode: 'static',
      target_datetime: null,
      last_intent: 'venue_amenities',
      pending_clarification: null,
    },
    answer,
  };
}

function buildAmenitiesResponse(info) {
  const amenTxt = info.amenities.length > 0
    ? info.amenities.join(', ')
    : 'No specific amenities listed in app data';
  const restTxt = info.restrictions.length > 0 ? `\n• **Facility / Notes:** ${info.restrictions.join(' · ')}` : '';
  return {
    success: true,
    schema_version: 1,
    intent: 'venue_amenities',
    source: 'venue_database',
    as_of: formatIstTimestamp(),
    confidence: 'high',
    parking_id: info.parking_id,
    data: {
      parking_id: info.parking_id,
      parking_name: info.parking_name,
      amenities: info.amenities,
      restrictions: info.restrictions,
    },
    card: {
      type: 'venue_information_card',
      intent: 'venue_amenities',
      title: `Facilities & Amenities — ${info.parking_name}`,
      subtitle: `${info.parking_id} · Authoritative venue record`,
      venue_info: info,
      footer: 'Source: ParkYourVehicle venue database',
    },
    context: {
      parking_id: info.parking_id,
      parking_name: info.parking_name,
      vehicle_type: null,
      time_mode: 'static',
      target_datetime: null,
      last_intent: 'venue_amenities',
      pending_clarification: null,
    },
    answer: `🏢 **Facilities & Amenities — ${info.parking_name}:**\n• **Amenities:** ${amenTxt}${restTxt}`,
  };
}

function buildVenueSelectedResponse(space) {
  const pid = space.parkingId || space._id.toString();
  const city = space.address?.city ? ` (${space.address.city})` : '';
  return {
    success: true,
    schema_version: 1,
    intent: 'venue_resolution',
    source: 'venue_database',
    as_of: formatIstTimestamp(),
    confidence: 'high',
    parking_id: pid,
    data: {
      parking_id: pid,
      mongo_id: space._id.toString(),
      parking_name: space.title,
      city: space.address?.city || null,
    },
    context: {
      parking_id: pid,
      parking_name: space.title,
      vehicle_type: null,
      time_mode: 'current',
      target_datetime: null,
      last_intent: 'venue_resolution',
    },
    answer:
      `🅿️ **${space.title}**${city} (\`${pid}\`) selected.\n` +
      `You can ask me:\n` +
      `• *Is car or scooter parking available right now?*\n` +
      `• *What is the scooter/car price?*\n` +
      `• *What facilities are available?*\n` +
      `• *What will occupancy look like tomorrow?*`,
  };
}

function buildSyntheticOccupancyQuestion(targetDateIso, targetHour = null) {
  const dayName = targetDateIso
    ? new Date(`${targetDateIso}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })
    : '';
  const hourTxt =
    targetHour !== null && targetHour !== undefined
      ? ` at ${String(targetHour).padStart(2, '0')}:00`
      : '';
  return `What will occupancy look like on ${dayName || targetDateIso} (${targetDateIso})${hourTxt}?`;
}

function classifyOccupancyLevel(pct, lang = 'en') {
  const isHi = lang === 'hi';
  if (pct < 35) {
    return {
      level: 'Low',
      guidance: isHi
        ? 'Kaafi jagah khali rehne ki ummeed hai; slot milna ya book karna aasaan rahega.'
        : 'Plenty of space is typically expected; finding or booking a spot should be easy.',
    };
  }
  if (pct <= 70) {
    return {
      level: 'Moderate',
      guidance: isHi
        ? 'Normal traffic ki ummeed hai; slots mil jayenge, lekin peak hours mein pehle book karna behtar rahega.'
        : 'Steady traffic is expected; spots are generally available, though booking ahead is helpful during peak hours.',
    };
  }
  return {
    level: 'High',
    guidance: isHi
      ? 'Zyada bheed ki ummeed hai; app se pehle hi apna slot book kar lena recommended hai.'
      : 'Heavy demand is expected; booking your slot in advance through the app is recommended to secure a spot.',
  };
}

function getVenuePeakHoursLine(venueId) {
  if (!venueId) return null;
  try {
    const statsPath = path.join(ML_DIR, 'models', `${venueId}_stats.json`);
    if (!fs.existsSync(statsPath)) return null;
    const stats = JSON.parse(fs.readFileSync(statsPath, 'utf-8'));
    const labels = Array.isArray(stats?.hourly?.peak_hours_labels) ? stats.hourly.peak_hours_labels : [];
    const busiest = stats?.hourly?.busiest_hour_label || null;
    if (!labels.length && !busiest) return null;
    const busiestTxt = busiest ? ` (Busiest: ${busiest})` : '';
    return `**Rush / Peak Hours:** ${labels.join(', ')}${busiestTxt}`;
  } catch {
    return null;
  }
}

function formatCleanFutureOccupancySummary({
  rawAnswer,
  venueId = null,
  vehicleMeta = null,
  cleanDayLabel = '',
  targetHourTxt = '',
  forecastFor = '',
  hasExplicitTime = false,
  lang = 'en',
}) {
  const lines = [];

  const rawLines = String(rawAnswer || '').split(/\r?\n/).filter((l) => l.trim());
  const firstLinePct = rawLines.length > 0 ? rawLines[0].match(/(\d+(?:\.\d+)?)\s*%/) : null;
  const pctMatches = [...String(rawAnswer || '').matchAll(/(\d+(?:\.\d+)?)\s*%/g)].map((m) => Number(m[1]));
  const primaryPct = firstLinePct ? Number(firstLinePct[1]) : pctMatches.length > 0 ? pctMatches[0] : null;
  const vehicleLabel = vehicleMeta ? `${vehicleMeta.label} (${vehicleMeta.code})` : 'Parking';
  let demandLevel = null;

  if (primaryPct !== null && Number.isFinite(primaryPct)) {
    const { level, guidance } = classifyOccupancyLevel(primaryPct, lang);
    demandLevel = level;
    const whenTxt = hasExplicitTime && targetHourTxt
      ? `**${targetHourTxt.replace(/^\s*at\s+/i, '')}** on **${cleanDayLabel}**`
      : `**${cleanDayLabel || forecastFor}**`;
    lines.push(
      lang === 'hi'
        ? `**${vehicleLabel}** ke liye ${whenTxt} par expected demand **${level}** hai — ${guidance}`
        : `For **${vehicleLabel}** ${hasExplicitTime ? 'at ' : 'on '}${whenTxt}, expected demand is **${level}** — ${guidance}`
    );
    const busyMatch = String(rawAnswer || '').match(/(?:busiest|peak|rush)[^.\n]*/i);
    if (!hasExplicitTime) {
      if (busyMatch) {
        const cleanedBusy = busyMatch[0]
          .replace(/\s*\(?\d+(?:\.\d+)?\s*%\)?/g, '')
          .replace(/\*{1,2}/g, '')
          .trim();
        if (cleanedBusy) lines.push(cleanedBusy);
      } else {
        const peakLine = getVenuePeakHoursLine(venueId);
        if (peakLine) lines.push(peakLine);
      }
    }
  } else {
    const cleaned = String(rawAnswer || '')
      .replace(/\s*\(?\d+(?:\.\d+)?\s*%\)?/g, '')
      .trim();
    lines.push(cleaned || `For **${vehicleLabel}** on **${forecastFor}**, historical demand data is available.`);
  }

  return { text: lines.join('\n'), demandLevel };
}

async function handleVehicleForSearchSelection({ searchCtx, chosenVehicle, searchIdFallback = null }) {
  const isPlainCitySearch =
    !searchCtx.sort_by &&
    !searchCtx.area &&
    (!searchCtx.amenities || searchCtx.amenities.length === 0) &&
    !searchCtx.pink_parking &&
    Boolean(searchCtx.city);

  if (isPlainCitySearch) {
    return {
      success: true,
      schema_version: 1,
      intent: 'parking_search',
      source: 'mongodb_live',
      as_of: formatIstTimestamp(),
      confidence: 'high',
      parking_id: null,
      clarification: { type: 'location_for_search' },
      context: {
        parking_id: null,
        parking_name: null,
        vehicle_type: chosenVehicle,
        time_mode: searchCtx.date_meta ? 'future' : 'current',
        target_datetime: searchCtx.date_meta?.target_date_iso || null,
        last_intent: 'parking_search',
        active_search: {
          ...searchCtx,
          vehicle_type: chosenVehicle,
          status: 'awaiting_location',
        },
        pending_clarification: {
          type: 'location_for_search',
          city: searchCtx.city,
          vehicle_type: chosenVehicle,
          date_meta: searchCtx.date_meta || null,
        },
      },
      answer: `Which area or landmark in **${searchCtx.city}** are you looking near (for example, *ISBT*, *Sewla Khurd*, or *Tapkeshwar*)? I'll show the top 5 nearest options with View & Book.`,
    };
  }

  const isPriceSorted = searchCtx.sort_by === 'price_asc';
  const searchRes = await searchAvailableParkings({
    vehicleType: chosenVehicle,
    minimumAvailable: searchCtx.minimum_available || 1,
    city: searchCtx.city || null,
    area: searchCtx.area || null,
    sortBy: searchCtx.sort_by || null,
    limit: isPriceSorted ? 5 : 10,
  });
  const resp = buildParkingSearchResponse(searchRes, chosenVehicle, searchCtx.minimum_available || 1, {
    city: searchCtx.city || null,
    sortBy: searchCtx.sort_by || null,
  });
  resp.context = {
    parking_id: null,
    parking_name: null,
    vehicle_type: chosenVehicle,
    time_mode: searchCtx.date_meta ? 'future' : 'current',
    target_datetime: searchCtx.date_meta?.target_date_iso || null,
    last_intent: 'parking_search',
    last_search_results: searchRes.results.map((r) => ({ parking_id: r.parking_id, parking_name: r.parking_name })),
    active_search: {
      search_id: searchCtx.search_id || searchIdFallback || `srch_${Date.now()}`,
      type: 'parking_recommendations',
      city: searchCtx.city || null,
      area: searchCtx.area || null,
      sort_by: searchCtx.sort_by || null,
      date_meta: searchCtx.date_meta || null,
      minimum_available: searchCtx.minimum_available || 1,
      vehicle_type: chosenVehicle,
      status: 'completed',
    },
    pending_clarification: null,
  };
  return resp;
}

function buildUnifiedVehicleChoiceResponse({ city = null, area = null, sortBy = null, minimumAvailable = 1, dateMeta = null, lang = 'en' }) {
  const isHi = lang === 'hi';
  const searchId = `srch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const citySuffix = city ? ` in **${city}**` : '';
  return {
    success: true,
    schema_version: 1,
    intent: 'parking_search',
    source: 'mongodb_live',
    as_of: formatIstTimestamp(),
    confidence: 'high',
    parking_id: null,
    clarification: {
      type: 'vehicle_for_search',
      search_id: searchId,
      options: [
        { label: '2-Wheeler', value: '2 wheeler', vehicle_type: 'twoWheeler' },
        { label: '4-Wheeler', value: '4 wheeler', vehicle_type: 'fourWheeler' },
      ],
    },
    card: {
      type: 'vehicle_choice_card',
      intent: 'parking_search',
      search_id: searchId,
      title: `${isHi ? 'Gaadi Chunein' : 'Select Vehicle Type'}${city ? ` — ${city}` : ''}`,
      subtitle: isHi ? 'Kis gaadi ke liye parking suggestions chahiye?' : 'Which vehicle do you need parking suggestions for?',
      options: [
        { label: '2-Wheeler (Scooter / Bike)', value: '2 wheeler', vehicle_type: 'twoWheeler' },
        { label: '4-Wheeler (Car / SUV)', value: '4 wheeler', vehicle_type: 'fourWheeler' },
      ],
      footer: isHi ? 'Hourly rates aur View & Book dekhne ke liye option chunein' : 'Choose an option to view top recommendations with hourly rates & View & Book',
    },
    context: {
      parking_id: null,
      parking_name: null,
      vehicle_type: null,
      time_mode: dateMeta ? 'future' : 'current',
      target_datetime: dateMeta?.target_date_iso || null,
      last_intent: 'parking_search',
      active_search: {
        search_id: searchId,
        type: 'parking_recommendations',
        city,
        area,
        sort_by: sortBy,
        date_meta: dateMeta,
        minimum_available: minimumAvailable,
        vehicle_type: null,
        status: 'awaiting_vehicle',
      },
      pending_clarification: {
        type: 'vehicle_for_search',
        search_id: searchId,
        city,
        area,
        sort_by: sortBy,
        date_meta: dateMeta,
        minimum_available: minimumAvailable,
      },
    },
    answer:
      `🚗🛵 For which vehicle do you need parking suggestions${citySuffix} — **2-Wheeler** or **4-Wheeler**?\n\n` +
      `• **2-Wheeler** (Scooter / Bike)\n` +
      `• **4-Wheeler** (Car / SUV)`,
  };
}

async function askParkingInsightsInternal(message, parkingName = null, contextParkingId = null, sessionContext = null, options = {}) {
  const rawLang = detectHinglishLanguage(message, sessionContext);
  const normalizedMessage = normalizeUserQuery(message);
  const effectiveContextParkingId = contextParkingId || sessionContext?.parking_id || null;
  const nlu = {
    ...understandParkingQuery(normalizedMessage, sessionContext),
    lang: rawLang,
  };

  // ── Structured UI Action Handling (takes priority over venue follow-up heuristics) ──
  const uiAction = options?.action;
  if (uiAction && uiAction.action === 'select_vehicle_for_search') {
    const activeSearch = sessionContext?.active_search;
    const pendingSearch =
      sessionContext?.pending_clarification?.type === 'vehicle_for_search'
        ? sessionContext.pending_clarification
        : null;
    const searchCtx =
      activeSearch && (!uiAction.searchId || !activeSearch.search_id || activeSearch.search_id === uiAction.searchId)
        ? activeSearch
        : activeSearch || pendingSearch;

    const matchedCats = extractVehicleCategories(normalizedMessage);
    const chosenVehicle =
      resolveVehicleCategory(uiAction.vehicleType) ||
      nlu.vehicle_type ||
      (matchedCats.length === 1 ? matchedCats[0] : null);

    if (searchCtx && chosenVehicle) {
      return handleVehicleForSearchSelection({
        searchCtx,
        chosenVehicle,
        searchIdFallback: uiAction.searchId || null,
      });
    }
  }

  // ── Follow-up venue name typed right after a search results list -> Prediction Card ──
  if (
    !uiAction &&
    !sessionContext?.pending_clarification &&
    ['parking_search', 'nearby_parking_search'].includes(sessionContext?.last_intent) &&
    Array.isArray(sessionContext?.last_search_results) &&
    sessionContext.last_search_results.length > 0 &&
    !['parking_comparison', 'booking_guidance', 'booking_handoff', 'venue_amenities', 'venue_hours', 'vehicle_pricing', 'historical_analytics'].includes(nlu.intent) &&
    !nlu.entities.location_query &&
    (!nlu.entities.amenities || nlu.entities.amenities.length === 0) &&
    !nlu.entities.pink_parking
  ) {
    const typedLower = normalizedMessage
      .toLowerCase()
      .replace(/^(?:yes|haan|han|ok|okay|ji|sure|please)\s+/i, '')
      .trim();
    const matchedListedVenue = typedLower.length >= 3
      ? sessionContext.last_search_results.find((item) => {
          const nameLower = String(item?.parking_name || '').toLowerCase().trim();
          const baseName = nameLower.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
          const idLower = String(item?.parking_id || '').toLowerCase().trim();
          if (!nameLower && !idLower) return false;
          return (
            (nameLower && (nameLower === typedLower || nameLower.includes(typedLower) || typedLower.includes(nameLower))) ||
            (baseName.length >= 3 && (baseName === typedLower || baseName.includes(typedLower) || typedLower.includes(baseName))) ||
            (idLower && typedLower.includes(idLower))
          );
        })
      : null;
    if (matchedListedVenue) {
      const storedDate = sessionContext?.active_search?.date_meta || null;
      const dateCtx = nlu.date_time?.has_explicit_date
        ? nlu.date_time
        : storedDate || extractDateTimeContext('today');
      const predCtx = {
        prediction_id: `pred_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        original_question: normalizedMessage,
        target_date_iso: dateCtx.target_date_iso,
        day_label: dateCtx.day_label,
        has_explicit_time: Boolean(nlu.date_time?.has_explicit_time || storedDate?.has_explicit_time),
        target_hour: nlu.date_time?.target_hour ?? storedDate?.target_hour ?? null,
        city: sessionContext?.active_search?.city || null,
        area: sessionContext?.active_search?.area || null,
        vehicle_type: nlu.vehicle_type || sessionContext?.vehicle_type || null,
        parking_id: matchedListedVenue.parking_id,
        parking_name: matchedListedVenue.parking_name,
      };
      const syntheticQ = buildSyntheticOccupancyQuestion(predCtx.target_date_iso, predCtx.target_hour);
      return askParkingInsightsInternal(syntheticQ, matchedListedVenue.parking_name, matchedListedVenue.parking_id, {
        ...sessionContext,
        vehicle_type: predCtx.vehicle_type,
        active_prediction: predCtx,
        pending_clarification: null,
      });
    }
  }

  // ── Natural-text vehicle switch on an active recommendation search (no venue selected) ──
  if (
    sessionContext?.active_search?.type === 'parking_recommendations' &&
    !effectiveContextParkingId &&
    nlu.intent === 'unknown' &&
    normalizedMessage.split(/\s+/).length <= 4
  ) {
    const matchedCats = extractVehicleCategories(normalizedMessage);
    const chosenVehicle = nlu.vehicle_type || (matchedCats.length === 1 ? matchedCats[0] : null);
    if (chosenVehicle) {
      const searchCtx = sessionContext.active_search;
      const isPriceSorted = searchCtx.sort_by === 'price_asc';
      const searchRes = await searchAvailableParkings({
        vehicleType: chosenVehicle,
        minimumAvailable: searchCtx.minimum_available || 1,
        city: searchCtx.city || null,
        area: searchCtx.area || null,
        sortBy: searchCtx.sort_by || null,
        limit: isPriceSorted ? 5 : 10,
      });
      const resp = buildParkingSearchResponse(searchRes, chosenVehicle, searchCtx.minimum_available || 1, {
        city: searchCtx.city || null,
        sortBy: searchCtx.sort_by || null,
      });
      resp.context = {
        parking_id: null,
        parking_name: null,
        vehicle_type: chosenVehicle,
        time_mode: 'current',
        target_datetime: null,
        last_intent: 'parking_search',
        last_search_results: searchRes.results.map((r) => ({ parking_id: r.parking_id, parking_name: r.parking_name })),
        active_search: {
          ...searchCtx,
          vehicle_type: chosenVehicle,
          status: 'completed',
        },
        pending_clarification: null,
      };
      return resp;
    }
  }

  // ── Pending Clarification Resolution (e.g., "ISBT" after location prompt, or "Activa" after vehicle prompt) ──
  const pending = sessionContext?.pending_clarification;
  const hasCoords = Boolean(
    options?.location && typeof options.location.lat === 'number' && typeof options.location.lng === 'number'
  );
  if (
    pending &&
    pending.type === 'location_for_search' &&
    !hasCoords &&
    nlu.intent === 'unknown' &&
    normalizedMessage.split(/\s+/).length <= 4
  ) {
    if (nlu.date_time.time_mode === 'future') {
      // User answered with a date after location/search prompt
      return buildPredictionUnavailableWithLiveOffer({
        effectiveContextParkingId: null,
        parkingName: null,
        normalizedMessage,
        nlu,
        reason: 'ml_service_unavailable',
      });
    }
    const areaQuery = normalizedMessage.replace(/[?.!,]/g, '').trim();
    if (areaQuery) {
      let areaRes = await searchAvailableParkings({
        vehicleType: pending.vehicle_type || nlu.vehicle_type || null,
        city: pending.city || null,
        area: areaQuery,
        limit: 5,
      });
      if (!areaRes.results.length && pending.city) {
        areaRes = await searchAvailableParkings({
          vehicleType: pending.vehicle_type || nlu.vehicle_type || null,
          city: pending.city,
          limit: 5,
        });
      }
      const resp = buildParkingSearchResponse(areaRes, pending.vehicle_type || nlu.vehicle_type || null, 1, {
        city: pending.city || null,
        lang: nlu.lang,
      });
      resp.intent = 'nearby_parking_search';
      if (resp.card) resp.card.intent = 'nearby_parking_search';
      resp.context = {
        parking_id: null,
        parking_name: null,
        vehicle_type: pending.vehicle_type || nlu.vehicle_type || null,
        time_mode: pending.date_meta ? 'future' : 'current',
        target_datetime: pending.date_meta?.target_date_iso || null,
        last_intent: 'nearby_parking_search',
        last_search_results: areaRes.results.map((r) => ({ parking_id: r.parking_id, parking_name: r.parking_name })),
        active_search: {
          search_id: `srch_${Date.now()}`,
          type: 'parking_recommendations',
          city: pending.city || null,
          area: areaQuery,
          sort_by: pending.sort_by || null,
          date_meta: pending.date_meta || null,
          minimum_available: 1,
          vehicle_type: pending.vehicle_type || nlu.vehicle_type || null,
          status: 'completed',
        },
        pending_clarification: null,
      };
      return resp;
    }
  }

  if (pending && pending.type === 'time_for_prediction') {
    const timeDt = extractDateTimeContext(normalizedMessage);
    if (timeDt.has_explicit_time && timeDt.target_hour !== null) {
      const syntheticQ = buildSyntheticOccupancyQuestion(pending.target_date_iso, timeDt.target_hour);
      return askParkingInsightsInternal(syntheticQ, pending.parking_name || null, pending.parking_id, {
        ...sessionContext,
        vehicle_type: pending.vehicle_type || null,
        active_prediction: {
          ...pending,
          target_hour: timeDt.target_hour,
          has_explicit_time: true,
        },
        pending_clarification: null,
      });
    }
  }

  if (pending && pending.type === 'vehicle_for_search') {
    const matchedCats = extractVehicleCategories(normalizedMessage);
    const chosenVehicle = nlu.vehicle_type || (matchedCats.length === 1 ? matchedCats[0] : null);
    if (chosenVehicle) {
      return handleVehicleForSearchSelection({ searchCtx: pending, chosenVehicle });
    }
  }

  // ── Ambiguous or Unknown Vehicle Guard (never default unknown to 4W) ───────
  if (nlu.clarification_required) {
    return buildVehicleClarificationResponse(nlu.entities.vehicle, nlu.intent, effectiveContextParkingId);
  }

  // ── Phase 1 Upgrade: Nearby Parking Discovery (Geospatial or Named Area) ─
  if (nlu.intent === 'nearby_parking_search') {
    const loc = options?.location;
    const hasCoords = loc && typeof loc.lat === 'number' && typeof loc.lng === 'number' && Number.isFinite(loc.lat) && Number.isFinite(loc.lng);
    const hasExplicitArea = Boolean(nlu.entities.location_query);
    if (hasExplicitArea || !hasCoords) {
      if (hasExplicitArea) {
        const areaRes = await searchAvailableParkings({
          vehicleType: nlu.vehicle_type,
          city: nlu.entities.city || null,
          area: nlu.entities.location_query,
          amenities: nlu.entities.amenities || [],
          pinkParking: nlu.entities.pink_parking === true,
          sortBy: nlu.entities.sort_by || null,
          limit: nlu.entities.sort_by === 'price_asc' ? 5 : 10,
        });
        const resp = buildParkingSearchResponse(areaRes, nlu.vehicle_type, 1, {
          city: nlu.entities.city || null,
          amenities: nlu.entities.amenities || [],
          pinkParking: nlu.entities.pink_parking === true,
          sortBy: nlu.entities.sort_by || null,
          lang: nlu.lang,
        });
        resp.intent = 'nearby_parking_search';
        if (resp.card) resp.card.intent = 'nearby_parking_search';
        resp.context = {
          parking_id: null,
          parking_name: null,
          vehicle_type: nlu.vehicle_type,
          vehicle_model: nlu.entities.vehicle?.canonical_name || null,
          time_mode: 'current',
          target_datetime: null,
          last_intent: 'nearby_parking_search',
          last_search_results: areaRes.results.map((r) => ({ parking_id: r.parking_id, parking_name: r.parking_name })),
          active_search: {
            search_id: `srch_${Date.now()}`,
            type: 'parking_recommendations',
            city: nlu.entities.city || null,
            area: nlu.entities.location_query,
            amenities: nlu.entities.amenities || [],
            pink_parking: nlu.entities.pink_parking === true,
            sort_by: nlu.entities.sort_by || null,
            minimum_available: 1,
          },
          pending_clarification: null,
        };
        return resp;
      }

      const isDeviceUnavailable =
        options?.locationError === 'unavailable' || options?.locationError === 'timeout';
      return {
        success: false,
        schema_version: 1,
        intent: 'nearby_parking_search',
        source: 'mongodb_live',
        as_of: formatIstTimestamp(),
        confidence: 'medium',
        parking_id: null,
        error: {
          code: 'LOCATION_REQUIRED',
          message: 'User location is required to find nearby parking.',
        },
        clarification: { type: 'location_permission' },
        context: {
          parking_id: null,
          parking_name: null,
          vehicle_type: nlu.vehicle_type,
          pending_clarification: {
            type: 'location_for_search',
            vehicle_type: nlu.vehicle_type,
          },
        },
        answer: isDeviceUnavailable
          ? '📍 Your browser location is enabled, but your device could not determine coordinates right now. Please share your **city or area name** (for example, *Dehradun* or *ISBT*) so I can find nearby parking for you.'
          : '📍 Please enable location access in your browser or share your area/city name so I can find nearby parking for you.',
      };
    }

    const nearbyRes = await searchNearbyParkings({
      lat: loc.lat,
      lng: loc.lng,
      vehicleType: nlu.vehicle_type,
      amenities: nlu.entities.amenities || [],
      pinkParking: nlu.entities.pink_parking === true,
      sortBy: nlu.entities.sort_by || null,
      limit: nlu.entities.sort_by === 'price_asc' ? 5 : 10,
    });
    if (!nearbyRes.results.length) {
      return {
        success: true,
        schema_version: 1,
        intent: 'nearby_parking_search',
        source: 'mongodb_live',
        as_of: nearbyRes.as_of,
        confidence: 'medium',
        parking_id: null,
        data: {
          vehicle_type: nlu.vehicle_type || null,
          search_radius_km: nearbyRes.search_radius_km || 50,
          total_matches: 0,
          results: [],
        },
        clarification: { type: 'location_for_search' },
        context: {
          parking_id: null,
          parking_name: null,
          vehicle_type: nlu.vehicle_type,
          time_mode: 'current',
          target_datetime: null,
          last_intent: 'nearby_parking_search',
          active_search: null,
          pending_clarification: {
            type: 'location_for_search',
            vehicle_type: nlu.vehicle_type,
          },
        },
        answer:
          `📍 No active parking venues were found within ${nearbyRes.search_radius_km || 50} km of your detected browser location.\n\n` +
          `Please share your **city or area name** (for example, *Dehradun* or *ISBT*) so I can list available parking there.`,
      };
    }
    const resp = buildParkingSearchResponse(
      { ...nearbyRes, pagination: { limit: 10, offset: 0, next_cursor: null } },
      nlu.vehicle_type,
      1,
      {
        amenities: nlu.entities.amenities || [],
        pinkParking: nlu.entities.pink_parking === true,
        sortBy: nlu.entities.sort_by || null,
      }
    );
    resp.intent = 'nearby_parking_search';
    if (resp.card) resp.card.intent = 'nearby_parking_search';
    resp.context = {
      parking_id: null,
      parking_name: null,
      vehicle_type: nlu.vehicle_type,
      time_mode: 'current',
      target_datetime: null,
      last_intent: 'nearby_parking_search',
      last_search_results: nearbyRes.results.map((r) => ({ parking_id: r.parking_id, parking_name: r.parking_name })),
      active_search: {
        search_id: `srch_${Date.now()}`,
        type: 'parking_recommendations',
        city: null,
        area: null,
        amenities: nlu.entities.amenities || [],
        pink_parking: nlu.entities.pink_parking === true,
        sort_by: nlu.entities.sort_by || null,
        minimum_available: 1,
      },
    };
    return resp;
  }

  // ── Phase 1 Upgrade: Vehicle-Specific Pricing ─────────────────────────────
  if (nlu.intent === 'vehicle_pricing') {
    const venueRes = await resolveParkingVenue({
      query: normalizedMessage,
      parkingName,
      contextParkingId: effectiveContextParkingId,
    });
    if (venueRes.status === 'matched') {
      const info = buildVenueInfoPayload(venueRes.space);
      const pricingVehicleType = nlu.vehicle_type || sessionContext?.vehicle_type || null;
      return buildVehiclePricingResponse(info, pricingVehicleType);
    }
    if (venueRes.status === 'ambiguous') {
      return {
        success: false,
        schema_version: 1,
        intent: 'vehicle_pricing',
        source: 'venue_database',
        as_of: formatIstTimestamp(),
        confidence: 'medium',
        parking_id: null,
        error: { code: 'VENUE_AMBIGUOUS', message: 'Multiple venues matched that name.' },
        clarification: { type: 'venue_selection', options: venueRes.candidates },
        answer: `🤔 Which venue's pricing would you like to check?\n\n${venueRes.candidates.map((c) => `• **${c.parking_name}** (${c.parking_id})`).join('\n')}`,
      };
    }
    return {
      success: false,
      schema_version: 1,
      intent: 'vehicle_pricing',
      source: 'venue_database',
      as_of: formatIstTimestamp(),
      confidence: 'medium',
      parking_id: null,
      error: { code: 'VENUE_NOT_FOUND', message: 'Please specify which parking venue you are asking about.' },
      answer: '💰 Which parking venue would you like to check pricing for?',
    };
  }

  // ── Phase 1 Upgrade: Targeted Operating Hours ─────────────────────────────
  if (nlu.intent === 'venue_hours') {
    const venueRes = await resolveParkingVenue({
      query: normalizedMessage,
      parkingName,
      contextParkingId: effectiveContextParkingId,
    });
    if (venueRes.status === 'matched') {
      return buildVenueHoursResponse(buildVenueInfoPayload(venueRes.space));
    }
  }

  // ── Phase 1 Upgrade: Targeted Amenities / Facilities ──────────────────────
  if (nlu.intent === 'venue_amenities') {
    let venueRes = await resolveParkingVenue({
      query: normalizedMessage,
      parkingName,
      contextParkingId: effectiveContextParkingId,
    });
    if (
      venueRes.status !== 'matched' &&
      !effectiveContextParkingId &&
      Array.isArray(sessionContext?.last_search_results) &&
      sessionContext.last_search_results.length === 1 &&
      mongoose.connection.readyState === 1
    ) {
      const onlyPid = sessionContext.last_search_results[0]?.parking_id;
      if (onlyPid) {
        const singleSpace = await ParkingSpace.findOne({ parkingId: onlyPid }).lean();
        if (singleSpace) {
          venueRes = { status: 'matched', space: singleSpace };
        }
      }
    }
    if (venueRes.status === 'matched') {
      const info = buildVenueInfoPayload(venueRes.space);
      if (nlu.entities?.safety_check) {
        return buildSafetyCheckResponse(info, venueRes.space, nlu.lang);
      }
      const requestedAmenities = Array.isArray(nlu.entities?.amenities) ? nlu.entities.amenities : [];
      const requestedPink = Boolean(nlu.entities?.pink_parking);
      if (requestedAmenities.length > 0 || requestedPink) {
        return buildSpecificAmenityCheckResponse(info, venueRes.space, {
          amenities: requestedAmenities,
          pinkParking: requestedPink,
          lang: nlu.lang,
        });
      }
      return buildAmenitiesResponse(info);
    }
  }

  // ── Phase 1 Upgrade: Bare Venue Selection ("Aakash") ──────────────────────
  if (nlu.intent === 'unknown' && mentionsKnownParking(normalizedMessage.toLowerCase())) {
    const venueRes = await resolveParkingVenue({
      query: normalizedMessage,
      parkingName,
      contextParkingId: null,
    });
    if (venueRes.status === 'matched') {
      return buildVenueSelectedResponse(venueRes.space);
    }
    if (venueRes.status === 'ambiguous') {
      return {
        success: false,
        schema_version: 1,
        intent: 'venue_resolution',
        source: 'venue_database',
        as_of: formatIstTimestamp(),
        confidence: 'medium',
        parking_id: null,
        error: { code: 'VENUE_AMBIGUOUS', message: 'Multiple venues matched that name.' },
        clarification: { type: 'venue_selection', options: venueRes.candidates },
        answer: `🤔 Multiple venues match that name:\n\n${venueRes.candidates.map((c) => `• **${c.parking_name}** (${c.parking_id})`).join('\n')}`,
      };
    }
  }

  // ── Phase 5: Booking Guidance & Safe Handoff ──────────────────────────────
  if (nlu.intent === 'booking_guidance' || isBookingGuidanceQuery(normalizedMessage)) {
    const guidanceVehicle = nlu.vehicle_type || sessionContext?.vehicle_type || null;
    return buildBookingGuidanceResponse({
      normalizedMessage,
      parkingName,
      contextParkingId: effectiveContextParkingId,
      vehicleType: guidanceVehicle,
      lang: nlu.lang,
    });
  }

  if (isBookingHandoffQuery(normalizedMessage)) {
    const venueRes = await resolveParkingVenue({
      query: normalizedMessage,
      parkingName,
      contextParkingId: effectiveContextParkingId,
    });

    if (venueRes.status === 'db_unavailable') {
      return {
        success: false,
        schema_version: 1,
        intent: 'booking_handoff',
        source: 'mongodb_live',
        as_of: formatIstTimestamp(),
        confidence: 'high',
        parking_id: null,
        error: {
          code: 'LIVE_DATA_UNAVAILABLE',
          message: 'Live availability cannot be verified because the database is offline.',
        },
        answer: '⚠️ I cannot start a booking handoff right now because live availability is temporarily unavailable.',
      };
    }

    if (venueRes.status === 'ambiguous') {
      return {
        success: false,
        schema_version: 1,
        intent: 'booking_handoff',
        source: 'mongodb_live',
        as_of: formatIstTimestamp(),
        confidence: 'medium',
        parking_id: null,
        error: { code: 'VENUE_AMBIGUOUS', message: 'Multiple venues matched that name.' },
        clarification: { type: 'venue_selection', options: venueRes.candidates },
        answer: `🤔 Which venue would you like to book at?\n\n${venueRes.candidates.map((c) => `• **${c.parking_name}** (${c.parking_id})`).join('\n')}`,
      };
    }

    if (venueRes.status !== 'matched') {
      return {
        success: false,
        schema_version: 1,
        intent: 'booking_handoff',
        source: 'mongodb_live',
        as_of: formatIstTimestamp(),
        confidence: 'medium',
        parking_id: null,
        error: { code: 'VENUE_NOT_FOUND', message: 'Please specify which venue you want to book.' },
        answer: '🅿️ Which parking venue would you like to book at? Please mention the venue name or search for available venues first.',
      };
    }

    const cats = extractVehicleCategories(normalizedMessage);
    const chosenVehicle = cats.length === 1 ? cats[0] : (sessionContext?.vehicle_type || null);
    const avail = chosenVehicle
      ? await getVehicleAvailability({ space: venueRes.space, vehicleType: chosenVehicle })
      : await getParkingAvailability({ space: venueRes.space });

    const clock = formatAsOfClock(avail.as_of);
    const handoffUrl = chosenVehicle
      ? `/parking-details/${avail.mongo_id}?vehicleType=${encodeURIComponent(chosenVehicle)}`
      : `/parking-details/${avail.mongo_id}`;

    if (avail.available_slots <= 0) {
      return {
        success: true,
        schema_version: 1,
        intent: 'booking_handoff',
        source: 'mongodb_live',
        as_of: avail.as_of,
        confidence: 'high',
        parking_id: avail.parking_id,
        data: {
          ...avail,
          can_proceed: false,
          handoff_url: handoffUrl,
        },
        answer:
          `🔴 **${avail.parking_name}** currently has **0 available slots** (as of ${clock} IST), so I can't hand off an available slot right now. Would you like me to search other nearby venues?`,
      };
    }

    const meta = chosenVehicle ? getVehicleCategoryMeta(chosenVehicle) : null;
    const catTxt = meta ? ` for **${meta.label} (${meta.code})**` : '';

    return {
      success: true,
      schema_version: 1,
      intent: 'booking_handoff',
      source: 'mongodb_live',
      as_of: avail.as_of,
      confidence: 'high',
      parking_id: avail.parking_id,
      data: {
        ...avail,
        can_proceed: true,
        handoff_url: handoffUrl,
      },
      card: {
        type: 'booking_handoff_card',
        intent: 'booking_handoff',
        title: `Ready to book — ${avail.parking_name}`,
        subtitle: `${avail.available_slots} of ${avail.total_slots} free · Live as of ${clock} IST`,
        mongo_id: avail.mongo_id,
        parking_id: avail.parking_id,
        vehicle_type: chosenVehicle,
        available_slots: avail.available_slots,
        total_slots: avail.total_slots,
        handoff_url: handoffUrl,
        footer: 'Final availability is revalidated on the server when you confirm your time & duration.',
      },
      context: {
        parking_id: avail.parking_id,
        parking_name: avail.parking_name,
        vehicle_type: chosenVehicle,
        time_mode: 'current',
        target_datetime: null,
        last_intent: 'booking_handoff',
      },
      answer:
        `🎫 **Ready to book at ${avail.parking_name}**${catTxt} (**${avail.available_slots}** slots currently free as of ${clock} IST).\n` +
        `• Select your date, start time, and duration on the booking page to lock your slot.\n` +
        `• *Availability is revalidated on the server before your reservation is confirmed.*`,
    };
  }

  // ── Phase 3: Venue Comparison ─────────────────────────────────────────────
  if (nlu.intent === 'parking_comparison' || isVenueComparisonQuery(normalizedMessage)) {
    let matchedSpaces = await findMentionedVenuesForComparison(normalizedMessage);
    if (
      matchedSpaces.length < 2 &&
      Array.isArray(sessionContext?.last_search_results) &&
      sessionContext.last_search_results.length >= 2 &&
      (/\b(?:among these|these|them|above)\b/i.test(normalizedMessage) ||
        /\bwhich\s+(?:one\s+)?is\s+better\b/i.test(normalizedMessage))
    ) {
      const listedIds = sessionContext.last_search_results
        .map((r) => r.parking_id)
        .filter(Boolean)
        .slice(0, 5);
      if (listedIds.length >= 2 && mongoose.connection.readyState === 1) {
        matchedSpaces = await ParkingSpace.find({ parkingId: { $in: listedIds } })
          .select('_id parkingId title address totalSpots vehicleSpots slotMode walkInReservePercent pricing amenities pinkParking parkingType')
          .lean();
      }
    }
    if (matchedSpaces.length >= 2) {
      const cats = extractVehicleCategories(normalizedMessage);
      const vehicleType = cats.length === 1 ? cats[0] : (sessionContext?.vehicle_type || null);
      const comp = await compareParkingVenues({ spaces: matchedSpaces, vehicleType, lang: nlu.lang });
      if (comp) return buildVenueComparisonResponse(comp);
    }
  }

  // ── Phase 3: Authoritative Venue Information ──────────────────────────────
  if (
    nlu.intent !== 'parking_search' &&
    isVenueInfoQuery(normalizedMessage) &&
    !isLiveVehicleAvailabilityOrCapacityQuery(normalizedMessage)
  ) {
    const venueRes = await resolveParkingVenue({
      query: normalizedMessage,
      parkingName,
      contextParkingId,
    });
    if (venueRes.status === 'matched') {
      const info = buildVenueInfoPayload(venueRes.space);
      return buildVenueInfoResponse(info);
    }
    if (venueRes.status === 'ambiguous') {
      return {
        success: false,
        schema_version: 1,
        intent: 'venue_information',
        source: 'venue_database',
        as_of: formatIstTimestamp(),
        confidence: 'medium',
        parking_id: null,
        error: { code: 'VENUE_AMBIGUOUS', message: 'Multiple venues matched that name.' },
        clarification: { type: 'venue_selection', options: venueRes.candidates },
        answer: `🤔 Multiple venues match that name:\n\n${venueRes.candidates.map((c) => `• **${c.parking_name}** (${c.parking_id})`).join('\n')}`,
      };
    }
  }

  // ── Phase 2: State-Wide Multi-Venue Discovery ─────────────────────────────
  if (nlu.intent === 'parking_search' || isParkingSearchQuery(normalizedMessage)) {
    const matchedCategories = extractVehicleCategories(normalizedMessage);
    const isRefiningActive = /\b(?:from these|among these|inme se|only|sirf)\b/i.test(normalizedMessage);
    const vehicleType =
      nlu.vehicle_type ||
      (matchedCategories.length === 1 ? matchedCategories[0] : null) ||
      (isRefiningActive ? sessionContext?.active_search?.vehicle_type || null : null);
    const minimumAvailable = extractMinimumAvailable(normalizedMessage);
    const searchDateMeta = nlu.date_time?.time_mode === 'future'
      ? {
          target_date_iso: nlu.date_time.target_date_iso,
          day_label: nlu.date_time.day_label,
          has_explicit_time: Boolean(nlu.date_time.has_explicit_time),
          target_hour: nlu.date_time.target_hour ?? null,
        }
      : null;

    // Ask 2W vs 4W with clickable options when user asks for parking/cheap parking without specifying a vehicle (unless amenity/pink-filtered)
    if (
      !vehicleType &&
      (!nlu.entities.amenities || nlu.entities.amenities.length === 0) &&
      !nlu.entities.pink_parking &&
      (nlu.entities.sort_by === 'price_asc' || nlu.entities.city)
    ) {
      const citySuffix = nlu.entities.city ? ` in ${nlu.entities.city}` : '';
      const searchId = `srch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      return {
        success: true,
        schema_version: 1,
        intent: 'parking_search',
        source: 'mongodb_live',
        as_of: formatIstTimestamp(),
        confidence: 'high',
        parking_id: null,
        clarification: {
          type: 'vehicle_for_search',
          search_id: searchId,
          options: [
            { label: '2-Wheeler', value: '2 wheeler', vehicle_type: 'twoWheeler' },
            { label: '4-Wheeler', value: '4 wheeler', vehicle_type: 'fourWheeler' },
          ],
        },
        card: {
          type: 'vehicle_choice_card',
          intent: 'parking_search',
          search_id: searchId,
          title: `Select Vehicle Type${nlu.entities.city ? ` — ${nlu.entities.city}` : ''}`,
          subtitle: 'Which vehicle do you need parking suggestions for?',
          options: [
            { label: '2-Wheeler (Scooter / Bike)', value: '2 wheeler', vehicle_type: 'twoWheeler' },
            { label: '4-Wheeler (Car / SUV)', value: '4 wheeler', vehicle_type: 'fourWheeler' },
          ],
          footer: 'Choose an option to view top recommendations with hourly rates & View & Book',
        },
        context: {
          parking_id: null,
          parking_name: null,
          vehicle_type: null,
          time_mode: 'current',
          target_datetime: null,
          last_intent: 'parking_search',
          active_search: {
            search_id: searchId,
            type: 'parking_recommendations',
            city: nlu.entities.city || null,
            area: nlu.entities.location_query || null,
            sort_by: nlu.entities.sort_by || null,
            minimum_available: minimumAvailable,
            vehicle_type: null,
            status: 'awaiting_vehicle',
          },
          pending_clarification: {
            type: 'vehicle_for_search',
            search_id: searchId,
            city: nlu.entities.city || null,
            area: nlu.entities.location_query || null,
            sort_by: nlu.entities.sort_by || null,
            minimum_available: minimumAvailable,
          },
        },
        answer:
          `🚗🛵 For which vehicle do you need parking suggestions${citySuffix} — **2-Wheeler** or **4-Wheeler**?\n\n` +
          `• **2-Wheeler** (Scooter / Bike)\n` +
          `• **4-Wheeler** (Car / SUV)`,
      };
    }

    // Plain city parking search (no date, no sort/amenity/pink/area filter): ask location first, then return top 5
    if (
      vehicleType &&
      !nlu.entities.sort_by &&
      !nlu.entities.location_query &&
      (!nlu.entities.amenities || nlu.entities.amenities.length === 0) &&
      !nlu.entities.pink_parking &&
      nlu.entities.city
    ) {
      return {
        success: true,
        schema_version: 1,
        intent: 'parking_search',
        source: 'mongodb_live',
        as_of: formatIstTimestamp(),
        confidence: 'high',
        parking_id: null,
        clarification: { type: 'location_for_search' },
        context: {
          parking_id: null,
          parking_name: null,
          vehicle_type: vehicleType,
          time_mode: 'current',
          target_datetime: null,
          last_intent: 'parking_search',
          active_search: null,
          pending_clarification: {
            type: 'location_for_search',
            city: nlu.entities.city,
            vehicle_type: vehicleType,
          },
        },
        answer: `Which area or landmark in **${nlu.entities.city}** are you looking near (for example, *ISBT*, *Sewla Khurd*, or *Tapkeshwar*)? I'll show the top 5 nearest options with View & Book.`,
      };
    }

    try {
      const isPriceSorted = nlu.entities.sort_by === 'price_asc';
      const searchId = `srch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const searchRes = await searchAvailableParkings({
        vehicleType,
        minimumAvailable,
        city: nlu.entities.city,
        area: nlu.entities.location_query,
        amenities: nlu.entities.amenities || [],
        pinkParking: Boolean(nlu.entities.pink_parking),
        sortBy: nlu.entities.sort_by,
        limit: isPriceSorted ? 5 : 10,
      });
      const resp = buildParkingSearchResponse(searchRes, vehicleType, minimumAvailable, {
        city: nlu.entities.city,
        sortBy: nlu.entities.sort_by,
        amenities: nlu.entities.amenities || [],
        pinkParking: Boolean(nlu.entities.pink_parking),
        lang: nlu.lang,
      });
      resp.context = {
        parking_id: null,
        parking_name: null,
        vehicle_type: vehicleType,
        time_mode: searchDateMeta ? 'future' : 'current',
        target_datetime: searchDateMeta?.target_date_iso || null,
        last_intent: 'parking_search',
        last_search_results: searchRes.results.map((r) => ({ parking_id: r.parking_id, parking_name: r.parking_name })),
        active_search: {
          search_id: searchId,
          type: 'parking_recommendations',
          city: nlu.entities.city || null,
          area: nlu.entities.location_query || null,
          amenities: nlu.entities.amenities || [],
          pink_parking: Boolean(nlu.entities.pink_parking),
          sort_by: nlu.entities.sort_by || null,
          date_meta: searchDateMeta,
          minimum_available: minimumAvailable,
          vehicle_type: vehicleType,
          status: 'completed',
        },
        pending_clarification: null,
      };
      return resp;
    } catch (err) {
      if (err?.code === 'LIVE_DATA_UNAVAILABLE') {
        return {
          success: false,
          schema_version: 1,
          intent: 'parking_search',
          source: 'mongodb_live',
          as_of: formatIstTimestamp(),
          confidence: 'high',
          parking_id: null,
          error: {
            code: 'LIVE_DATA_UNAVAILABLE',
            message: 'Live parking discovery is temporarily unavailable because the database is offline.',
          },
          answer: '⚠️ Live parking search is temporarily unavailable right now. Please try again in a moment.',
        };
      }
      throw err;
    }
  }

  // ── Phase 1 & 4: Authoritative Live MongoDB Routing for Current Availability/Capacity & Vehicle Follow-ups ──
  if (
    nlu.intent !== 'future_prediction' &&
    (['vehicle_availability', 'total_availability', 'live_availability'].includes(nlu.intent) ||
      isLiveVehicleAvailabilityOrCapacityQuery(normalizedMessage) ||
      isVehicleFollowUpQuery(normalizedMessage, Boolean(effectiveContextParkingId)))
  ) {
    const intent = isCapacityOnlyIntent(normalizedMessage) ? 'vehicle_capacity' : 'vehicle_availability';
    const venueRes = await resolveParkingVenue({
      query: normalizedMessage,
      parkingName,
      contextParkingId: effectiveContextParkingId,
    });

    if (venueRes.status === 'db_unavailable') {
      return {
        success: false,
        schema_version: 1,
        intent,
        source: 'mongodb_live',
        as_of: formatIstTimestamp(),
        confidence: 'high',
        parking_id: null,
        error: {
          code: 'LIVE_DATA_UNAVAILABLE',
          message: 'Live parking availability is temporarily unavailable because the database is offline.',
        },
        answer: '⚠️ Live parking availability is temporarily unavailable right now. Please try again in a moment.',
      };
    }

    if (venueRes.status === 'ambiguous') {
      const namesList = venueRes.candidates.map((c) => `• **${c.parking_name}** (${c.parking_id})`).join('\n');
      return {
        success: false,
        schema_version: 1,
        intent,
        source: 'mongodb_live',
        as_of: formatIstTimestamp(),
        confidence: 'medium',
        parking_id: null,
        error: {
          code: 'VENUE_AMBIGUOUS',
          message: 'I found more than one venue matching that name.',
        },
        clarification: {
          type: 'venue_selection',
          options: venueRes.candidates,
        },
        answer: `🤔 I found multiple parking venues matching your question. Which one did you mean?\n\n${namesList}`,
      };
    }

    if (venueRes.status === 'matched') {
      const matchedCategories = extractVehicleCategories(normalizedMessage);
      const resolvedVehicle = nlu.vehicle_type || (matchedCategories.length === 1 ? matchedCategories[0] : null);
      if (resolvedVehicle) {
        const avail = await getVehicleAvailability({
          space: venueRes.space,
          vehicleType: resolvedVehicle,
        });
        return buildSingleVehicleLiveResponse(avail, intent);
      }
      const avail = await getParkingAvailability({ space: venueRes.space });
      return buildAllCategoriesLiveResponse(avail, intent);
    }

    // If user asked e.g. "Is Activa parking available?" without naming a venue, search active venues for that category
    if (!effectiveContextParkingId && nlu.vehicle_type) {
      const searchRes = await searchAvailableParkings({
        vehicleType: nlu.vehicle_type,
        minimumAvailable: 1,
        limit: 5,
      });
      return buildParkingSearchResponse(searchRes, nlu.vehicle_type, 1);
    }

    // status === 'not_found' -> do NOT silently fall back to ML for a live availability request
    return {
      success: false,
      schema_version: 1,
      intent,
      source: 'mongodb_live',
      as_of: formatIstTimestamp(),
      confidence: 'medium',
      parking_id: null,
      error: {
        code: 'VENUE_NOT_FOUND',
        message: 'Could not identify which parking venue you are asking about.',
      },
      answer:
        '🅿️ Please mention which parking venue you want to check live availability for (for example, *Tapkeshwar*, *Walia*, *Aakash*, or *Slog Parking*).',
    };
  }

  // ── Phase 3: Model Validation Gate for Future Queries ─────────────────────
  const isCityOrAreaFutureQuery = Boolean(nlu.entities.city || nlu.entities.location_query);
  let resolvedFutureParkingId = isCityOrAreaFutureQuery ? null : effectiveContextParkingId;
  let resolvedFutureParkingName = isCityOrAreaFutureQuery ? null : parkingName;
  if (nlu.intent === 'future_prediction' && !resolvedFutureParkingId) {
    const venueRes = await resolveParkingVenue({
      query: normalizedMessage,
      parkingName,
      contextParkingId: null,
    });
    if (venueRes.status === 'matched') {
      resolvedFutureParkingId = venueRes.space.parkingId || venueRes.space._id?.toString();
      resolvedFutureParkingName = venueRes.space.title;
    } else if (venueRes.status === 'not_found' || venueRes.status === 'ambiguous') {
      const dateMeta = {
        target_date_iso: nlu.date_time?.target_date_iso || null,
        day_label: nlu.date_time?.day_label || null,
        has_explicit_time: Boolean(nlu.date_time?.has_explicit_time),
        target_hour: nlu.date_time?.target_hour ?? null,
      };
      const chosenCity = nlu.entities.city || sessionContext?.active_search?.city || null;
      const chosenArea = nlu.entities.location_query || sessionContext?.active_search?.area || null;
      const chosenVehicle = nlu.vehicle_type || sessionContext?.vehicle_type || null;

      if (!chosenVehicle) {
        return buildUnifiedVehicleChoiceResponse({
          city: chosenCity,
          area: chosenArea,
          sortBy: nlu.entities.sort_by || null,
          minimumAvailable: 1,
          dateMeta,
          lang: nlu.lang,
        });
      }
      if (!chosenArea && !hasCoords) {
        const isHi = nlu.lang === 'hi';
        const citySuffix = chosenCity ? ` in **${chosenCity}**` : '';
        return {
          success: true,
          schema_version: 1,
          intent: 'parking_search',
          source: 'mongodb_live',
          as_of: formatIstTimestamp(),
          confidence: 'high',
          parking_id: null,
          clarification: { type: 'location_for_search' },
          context: {
            parking_id: null,
            parking_name: null,
            vehicle_type: chosenVehicle,
            time_mode: 'future',
            target_datetime: dateMeta.target_date_iso,
            last_intent: 'parking_search',
            active_search: {
              search_id: `srch_${Date.now()}`,
              type: 'parking_recommendations',
              city: chosenCity,
              area: null,
              date_meta: dateMeta,
              vehicle_type: chosenVehicle,
              status: 'awaiting_location',
            },
            pending_clarification: {
              type: 'location_for_search',
              city: chosenCity,
              vehicle_type: chosenVehicle,
              date_meta: dateMeta,
            },
          },
          answer: isHi
            ? `${chosenCity ? `**${chosenCity}** mein ` : ''}kis area ya landmark ke paas dekh rahe hain (jaise *ISBT*, *Sewla Khurd*, ya *Tapkeshwar*)? Main top 5 nearest options View & Book ke saath dikhaunga.`
            : `Which area or landmark${citySuffix} are you looking near (for example, *ISBT*, *Sewla Khurd*, or *Tapkeshwar*)? I'll show the top 5 nearest options with View & Book.`,
        };
      }
      const searchRes = await searchAvailableParkings({
        vehicleType: chosenVehicle,
        city: chosenCity,
        area: chosenArea,
        limit: 5,
      });
      const resp = buildParkingSearchResponse(searchRes, chosenVehicle, 1, { city: chosenCity, lang: nlu.lang });
      resp.context = {
        parking_id: null,
        parking_name: null,
        vehicle_type: chosenVehicle,
        time_mode: 'future',
        target_datetime: dateMeta.target_date_iso,
        last_intent: 'parking_search',
        last_search_results: searchRes.results.map((r) => ({ parking_id: r.parking_id, parking_name: r.parking_name })),
        active_search: {
          search_id: `srch_${Date.now()}`,
          type: 'parking_recommendations',
          city: chosenCity,
          area: chosenArea,
          date_meta: dateMeta,
          minimum_available: 1,
          vehicle_type: chosenVehicle,
          status: 'completed',
        },
        pending_clarification: null,
      };
      return resp;
    }
  }
  if (nlu.intent === 'future_prediction' && resolvedFutureParkingId) {
    const modelCheck = getVenueModelValidationStatus(resolvedFutureParkingId);
    if (modelCheck.exists && !modelCheck.valid) {
      return buildPredictionUnavailableWithLiveOffer({
        effectiveContextParkingId: resolvedFutureParkingId,
        parkingName: resolvedFutureParkingName,
        normalizedMessage,
        nlu,
        reason: modelCheck.reason || 'insufficient_history',
      });
    }
  }

  const payload = { question: normalizedMessage };
  if (resolvedFutureParkingName) payload.parking_name = resolvedFutureParkingName;
  if (resolvedFutureParkingId) payload.context_parking_id = resolvedFutureParkingId;

  let mlResult = null;
  let fallbackPath = null;
  if (Date.now() >= mlServiceDownUntil) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);

      const res = await fetch(`${ML_URL}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.ok) {
        mlResult = await res.json();
      }
    } catch {
      mlServiceDownUntil = Date.now() + 30000;
      // FastAPI service isn't running — fall through seamlessly to Python CLI fallback
    }
  }

  if (!mlResult) {
    fallbackPath = 'predict_cli';
    mlResult = await runPredictCliFallback(payload);
  }

  if (!mlResult && resolvedFutureParkingId && nlu.intent === 'future_prediction') {
    const localStatsRes = buildLocalStatsMlFallback({ parkingId: resolvedFutureParkingId, nlu });
    if (localStatsRes) {
      fallbackPath = 'local_stats_json';
      mlResult = localStatsRes;
    }
  }

  if (mlResult?.answer) {
    if (mlResult.parking_id && isParkedVehicleTypeOrIdentityQuery(normalizedMessage)) {
      const privacyAnswer = await buildParkedVehiclesPrivacyAnswer(mlResult.parking_id);
      if (privacyAnswer) {
        return {
          answer: privacyAnswer,
          intent: 'live_vehicle_privacy',
          confidence: 'high',
          parking_id: mlResult.parking_id,
        };
      }
    }
    if (mlResult.parking_id && isTodayVehicleOrCheckinQuery(normalizedMessage)) {
      const todayAnswer = await buildTodayCheckinsAnswer(mlResult.parking_id, normalizedMessage);
      if (todayAnswer) {
        return {
          answer: todayAnswer,
          intent: 'today_checkins',
          confidence: 'high',
          parking_id: mlResult.parking_id,
        };
      }
    }
    if (nlu.intent !== 'future_prediction' && mlResult.parking_id && isLiveCurrentQuery(normalizedMessage, mlResult.intent)) {
      const liveAnswer = await buildLiveOccupancyAnswer(mlResult.parking_id, mlResult.intent, normalizedMessage);
      if (liveAnswer) {
        return {
          answer: liveAnswer,
          intent: mlResult.intent,
          confidence: 'high',
          parking_id: mlResult.parking_id,
        };
      }
    }
    const isFuture = isFutureOrAggregateQuery(normalizedMessage);
    const predictedAt = formatIstTimestamp();
    const matchedFutureCats = extractVehicleCategories(normalizedMessage);
    const requestedFutureVehicle = matchedFutureCats.length === 1 ? matchedFutureCats[0] : (sessionContext?.vehicle_type || null);
    const futureMeta = requestedFutureVehicle ? getVehicleCategoryMeta(requestedFutureVehicle) : null;

    if (nlu.intent === 'future_prediction' || isFutureOrAggregateQuery(normalizedMessage)) {
      const targetHourTxt = nlu.date_time.target_hour !== null
        ? ` at ${String(nlu.date_time.target_hour).padStart(2, '0')}:00 IST`
        : '';
      const cleanDayLabel = nlu.date_time.day_label.includes(nlu.date_time.target_date_iso)
        ? nlu.date_time.day_label
        : `${nlu.date_time.day_label} (${nlu.date_time.target_date_iso})`;
      const forecastFor = `${cleanDayLabel}${targetHourTxt}`;
      const targetPid = mlResult.parking_id || resolvedFutureParkingId || effectiveContextParkingId || null;
      const nearestArea = sessionContext?.active_prediction?.area || null;
      const { text: cleanSummary, demandLevel } = formatCleanFutureOccupancySummary({
        rawAnswer: mlResult.answer,
        venueId: targetPid,
        vehicleMeta: futureMeta,
        cleanDayLabel,
        targetHourTxt,
        forecastFor,
        hasExplicitTime: nlu.date_time.has_explicit_time,
        lang: nlu.lang,
      });
      const isHi = nlu.lang === 'hi';
      const categoryLimitation = futureMeta
        ? (isHi
          ? `\n• *${futureMeta.label} (${futureMeta.code}) note:* Future ke exact ${futureMeta.code} free-slot counts reliable nahi hote; upar diya demand level poore venue ki occupancy dikhata hai.`
          : `\n• *Note on ${futureMeta.label} (${futureMeta.code}):* Reliable category-specific future ${futureMeta.code} free-slot counts are not available; the demand level above reflects overall venue occupancy.`)
        : '';
      const estimateDisclaimer = isHi
        ? `\n\n*Note: Yeh ${forecastFor} ke liye historical patterns par aadharit ML estimate hai (guaranteed ya live availability nahi hai).*`
        : `\n\n*Note: This is an estimated prediction for ${forecastFor} based on historical weekday/weekend patterns (ML estimate, not guaranteed or live availability; real availability will depend on actual arrivals).*`;
      const askTimePrompt = !nlu.date_time.has_explicit_time
        ? (isHi
          ? `\n\n*Agar aap exact time (jaise 10 AM ya 5 PM) bata dein, toh main ghante ke hisaab se aur sahi estimate de sakta hoon.*`
          : `\n\n*If you tell me the exact time (for example, 10 AM or 5 PM), I can give you a more precise hour-by-hour estimate.*`)
        : '';

      const venueDisplay = resolvedFutureParkingName || sessionContext?.active_prediction?.parking_name || null;
      const demandTone =
        demandLevel === 'Low'
          ? 'good'
          : demandLevel === 'Moderate'
          ? 'warn'
          : demandLevel === 'High'
          ? 'bad'
          : 'info';
      const futureCard = {
        type: 'future_prediction_card',
        intent: mlResult.intent || 'occupancy',
        title: `Predicted occupancy${futureMeta ? ` (${futureMeta.code} requested)` : ''}`,
        subtitle: venueDisplay || (targetPid ? `Venue ${targetPid}` : 'Occupancy Forecast'),
        status: {
          tone: demandTone,
          label: '',
          value: demandLevel ? `${demandLevel} Demand` : cleanDayLabel,
        },
        forecast_for: forecastFor,
        vehicle_type: requestedFutureVehicle,
        summary: `${cleanSummary}${askTimePrompt}`,
        limitation: futureMeta
          ? `Reliable future ${futureMeta.label.toLowerCase()} (${futureMeta.code}) free-slot counts are not available; showing overall venue demand estimate.`
          : null,
        as_of: predictedAt,
        footer: 'Estimated prediction only · Real availability depends on actual arrivals',
      };

      const pendingTime = !nlu.date_time.has_explicit_time && targetPid
        ? {
            type: 'time_for_prediction',
            parking_id: targetPid,
            parking_name: resolvedFutureParkingName || sessionContext?.active_prediction?.parking_name || null,
            area: nearestArea,
            vehicle_type: requestedFutureVehicle,
            target_date_iso: nlu.date_time.target_date_iso,
            day_label: cleanDayLabel,
          }
        : null;

      return {
        answer: `${cleanSummary}${categoryLimitation}${estimateDisclaimer}${askTimePrompt}`,
        intent: mlResult.intent || 'general_stats',
        confidence: mlResult.confidence || 'high',
        parking_id: targetPid,
        source: 'ml_prediction',
        as_of: predictedAt,
        data: {
          time_mode: 'future',
          forecast_for: forecastFor,
          target_date_iso: nlu.date_time.target_date_iso,
          vehicle_type: requestedFutureVehicle,
        },
        card: futureCard,
        _fallbackPath: fallbackPath,
        context: {
          parking_id: targetPid,
          parking_name: resolvedFutureParkingName || sessionContext?.active_prediction?.parking_name || null,
          vehicle_type: requestedFutureVehicle,
          time_mode: 'future',
          target_datetime: nlu.date_time.target_date_iso,
          last_intent: mlResult.intent || 'general_stats',
          pending_clarification: pendingTime,
        },
      };
    }

    return {
      answer: mlResult.answer,
      intent: mlResult.intent || 'general_stats',
      confidence: mlResult.confidence || 'high',
      parking_id: mlResult.parking_id || effectiveContextParkingId || null,
      source: 'ml_analytics',
      as_of: predictedAt,
      card: mlResult.card || null,
      context: {
        parking_id: mlResult.parking_id || effectiveContextParkingId || null,
        vehicle_type: requestedFutureVehicle,
        time_mode: 'current',
        last_intent: mlResult.intent || 'general_stats',
      },
    };
  }

  if (nlu.intent === 'future_prediction' || isFutureOrAggregateQuery(normalizedMessage)) {
    return buildPredictionUnavailableWithLiveOffer({
      effectiveContextParkingId,
      parkingName,
      normalizedMessage,
      nlu,
      reason: 'ml_service_unavailable',
    });
  }

  return {
    answer:
      '🅿️ Parking analytics are temporarily unavailable. Please try again in a moment, or contact support for details.',
    intent: 'error',
    confidence: 'low',
    parking_id: null,
  };
}

export function getTrainedParkings() {
  return getRegistryEntries();
}

function runRetrainScript(payload) {
  return new Promise((resolve) => {
    const scriptPath = path.join(ML_DIR, 'auto_retrain.py');
    const child = spawn(PYTHON_BIN, [scriptPath], {
      cwd: ML_DIR,
      env: {
        ...process.env,
        PARKING_ML_URL: ML_URL,
        PYTHONIOENCODING: 'utf-8',
        PYTHONUTF8: '1',
      },
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stderr = '';
    child.stderr.on('data', (c) => { stderr += c.toString(); });
    child.on('close', (code) => {
      // Bust cache so new parkings/timestamps are visible immediately
      registryCache.loadedAt = 0;
      if (code !== 0 && stderr) {
        console.warn('[parkingInsights] auto_retrain warning:', stderr.slice(0, 250));
      }
      resolve(code === 0);
    });
    child.on('error', (err) => {
      console.warn('[parkingInsights] auto_retrain spawn error:', err.message);
      resolve(false);
    });

    try {
      child.stdin.write(JSON.stringify(payload));
      child.stdin.end();
    } catch {
      resolve(false);
    }
  });
}

/**
 * Trigger incremental ML retraining whenever a booking is created or updated.
 * Works for the 4 seeded parkings AND any existing or future ParkingSpace.
 * Never throws or blocks the booking flow.
 */
export async function triggerRetrainForBooking(booking, parkingSpace = null) {
  if (process.env.NODE_ENV === 'test' || process.env.VITEST) return;

  try {
    if (!booking || !booking.startTime) return;

    let space = parkingSpace;
    if (!space || !space.title) {
      const spaceId = booking.parkingSpace?._id || booking.parkingSpace;
      if (spaceId) {
        space = await ParkingSpace.findById(spaceId)
          .select('_id parkingId title totalSpots vehicleSpots')
          .lean()
          .catch(() => null);
      }
    }

    const parkingId = space?.parkingId || space?._id?.toString() || booking.parkingSpace?.toString();
    if (!parkingId) return;

    const payload = {
      booking_id: booking._id?.toString(),
      parking_id: parkingId,
      mongo_id: space?._id?.toString() || '',
      parking_name: space?.title || parkingId,
      startTime: booking.startTime?.toISOString?.() || booking.startTime,
      endTime: (booking.sessionEndAt || booking.endTime)?.toISOString?.() || booking.sessionEndAt || booking.endTime,
      vehicleType: booking.vehicleType || '4W',
      vehicleModel: booking.vehicleModel || '',
      status: booking.status || 'confirmed',
      paymentMethod: booking.paymentMethod || 'online',
      totalPrice: booking.totalPrice || booking.totalAmount || 0,
      total_2w_capacity: Number(space?.vehicleSpots?.twoWheeler || 0),
      total_4w_capacity: Number(space?.vehicleSpots?.fourWheeler || 0),
      total_capacity: Number(space?.totalSpots || 0),
    };

    // Serialize retrains for the same parking_id to prevent concurrent file corruption
    const prev = retrainQueueByParking.get(parkingId) || Promise.resolve();
    const next = prev
      .then(() => runRetrainScript(payload))
      .catch(() => false);
    retrainQueueByParking.set(parkingId, next);
  } catch (err) {
    console.warn('[parkingInsights] Could not queue retrain:', err.message);
  }
}

/**
 * Full MongoDB sync + retrain across all parkings (useful for cron / manual sync).
 */
export function syncAndTrainAllFromDb() {
  return new Promise((resolve, reject) => {
    const syncScript = path.join(ML_DIR, 'sync_mongo_bookings.mjs');
    const trainScript = path.join(ML_DIR, 'train_model.py');

    const syncProc = spawn('node', [syncScript], { cwd: ML_DIR, stdio: 'pipe' });
    syncProc.on('close', (syncCode) => {
      if (syncCode !== 0) return reject(new Error('MongoDB sync failed'));
      const trainProc = spawn(PYTHON_BIN, [trainScript], { cwd: ML_DIR, stdio: 'pipe' });
      trainProc.on('close', async (trainCode) => {
        if (trainCode !== 0) return reject(new Error('ML training failed'));
        registryCache.loadedAt = 0;
        try {
          await fetch(`${ML_URL}/reload`, { method: 'POST', signal: AbortSignal.timeout(3000) });
        } catch { }
        resolve({ trained: getRegistryEntries().length });
      });
    });
  });
}
