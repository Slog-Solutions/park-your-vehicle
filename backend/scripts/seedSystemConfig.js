// backend/scripts/seedSystemConfig.js
// ────────────────────────────────────────────────────────────────────
// One-time seeder for the SystemConfig singleton — mirrors
// backend/scripts/seedRevenueConfig.js's pattern exactly (idempotent,
// existence-checked, safe to call on every boot).
//
// WHY THIS EXISTS (investigated, not assumed):
//
// SystemConfig had ZERO documents in the dev database. Before adding this
// seeder, every place that reads SystemConfig was audited:
//   - backend/services/availabilityService.js: getAvailability(),
//     getAvailabilityForSpaces(), resolveReserve() — all read it to resolve
//     the global walk-in reserve %, all already fall back to (10%, min 1
//     slot) when it's null.
//   - backend/services/parkingSearch.service.js, parking.service.js — fetch
//     it once and pass it down to the availability functions above.
//   - backend/services/admin.service.js — getSettings()/updateSettings(),
//     the admin panel's own settings screen.
//
// admin.service.js's getSettings() ALREADY self-heals:
//
//     let config = await SystemConfig.findOne();
//     if (!config) config = await SystemConfig.create({});
//
// That is decisive: the codebase's own admin flow expects exactly one
// SystemConfig document to exist, created with schema defaults
// (globalWalkInReservePercent: 10, globalWalkInReserveMinSlots: 1) the
// moment anyone looks at it. An empty collection is not a supported steady
// state — it's a bootstrap gap that happens to be silently tolerated
// because every reader also has its own (10, 1) fallback. This seeder closes
// that gap the same way seedRevenueConfig.js closes it for RevenueConfig,
// using ONLY the schema's own declared defaults — not invented values.
// ────────────────────────────────────────────────────────────────────
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import SystemConfig from '../models/SystemConfig.js';
import { logger } from '../utils/logger.js';

dotenv.config();

/**
 * Seed the SystemConfig singleton. Idempotent — does nothing if a document
 * already exists. Safe to call on every server startup.
 *
 * Uses `SystemConfig.create({})` — the exact same call
 * backend/services/admin.service.js already makes when it lazily creates the
 * document on first settings read — so every field is filled from the
 * schema's own `default:` (globalWalkInReservePercent: 10,
 * globalWalkInReserveMinSlots: 1). No values are invented here.
 *
 * @returns {number} 1 if a document was inserted, 0 if one already existed.
 */
export async function seedSystemConfig() {
  const exists = await SystemConfig.findOne();
  if (exists) {
    logger.info('  ℹ️  SystemConfig already seeded — no changes.');
    return 0;
  }
  await SystemConfig.create({});
  logger.info('  ✅ Seeded SystemConfig with schema defaults (globalWalkInReservePercent=10, globalWalkInReserveMinSlots=1).');
  return 1;
}

// ── Standalone CLI runner ─────────────────────────────────────────
// When executed directly with `node scripts/seedSystemConfig.js`
const isMain = process.argv[1]?.includes('seedSystemConfig');
if (isMain) {
  (async () => {
    try {
      await mongoose.connect(process.env.MONGODB_URI);
      logger.info('🌱 Seeding SystemConfig...');
      const count = await seedSystemConfig();
      logger.info(`🌱 Done. ${count} document(s) inserted.`);
    } catch (err) {
      logger.error('❌ Seed error:', err);
    } finally {
      await mongoose.connection.close();
    }
  })();
}

export default seedSystemConfig;
