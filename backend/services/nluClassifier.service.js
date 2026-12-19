import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_LEARNED_PATH = path.resolve(__dirname, '../data/nluLearnedExamples.json');
const MAX_LEARNED_EXAMPLES = 1000;

export const SUPPORTED_NLU_INTENTS = [
  'parking_search',
  'nearby_parking_search',
  'future_prediction',
  'vehicle_pricing',
  'venue_amenities',
  'venue_hours',
  'historical_analytics',
  'vehicle_availability',
  'total_availability',
  'parking_comparison',
  'booking_guidance',
  'booking_handoff',
];

const SYNONYM_RULES = [
  [/\b(cheapest|cheap|lowest\s*price|lowest\s*rate|low\s*price|low\s*cost|affordable|budget|economical|inexpensive|sabse\s*sasta|sabse\s*sasti|sasta|sasti|saste|kam\s*daam)\b/g, ' __CHEAP__ '],
  [/\b(ev\s*charging|ev\s*charger|electric\s*charging|charging\s*(?:station|point|facility|port|slot)?|ev)\b/g, ' __EV_CHARGING__ '],
  [/\b(pink\s*parking|women.?only\s*parking|ladies\s*parking|women\s*parking|mahila\s*parking)\b/g, ' __PINK_PARKING__ '],
  [/\b(near\s*me|nearby|around\s*me|closest|nearest|mere\s*paas|paas\s*mein|nazdeek|aas\s*paas)\b/g, ' __NEARBY__ '],
  [/\b(parkings?|parling|slots?|spots?|spaces?|venues?|places?|stands?)\b/g, ' __PARKING__ '],
  [/\b(prices?|pricing|charges?|rates?|tariff|cost|fees?|kitna|kitne\s*paise|kiraya|daam)\b/g, ' __PRICE__ '],
  [/\b(cars?|suvs?|sedans?|hatchbacks?|4w|four\s*wheelers?|4\s*wheelers?)\b/g, ' __CAR__ '],
  [/\b(bikes?|scooters?|scooty|activa|motorcycles?|2w|two\s*wheelers?|2\s*wheelers?)\b/g, ' __BIKE__ '],
  [/\b(tomorrow|kal|parso|day\s*after|next\s*week|monday|tuesday|wednesday|thursday|friday|saturday|sunday|somwar|mangalwar|budhwar|guruwar|shukrawar|shaniwar|ravivar|forecast|predict\w*)\b/g, ' __FUTURE__ '],
  [/\b(book|reserve|booking|reservation)\b/g, ' __BOOK__ '],
  [/\b(compare|comparison|versus|vs|difference|achi|achhi|behtar|tulna|farak)\b/g, ' __COMPARE__ '],
  [/\b(opening\s*hours?|open\s*hours?|closing|timings?|operating\s*hours?|24\s*x?\s*7|open\s*now|khulta|band)\b/g, ' __HOURS__ '],
  [/\b(facilit\w*|amenit\w*|suvidha\w*|cctv|security|covered|valet|wheelchair|restrictions?)\b/g, ' __AMENITIES__ '],
  [/\b(rush|peak|off.?peak|quiet|less\s*crowded|busiest|avg|average|typical|usually|weekday|weekend|stats|overview|summary|bheed)\b/g, ' __ANALYTICS__ '],
  [/\b(availab\w*|vacant|free|empty|left|remaining|khali|jagah)\b/g, ' __AVAILABLE__ '],
];

