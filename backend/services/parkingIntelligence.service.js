/**
 * parkingIntelligence.service.js
 * ==============================
 * Enriches parking search results with AI/ML slot availability predictions,
 * demand forecasts, calendar patterns (weekday/weekend/holiday), and
 * safeguarded normalized AI recommendation ranking.
 *
 * Safeguards enforced before awarding `isAiRecommended`:
 *   1. Eligibility first: Venue status, vehicle compatibility, and live/window availability.
 *   2. Reliability first: Unvalidated predictions cannot boost reliability or inflate scores.
 *   3. Intent-aware ranking: Cheapest, closest, most_available, and balanced weight profiles.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { logger } from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MODELS_DIR = path.resolve(__dirname, '../ml/models');
const REGISTRY_PATH = path.join(MODELS_DIR, 'parking_registry.json');
const ML_URL = process.env.PARKING_ML_URL || 'http://localhost:5050';

const HOLIDAY_CALENDAR = {
  '2026-01-01': "New Year's Day",
  '2026-01-14': 'Makar Sankranti',
  '2026-01-26': 'Republic Day',
  '2026-02-15': 'Maha Shivaratri',
  '2026-03-04': 'Holi',
  '2026-03-21': 'Eid-ul-Fitr',
  '2026-03-26': 'Ram Navami',
  '2026-04-03': 'Good Friday',
  '2026-04-14': 'Ambedkar Jayanti',
  '2026-05-01': 'Buddha Purnima',
  '2026-05-27': 'Eid-ul-Adha',
  '2026-08-15': 'Independence Day',
  '2026-08-28': 'Raksha Bandhan',
  '2026-09-04': 'Janmashtami',
  '2026-10-02': 'Gandhi Jayanti',
  '2026-10-12': 'Maharaja Agrasen Jayanti',
  '2026-10-20': 'Dussehra (Vijayadashami)',
  '2026-10-26': 'Maharishi Valmiki Jayanti',
  '2026-10-29': 'Karwa Chauth',
  '2026-11-08': 'Narak Chaturdashi',
  '2026-11-09': 'Deepawali (Diwali)',
  '2026-11-10': 'Govardhan Puja',
  '2026-11-11': 'Bhai Dooj',
  '2026-11-15': 'Chhath Puja',
  '2026-11-20': 'Igas-Bagwal',
  '2026-11-24': 'Guru Nanak Jayanti',
  '2026-12-25': 'Christmas Day',
  '2027-01-01': "New Year's Day",
  '2027-01-26': 'Republic Day',
};

const INTENT_WEIGHTS = {
  balanced: { availability: 0.28, fullLotRisk: 0.22, distance: 0.20, price: 0.12, discount: 0.08, reliability: 0.10 },
  cheapest: { availability: 0.18, fullLotRisk: 0.12, distance: 0.10, price: 0.35, discount: 0.15, reliability: 0.10 },
  closest: { availability: 0.20, fullLotRisk: 0.15, distance: 0.42, price: 0.08, discount: 0.05, reliability: 0.10 },
  most_available: { availability: 0.42, fullLotRisk: 0.23, distance: 0.15, price: 0.05, discount: 0.05, reliability: 0.10 },
};

let mlServiceDownUntil = 0;
let cachedRegistry = { mongoToPid: new Map(), loadedAt: 0 };
const statsCache = new Map();

function loadMongoToPidMap() {
  const now = Date.now();
  if (now - cachedRegistry.loadedAt < 30000 && cachedRegistry.mongoToPid.size > 0) {
    return cachedRegistry.mongoToPid;
  }
  const map = new Map();
  try {
    if (fs.existsSync(REGISTRY_PATH)) {
      const raw = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf-8'));
      for (const item of raw) {
        if (item?.mongo_id && item?.parking_id) {
          map.set(String(item.mongo_id), String(item.parking_id));
        }
      }
    }
  } catch (err) {
    logger.warn('[parkingIntelligence] Failed to read parking_registry.json:', err.message);
  }
  cachedRegistry = { mongoToPid: map, loadedAt: now };
  return map;
}

function loadStatsForPid(pid) {
  if (statsCache.has(pid)) {
    return statsCache.get(pid);
  }
  const statsPath = path.join(MODELS_DIR, `${pid}_stats.json`);
  try {
    if (fs.existsSync(statsPath)) {
      const parsed = JSON.parse(fs.readFileSync(statsPath, 'utf-8'));
      statsCache.set(pid, parsed);
      return parsed;
    }
  } catch (err) {
    logger.warn(`[parkingIntelligence] Failed to read stats for ${pid}:`, err.message);
  }
  statsCache.set(pid, null);
  return null;
}

function toIstCalendar(date) {
  const istMs = date.getTime() + 330 * 60 * 1000;
  const istDate = new Date(istMs);
  const dateStr = istDate.toISOString().slice(0, 10);
  const jsDay = istDate.getUTCDay();
  const dow = (jsDay + 6) % 7; // 0=Mon..6=Sun
  const hour = istDate.getUTCHours();
  const isWeekend = dow >= 5;
  const holidayName = HOLIDAY_CALENDAR[dateStr] || null;
  const isHoliday = Boolean(holidayName);
  let dayPattern = 'Weekday Pattern';
  if (isHoliday) {
    dayPattern = `Holiday · ${holidayName}`;
  } else if (isWeekend) {
    dayPattern = 'Weekend Rush';
  }
  return { dateStr, dow, hour, isWeekend, isHoliday, holidayName, dayPattern };
}

function getWindowSlots(startDate, endDate) {
  const start = startDate instanceof Date && !Number.isNaN(startDate.getTime()) ? startDate : new Date();
  let end = endDate instanceof Date && !Number.isNaN(endDate.getTime()) ? endDate : new Date(start.getTime() + 60 * 60 * 1000);
  if (end <= start) {
    end = new Date(start.getTime() + 60 * 60 * 1000);
  }

  const slots = [];
  const seen = new Set();
  let cursorMs = start.getTime();
  const endLimitMs = Math.min(end.getTime(), start.getTime() + 24 * 60 * 60 * 1000);

  while (cursorMs < endLimitMs || slots.length === 0) {
    const cal = toIstCalendar(new Date(cursorMs));
    const key = `${cal.dow}:${cal.hour}`;
    if (!seen.has(key)) {
      seen.add(key);
      slots.push(cal);
    }
    cursorMs += 60 * 60 * 1000;
    if (slots.length >= 24) break;
  }
  return slots;
}

function predictFromStatsMatrix(parkingIds, startDate, endDate) {
  const mongoToPid = loadMongoToPidMap();
  const slots = getWindowSlots(startDate, endDate);
  const arrivalCal = toIstCalendar(startDate);
  const predictions = {};

  for (const rawId of parkingIds) {
    const key = String(rawId);
    const pid = mongoToPid.get(key) || key;
    const stats = loadStatsForPid(pid);
    if (!stats || !stats.ml_predictions_matrix) {
      predictions[key] = {
        parking_id: key,
        ml_available: false,
        validated: false,
        is_holiday: arrivalCal.isHoliday,
        holiday_name: arrivalCal.holidayName,
        is_weekend: arrivalCal.isWeekend,
        day_pattern: arrivalCal.dayPattern,
      };
      continue;
    }

    const occVals = [];
    const fullProbs = [];

    for (const { dow, hour } of slots) {
      const cell = stats.ml_predictions_matrix?.[String(dow)]?.[String(hour)] || {};
      occVals.push(Number(cell.occupancy_pct ?? 0));
      if (cell.slot_full_prob != null) {
        fullProbs.push(Number(cell.slot_full_prob) * 100);
      }
    }

    const avgOcc = Number((occVals.reduce((a, b) => a + b, 0) / occVals.length).toFixed(1));
    const minOcc = Number(Math.min(...occVals).toFixed(1));
    const maxOcc = Number(Math.max(...occVals).toFixed(1));
    const maxFullProb = fullProbs.length > 0 ? Number(Math.max(...fullProbs).toFixed(1)) : null;

    let demandLevel = 'Low';
    if (maxOcc >= 75 || (maxFullProb !== null && maxFullProb >= 60)) {
      demandLevel = 'High';
    } else if (maxOcc >= 45) {
      demandLevel = 'Moderate';
    }

    const mlMetrics = stats.ml_metrics || {};
    const trainedSklearn = Boolean(mlMetrics.trained_with_sklearn);
    const modelStatus = String(mlMetrics.model_status || 'insufficient_data');
    const validated = trainedSklearn && modelStatus === 'validated';

    predictions[key] = {
      parking_id: key,
      ml_code: pid,
      ml_available: true,
      occupancy_pct: avgOcc,
      min_occupancy_pct: minOcc,
      max_occupancy_pct: maxOcc,
      slot_full_prob_pct: maxFullProb,
      demand_level: demandLevel,
      is_holiday: arrivalCal.isHoliday,
      holiday_name: arrivalCal.holidayName,
      is_weekend: arrivalCal.isWeekend,
      day_pattern: arrivalCal.dayPattern,
      data_rows: Number(stats.data_rows || 0),
      trained_with_sklearn: trainedSklearn,
      model_status: modelStatus,
      validated,
      source: 'empirical_stats',
    };
  }

  return predictions;
}

async function fetchBatchMlPredictions(parkingIds, startDate, endDate, vehicleType) {
  if (!Array.isArray(parkingIds) || parkingIds.length === 0) {
    return {};
  }

  const now = Date.now();
  if (now >= mlServiceDownUntil) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    try {
      const resp = await fetch(`${ML_URL}/predict-batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          parking_ids: parkingIds,
          arrival_iso: startDate ? startDate.toISOString() : null,
          departure_iso: endDate ? endDate.toISOString() : null,
          vehicle_type: vehicleType || null,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (resp.ok) {
        const json = await resp.json();
        if (json && json.predictions) {
          return json.predictions;
        }
      }
    } catch (err) {
      clearTimeout(timer);
      mlServiceDownUntil = Date.now() + 30000;
      logger.warn('[parkingIntelligence] ML service unavailable, using local stats fallback:', err.message);
    }
  }

  return predictFromStatsMatrix(parkingIds, startDate, endDate);
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function extractEffectiveHourlyPrice(space, vehicleType) {
  const key = vehicleType || 'fourWheeler';
  let baseRate = Number(space.pricePerHour ?? space.price ?? 0);
  const hourly = space.pricing?.hourly?.[key] ?? space.pricing?.hourly?.fourWheeler;
  if (typeof hourly === 'number' && hourly >= 0) {
    baseRate = hourly;
  } else if (hourly && typeof hourly === 'object') {
    if (Array.isArray(hourly.slabs) && hourly.slabs.length > 0 && hourly.slabs[0]?.price != null) {
      baseRate = Number(hourly.slabs[0].price);
    } else if (hourly.startingPrice != null) {
      baseRate = Number(hourly.startingPrice);
    }
  } else {
    const day = space.pricing?.day?.[key];
    if (typeof day === 'number' && day > 0) {
      baseRate = Number((day / 24).toFixed(2));
    }
  }
  const discountPct = Math.max(0, Math.min(100, Number(space.discount ?? 0)));
  return Number((baseRate * (1 - discountPct / 100)).toFixed(2));
}

export function resolveIntentProfile(intentRaw) {
  const raw = String(intentRaw || '').trim().toLowerCase();
  if (['cheapest', 'price', 'price_asc', 'lowest_price'].includes(raw)) {
    return { key: 'cheapest', weights: INTENT_WEIGHTS.cheapest };
  }
  if (['closest', 'nearest', 'distance'].includes(raw)) {
    return { key: 'closest', weights: INTENT_WEIGHTS.closest };
  }
  if (['most_available', 'availability', 'most_spots'].includes(raw)) {
    return { key: 'most_available', weights: INTENT_WEIGHTS.most_available };
  }
  return { key: 'balanced', weights: INTENT_WEIGHTS.balanced };
}

export function isEligibleForRecommendation(space, { vehicleType = null } = {}) {
  if (!space || space.isDeleted === true || space.isOnline === false || space.isExpired === true) {
    return false;
  }
  const status = String(space.status || 'submitted').toLowerCase();
  if (!['submitted', 'approved', 'active'].includes(status)) {
    return false;
  }
  const liveFree = Number(space.availableSpots ?? 0);
  if (liveFree <= 0) {
    return false;
  }
  if (vehicleType) {
    const categoryTotal = Number(space.vehicleSpots?.[vehicleType] ?? space.totalVehicleSpots ?? 0);
    const categoryFree = Number(
      space.vehicleAvailability?.[vehicleType] ??
      space.availableVehicleSpots?.[vehicleType] ??
      liveFree
    );
    if (categoryTotal <= 0 || categoryFree <= 0) {
      return false;
    }
  }
  return true;
}

/**
 * Enrich an array of formatted parking spaces with an `intelligence` object
 * and mark the highest-scoring eligible venue as `isAiRecommended: true`.
 */
