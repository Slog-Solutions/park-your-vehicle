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
  'near me', 'nearby', 'nearest', 'closest', 'around me', 'mere paas', 'paas me',
  'cheapest', 'sasti', 'sbse sasti', 'sabse sasti', 'sasta', 'lowest price', 'most expensive', 'sabse mehengi',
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
    const { address, viewPath, routeUrl } = formatSpaceLinks(space);
    const tone = free === 0 ? 'bad' : occupied / Math.max(1, total) >= 0.8 ? 'warn' : 'good';

    const statItems = [];
    if (bikeCap > 0) statItems.push({ label: 'Bike (2W)', value: `${bikeFree} free`, sub: `${bikeOcc}/${bikeCap} used`, tone: bikeFree > 0 ? 'good' : 'bad' });
    if (carCap > 0) statItems.push({ label: 'Car (4W)', value: `${carFree} free`, sub: `${carOcc}/${carCap} used`, tone: carFree > 0 ? 'good' : 'bad' });
    if (heavyCap > 0) statItems.push({ label: 'Heavy', value: `${heavyFree} free`, sub: `${heavyOcc}/${heavyCap} used`, tone: heavyFree > 0 ? 'good' : 'bad' });

    const makeCard = (statusLabel, statusValue, statusSub) => ({
      type: 'parking_insight',
      intent: intent || 'occupancy',
      title: space.title,
      subtitle: address || undefined,
      status: { tone, label: statusLabel, value: statusValue, sub: statusSub },
      blocks: statItems.length > 0 ? [{ kind: 'stats', items: statItems }] : [],
      actions: { viewPath, routeUrl },
    });

    if (intent === 'slots_full_check') {
      const fullTxt = free === 0
        ? `🔴 **Yes, ${space.title} is FULL right now** (**${occupied}/${total}** spots occupied).`
        : `✅ **No, slots are available at ${space.title} right now** (**${occupied}/${total}** occupied, **${free} free**).`;
      return {
        answer: `${fullTxt}${breakdownLine}`,
        card: makeCard(
          free === 0 ? 'FULL RIGHT NOW' : 'SLOTS AVAILABLE',
          free === 0 ? `0 / ${total} free` : `${free} / ${total} free`,
          `${occupied} occupied (${pct}%)`
        ),
      };
    }

    if (/\b(busy|crowded|crowd|bheed|rush|packed)\b/.test(lower)) {
      const pctNum = total > 0 ? (occupied / total) * 100 : 0;
      const busyTxt = pctNum >= 80
        ? `🔴 **Yes, ${space.title} is busy right now** (**${occupied}/${total}** occupied, **${free} free**, **${pct}%**).`
        : pctNum >= 50
          ? `🟡 **${space.title} is moderately busy right now** (**${occupied}/${total}** occupied, **${free} free**, **${pct}%**).`
          : `🟢 **No, ${space.title} is not busy right now** (**${occupied}/${total}** occupied, **${free} free**, **${pct}%**).`;
      const statusLbl = pctNum >= 80 ? 'BUSY RIGHT NOW' : pctNum >= 50 ? 'MODERATELY BUSY' : 'NOT BUSY RIGHT NOW';
      return {
        answer: `${busyTxt}${breakdownLine}`,
        card: makeCard(statusLbl, `${free} / ${total} free`, `${occupied} occupied (${pct}%)`),
      };
    }

    return {
      answer: (
        `🅿️ **Live Slots — ${space.title}:**\n` +
        `• **Occupied Right Now:** **${occupied} / ${total} spots** (**${free} free**, **${pct}%**)` +
        breakdownLine
      ),
      card: makeCard('LIVE AVAILABILITY', `${free} / ${total} free`, `${occupied} occupied (${pct}%)`),
    };
  } catch (err) {
    console.warn('[parkingInsights] Live availability lookup failed:', err.message);
    return null;
  }
}

