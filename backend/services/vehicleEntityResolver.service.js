/**
 * vehicleEntityResolver.service.js
 * ================================
 * Data-driven vehicle entity resolver backed by config/vehicleCatalogue.json
 * and config/vehicleCategories.js.
 *
 * Supports:
 *   A. Exact canonical model & alias matching (confidence = 1.0)
 *   B. Thresholded fuzzy matching against catalogue entries (confidence = similarity)
 *   C. Generic category alias matching (scooter/bike/car/truck -> 2W/4W/HEAVY)
 *   D. Ambiguous manufacturer & unknown model detection (never defaults to 4W)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  extractVehicleCategories,
  getVehicleCategoryMeta,
} from '../config/vehicleCategories.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CATALOGUE_PATH = path.resolve(__dirname, '../config/vehicleCatalogue.json');

export const FUZZY_CONFIDENCE_THRESHOLD = 0.78;
export const FUZZY_SCORE_MARGIN = 0.06;

const CATEGORY_TO_DB = {
  '2W': 'twoWheeler',
  '4W': 'fourWheeler',
  HEAVY: 'heavyWheeler',
};

const DB_TO_CATEGORY = {
  twoWheeler: '2W',
  fourWheeler: '4W',
  heavyWheeler: 'HEAVY',
};

let cachedCatalogue = null;

export function loadVehicleCatalogue() {
  if (cachedCatalogue) return cachedCatalogue;
  const raw = fs.readFileSync(CATALOGUE_PATH, 'utf-8');
  cachedCatalogue = JSON.parse(raw);
  return cachedCatalogue;
}

function cleanForMatch(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Normalized Damerau-Levenshtein similarity in [0, 1].
 */
export function stringSimilarity(a, b) {
  const s1 = cleanForMatch(a);
  const s2 = cleanForMatch(b);
  if (!s1 && !s2) return 1;
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;

  const len1 = s1.length;
  const len2 = s2.length;
  const dp = Array.from({ length: len1 + 1 }, () => new Array(len2 + 1).fill(0));
  for (let i = 0; i <= len1; i++) dp[i][0] = i;
  for (let j = 0; j <= len2; j++) dp[0][j] = j;

  for (let i = 1; i <= len1; i++) {
    for (let j = 1; j <= len2; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && s1[i - 1] === s2[j - 2] && s1[i - 2] === s2[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + cost);
      }
    }
  }
  const dist = dp[len1][len2];
  return Number((1 - dist / Math.max(len1, len2)).toFixed(4));
}

const NON_VEHICLE_STOPWORDS = new Set([
  'parking', 'park', 'space', 'spaces', 'slot', 'slots', 'spot', 'spots',
  'available', 'availability', 'free', 'vacant', 'empty', 'open', 'full',
  'price', 'prive', 'pricing', 'rate', 'rates', 'charge', 'charges', 'cost',
  'fee', 'fees', 'how', 'much', 'many', 'tell', 'me', 'is', 'are', 'can',
  'do', 'you', 'have', 'for', 'my', 'the', 'a', 'an', 'in', 'at', 'on',
  'near', 'nearby', 'find', 'search', 'show', 'cheapest', 'what', 'about',
  'tomorrow', 'today', 'kal', 'parso', 'after', 'days', 'day', 'facilities',
  'amenities', 'hours', 'operating', 'compare', 'book', 'booking', 'aakash',
  'akash', 'tapkeshwar', 'tepkeshver', 'tepkeshwar', 'walia', 'slog', 'isbt',
  'dehradun', 'kya', 'hai', 'hogi', 'kitna', 'khali', 'with', 'and', 'or',
  'will', 'look', 'like', 'there', 'any', 'please', 'model', 'unknown',
]);

/**
 * Resolve a vehicle entity from a user message.
 * Preserves original input and never defaults unknown/ambiguous vehicles to 4W.
 */