export async function enrichParkingResultsWithIntelligence(
  spaces,
  { startTime = null, endTime = null, vehicleType = null, lat = null, lng = null, intent = null } = {}
) {
  if (!Array.isArray(spaces) || spaces.length === 0) {
    return spaces;
  }

  const startDate = startTime ? new Date(startTime) : new Date();
  const endDate = endTime ? new Date(endTime) : new Date(startDate.getTime() + 60 * 60 * 1000);
  const arrivalCal = toIstCalendar(startDate);
  const parkingIds = spaces.map((s) => String(s._id));
  const predictions = await fetchBatchMlPredictions(parkingIds, startDate, endDate, vehicleType);
  const updatedAt = new Date().toISOString();
  const { key: intentKey, weights } = resolveIntentProfile(intent);

  const searchLat = lat != null && !Number.isNaN(Number(lat)) ? Number(lat) : null;
  const searchLng = lng != null && !Number.isNaN(Number(lng)) ? Number(lng) : null;

  // Precompute price range across eligible venues for normalized priceScore
  const eligiblePrices = spaces
    .filter((s) => isEligibleForRecommendation(s, { vehicleType }))
    .map((s) => extractEffectiveHourlyPrice(s, vehicleType));
  const minPrice = eligiblePrices.length > 0 ? Math.min(...eligiblePrices) : 0;
  const maxPrice = eligiblePrices.length > 0 ? Math.max(...eligiblePrices) : 0;

  let bestIndex = -1;
  let bestScore = -1;

  const enriched = spaces.map((space, idx) => {
    const id = String(space._id);
    const pred = predictions[id];
    const capacity = Number(
      space.totalVehicleSpots ||
      space.dynamicTotalSpots ||
      space.totalSpots ||
      0
    );
    const liveFree = Math.max(0, Number(space.availableSpots ?? capacity));

    let predictedMinSpots = liveFree;
    let predictedMaxSpots = liveFree;
    let demandLevel = 'Low';
    let occupancyPct = capacity > 0 ? Number((((capacity - liveFree) / capacity) * 100).toFixed(1)) : 0;
    let slotFullProbPct = null;
    let isMlBacked = false;
    let isValidated = false;
    let source = 'live_capacity';

    if (pred && pred.ml_available && capacity > 0) {
      const minOcc = Number(pred.min_occupancy_pct ?? pred.occupancy_pct ?? 0);
      const maxOcc = Number(pred.max_occupancy_pct ?? pred.occupancy_pct ?? 0);
      predictedMinSpots = Math.max(0, Math.round(capacity * (1 - maxOcc / 100)));
      predictedMaxSpots = Math.max(predictedMinSpots, Math.min(capacity, Math.round(capacity * (1 - minOcc / 100))));
      demandLevel = pred.demand_level || 'Low';
      occupancyPct = Number(pred.occupancy_pct ?? occupancyPct);
      slotFullProbPct = pred.slot_full_prob_pct ?? null;
      isMlBacked = true;
      isValidated = Boolean(pred.validated);
      source = pred.source || 'sklearn_random_forest';
    } else if (capacity > 0) {
      const liveOcc = ((capacity - liveFree) / capacity) * 100;
      demandLevel = liveOcc >= 75 ? 'High' : liveOcc >= 45 ? 'Moderate' : 'Low';
    }

    const eligible = isEligibleForRecommendation(space, { vehicleType });
    let recommendationScore = 0;
    let scoreBreakdown = null;

    if (eligible) {
      // Safeguard 2: Unvalidated predictions cannot inflate availability/risk or earn reliability bonus
      const scoringSpots = isValidated ? predictedMinSpots : liveFree;
      const liveOccPct = capacity > 0 ? Math.max(0, ((capacity - liveFree) / capacity) * 100) : 0;
      const scoringRiskPct = isValidated
        ? (slotFullProbPct != null ? slotFullProbPct : occupancyPct)
        : liveOccPct;

      const availabilityScore = Math.min(Math.max(0, scoringSpots), 30) / 30;
      const riskScore = Math.max(0, Math.min(1, 1 - scoringRiskPct / 100));

      let distanceScore = 0.5;
      const coords = space.location?.coordinates;
      if (searchLat != null && searchLng != null && Array.isArray(coords) && coords.length === 2) {
        const dKm = haversineKm(searchLat, searchLng, Number(coords[1]), Number(coords[0]));
        distanceScore = 1 / (1 + dKm / 2);
      }

      const hourlyRate = extractEffectiveHourlyPrice(space, vehicleType);
      const priceScore =
        maxPrice === minPrice ? 1 : Math.max(0, Math.min(1, 1 - (hourlyRate - minPrice) / (maxPrice - minPrice)));

      const discountPct = Math.max(0, Math.min(100, Number(space.discount ?? 0)));
      const discountScore = discountPct / 100;

      const reliabilityScore = isValidated ? 1.0 : 0.0;

      scoreBreakdown = {
        availability: Number(availabilityScore.toFixed(3)),
        fullLotRisk: Number(riskScore.toFixed(3)),
        distance: Number(distanceScore.toFixed(3)),
        price: Number(priceScore.toFixed(3)),
        discount: Number(discountScore.toFixed(3)),
        reliability: reliabilityScore,
      };

      recommendationScore = Number(
        (
          availabilityScore * weights.availability +
          riskScore * weights.fullLotRisk +
          distanceScore * weights.distance +
          priceScore * weights.price +
          discountScore * weights.discount +
          reliabilityScore * weights.reliability
        ).toFixed(4)
      );

      if (recommendationScore > bestScore) {
        bestScore = recommendationScore;
        bestIndex = idx;
      }
    }

    return {
      ...space,
      intelligence: {
        predictedMinSpots,
        predictedMaxSpots,
        demandLevel,
        occupancyPct,
        slotFullProbPct,
        isHoliday: pred?.is_holiday ?? arrivalCal.isHoliday,
        holidayName: pred?.holiday_name ?? arrivalCal.holidayName,
        isWeekend: pred?.is_weekend ?? arrivalCal.isWeekend,
        dayPattern: pred?.day_pattern ?? arrivalCal.dayPattern,
        isAiRecommended: false,
        isMlBacked,
        isValidated,
        intentProfile: intentKey,
        recommendationScore,
        scoreBreakdown,
        source,
        updatedAt,
      },
    };
  });

  if (bestIndex >= 0 && enriched[bestIndex]?.intelligence) {
    enriched[bestIndex].intelligence.isAiRecommended = true;
    if (bestIndex > 0) {
      const [recommended] = enriched.splice(bestIndex, 1);
      enriched.unshift(recommended);
    }
  }

  return enriched;
}

export default {
  enrichParkingResultsWithIntelligence,
  isEligibleForRecommendation,
  resolveIntentProfile,
};