function formatSpaceLinks(space) {
  const addrParts = [space?.address?.street, space?.address?.city, space?.address?.state].filter(Boolean);
  const address = addrParts.join(', ');
  const coords = Array.isArray(space?.location?.coordinates) ? space.location.coordinates : null;
  const lng = coords?.[0];
  const lat = coords?.[1];
  const routeUrl = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)
    ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
    : address
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
      : undefined;
  return {
    address,
    viewPath: `/parking-details/${space._id.toString()}`,
    routeUrl,
  };
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getSpacePriceInfo(space, lower) {
  const h = space?.pricing?.hourly || {};
  const d = space?.pricing?.day || {};
  const slabPrice = (vt) => {
    const p = Number(h?.[vt]?.slabs?.[0]?.price);
    return Number.isFinite(p) && p >= 0 ? p : null;
  };
  const dayPrice = (vt) => {
    const p = Number(d?.[vt]);
    return Number.isFinite(p) && p >= 0 ? p : null;
  };

  const asksCars = FOUR_WHEELER_RE.test(lower);
  const asksBikes = TWO_WHEELER_RE.test(lower);
  const asksHeavy = HEAVY_WHEELER_RE.test(lower);

  const pickFor = (vt) => {
    const hp = slabPrice(vt);
    if (hp !== null) return { sortPrice: hp, label: `₹${hp}/hr` };
    const dp = dayPrice(vt);
    if (dp !== null) return { sortPrice: dp, label: `₹${dp}/day` };
    return null;
  };

  if (asksCars && !asksBikes && !asksHeavy) {
    return pickFor('fourWheeler') || pickFor('twoWheeler') || { sortPrice: Infinity, label: null };
  }
  if (asksBikes && !asksCars && !asksHeavy) {
    return pickFor('twoWheeler') || pickFor('fourWheeler') || { sortPrice: Infinity, label: null };
  }
  if (asksHeavy && !asksCars && !asksBikes) {
    return pickFor('heavyWheeler') || pickFor('fourWheeler') || { sortPrice: Infinity, label: null };
  }

  const candidates = [pickFor('twoWheeler'), pickFor('fourWheeler'), pickFor('heavyWheeler')].filter(Boolean);
  if (!candidates.length) return { sortPrice: Infinity, label: null };
  candidates.sort((a, b) => a.sortPrice - b.sortPrice);
  return candidates[0];
}

function parseSearchFilters(message) {
  const lower = message.toLowerCase();
  let sortMode = null;
  if (/\b(cheapest|lowest price|sabse sasti|sbse sasti|sbse sasta|sabse sasta|sasti|sasta|low cost|budget|affordable|kam paise|minimum price)\b/.test(lower)) {
    sortMode = 'cheapest';
  } else if (/\b(most expensive|costliest|sabse mehengi|sbse mehengi|mehengi|mehenga|highest price)\b/.test(lower)) {
    sortMode = 'expensive';
  } else if (/\b(most free|maximum free|most available|zyada khali|sabse zyada khali)\b/.test(lower)) {
    sortMode = 'most_free';
  }

  const wordMap = {
    one: 1, ek: 1, two: 2, do: 2, three: 3, teen: 3, four: 4, chaar: 4,
    five: 5, paanch: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  };
  let limit = null;
  const numMatch = lower.match(/\b(?:top\s+)?(10|[1-9]|one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|chaar|paanch)\s+(?:cheapest|sasti|sasta|most expensive|closest|nearest|parkings?|spots?|spaces?|options?|best)\b/);
  if (numMatch) {
    const raw = numMatch[1];
    limit = Number.isFinite(Number(raw)) ? Number(raw) : (wordMap[raw] || 3);
  } else if (sortMode) {
    limit = /\b(parkings|options|spaces|spots)\b/.test(lower) ? 3 : 1;
  } else {
    limit = 5;
  }

  return { sortMode, limit: Math.max(1, Math.min(10, limit)) };
}

