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
import { getAvailabilityForSpaces } from './availabilityService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ML_DIR = path.resolve(__dirname, '../ml');
const REGISTRY_PATH = path.join(ML_DIR, 'models', 'parking_registry.json');
const ML_URL = process.env.PARKING_ML_URL || 'http://localhost:5050';
const PYTHON_BIN = process.platform === 'win32' ? 'python' : 'python3';

// Cache registry for 3 seconds to avoid constant disk reads while staying hot
let registryCache = { data: [], loadedAt: 0 };
// Serialized retrain queue per parking_id so concurrent bookings never race
const retrainQueueByParking = new Map();

const ANALYTICS_KEYWORDS = [
  'rush hour', 'rush hours', 'peak hour', 'peak hours', 'pea hour', 'pea hours',
  'busy hour', 'busiest', 'occupancy', 'occupied', 'how full', 'slots full', 'slot full',
  'slots got full', 'get full', 'fill up', 'how early', 'when full', 'is it full',
  'how many 2w', 'how many 4w', '2w or 4w', '2w vs 4w', 'more no of 2w', '2 w', '4 w',
  'two wheeler', 'four wheeler', 'bikes or cars', 'vehicle split', 'vehicle mix', 'vehicle distribution', 'percentage of vehicle',
  'checkin', 'checkins', 'check-in', 'check-ins', 'check in',
  'weekday', 'weekdays', 'weekend', 'weekends', 'off peak', 'off-peak',
  'quiet hour', 'best time', 'average stay', 'ml model', 'retrain',
  'compare all', 'comparison of all', 'compare popular', 'which parking', 'sabhi parking', 'list parking', 'parking stats',
  'cancellation rate', 'cancellation stats', 'cancellation percentage', 'how many cancel', 'cancellations', 'get cancelled', 'bookings cancelled', 'bookings get cancelled', 'often do people cancel', 'bookings cancel',
];

const SUPPORT_GUARD_KEYWORDS = [
  'payment failed', 'deducted', 'debited', 'refund', 'cancel', 'cancellation',
  'gate', 'barrier', 'otp', 'kyc', 'invoice', 'receipt', 'wallet',
  'ticket', 'agent', 'customer care', 'call me', 'callback', 'password',
  'login', 'sign in', 'bug', 'crash', 'payout', 'withdrawal', 'overcharge',
];