export const SEED_NLU_EXAMPLES = [
  // parking_search
  { text: 'find parking in dehradun', intent: 'parking_search' },
  { text: 'show parking venues in dehradun', intent: 'parking_search' },
  { text: 'parking in dehradun for ev charging', intent: 'parking_search' },
  { text: 'ev charging parking in dehradun', intent: 'parking_search' },
  { text: 'ev charging in dehradun', intent: 'parking_search' },
  { text: 'where can i charge my electric car in dehradun', intent: 'parking_search' },
  { text: 'parking with ev charging facility', intent: 'parking_search' },
  { text: 'pink parking in dehradun', intent: 'parking_search' },
  { text: 'tell me pink parking in dehradun for my suv', intent: 'parking_search' },
  { text: 'ladies parking in dehradun', intent: 'parking_search' },
  { text: 'cheapest parking in dehradun', intent: 'parking_search' },
  { text: 'i want cheapest parking available in dehradun', intent: 'parking_search' },
  { text: 'tell me all the cheap prices list of dehradun car', intent: 'parking_search' },
  { text: 'cheap price list of parking in dehradun for car', intent: 'parking_search' },
  { text: 'budget friendly parking rates list in dehradun', intent: 'parking_search' },
  { text: 'low cost car parking in dehradun', intent: 'parking_search' },
  { text: 'affordable bike parking in dehradun', intent: 'parking_search' },
  { text: 'show parking with cctv and covered', intent: 'parking_search' },
  { text: 'any covered parking in sewla khurd', intent: 'parking_search' },
  { text: 'where can i park my car in dehradun', intent: 'parking_search' },

  // nearby_parking_search
  { text: 'parking near me', intent: 'nearby_parking_search' },
  { text: 'find nearest parking around me', intent: 'nearby_parking_search' },
  { text: 'tell me ev charging spots near me i am in dehradun isbt', intent: 'nearby_parking_search' },
  { text: 'ev charging near isbt', intent: 'nearby_parking_search' },
  { text: 'cheapest parking near dehradun isbt', intent: 'nearby_parking_search' },
  { text: 'near isbt only', intent: 'nearby_parking_search' },
  { text: 'closest bike parking near tapkeshwar', intent: 'nearby_parking_search' },
  { text: 'pink parking near me', intent: 'nearby_parking_search' },
  { text: 'show nearby car parking', intent: 'nearby_parking_search' },

  // future_prediction
  { text: 'parking in dehradun for 7 december', intent: 'future_prediction' },
  { text: 'will aakash parking be busy tomorrow at 5 pm', intent: 'future_prediction' },
  { text: 'expected occupancy on monday morning at isbt', intent: 'future_prediction' },
  { text: 'predict parking demand for next friday', intent: 'future_prediction' },
  { text: 'how crowded will slog parking be this weekend', intent: 'future_prediction' },
  { text: 'activa parking in dehradun for december 5', intent: 'future_prediction' },

  // vehicle_pricing
  { text: 'what is the hourly rate at aakash parking for car', intent: 'vehicle_pricing' },
  { text: 'how much does bike parking cost at slog parking', intent: 'vehicle_pricing' },
  { text: 'parking fees for two wheeler at walia parking', intent: 'vehicle_pricing' },
  { text: 'tariff for 4 wheeler at aakash parking', intent: 'vehicle_pricing' },
  { text: 'what are the prices at aakash parking', intent: 'vehicle_pricing' },

  // venue_amenities
  { text: 'does aakash parking have ev charging', intent: 'venue_amenities' },
  { text: 'what facilities does slog parking offer', intent: 'venue_amenities' },
  { text: 'is cctv and security available at aakash parking', intent: 'venue_amenities' },
  { text: 'does walia parking have pink parking', intent: 'venue_amenities' },
  { text: 'is covered parking available here', intent: 'venue_amenities' },

  // venue_hours
  { text: 'what are the opening hours of aakash parking', intent: 'venue_hours' },
  { text: 'is slog parking open 24x7', intent: 'venue_hours' },
  { text: 'closing time of walia parking', intent: 'venue_hours' },
  { text: 'when does tapkeshwar parking open', intent: 'venue_hours' },

  // historical_analytics
  { text: 'what are the rush hours at aakash parking', intent: 'historical_analytics' },
  { text: 'busiest day and peak hours for slog parking', intent: 'historical_analytics' },
  { text: 'average occupancy on weekdays at aakash parking', intent: 'historical_analytics' },
  { text: 'quiet hours when it is less crowded', intent: 'historical_analytics' },

  // vehicle_availability
  { text: 'how many car slots are free at aakash parking', intent: 'vehicle_availability' },
  { text: 'is bike parking available right now at slog parking', intent: 'vehicle_availability' },
  { text: 'check free spots for 2 wheeler at walia parking', intent: 'vehicle_availability' },
  { text: 'any vacant car spaces left at aakash', intent: 'vehicle_availability' },

  // total_availability
  { text: 'total parking capacity of aakash parking', intent: 'total_availability' },
  { text: 'how many total slots are there in slog parking', intent: 'total_availability' },

  // parking_comparison
  { text: 'compare aakash parking and slog parking', intent: 'parking_comparison' },
  { text: 'aakash vs walia parking which is better', intent: 'parking_comparison' },
  { text: 'difference between slog and aakash parking', intent: 'parking_comparison' },

  // booking_guidance
  { text: 'how do i book a parking slot', intent: 'booking_guidance' },
  { text: 'what is the booking process in this app', intent: 'booking_guidance' },
  { text: 'how to reserve a spot', intent: 'booking_guidance' },

  // booking_handoff
  { text: 'book a car slot at aakash parking', intent: 'booking_handoff' },
  { text: 'i want to book this parking now', intent: 'booking_handoff' },
  { text: 'reserve a bike spot here', intent: 'booking_handoff' },

  // Hinglish paraphrases across intents
  { text: 'sasti car parking konsi hai dehradun mein', intent: 'parking_search' },
  { text: 'dehradun mein ev charging wali parking dikhao', intent: 'parking_search' },
  { text: 'mere paas bike parking kahan milegi', intent: 'nearby_parking_search' },
  { text: 'kal shaam ko bheed hogi kya', intent: 'future_prediction' },
  { text: 'activa ka kiraya kitna hai', intent: 'vehicle_pricing' },
  { text: 'kya yahan ev charging suvidha hai', intent: 'venue_amenities' },
  { text: 'parking kab khulta hai aur kab band hota hai', intent: 'venue_hours' },
  { text: 'sabse zyada bheed kis din hoti hai', intent: 'historical_analytics' },
  { text: 'car ke liye kitni jagah khali hai', intent: 'vehicle_availability' },
  { text: 'konsi achi hai inme se', intent: 'parking_comparison' },
  { text: 'car ki parking ko book kaise kare', intent: 'booking_guidance' },
];