function buildParkingListItems(matchedSpaces, availMap, lower, userLocation = null) {
  const asksCars = FOUR_WHEELER_RE.test(lower);
  const asksBikes = TWO_WHEELER_RE.test(lower);
  const asksHeavy = HEAVY_WHEELER_RE.test(lower);

  return matchedSpaces.map((space) => {
    const avail = availMap.get(space._id.toString()) || {};
    const va = avail.vehicleAvailability || {};
    const vs = space.vehicleSpots || {};
    const freeTotal = Number(avail.available ?? space.totalSpots ?? 0);
    const capTotal = Number(avail.capacity ?? space.totalSpots ?? 0);

    let free = freeTotal;
    let cap = capTotal;
    let vehicleText = `Total: ${freeTotal}/${capTotal} free`;
    if (asksCars && !asksBikes && !asksHeavy) {
      free = Number(va.fourWheeler ?? 0);
      cap = Number(vs.fourWheeler ?? free);
      vehicleText = `🚗 4W (Car): ${free}/${cap} free`;
    } else if (asksBikes && !asksCars && !asksHeavy) {
      free = Number(va.twoWheeler ?? 0);
      cap = Number(vs.twoWheeler ?? free);
      vehicleText = `🏍️ 2W (Bike): ${free}/${cap} free`;
    } else if (asksHeavy && !asksCars && !asksBikes) {
      free = Number(va.heavyWheeler ?? 0);
      cap = Number(vs.heavyWheeler ?? free);
      vehicleText = `🚚 Heavy: ${free}/${cap} free`;
    } else {
      const parts = [];
      if (vs.twoWheeler) parts.push(`🏍️ ${Number(va.twoWheeler ?? 0)}/${vs.twoWheeler}`);
      if (vs.fourWheeler) parts.push(`🚗 ${Number(va.fourWheeler ?? 0)}/${vs.fourWheeler}`);
      if (vs.heavyWheeler) parts.push(`🚚 ${Number(va.heavyWheeler ?? 0)}/${vs.heavyWheeler}`);
      if (parts.length) vehicleText = parts.join(' · ') + ' free';
    }

    const priceInfo = getSpacePriceInfo(space, lower);
    if (priceInfo.label) {
      vehicleText = `💰 ${priceInfo.label} · ${vehicleText}`;
    }

    const { address, viewPath, routeUrl } = formatSpaceLinks(space);
    let distPrefix = '';
    if (userLocation && Number.isFinite(space._distKm)) {
      const distStr = space._distKm < 1
        ? `${Math.round(space._distKm * 1000)} m away`
        : `${space._distKm.toFixed(1)} km away`;
      distPrefix = `${distStr} · `;
    }

    return {
      id: space._id.toString(),
      title: space.title,
      address: `${distPrefix}${address || ''}`.replace(/ · $/, ''),
      free,
      capacity: cap,
      vehicleText,
      _sortPrice: priceInfo.sortPrice,
      _distKm: space._distKm,
      tone: free > 0 ? 'good' : 'bad',
      viewPath,
      routeUrl,
    };
  });
}

function applySortAndLimit(items, sortMode, limit) {
  const copy = [...items];
  if (sortMode === 'cheapest') {
    copy.sort((a, b) => (a._sortPrice - b._sortPrice) || ((a._distKm ?? 9999) - (b._distKm ?? 9999)));
  } else if (sortMode === 'expensive') {
    const priced = copy.filter((x) => Number.isFinite(x._sortPrice));
    const list = priced.length ? priced : copy;
    list.sort((a, b) => (b._sortPrice - a._sortPrice) || ((a._distKm ?? 9999) - (b._distKm ?? 9999)));
    return list.slice(0, limit).map(({ _sortPrice, _distKm, ...rest }) => rest);
  } else if (sortMode === 'most_free') {
    copy.sort((a, b) => (b.free - a.free) || ((a._distKm ?? 9999) - (b._distKm ?? 9999)));
  }
  return copy.slice(0, limit).map(({ _sortPrice, _distKm, ...rest }) => rest);
}

