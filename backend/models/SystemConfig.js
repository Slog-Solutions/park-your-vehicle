import mongoose from 'mongoose';

const systemConfigSchema = new mongoose.Schema({
  globalWalkInReservePercent: {
    type: Number,
    default: 10,
    min: 0,
    max: 100
  },
  globalWalkInReserveMinSlots: {
    type: Number,
    default: 1,
    min: 0
  },
  // Set once by scripts/migrateLegacySettlements.js the first time it runs
  // (see that script's header). Guards the Payout Settlement go-live
  // migration so it fires exactly once, not on every boot — after go-live,
  // newly completed+paid bookings must stay 'unsettled' so the real payout
  // flow can claim them; re-running the migration would wrongly mark those
  // as already settled too.
  legacySettlementMigrationDoneAt: {
    type: Date,
    default: null
  }
}, { timestamps: true });

const SystemConfigModel =
  mongoose.models.SystemConfig || mongoose.model('SystemConfig', systemConfigSchema);

// In-memory 60-second cache to eliminate repeated sequential MongoDB Atlas round-trips
let cachedConfig = null;
let cacheExpiresAt = 0;

export async function getSystemConfigCached() {
  const now = Date.now();
  if (cachedConfig && cacheExpiresAt > now) {
    return cachedConfig;
  }
  try {
    cachedConfig = await SystemConfigModel.findOne().lean();
    cacheExpiresAt = now + 60000; // 60-second TTL
  } catch {
    // If DB fails, return existing cached version if present
    if (cachedConfig) return cachedConfig;
  }
  return cachedConfig;
}

export function invalidateSystemConfigCache() {
  cachedConfig = null;
  cacheExpiresAt = 0;
}

export default SystemConfigModel;