export function resolveVehicleEntity(message) {
  const original = String(message || '').trim();
  const cleaned = cleanForMatch(original);
  const catalogue = loadVehicleCatalogue();
  const models = Array.isArray(catalogue.vehicle_models) ? catalogue.vehicle_models : [];
  const manufacturers = Array.isArray(catalogue.manufacturers) ? catalogue.manufacturers : [];
  const ambiguousTerms = Array.isArray(catalogue.ambiguous_terms) ? catalogue.ambiguous_terms : [];

  if (!cleaned) {
    return {
      canonical_name: null,
      manufacturer: null,
      vehicle_type: null,
      parking_category: null,
      canonical_db_category: null,
      resolution_method: 'unresolved',
      confidence: 0,
      status: 'unresolved',
    };
  }

  // 1. Exact canonical_name or alias match (longest match wins)
  let bestExact = null;
  let bestExactLen = 0;
  let bestMethod = 'exact_alias';

  for (const model of models) {
    if (!model.verified) continue;
    const canonClean = cleanForMatch(model.canonical_name);
    if (canonClean && new RegExp(`(?:^|\\s)${escapeRegex(canonClean)}(?:$|\\s)`).test(cleaned)) {
      if (canonClean.length > bestExactLen) {
        bestExact = model;
        bestExactLen = canonClean.length;
        bestMethod = 'exact_model';
      }
    }
    for (const alias of model.aliases || []) {
      const aClean = cleanForMatch(alias);
      if (!aClean) continue;
      if (new RegExp(`(?:^|\\s)${escapeRegex(aClean)}(?:$|\\s)`).test(cleaned)) {
        if (aClean.length > bestExactLen) {
          bestExact = model;
          bestExactLen = aClean.length;
          bestMethod = aClean === canonClean ? 'exact_model' : 'exact_alias';
        }
      }
    }
  }

  if (bestExact) {
    return {
      canonical_name: bestExact.canonical_name,
      manufacturer: bestExact.manufacturer,
      vehicle_type: bestExact.vehicle_type,
      parking_category: bestExact.parking_category,
      canonical_db_category: CATEGORY_TO_DB[bestExact.parking_category] || null,
      resolution_method: bestMethod,
      confidence: 1.0,
      status: 'resolved',
    };
  }

  // 2. Ambiguous vehicle terms (e.g. "e-rickshaw", "three wheeler", "gadi")
  // Check before generic category aliases if no specific 2W/4W/HEAVY category is also present
  const genericCats = extractVehicleCategories(cleaned);
  const hitAmbiguousTerm = ambiguousTerms.find((term) =>
    new RegExp(`(?:^|\\s)${escapeRegex(cleanForMatch(term))}(?:$|\\s)`).test(cleaned)
  );
  if (hitAmbiguousTerm && genericCats.length === 0) {
    return {
      canonical_name: null,
      manufacturer: null,
      vehicle_type: hitAmbiguousTerm,
      parking_category: 'UNKNOWN',
      canonical_db_category: null,
      resolution_method: 'unresolved',
      confidence: 0,
      status: 'ambiguous',
      reason: `Ambiguous vehicle reference ("${hitAmbiguousTerm}") — cannot infer 2W, 4W, or HEAVY safely.`,
    };
  }

  // 3. Generic category aliases ("scooter", "scooty", "bike", "car", "truck", "2W", "4W")
  if (genericCats.length === 1) {
    const dbCat = genericCats[0];
    const meta = getVehicleCategoryMeta(dbCat);
    const catCode = DB_TO_CATEGORY[dbCat] || 'UNKNOWN';
    return {
      canonical_name: null,
      manufacturer: null,
      vehicle_type: meta?.label?.toLowerCase() || dbCat,
      parking_category: catCode,
      canonical_db_category: dbCat,
      resolution_method: 'exact_alias',
      confidence: 0.95,
      status: 'resolved',
    };
  }

  // 4. Fuzzy match against catalogue model names/aliases (only tokens >= 4 chars, not stopwords)
  const tokens = cleaned.split(' ').filter((t) => t.length >= 4 && !NON_VEHICLE_STOPWORDS.has(t));
  if (tokens.length > 0) {
    const candidates = [];
    for (const model of models) {
      if (!model.verified) continue;
      const targets = [model.canonical_name, ...(model.aliases || [])]
        .map(cleanForMatch)
        .filter((t) => t.length >= 4);

      let maxSim = 0;
      for (const tok of tokens) {
        for (const tgt of targets) {
          // Compare token against full single-word alias or each word of multi-word alias
          const tgtWords = tgt.split(' ').filter((w) => w.length >= 4 && !manufacturers.includes(w));
          for (const tw of tgtWords) {
            const sim = stringSimilarity(tok, tw);
            if (sim > maxSim) maxSim = sim;
          }
        }
      }
      if (maxSim >= FUZZY_CONFIDENCE_THRESHOLD) {
        candidates.push({ model, score: maxSim });
      }
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => b.score - a.score);
      const top = candidates[0];
      const second = candidates.find((c) => c.model.id !== top.model.id);
      const marginOk = !second || (top.score - second.score >= FUZZY_SCORE_MARGIN) || top.model.parking_category === second.model.parking_category;

      if (marginOk) {
        return {
          canonical_name: top.model.canonical_name,
          manufacturer: top.model.manufacturer,
          vehicle_type: top.model.vehicle_type,
          parking_category: top.model.parking_category,
          canonical_db_category: CATEGORY_TO_DB[top.model.parking_category] || null,
          resolution_method: 'fuzzy_match',
          confidence: top.score,
          status: 'resolved',
        };
      }
      return {
        canonical_name: null,
        manufacturer: null,
        vehicle_type: null,
        parking_category: 'UNKNOWN',
        canonical_db_category: null,
        resolution_method: 'unresolved',
        confidence: top.score,
        status: 'ambiguous',
        candidates: candidates.slice(0, 3).map((c) => c.model.canonical_name),
      };
    }
  }

  // 5. Manufacturer-only mention (e.g. "Honda", "Tata", "Maruti") -> ambiguous, ask clarification
  const matchedMfg = manufacturers.find((mfg) =>
    new RegExp(`(?:^|\\s)${escapeRegex(cleanForMatch(mfg))}(?:$|\\s)`).test(cleaned)
  );
  if (matchedMfg) {
    return {
      canonical_name: null,
      manufacturer: matchedMfg,
      vehicle_type: null,
      parking_category: 'UNKNOWN',
      canonical_db_category: null,
      resolution_method: 'unresolved',
      confidence: 0,
      status: 'ambiguous_manufacturer',
      reason: `Manufacturer "${matchedMfg}" identified without a specific model or category.`,
    };
  }

  // 6. Explicit unknown vehicle phrasing (e.g. "park my Xyz123", "Unknown model", "rate for a Foo")
  const explicitUnknownVehicle =
    /\b(?:my|a|for)\s+([a-z0-9-]{3,})\s+(?:parking|slot|slots|space|spaces|rate|price|charge)\b/i.test(cleaned) ||
    /\b(?:park\s+my|unknown\s+model)\b/i.test(cleaned);
  if (explicitUnknownVehicle) {
    const label = tokens[0] || 'unknown model';
    return {
      canonical_name: null,
      manufacturer: null,
      vehicle_type: label,
      parking_category: 'UNKNOWN',
      canonical_db_category: null,
      resolution_method: 'unresolved',
      confidence: 0,
      status: 'unknown_vehicle',
      reason: `Unverified vehicle model ("${label}") — cannot assume 2W, 4W, or HEAVY.`,
    };
  }

  return {
    canonical_name: null,
    manufacturer: null,
    vehicle_type: null,
    parking_category: null,
    canonical_db_category: null,
    resolution_method: 'unresolved',
    confidence: 0,
    status: 'unspecified',
  };
}
