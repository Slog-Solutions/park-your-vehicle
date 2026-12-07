/**
 * queryUnderstanding.service.js
 * =============================
 * Independent text normalization, entity extraction, date/time parsing
 * (IST +05:30), and intent classification returning a unified NLU contract.
 *
 * Strictly deterministic (no LLM dependencies).
 */

import { resolveVehicleEntity } from './vehicleEntityResolver.service.js';
import { classifyIntent, autoTrainFromInteraction } from './nluClassifier.service.js';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const JS_TO_PY_DOW = [6, 0, 1, 2, 3, 4, 5];

const MONTH_MAP = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

const NUMBER_WORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, ek: 1, do: 2, teen: 3, char: 4, paanch: 5,
};

function parseCountToken(tok) {
  if (!tok) return null;
  const lower = tok.toLowerCase();
  if (/^\d+$/.test(lower)) return Number(lower);
  return NUMBER_WORDS[lower] ?? null;
}

function toIstDateParts(date = new Date()) {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: ist.getUTCFullYear(),
    month: ist.getUTCMonth(),
    day: ist.getUTCDate(),
    hour: ist.getUTCHours(),
    minute: ist.getUTCMinutes(),
    pyDow: JS_TO_PY_DOW[ist.getUTCDay()],
    istDate: ist,
  };
}