async function buildNearMeParkingsResponse(message, userLocation) {
  const lower = message.toLowerCase();
  if (!/\b(near me|nearby|nearest|closest|around me|mere paas|paas me)\b/.test(lower)) {
    return null;
  }

  const lat = Number(userLocation?.lat);
  const lng = Number(userLocation?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return {
      answer:
        '📍 Please allow browser location access when prompted so I can find parkings near you — or type an area name like **ISBT Dehradun** or **Landour Mussoorie**.',
      intent: 'near_me_location_needed',
      confidence: 'high',
      parking_id: null,
      card: null,
    };
  }

  if (mongoose.connection.readyState !== 1) return null;
  try {
    const { sortMode, limit } = parseSearchFilters(lower);
    const spaces = await ParkingSpace.find({
      isDeleted: { $ne: true },
      'location.coordinates.0': { $exists: true },
      'location.coordinates.1': { $exists: true },
    })
      .select('_id parkingId title totalSpots vehicleSpots address location slotMode pricing')
      .lean();

    const sortedByDist = spaces
      .map((s) => {
        const sLng = Number(s.location?.coordinates?.[0]);
        const sLat = Number(s.location?.coordinates?.[1]);
        if (!Number.isFinite(sLat) || !Number.isFinite(sLng) || (sLat === 0 && sLng === 0)) return null;
        return { ...s, _distKm: haversineKm(lat, lng, sLat, sLng) };
      })
      .filter(Boolean)
      .sort((a, b) => a._distKm - b._distKm);

    if (!sortedByDist.length) return null;

    // When filtering by cheapest/expensive/most_free, consider nearby spaces within 15 km (or closest 15)
    const candidatePool = sortMode
      ? (() => {
          const within15 = sortedByDist.filter((s) => s._distKm <= 15);
          return (within15.length >= limit ? within15 : sortedByDist).slice(0, 20);
        })()
      : sortedByDist.slice(0, limit);

    const availMap = await getAvailabilityForSpaces(candidatePool);
    const rawItems = buildParkingListItems(candidatePool, availMap, lower, userLocation);
    const items = applySortAndLimit(rawItems, sortMode, limit);

    const title = sortMode === 'cheapest'
      ? (limit === 1 ? 'Cheapest Parking Near You' : `Top ${items.length} Cheapest Parkings Near You`)
      : sortMode === 'expensive'
        ? (limit === 1 ? 'Most Expensive Parking Near You' : `Top ${items.length} Priciest Parkings Near You`)
        : sortMode === 'most_free'
          ? `Most Available Parkings Near You`
          : 'Parkings Near You';

    const subtitle = sortMode === 'cheapest'
      ? `Sorted by lowest price · ${items.length} shown`
      : sortMode === 'most_free'
        ? `Sorted by most free spots · ${items.length} shown`
        : `${items.length} closest parking ${items.length === 1 ? 'space' : 'spaces'}`;

    const lines = items.map((it) => `• **${it.title}** — ${it.vehicleText}${it.address ? ` (${it.address})` : ''}`);
    return {
      answer: `📍 **${title}:**\n${lines.join('\n')}`,
      intent: 'near_me_parkings',
      confidence: 'high',
      parking_id: null,
      card: {
        type: 'parking_insight',
        intent: 'near_me_parkings',
        title,
        subtitle,
        blocks: [{ kind: 'parkings', items }],
      },
    };
  } catch (err) {
    console.warn('[parkingInsights] Near-me search failed:', err.message);
    return null;
  }
}

/**
 * If user asks for parkings in a city/area (e.g. "landour mussoorie", "isbt dehradun")
 * or asks for cheapest/filtered parkings globally, return matching parkings with live slots & routes.
 */
