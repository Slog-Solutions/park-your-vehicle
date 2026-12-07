/**
 * vehicleCategories.js
 * ====================
 * Canonical vehicle category mapping and alias resolver shared across
 * the chatbot, availability, and discovery services.
 *
 * Canonical DB values match `VEHICLE_TYPES` in availabilityService.js:
 *   - 'twoWheeler'
 *   - 'fourWheeler'
 *   - 'heavyWheeler'
 */

export const CANONICAL_VEHICLE_TYPES = ['twoWheeler', 'fourWheeler', 'heavyWheeler'];

export const VEHICLE_CATEGORY_META = {
  twoWheeler: {
    canonical: 'twoWheeler',
    code: '2W',
    label: 'Two-Wheeler',
    pluralLabel: 'Two-Wheelers',
    aliases: [
      'two wheeler',
      'two-wheeler',
      'two wheelers',
      'two-wheelers',
      '2 wheeler',
      '2-wheeler',
      '2 wheelers',
      '2-wheelers',
      '2w',
      '2 w',
      '2-w',
      'bike',
      'bikes',
      'bik',
      'biks',
      'byke',
      'bykes',
      'scooter',
      'scooters',
      'scooty',
      'scooties',
      'scootie',
      'motorcycle',
      'motorcycles',
      'motorbike',
      'motorbikes',
      'moped',
      'mopeds',
      'electric scooter',
      'ev bike',
    ],
  },
  fourWheeler: {
    canonical: 'fourWheeler',
    code: '4W',
    label: 'Four-Wheeler',
    pluralLabel: 'Four-Wheelers',
    aliases: [
      'four wheeler',
      'four-wheeler',
      'four wheelers',
      'four-wheelers',
      '4 wheeler',
      '4-wheeler',
      '4 wheelers',
      '4-wheelers',
      '4w',
      '4 w',
      '4-w',
      'car',
      'cars',
      'cark',
      'carks',
      'sedan',
      'suv',
      'hatchback',
      'jeep',
      'cab',
      'taxi',
    ],
  },
  heavyWheeler: {
    canonical: 'heavyWheeler',
    code: 'HEAVY',
    label: 'Heavy Vehicle',
    pluralLabel: 'Heavy Vehicles',
    aliases: [
      'heavy wheeler',
      'heavy-wheeler',
      'heavy wheelers',
      'heavy vehicle',
      'heavy vehicles',
      'heavy-vehicle',
      'heavy',
      'truck',
      'trucks',
      'bus',
      'buses',
      'lorry',
      'lorries',
      'tempo',
      'trailer',
      'trailers',
    ],
  },
};

function normalizeText(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/\bcarks?\b/g, 'cars')
    .replace(/\b(?:biks|bykes?)\b/g, 'bikes')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Extract all distinct canonical vehicle categories mentioned in text.
 * Ambiguous generic terms like "vehicle" or "vehicles" do not match any category.
 *
 * @param {string} text
 * @returns {string[]} Array of canonical category names in order of appearance/priority
 */
export function extractVehicleCategories(text) {
  const normalized = normalizeText(text);
  if (!normalized) return [];

  const matched = [];
  for (const canonical of CANONICAL_VEHICLE_TYPES) {
    const meta = VEHICLE_CATEGORY_META[canonical];
    const hit = meta.aliases.some((alias) => {
      const pattern = new RegExp(`(?:^|\\s)${escapeRegex(alias)}(?:$|\\s)`, 'i');
      return pattern.test(normalized);
    });
    if (hit) {
      matched.push(canonical);
    }
  }
  return matched;
}

/**
 * Resolve a single canonical vehicle category from a query or explicit value.
 * Returns null if unspecified, generic ("vehicle"), or multiple distinct categories are mentioned.
 *
 * @param {string|null|undefined} input
 * @returns {'twoWheeler'|'fourWheeler'|'heavyWheeler'|null}
 */
export function resolveVehicleCategory(input) {
  if (!input) return null;
  const trimmed = String(input).trim();
  if (CANONICAL_VEHICLE_TYPES.includes(trimmed)) {
    return trimmed;
  }
  const matches = extractVehicleCategories(trimmed);
  return matches.length === 1 ? matches[0] : null;
}

/**
 * Get display metadata for a canonical vehicle category.
 */
export function getVehicleCategoryMeta(canonical) {
  return VEHICLE_CATEGORY_META[canonical] || null;
}