function formatDateIso(istDate) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${istDate.getUTCFullYear()}-${pad(istDate.getUTCMonth() + 1)}-${pad(istDate.getUTCDate())}`;
}

const FUZZY_DATE_TARGETS = [
  'january', 'february', 'march', 'april', 'june', 'july', 'august',
  'september', 'october', 'november', 'december',
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
];

function editDistance(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function fuzzyCorrectMonthAndWeekdayTokens(text) {
  return String(text || '').replace(/\b[a-z]{4,12}\b/gi, (word) => {
    const lower = word.toLowerCase();
    if (FUZZY_DATE_TARGETS.includes(lower) || MONTH_MAP[lower] !== undefined) return word;
    let bestTarget = null;
    let bestDist = Infinity;
    for (const target of FUZZY_DATE_TARGETS) {
      const prefixLen = target.length >= 6 ? 3 : 2;
      if (lower.slice(0, prefixLen) !== target.slice(0, prefixLen)) continue;
      const maxDist = target.length >= 7 ? 3 : target.length >= 5 ? 2 : 1;
      const dist = editDistance(lower, target);
      if (dist <= maxDist && dist < bestDist) {
        bestDist = dist;
        bestTarget = target;
      }
    }
    return bestTarget || word;
  });
}

/**
 * Safe text normalization preserving model names, numbers, and original intent signals.
 */
const HINGLISH_CUE_REGEX = /\b(kya|hai|hain|kaise|konsi|kaunsi|kaunsa|kahan|kaha|kidhar|batao|dikhao|chahiye|mujhe|aap|mere|meri|karo|kare|karna|karu|inme|sasti|saste|sasta|achi|achhi|behtar|suvidha|suvidhayein|kiraya|daam|khulta|bheed|jagah|khali|kal|parso|aaj|subah|shaam|raat|mein|ko|ke\s+paas|mere\s+paas|paas\s+mein|nazdeek|aas\s*paas|somwar|somvaar|mangalwar|mangalvaar|budhwar|budhvaar|guruwar|guruvaar|shukrawar|shukravaar|shaniwar|shanivaar|ravivar|ravivaar|itwar|hogi|hoga|kitna|kitne|kitni|kab|wali|yahan|hoon)\b/i;

export function detectHinglishLanguage(message, sessionContext = null) {
  const raw = String(message || '').trim();
  if (!raw) return sessionContext?.lang || 'en';
  if (HINGLISH_CUE_REGEX.test(raw)) return 'hi';
  // If user writes a clear English multi-word query without Hinglish cues, switch back to English
  const words = raw.split(/\s+/).filter(Boolean);
  if (
    words.length >= 4 &&
    /\b(what|which|how|where|when|find|show|compare|book|is|are|does|do|available|cheapest|near\s+me|facilities|amenities|opening|hours|price|prices)\b/i.test(raw)
  ) {
    return 'en';
  }
  return sessionContext?.lang || 'en';
}

export function normalizeUserQuery(message) {
  const preCleaned = String(message || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\bcarks?\b/gi, 'cars')
    .replace(/\b(?:biks|bykes?)\b/gi, 'bikes')
    .replace(/\bslts?\b/gi, 'slots')
    .replace(/\bvehc?les?\b/gi, 'vehicles')
    .replace(/\b(?:parling|parkng|pakring|prking)\b/gi, 'parking')
    .replace(/\b(?:chargng|chargin|chrging)\b/gi, 'charging')
    .replace(/\bavailb(?:le|ility)\b/gi, 'available')
    .replace(/\boccup(?:id|ied)\b/gi, 'occupied')
    .replace(/\bwekends?\b/gi, 'weekend')
    .replace(/\bwekdays?\b/gi, 'weekday')
    .replace(/\bwhts?\b/gi, 'whats')
    .replace(/\b(?:prive|pric|prise)\b/gi, 'price')
    // Hinglish -> canonical English intent/entity phrases
    .replace(/\b(?:ko\s+)?book\s+kaise\s+kar(?:e|u|ein|o|na|sakte)?\b/gi, 'how to book')
    .replace(/\bkaise\s+book\s+kar(?:e|u|ein|o|na)\b/gi, 'how to book')
    .replace(/\bbooking\s+kaise\s+(?:hoti|kare|karu|karein)\b/gi, 'how to book')
    .replace(/\b(?:dono\s+mein\s+se\s+)?(?:achi|achhi|behtar|best|better)\s+(?:konsi|kaunsi|kaunsa)\b/gi, 'which is better')
    .replace(/\b(?:konsi|kaunsi|kaunsa)\s+(?:achi|achhi|behtar|best|better)\b/gi, 'which is better')
    .replace(/\binme\s+se\b/gi, 'among these')
    .replace(/\b(?:tulna|farak)\b/gi, 'compare')
    .replace(/\b(?:sabse\s+)?(?:sasti|saste|sasta|kam\s+daam|kam\s+rate)\b/gi, 'cheapest')
    .replace(/\b(?:kiraya|daam)\b/gi, 'price')
    .replace(/\bkitna\s+charge\b/gi, 'price')
    .replace(/\bkya\s+charge\b/gi, 'price')
    .replace(/\bkhali\s+space\b/gi, 'free space')
    .replace(/\b(?:konsi|kaunsi|kaunsa|kaun\s+sa)\b/gi, 'which')
    .replace(/\b(?:kaha|kahan|kidhar)\b/gi, 'where')
    .replace(/\b(?:kaise|kis\s+tarah)\b/gi, 'how')
    .replace(/\b(?:suvidha|suvidhayein)\b/gi, 'facilities')
    .replace(/\b(?:kab\s+khulta|khulne\s+ka\s+time)\b/gi, 'opening hours')
    .replace(/\bkab\s+band\b/gi, 'closing time')
    .replace(/\b24\s*ghante\b/gi, '24x7')
    .replace(/\b(?:batao|dikhao)\b/gi, 'show')
    .replace(/\bchhat\s+wali\b/gi, 'covered')
    .replace(/\b(?:mahila|ladies)\b/gi, 'women only')
    .replace(/\b(?:aas\s*paas|bagal\s+mein)\b/gi, 'near me')
    .replace(/\bmain\s+([a-z0-9\s]{2,30}?)\s+(?:mein|me)\s+hoon\b/gi, 'i am in $1')
    .replace(/\bbheed\b/gi, 'rush')
    .replace(/\bkul\b/gi, 'total')
    .replace(/\bsomv?w?aar\b/gi, 'monday')
    .replace(/\bsomwar\b/gi, 'monday')
    .replace(/\bmangalw?v?aar\b/gi, 'tuesday')
    .replace(/\bmangalwar\b/gi, 'tuesday')
    .replace(/\bbudhw?v?aar\b/gi, 'wednesday')
    .replace(/\bbudhwar\b/gi, 'wednesday')
    .replace(/\b(?:guruw?v?aar|guruwar|veerwar)\b/gi, 'thursday')
    .replace(/\bshukraw?v?aar\b/gi, 'friday')
    .replace(/\bshukrawar\b/gi, 'friday')
    .replace(/\bshaniw?v?aar\b/gi, 'saturday')
    .replace(/\bshaniwar\b/gi, 'saturday')
    .replace(/\b(?:raviv?w?aar|ravivar|itwar)\b/gi, 'sunday');
  return fuzzyCorrectMonthAndWeekdayTokens(preCleaned);
}

/**
 * Extract date/time context in IST (+05:30) and classify time_mode:
 * 'current' | 'future' | 'historical'.
 */
export function extractDateTimeContext(message, now = new Date()) {
  const lower = String(message || '').toLowerCase();
  const istNow = toIstDateParts(now);

  let timeMode = 'current';
  let targetDate = new Date(istNow.istDate.getTime());
  let dayLabel = null;
  let hasExplicitDate = false;

  const relDaysMatch = lower.match(
    /\b(?:after|in)\s+(one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|char|paanch|\d+)\s+days?\b/
  );
  if (/\b(day after tomorrow|parso)\b/.test(lower)) {
    timeMode = 'future';
    hasExplicitDate = true;
    targetDate.setUTCDate(targetDate.getUTCDate() + 2);
    const pyDow = JS_TO_PY_DOW[targetDate.getUTCDay()];
    dayLabel = `Day after tomorrow (${DAY_NAMES[pyDow]})`;
  } else if (relDaysMatch) {
    const n = parseCountToken(relDaysMatch[1]);
    if (n && n > 0) {
      timeMode = 'future';
      hasExplicitDate = true;
      targetDate.setUTCDate(targetDate.getUTCDate() + n);
      const pyDow = JS_TO_PY_DOW[targetDate.getUTCDay()];
      dayLabel = `In ${n} day${n === 1 ? '' : 's'} (${DAY_NAMES[pyDow]})`;
    }
  } else if (/\b(tomorrow|kal)\b/.test(lower)) {
    timeMode = 'future';
    hasExplicitDate = true;
    targetDate.setUTCDate(targetDate.getUTCDate() + 1);
    const pyDow = JS_TO_PY_DOW[targetDate.getUTCDay()];
    dayLabel = `Tomorrow (${DAY_NAMES[pyDow]})`;
  } else if (/\bnext week\b/.test(lower)) {
    timeMode = 'future';
    hasExplicitDate = true;
    targetDate.setUTCDate(targetDate.getUTCDate() + 7);
    const pyDow = JS_TO_PY_DOW[targetDate.getUTCDay()];
    dayLabel = `Next week (${DAY_NAMES[pyDow]})`;
  } else if (/\b(yesterday|last week|last month)\b/.test(lower)) {
    timeMode = 'historical';
    hasExplicitDate = true;
    dayLabel = 'Historical';
  }

  if (!hasExplicitDate) {
    const isoMatch = lower.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
    const dmyMatch = lower.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](20\d{2}))?\b/);
    const dMonMatch = lower.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\b/);
    const monDMatch = lower.match(/\b(jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\s+(\d{1,2})(?:st|nd|rd|th)?\b/);

    let parsedUtc = null;
    if (isoMatch) {
      parsedUtc = new Date(Date.UTC(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3])));
    } else if (dmyMatch) {
      const y = dmyMatch[3] ? Number(dmyMatch[3]) : istNow.year;
      parsedUtc = new Date(Date.UTC(y, Number(dmyMatch[2]) - 1, Number(dmyMatch[1])));
    } else if (dMonMatch) {
      parsedUtc = new Date(Date.UTC(istNow.year, MONTH_MAP[dMonMatch[2]], Number(dMonMatch[1])));
    } else if (monDMatch) {
      parsedUtc = new Date(Date.UTC(istNow.year, MONTH_MAP[monDMatch[1]], Number(monDMatch[2])));
    }

    if (parsedUtc && !Number.isNaN(parsedUtc.getTime())) {
      const todayUtc = new Date(Date.UTC(istNow.year, istNow.month, istNow.day));
      const diffDays = Math.round((parsedUtc.getTime() - todayUtc.getTime()) / (24 * 60 * 60 * 1000));
      hasExplicitDate = true;
      targetDate = parsedUtc;
      const pyDow = JS_TO_PY_DOW[parsedUtc.getUTCDay()];
      dayLabel = `${formatDateIso(parsedUtc)} (${DAY_NAMES[pyDow]})`;
      if (diffDays > 0) timeMode = 'future';
      else if (diffDays < 0) timeMode = 'historical';
    }
  }

  if (!hasExplicitDate) {
    const weekdayMap = {
      monday: 0, mon: 0,
      tuesday: 1, tue: 1, tues: 1,
      wednesday: 2, wed: 2,
      thursday: 3, thu: 3, thurs: 3,
      friday: 4, fri: 4,
      saturday: 5, sat: 5,
      sunday: 6, sun: 6,
    };
    for (const [word, dow] of Object.entries(weekdayMap)) {
      if (new RegExp(`\\b${word}\\b`, 'i').test(lower)) {
        hasExplicitDate = true;
        const delta = (dow - istNow.pyDow + 7) % 7 || 7;
        targetDate.setUTCDate(targetDate.getUTCDate() + delta);
        dayLabel = DAY_NAMES[dow];
        timeMode = 'future';
        break;
      }
    }
  }

  if (!hasExplicitDate && /\b(today|aaj)\b/.test(lower)) {
    hasExplicitDate = true;
    dayLabel = `Today (${DAY_NAMES[istNow.pyDow]})`;
  }

  let targetHour = null;
  let targetEndHour = null;
  let hasExplicitTime = false;

  const parseAmPm = (hStr, ampm) => {
    let hr = Number(hStr);
    if (ampm === 'pm' && hr !== 12) hr += 12;
    else if (ampm === 'am' && hr === 12) hr = 0;
    return hr;
  };

  const rangeAmPm = lower.match(/\b(1[0-2]|0?[1-9])(?::[0-5]\d)?\s*(am|pm)\s*(?:to|-|till|until)\s*(1[0-2]|0?[1-9])(?::[0-5]\d)?\s*(am|pm)\b/);
  const singleAmPm = lower.match(/\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/);
  const single24 = lower.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);

  if (rangeAmPm) {
    targetHour = parseAmPm(rangeAmPm[1], rangeAmPm[2]);
    targetEndHour = parseAmPm(rangeAmPm[3], rangeAmPm[4]);
    hasExplicitTime = true;
  } else if (singleAmPm) {
    targetHour = parseAmPm(singleAmPm[1], singleAmPm[3]);
    hasExplicitTime = true;
  } else if (single24) {
    targetHour = Number(single24[1]);
    hasExplicitTime = true;
  } else if (/\b(morning|subah)\b/.test(lower)) {
    targetHour = 9;
    hasExplicitTime = true;
  } else if (/\b(afternoon|dopahar)\b/.test(lower)) {
    targetHour = 14;
    hasExplicitTime = true;
  } else if (/\b(evening|shaam)\b/.test(lower)) {
    targetHour = 18;
    hasExplicitTime = true;
  } else if (/\b(night|raat)\b/.test(lower)) {
    targetHour = 21;
    hasExplicitTime = true;
  }

  if (
    timeMode === 'current' &&
    (/\b(will\b.*\b(?:be|have|look)|hogi|hoga|going to be|expected|forecast|predict\w*)\b/.test(lower) ||
      (hasExplicitTime && targetHour !== null && !/\b(right now|now|currently|abhi)\b/.test(lower) && targetHour > istNow.hour))
  ) {
    timeMode = 'future';
  }

  const finalPyDow = JS_TO_PY_DOW[targetDate.getUTCDay()];
  return {
    time_mode: timeMode,
    target_date_iso: formatDateIso(targetDate),
    target_dow: finalPyDow,
    target_hour: targetHour,
    target_end_hour: targetEndHour,
    day_label: dayLabel || DAY_NAMES[finalPyDow],
    has_explicit_date: hasExplicitDate,
    has_explicit_time: hasExplicitTime,
  };
}

export function isNearbyQuery(message) {
  const lower = String(message || '').toLowerCase();
  return /\b(near\s*me|nearby|around\s*me|closest|nearest|mere\s*paas|paas\s*mein|nazdeek|near\s+[a-z]{3,})\b/.test(lower);
}

export function extractCityFilter(message) {
  const knownCities = ['dehradun', 'delhi', 'noida', 'haridwar', 'rishikesh', 'mussoorie', 'haldwani', 'roorkee'];
  const lower = String(message || '').toLowerCase();
  for (const c of knownCities) {
    if (new RegExp(`\\b${c}\\b`, 'i').test(lower)) {
      return c.charAt(0).toUpperCase() + c.slice(1);
    }
  }
  return null;
}

export function extractLocationQuery(message) {
  const raw = String(message || '').trim();
  const patterns = [
    /\b(?:i\s*am|i'm|im|located|currently)\s+(?:in|at|near)\s+([a-z0-9\s]{2,40}?)(?:[?.!,]|$)/i,
    /\bnear\s+(?!me\b|here\b)([a-z0-9\s]{2,40}?)(?:[?.!,]|$)/i,
    /\baround\s+(?!me\b|here\b)([a-z0-9\s]{2,40}?)(?:[?.!,]|$)/i,
  ];

  let loc = null;
  for (const pat of patterns) {
    const m = raw.match(pat);
    if (!m) continue;
    let candidate = m[1]
      .replace(/\b(?:only|please|pls|right\s+now|now|today|for\s+(?:car|cars|bike|bikes|scooter|scooty|2w|4w|ev|pink)|with\s+.*)\b.*$/i, '')
      .trim();
    if (!candidate || /^(me|here|there|my\s+location|current\s+location)$/i.test(candidate)) continue;
    loc = candidate;
    break;
  }
  if (!loc) return null;

  // If user wrote "<city> <landmark>" (e.g. "dehradun isbt"), strip leading city so area regex matches the landmark
  const knownCities = ['dehradun', 'delhi', 'noida', 'haridwar', 'rishikesh', 'mussoorie', 'haldwani', 'roorkee'];
  for (const c of knownCities) {
    const cityPrefix = new RegExp(`^${c}\\s+(.+)$`, 'i');
    const pm = loc.match(cityPrefix);
    if (pm && pm[1].trim().length >= 2) {
      loc = pm[1].trim();
      break;
    }
  }
  return loc;
}

export function extractSortPreference(message) {
  const lower = String(message || '').toLowerCase();
  if (/\b(cheap|cheapest|lowest\s*price|lowest\s*rate|low\s*price|low\s*cost|affordable|budget|economical|inexpensive|sabse\s*sasta|sasta)\b/.test(lower)) {
    return 'price_asc';
  }
  return null;
}

export function isVehiclePricingQuery(message) {
  const lower = normalizeUserQuery(message).toLowerCase();
  if (/\b(compare|vs)\b/.test(lower)) return false;
  return /\b(prices?|pricing|charges?|rates?|tariff|cost|fees?|how much|kitna|kitne paise|kya charge)\b/.test(lower);
}

export function extractAmenityFilters(message) {
  const lower = normalizeUserQuery(message).toLowerCase();
  const matched = [];
  const rules = [
    ['charging', /\b(ev\s*charging|ev\s*charger|electric\s*charging|charging\s*(?:station|point|facility|port|slot)?|ev)\b/],
    ['covered', /\b(covered|shaded|roof(?:ed)?|indoor)\b/],
    ['cctv', /\b(cctv|camera|surveillance)\b/],
    ['security', /\b(security|guard|guarded|watchman)\b/],
    ['wheelchair', /\b(wheelchair|accessible|accessibility)\b/],
    ['valet_parking', /\b(valet|valet\s*parking)\b/],
    ['concrete_surface', /\b(concrete|paved)\b/],
    ['open_land', /\b(open\s*land|open\s*ground)\b/],
  ];
  for (const [key, pattern] of rules) {
    if (pattern.test(lower) && !matched.includes(key)) {
      matched.push(key);
    }
  }
  return matched;
}

export function extractPinkParkingFilter(message) {
  const lower = normalizeUserQuery(message).toLowerCase();
  return /\b(pink\s*parking|women.?only\s*parking|ladies\s*parking)\b/.test(lower);
}

export function isAmenityDiscoveryQuery(message, amenities = [], pinkParking = false) {
  if ((!amenities || amenities.length === 0) && !pinkParking) return false;
  const lower = normalizeUserQuery(message).toLowerCase();

  // Venue-specific facility questions stay on venue_amenities
  if (
    /^(?:does|do|is|are|has|have)\s+[a-z0-9\s]+\s+(?:have|has|offer|provide|support|is)\b/.test(lower) ||
    /^(?:is|are)\s+(?:aakash|akash|slog|walia|tapkeshwar|tepkeshwar)\b/.test(lower) ||
    (/\b(?:is|are)\b.*\bavailable\b/.test(lower) && !extractCityFilter(lower)) ||
    /\b(?:what|which)\s+(?:facilities|amenities)\b/.test(lower) ||
    /\b(?:at|in)\s+(?:aakash|akash|slog|walia|tapkeshwar|tepkeshwar)\b/.test(lower)
  ) {
    return false;
  }

  return (
    /\b(find|search|show|list|recommend|suggest|tell me|cheapest|cheap|affordable|budget|any|which)\b.*\b(parkings?|slots?|spots?|spaces?|venues?|places?)\b/.test(lower) ||
    /\b(parkings?|slots?|spots?|spaces?|venues?|places?)\b.*\b(?:with|for|having|offering)\b/.test(lower) ||
    /\b(?:ev\s*charging|charging|cctv|covered|security|wheelchair|valet|pink|women.?only|ladies)\s+parking\b/.test(lower) ||
    (Boolean(extractCityFilter(lower)) && !/^(?:is|are)\b.*\bavailable\b/.test(lower))
  );
}

export function isSafetyQuery(message) {
  const lower = normalizeUserQuery(message).toLowerCase();
  return /\b(safe|safety|secure|security|suraksha|surakshit|safe\s+hai)\b/.test(lower);
}

export function isAmenitiesQuery(message) {
  const lower = normalizeUserQuery(message).toLowerCase();
  return (
    /\b(facilit\w*|amenit\w*|cctv|cameras?|security|charging|ev|covered|valet|wheelchair|restrictions?|pink parking)\b/.test(lower) ||
    isSafetyQuery(lower)
  );
}

export function isOperatingHoursQuery(message) {
  const lower = String(message || '').toLowerCase();
  return /\b(opening hours?|open hours?|closing|timings?|operating hours?|24\s*x?\s*7|open\s*now)\b/.test(lower);
}

export function isTotalAvailabilityQuery(message) {
  const lower = String(message || '').toLowerCase();
  return /\b(total|overall|all)\b.*\b(spaces?|slots?|spots?|capacity)\b/.test(lower);
}

export function isHistoricalAnalyticsQuery(message) {
  const lower = String(message || '').toLowerCase();
  return /\b(rush|peak|off.?peak|quiet|less crowded|busiest|avg|average|typical|usually|weekday|weekend|check.?in|duration|how long|cancel|payment|upi|cash|ml model|retrain|stats|overview|summary)\b/.test(lower);
}

/**
 * Unified NLU layer: separates independent entity extraction from intent classification.
 */
export function understandParkingQuery(message, sessionContext = null) {
  const original = String(message || '').trim();
  const normalized = normalizeUserQuery(original);
  const lower = normalized.toLowerCase();

  // Independent entity extraction
  const vehicleEntity = resolveVehicleEntity(original);
  const dt = extractDateTimeContext(normalized);
  let city = extractCityFilter(normalized);
  let sortBy = extractSortPreference(normalized);
  const locationQuery = extractLocationQuery(original);
  let amenities = extractAmenityFilters(normalized);
  let pinkParking = extractPinkParkingFilter(normalized);
  const hasVenueInContext = Boolean(sessionContext?.parking_id);

  // Carry over active search filters on short refinement follow-ups (e.g. "near isbt only", "with ev charging")
  const activeSearch = sessionContext?.active_search;
  const isVenueSpecificQuestion =
    /^(?:does|do|is|are|has|have|what|which|when|how)\b/.test(lower) ||
    /\b(?:aakash|akash|slog|walia|tapkeshwar|tepkeshwar)\b/.test(lower);
  const isShortRefinement =
    Boolean(activeSearch) &&
    !isVenueSpecificQuestion &&
    (Boolean(locationQuery) ||
      amenities.length > 0 ||
      pinkParking ||
      Boolean(sortBy) ||
      Boolean(city) ||
      /\b(?:only|from these|among these|sirf)\b/i.test(lower));
  if (isShortRefinement && activeSearch) {
    if (!sortBy && activeSearch.sort_by) sortBy = activeSearch.sort_by;
    if (amenities.length === 0 && Array.isArray(activeSearch.amenities) && activeSearch.amenities.length > 0) {
      amenities = [...activeSearch.amenities];
    }
    if (!pinkParking && activeSearch.pink_parking) pinkParking = true;
    if (!city && activeSearch.city) city = activeSearch.city;
  }

  // Independent intent detection
  let intent = 'unknown';
  let intentConfidence = 0.0;

  if (
    /\b(compare|comparison|vs|versus)\b/.test(lower) ||
    /\bwhich\s+(?:one\s+)?is\s+better\b/.test(lower) ||
    /\b(?:difference|better)\s+between\b/.test(lower)
  ) {
    intent = 'parking_comparison';
    intentConfidence = 0.95;
  } else if (/\b(how do i book|how to book|booking process)\b/.test(lower)) {
    intent = 'booking_guidance';
    intentConfidence = 0.95;
  } else if (
    /\b(book|reserve)\b.*\b(slot|slots|spot|spots|space|spaces|one|car|bike|scooter|2w|4w|here|at|this)\b/.test(lower) ||
    /\b(i want to book|let me book|proceed to book|book now)\b/.test(lower)
  ) {
    intent = 'booking_handoff';
    intentConfidence = 0.95;
  } else if (isNearbyQuery(lower)) {
    intent = 'nearby_parking_search';
    intentConfidence = 0.95;
  } else if (
    isAmenityDiscoveryQuery(normalized, amenities, pinkParking) ||
    /\b(find|search|show|list|any|which|cheapest|cheap|affordable|budget)\b.*\b(venues?|parkings?|places?|locations?|slots?|spots?|spaces?)\b/.test(lower) ||
    ((sortBy === 'price_asc' || /\b(?:prices?|rates?|tariff|charges?)\s+list\b/.test(lower)) &&
      (city || locationQuery || !hasVenueInContext || /\ball\b/.test(lower)) &&
      dt.time_mode !== 'future') ||
    (city &&
      /\b(parkings?|spaces?|slots?|spots?|venues?)\b/.test(lower) &&
      !isVehiclePricingQuery(normalized) &&
      !isAmenitiesQuery(lower) &&
      !isOperatingHoursQuery(lower) &&
      !isHistoricalAnalyticsQuery(lower) &&
      dt.time_mode !== 'future') ||
    /\bwhere can i park\b/.test(lower) ||
    /\bvenues? with\b/.test(lower)
  ) {
    intent = 'parking_search';
    intentConfidence = 0.95;
  } else if (dt.time_mode === 'future') {
    intent = 'future_prediction';
    intentConfidence = 0.95;
  } else if (isVehiclePricingQuery(normalized)) {
    intent = 'vehicle_pricing';
    intentConfidence = 0.95;
  } else if (isAmenitiesQuery(lower)) {
    intent = 'venue_amenities';
    intentConfidence = 0.95;
  } else if (isOperatingHoursQuery(lower)) {
    intent = 'venue_hours';
    intentConfidence = 0.95;
  } else if (isHistoricalAnalyticsQuery(lower)) {
    intent = 'historical_analytics';
    intentConfidence = 0.9;
  } else if (
    /\b(availab\w*|vacant|free|empty|open|left|remaining|slots? full|is it full|occupied|can i park|jagah|khali|how many|capacity|total|spaces?|space)\b/.test(lower) ||
    /\b(?:do you have|tell me|check)\b.*\b(space|spaces|slot|slots|spot|spots|parking)\b/.test(lower)
  ) {
    if (vehicleEntity.canonical_db_category || ['ambiguous', 'ambiguous_manufacturer', 'unknown_vehicle'].includes(vehicleEntity.status)) {
      intent = 'vehicle_availability';
    } else if (isTotalAvailabilityQuery(lower)) {
      intent = 'total_availability';
    } else {
      intent = 'vehicle_availability';
    }
    intentConfidence = 0.9;
  } else if (
    hasVenueInContext &&
    (vehicleEntity.canonical_db_category || ['ambiguous', 'ambiguous_manufacturer', 'unknown_vehicle'].includes(vehicleEntity.status)) &&
    (/^(?:what|how)\s+about\b/.test(lower) || lower.split(/\s+/).length <= 5)
  ) {
    intent = sessionContext?.time_mode === 'future' ? 'future_prediction' : 'vehicle_availability';
    intentConfidence = 0.85;
  } else {
    // Hybrid zero-LLM TF-IDF classifier fallback for unseen paraphrases
    const ml = classifyIntent(normalized);
    if (ml.confidence >= 0.72 || (ml.confidence >= 0.58 && ml.margin >= 0.05)) {
      intent = ml.intent;
      intentConfidence = ml.confidence;
    }
  }

  if (intent !== 'unknown' && intentConfidence >= 0.85) {
    autoTrainFromInteraction(normalized, intent, intentConfidence);
  }

  const clarificationRequired =
    ['ambiguous', 'ambiguous_manufacturer', 'unknown_vehicle'].includes(vehicleEntity.status) &&
    ['vehicle_availability', 'vehicle_pricing', 'parking_search', 'nearby_parking_search'].includes(intent);

  return {
    intent,
    intent_confidence: intentConfidence,
    entities: {
      vehicle: vehicleEntity,
      venue: { name: null, id: null, status: 'unresolved' },
      city,
      sort_by: sortBy,
      location_query: locationQuery,
      amenities,
      pink_parking: pinkParking,
      safety_check: isSafetyQuery(lower),
    },
    constraints: {
      time_mode: dt.time_mode,
      date: dt.target_date_iso,
      target_dow: dt.target_dow,
      target_hour: dt.target_hour,
      target_end_hour: dt.target_end_hour,
      day_label: dt.day_label,
      location: locationQuery,
    },
    clarification_required: clarificationRequired,
    // Backward-compatible shortcuts for existing consumers
    vehicle_type: vehicleEntity.canonical_db_category,
    date_time: dt,
    is_nearby: isNearbyQuery(lower),
    is_followup: Boolean(hasVenueInContext && (/^(?:what|how|and)\b/i.test(lower) || lower.split(/\s+/).length <= 5)),
    lang: detectHinglishLanguage(original, sessionContext),
  };
}