export function normalizeForClassifier(text) {
  let s = String(text || '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  for (const [pattern, replacement] of SYNONYM_RULES) {
    s = s.replace(pattern, replacement);
  }
  return s.replace(/\s+/g, ' ').trim();
}

export function extractClassifierFeatures(text) {
  const normalized = normalizeForClassifier(text);
  const rawWords = String(text || '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const normWords = normalized.split(/\s+/).filter(Boolean);

  const counts = new Map();
  const add = (tok, weight = 1) => {
    counts.set(tok, (counts.get(tok) || 0) + weight);
  };

  for (const w of normWords) {
    add(`w:${w}`, w.startsWith('__') ? 2.0 : 1.0);
  }
  for (let i = 0; i < normWords.length - 1; i += 1) {
    add(`b:${normWords[i]}_${normWords[i + 1]}`, 1.4);
  }
  for (const w of rawWords) {
    if (w.length < 3) continue;
    const padded = `^${w}$`;
    for (let i = 0; i <= padded.length - 3; i += 1) {
      add(`c:${padded.slice(i, i + 3)}`, 0.35);
    }
  }
  return counts;
}

function buildTfIdfVector(featureCounts, idfMap) {
  const vec = new Map();
  let normSq = 0;
  for (const [tok, tf] of featureCounts.entries()) {
    const idf = idfMap.get(tok);
    if (!idf) continue;
    const val = (1 + Math.log(tf)) * idf;
    vec.set(tok, val);
    normSq += val * val;
  }
  const norm = Math.sqrt(normSq);
  if (norm > 0) {
    for (const [tok, val] of vec.entries()) {
      vec.set(tok, val / norm);
    }
  }
  return vec;
}

function cosineSim(vecA, vecB) {
  let sum = 0;
  const [smaller, larger] = vecA.size <= vecB.size ? [vecA, vecB] : [vecB, vecA];
  for (const [tok, val] of smaller.entries()) {
    const other = larger.get(tok);
    if (other) sum += val * other;
  }
  return sum;
}

class AutoTrainNluClassifier {
  constructor(learnedFilePath = DEFAULT_LEARNED_PATH) {
    this.learnedFilePath = learnedFilePath;
    this.learnedExamples = [];
    this.idf = new Map();
    this.docVectors = [];
    this.centroids = new Map();
    this._persistTimer = null;
    this.loadAndTrain();
  }

  loadLearnedFromDisk() {
    try {
      if (!fs.existsSync(this.learnedFilePath)) return [];
      const raw = fs.readFileSync(this.learnedFilePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (item) =>
          item &&
          typeof item.text === 'string' &&
          SUPPORTED_NLU_INTENTS.includes(item.intent)
      );
    } catch {
      return [];
    }
  }

  loadAndTrain(extraExamples = []) {
    this.learnedExamples = this.loadLearnedFromDisk();
    this.train(extraExamples);
  }

  train(extraExamples = []) {
    const combined = [...SEED_NLU_EXAMPLES, ...this.learnedExamples, ...extraExamples];
    const deduped = [];
    const seen = new Set();
    for (const ex of combined) {
      if (!ex || typeof ex.text !== 'string' || !SUPPORTED_NLU_INTENTS.includes(ex.intent)) continue;
      const key = `${ex.intent}::${ex.text.trim().toLowerCase().replace(/\s+/g, ' ')}`;
      if (seen.has(key)) continue;
      seen.add(key);
      deduped.push({ text: ex.text.trim(), intent: ex.intent });
    }

    const df = new Map();
    const docFeatures = deduped.map((ex) => {
      const feats = extractClassifierFeatures(ex.text);
      for (const tok of feats.keys()) {
        df.set(tok, (df.get(tok) || 0) + 1);
      }
      return { intent: ex.intent, feats };
    });

    const N = docFeatures.length || 1;
    this.idf = new Map();
    for (const [tok, freq] of df.entries()) {
      this.idf.set(tok, Math.log((N + 1) / (freq + 1)) + 1);
    }

    this.docVectors = docFeatures.map((d) => ({
      intent: d.intent,
      vec: buildTfIdfVector(d.feats, this.idf),
    }));

    const centroidAcc = new Map();
    for (const d of this.docVectors) {
      let acc = centroidAcc.get(d.intent);
      if (!acc) {
        acc = new Map();
        centroidAcc.set(d.intent, acc);
      }
      for (const [tok, val] of d.vec.entries()) {
        acc.set(tok, (acc.get(tok) || 0) + val);
      }
    }

    this.centroids = new Map();
    for (const [intent, acc] of centroidAcc.entries()) {
      let normSq = 0;
      for (const val of acc.values()) normSq += val * val;
      const norm = Math.sqrt(normSq) || 1;
      const normalizedVec = new Map();
      for (const [tok, val] of acc.entries()) {
        normalizedVec.set(tok, val / norm);
      }
      this.centroids.set(intent, normalizedVec);
    }
  }

  classify(text) {
    const cleaned = String(text || '').trim();
    if (!cleaned || this.docVectors.length === 0) {
      return { intent: 'unknown', confidence: 0, margin: 0, top_candidates: [] };
    }

    const feats = extractClassifierFeatures(cleaned);
    const queryVec = buildTfIdfVector(feats, this.idf);
    if (queryVec.size === 0) {
      return { intent: 'unknown', confidence: 0, margin: 0, top_candidates: [] };
    }

    // Best k-NN score per intent + centroid similarity
    const knnByIntent = new Map();
    for (const doc of this.docVectors) {
      const sim = cosineSim(queryVec, doc.vec);
      const list = knnByIntent.get(doc.intent) || [];
      list.push(sim);
      knnByIntent.set(doc.intent, list);
    }

    const scored = [];
    for (const intent of SUPPORTED_NLU_INTENTS) {
      const sims = (knnByIntent.get(intent) || []).sort((a, b) => b - a);
      const top1 = sims[0] || 0;
      const top3Avg = sims.length ? sims.slice(0, 3).reduce((a, b) => a + b, 0) / Math.min(3, sims.length) : 0;
      const centroidSim = this.centroids.has(intent) ? cosineSim(queryVec, this.centroids.get(intent)) : 0;
      const score = 0.75 * top1 + 0.15 * top3Avg + 0.1 * centroidSim;
      scored.push({ intent, score: Number(score.toFixed(4)) });
    }

    scored.sort((a, b) => b.score - a.score);
    const best = scored[0] || { intent: 'unknown', score: 0 };
    const second = scored[1] || { intent: 'unknown', score: 0 };
    const margin = Number((best.score - second.score).toFixed(4));

    return {
      intent: best.intent,
      confidence: best.score,
      margin,
      top_candidates: scored.slice(0, 3),
    };
  }

  addTrainingExample(text, intent, { persist = true, source = 'auto_learn' } = {}) {
    const cleanText = String(text || '').trim();
    if (cleanText.length < 3 || !SUPPORTED_NLU_INTENTS.includes(intent)) {
      return { added: false, reason: 'invalid_input' };
    }
    const normKey = `${intent}::${cleanText.toLowerCase().replace(/\s+/g, ' ')}`;
    const existsInSeed = SEED_NLU_EXAMPLES.some(
      (e) => `${e.intent}::${e.text.toLowerCase().replace(/\s+/g, ' ')}` === normKey
    );
    const existsInLearned = this.learnedExamples.some(
      (e) => `${e.intent}::${e.text.toLowerCase().replace(/\s+/g, ' ')}` === normKey
    );
    if (existsInSeed || existsInLearned) {
      return { added: false, reason: 'duplicate' };
    }

    this.learnedExamples.push({
      text: cleanText,
      intent,
      source,
      learned_at: new Date().toISOString(),
    });
    if (this.learnedExamples.length > MAX_LEARNED_EXAMPLES) {
      this.learnedExamples = this.learnedExamples.slice(-MAX_LEARNED_EXAMPLES);
    }

    this.train();

    if (persist) {
      this.schedulePersist();
    }
    return { added: true, total_learned: this.learnedExamples.length };
  }

  schedulePersist() {
    if (
      (process.env.VITEST || process.env.NODE_ENV === 'test') &&
      this.learnedFilePath === DEFAULT_LEARNED_PATH
    ) {
      return;
    }
    if (this._persistTimer) clearTimeout(this._persistTimer);
    this._persistTimer = setTimeout(() => {
      try {
        const dir = path.dirname(this.learnedFilePath);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(this.learnedFilePath, JSON.stringify(this.learnedExamples, null, 2), 'utf8');
      } catch {
        // Non-fatal in read-only or ephemeral test environments
      }
    }, 50);
  }

  getStats() {
    return {
      seed_examples: SEED_NLU_EXAMPLES.length,
      learned_examples: this.learnedExamples.length,
      total_vectors: this.docVectors.length,
      vocabulary_size: this.idf.size,
      intents: SUPPORTED_NLU_INTENTS.length,
    };
  }
}

export const defaultNluClassifier = new AutoTrainNluClassifier();

export function classifyIntent(text) {
  return defaultNluClassifier.classify(text);
}

export function learnNluExample(text, intent, options = {}) {
  return defaultNluClassifier.addTrainingExample(text, intent, options);
}

export function autoTrainFromInteraction(text, resolvedIntent, ruleConfidence = 0) {
  if (!SUPPORTED_NLU_INTENTS.includes(resolvedIntent)) return { added: false, reason: 'unsupported_intent' };
  if (ruleConfidence < 0.85) return { added: false, reason: 'low_rule_confidence' };
  const pred = defaultNluClassifier.classify(text);
  // Auto-learn new paraphrases when the classifier wasn't already highly confident on the right intent
  if (pred.intent !== resolvedIntent || pred.confidence < 0.82) {
    return defaultNluClassifier.addTrainingExample(text, resolvedIntent, {
      persist: true,
      source: 'interaction_auto_train',
    });
  }
  return { added: false, reason: 'already_confident' };
}

export function getNluClassifierStats() {
  return defaultNluClassifier.getStats();
}

export function createIsolatedNluClassifier(learnedFilePath) {
  return new AutoTrainNluClassifier(learnedFilePath);
}