async function buildAreaParkingsResponse(message) {
  if (mongoose.connection.readyState !== 1) return null;
  const lower = message.toLowerCase();

  // Skip if user is asking historical/ML analytics or compares all parkings
  if (/\b(compare|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|weekend|weekday|rush|peak|off.?peak|distribution|percentage|mix|duration|cancel|cash|upi|overview|summary|today|yesterday)\b/.test(lower)) {
    return null;
  }

  // Skip if user explicitly named a specific parking space from registry
  const entries = getRegistryEntries();
  const namesSpecificParking = entries.some((e) => {
    const pName = String(e.parking_name || '').toLowerCase().trim();
    if (pName.length >= 4 && lower.includes(pName)) return true;
    const aliases = Array.isArray(e.aliases) ? e.aliases : [];
    return aliases.some((a) => a && a.length >= 5 && lower.includes(a.toLowerCase()));
  });
  if (namesSpecificParking) return null;

  const { sortMode, limit } = parseSearchFilters(lower);

  // Extract area phrase after in/at/near/around/for, OR allow bare multi-word area phrases (e.g. "isbt dehradun")
  const locMatch = lower.match(/\b(?:in|at|near|around|for)\s+([a-z0-9\s-]{3,45}?)(?:\s+(?:right now|now|rn|abhi|today|please)\b|[?.!]|$)/);
  const rawArea = locMatch ? locMatch[1] : lower.replace(/[?!.]/g, '').trim();

  const stopWords = new Set(['the', 'a', 'an', 'parking', 'parkings', 'space', 'spaces', 'spot', 'spots', 'slot', 'slots', 'car', 'cars', 'bike', 'bikes', 'wheeler', 'wheelers', '4', '2', 'for', 'right', 'now', 'rn', 'abhi', 'find', 'show', 'give', 'available', 'any', 'how', 'many', 'is', 'are', 'there', 'near', 'me', 'in', 'at', 'cheapest', 'sasti', 'sbse', 'sabse', 'sasta', 'lowest', 'price', 'top', 'three', 'two', 'one', 'four', 'five', '3', '5', '1', '2', '4']);
  const tokens = rawArea
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !stopWords.has(t));

  if (tokens.length === 0 && !sortMode) return null;
  if (!locMatch && tokens.length > 4) return null;

  try {
    let matchedSpaces = [];
    if (tokens.length > 0) {
      const anyRegex = new RegExp(tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i');
      const candidates = await ParkingSpace.find({
        isDeleted: { $ne: true },
        $or: [
          { title: anyRegex },
          { region: anyRegex },
          { 'address.street': anyRegex },
          { 'address.city': anyRegex },
          { 'address.state': anyRegex },
        ],
      })
        .select('_id parkingId title totalSpots vehicleSpots address location slotMode pricing')
        .limit(25)
        .lean();

      if (!candidates.length) return null;

      const scoreSpace = (s) => {
        const hay = `${s.title || ''} ${s.region || ''} ${s.address?.street || ''} ${s.address?.city || ''} ${s.address?.state || ''}`.toLowerCase();
        return tokens.reduce((acc, t) => acc + (hay.includes(t) ? 1 : 0), 0);
      };
      const scored = candidates.map((s) => ({ s, score: scoreSpace(s) })).sort((a, b) => b.score - a.score);
      const topScore = scored[0].score;
      matchedSpaces = scored.filter((x) => x.score >= Math.max(1, topScore === tokens.length ? tokens.length : 1)).slice(0, sortMode ? 20 : 6).map((x) => x.s);
    } else {
      // Global cheapest/expensive/most_free search without area
      matchedSpaces = await ParkingSpace.find({ isDeleted: { $ne: true } })
        .select('_id parkingId title totalSpots vehicleSpots address location slotMode pricing')
        .limit(40)
        .lean();
      if (!matchedSpaces.length) return null;
    }

    const availMap = await getAvailabilityForSpaces(matchedSpaces);
    const rawItems = buildParkingListItems(matchedSpaces, availMap, lower);
    const items = applySortAndLimit(rawItems, sortMode, sortMode ? limit : 6);

    const areaLabel = tokens.length > 0
      ? tokens.map((t) => t.charAt(0).toUpperCase() + t.slice(1)).join(' ')
      : null;

    const title = sortMode === 'cheapest'
      ? (areaLabel ? `Cheapest Parkings in ${areaLabel}` : (limit === 1 ? 'Cheapest Parking' : `Top ${items.length} Cheapest Parkings`))
      : (areaLabel ? `Parkings in ${areaLabel}` : 'Available Parkings');

    const subtitle = sortMode === 'cheapest'
      ? `Sorted by lowest price · ${items.length} shown`
      : `${items.length} parking ${items.length === 1 ? 'space' : 'spaces'} found`;

    const lines = items.map((it) => `• **${it.title}** — ${it.vehicleText}${it.address ? ` (${it.address})` : ''}`);
    return {
      answer: `📍 **${title} (${items.length} found):**\n${lines.join('\n')}`,
      intent: 'area_parkings',
      confidence: 'high',
      parking_id: null,
      card: {
        type: 'parking_insight',
        intent: 'area_parkings',
        title,
        subtitle,
        blocks: [{ kind: 'parkings', items }],
      },
    };
  } catch (err) {
    console.warn('[parkingInsights] Area search failed:', err.message);
    return null;
  }
}

/**
 * Ask the ML parking insights chatbot a natural-language question.
 */
export async function askParkingInsights(message, parkingName = null, contextParkingId = null, opts = {}) {
  const normalizedMessage = normalizeUserQuery(message);

  if (!parkingName) {
    const nearMeRes = await buildNearMeParkingsResponse(normalizedMessage, opts?.userLocation);
    if (nearMeRes) return nearMeRes;

    const areaRes = await buildAreaParkingsResponse(normalizedMessage);
    if (areaRes) return areaRes;
  }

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
      const liveResult = await buildLiveOccupancyAnswer(mlResult.parking_id, mlResult.intent, normalizedMessage);
      if (liveResult) {
        return {
          answer: liveResult.answer,
          intent: mlResult.intent,
          confidence: 'high',
          parking_id: mlResult.parking_id,
          card: liveResult.card || null,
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