const DEFAULT_PARKING_NAMES = [
  'tapkeshwar', 'tepkeshver', 'walia', 'aakash', 'akash', 'slog',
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

/**
 * Normalize common chat typos so intent & live-data detection work across natural phrasings.
 */
function normalizeUserQuery(message) {
  return String(message || '')
    .replace(/\bcarks?\b/gi, 'cars')
    .replace(/\b(?:biks|bykes?)\b/gi, 'bikes')
    .replace(/\bslts?\b/gi, 'slots')
    .replace(/\bvehc?les?\b/gi, 'vehicles')
    .replace(/\bparkng\b/gi, 'parking')
    .replace(/\bavailb(?:le|ility)\b/gi, 'available')
    .replace(/\boccup(?:id|ied)\b/gi, 'occupied')
    .replace(/\b(?:wekends?|wknd)\b/gi, 'weekend')
    .replace(/\b(?:wekdays?|wkdy)\b/gi, 'weekday')
    .replace(/\boffpk\b/gi, 'off peak')
    .replace(/\bcancell?tn\b/gi, 'cancellation')
    .replace(/\bhrs\b/gi, 'hours')
    .replace(/\bgaadi\b/gi, 'vehicles')
    .replace(/\bjyada\b/gi, 'zyada')
    .replace(/\bwhts?\b/gi, 'whats');
}

/**
 * Detect whether a user message should be handled by the ML parking analytics engine.
 * Protects support intents (refund, cancel, payment failed, gate OTP) unless an
 * analytics keyword is explicitly present.
 */
export function isParkingInsightsQuery(message, hasActiveParkingContext = false) {
  if (!message) return false;
  const lower = normalizeUserQuery(message).toLowerCase();

  // Explicit personal booking/account/seller support intents must always go to support AI
  if (/\b(my booking|cancel my|how (can|do) i (book|add|list|register)|before check.?in)\b/.test(lower)) {
    return false;
  }

  const hasAnalyticsKw = ANALYTICS_KEYWORDS.some((kw) => lower.includes(kw));
  const hasSupportKw = SUPPORT_GUARD_KEYWORDS.some((kw) => lower.includes(kw));

  if (hasSupportKw && !hasAnalyticsKw) {
    return false;
  }

  if (hasAnalyticsKw) return true;

  if (mentionsKnownParking(lower)) {
    return true;
  }

  // Allow short follow-up questions when the user already has a parking in chat context
  if (hasActiveParkingContext && /\b(2w|4w|rush|peak|full|busy|occupancy|weekday|weekend|early|duration|how long|how many|avg|vehicle|vehicles|parked|cars?|bikes?)\b/.test(lower)) {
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

const TWO_WHEELER_RE = /\b(bikes?|scooters?|scooty|mopeds?|motorcycles?|2\s*w|2\s*wheelers?|two.?wheelers?|activa|jupiter|access|vespa|dio|ntorq|splendor|pulsar|apache|bullet|enfield|ktm|duke|shine|unicorn|ola|ather|chetak)\b/;
const FOUR_WHEELER_RE = /\b(cars?|4\s*w|4\s*wheelers?|four.?wheelers?|sedans?|suvs?|hatchbacks?|cabs?|taxis?|swift|alto|wagonr|baleno|creta|seltos|nexon|brezza|fortuner|innova|thar|scorpio|xuv|amaze|verna|i20|i10|polo|tiago|dzire|ertiga)\b/;
const HEAVY_WHEELER_RE = /\b(heavy|trucks?|bus|buses|tempos?|lorry|lorries|travellers?)\b/;
const SPECIFIC_MODEL_RE = /\b(activa|jupiter|access|vespa|dio|ntorq|splendor|pulsar|apache|bullet|enfield|ktm|duke|shine|unicorn|ola|ather|chetak|swift|alto|wagonr|baleno|creta|seltos|nexon|brezza|fortuner|innova|thar|scorpio|xuv|amaze|verna|i20|i10|polo|tiago|dzire|ertiga)\b/;

/**
 * Check if a question asks about today's actual vehicle/booking counts from MongoDB.
 */
function isTodayVehicleOrCheckinQuery(message) {
  const lower = message.toLowerCase();
  const asksToday = /\b(today|aaj|so far today)\b/.test(lower);
  if (!asksToday) return false;
  return (
    /\b(how many|count|number of|total|came|arrived|check.?ins?|entered|vehicles?|bookings?)\b/.test(lower) ||
    TWO_WHEELER_RE.test(lower) ||
    FOUR_WHEELER_RE.test(lower) ||
    HEAVY_WHEELER_RE.test(lower)
  );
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
    const asksCars = FOUR_WHEELER_RE.test(lower);
    const asksBikes = TWO_WHEELER_RE.test(lower);
    const asksHeavy = HEAVY_WHEELER_RE.test(lower);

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
    /\b(which|whose|what|who)\b.*\b(vehicle|vehicles|car|cars|bike|bikes|scooter|scooters|2w|4w|owner|user|number|plate|model)\b.*\b(parked|inside|rn|right now|currently|now)\b/.test(lower) ||
    /\b(whose vehicle|which vehicle|which car|which bike|which user parked|vehicle number|number plate|plate number|license plate|who parked|identify the (?:bike|car|vehicle|scooter))\b/.test(lower) ||
    /\b(owner of|owner name|vehicle owner|who owns)\b.*\b(vehicle|car|bike|scooter|2w|4w|parked)\b/.test(lower)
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
    /\b(monday|mon|tuesday|tue|wednesday|wed|thursday|thu|friday|fri|saturday|sat|sunday|sun|tomorrow|kal|weekend|weekday|weekdays|weekends|peak|rush|average|avg|typical|usually|morning|afternoon|evening|night|distribution|percentage|percent|mix|ratio|split|breakdown|share|visit|aate|compare|vs|more|zyada|overview|summary|stats|about|info|details?)\b/.test(lower) ||
    /\b(1[0-2]|0?[1-9])(?::[0-5]\d)?\s*(am|pm)\b/.test(lower) ||
    /\b([01]?\d|2[0-3]):[0-5]\d\b/.test(lower);

  if (hasFutureOrAggregateQualifier) return false;

  if (['occupancy', 'availability', 'slots_full_check', 'vehicle_split'].includes(intent)) {
    return true;
  }

  if (intent === 'general_stats') {
    return (
      /\b(vehicles?|slots?|spots?|spaces?|right now|rn|now|currently|abhi|live|status|busy)\b/.test(lower) ||
      TWO_WHEELER_RE.test(lower) ||
      FOUR_WHEELER_RE.test(lower) ||
      HEAVY_WHEELER_RE.test(lower)
    );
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
    const asksCars = FOUR_WHEELER_RE.test(lower);
    const asksBikes = TWO_WHEELER_RE.test(lower);
    const asksHeavy = HEAVY_WHEELER_RE.test(lower);
    const modelNote = SPECIFIC_MODEL_RE.test(lower)
      ? ' *(Specific vehicle models aren\'t tracked separately — showing category total.)*'
      : '';

    if (intent !== 'slots_full_check') {
      if (asksCars && !asksBikes && !asksHeavy) {
        const capInfo = carCap > 0 ? ` (**${carFree}** of **${carCap}** car spots free)` : '';
        return (
          `🚗 **Cars (4W) Right Now — ${space.title}:**\n` +
          `• **${carOcc} ${carOcc === 1 ? 'car' : 'cars'} parked right now**${capInfo}.${modelNote}`
        );
      }
      if (asksBikes && !asksCars && !asksHeavy) {
        const capInfo = bikeCap > 0 ? ` (**${bikeFree}** of **${bikeCap}** bike spots free)` : '';
        return (
          `🏍️ **Two-Wheelers (2W) Right Now — ${space.title}:**\n` +
          `• **${bikeOcc} ${bikeOcc === 1 ? 'two-wheeler' : 'two-wheelers'} parked right now**${capInfo}.${modelNote}`
        );
      }
      if (asksHeavy && !asksCars && !asksBikes) {
        const capInfo = heavyCap > 0 ? ` (**${heavyFree}** of **${heavyCap}** heavy spots free)` : '';
        return (
          `🚚 **Heavy Vehicles Right Now — ${space.title}:**\n` +
          `• **${heavyOcc} heavy ${heavyOcc === 1 ? 'vehicle' : 'vehicles'} parked right now**${capInfo}.${modelNote}`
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

    if (/\b(busy|crowded|crowd|bheed|rush|packed)\b/.test(lower)) {
      const pctNum = total > 0 ? (occupied / total) * 100 : 0;
      const busyTxt = pctNum >= 80
        ? `🔴 **Yes, ${space.title} is busy right now** (**${occupied}/${total}** occupied, **${free} free**, **${pct}%**).`
        : pctNum >= 50
          ? `🟡 **${space.title} is moderately busy right now** (**${occupied}/${total}** occupied, **${free} free**, **${pct}%**).`
          : `🟢 **No, ${space.title} is not busy right now** (**${occupied}/${total}** occupied, **${free} free**, **${pct}%**).`;
      return `${busyTxt}${breakdownLine}`;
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

/**
 * Ask the ML parking insights chatbot a natural-language question.
 */
export async function askParkingInsights(message, parkingName = null, contextParkingId = null) {
  const normalizedMessage = normalizeUserQuery(message);
  const payload = { question: normalizedMessage };
  if (parkingName) payload.parking_name = parkingName;
  if (contextParkingId) payload.context_parking_id = contextParkingId;

  let mlResult = null;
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
    // FastAPI service isn't running — fall through seamlessly to Python CLI fallback
  }

  if (!mlResult) {
    mlResult = await runPredictCliFallback(payload);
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
    if (mlResult.parking_id && isLiveCurrentQuery(normalizedMessage, mlResult.intent)) {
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
    return {
      answer: mlResult.answer,
      intent: mlResult.intent || 'general_stats',
      confidence: mlResult.confidence || 'high',
      parking_id: mlResult.parking_id || null,
    };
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
