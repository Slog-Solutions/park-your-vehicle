// backend/scripts/migrateWithdrawalHoldPeriod.js
// ────────────────────────────────────────────────────────────────────
// One-off migration: RevenueConfig.withdrawalRule.holdPeriodHours changed
// default from 48 -> 0 alongside wiring it up to actually be enforced by
// Payout Settlement (payoutSettlement.service.js's resolveHoldHours()) for
// the first time — it existed and was editable in the superadmin UI long
// before anything read it.
//
// seedRevenueConfig() is idempotent and skips documents that already
// exist, so the schema default change alone would never reach an existing
// global doc — it already has holdPeriodHours:48 stored, which now wins
// over the new default. This script patches that gap the same way
// migrateRefundPolicy.js patched the refund-composition fields.
//
// Idempotent: only touches a document whose stored holdPeriodHours is
// still exactly 48 (the OLD default) — never touches one an admin has
// already deliberately set to something else, including back to 48 on
// purpose. Safe to run multiple times / on every deploy.
//
// Usage:
//   node backend/scripts/migrateWithdrawalHoldPeriod.js
// ────────────────────────────────────────────────────────────────────
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import RevenueConfig from '../models/RevenueConfig.js';
import { logger } from '../utils/logger.js';

dotenv.config();

const OLD_DEFAULT_HOURS = 48;
const NEW_DEFAULT_HOURS = 0;

export async function migrateWithdrawalHoldPeriod() {
  const collection = RevenueConfig.collection;

  const result = await collection.updateMany(
    { 'withdrawalRule.holdPeriodHours': OLD_DEFAULT_HOURS },
    { $set: { 'withdrawalRule.holdPeriodHours': NEW_DEFAULT_HOURS, updatedAt: new Date() } }
  );

  if (result.modifiedCount > 0) {
    logger.info(`  ✅ Reset withdrawalRule.holdPeriodHours ${OLD_DEFAULT_HOURS} -> ${NEW_DEFAULT_HOURS} on ${result.modifiedCount} RevenueConfig document(s).`);
  } else {
    logger.info('  ℹ️  No RevenueConfig documents still on the old holdPeriodHours default — no changes.');
  }
  return result.modifiedCount;
}

// ── Standalone CLI runner ─────────────────────────────────────────
const isMain = process.argv[1]?.includes('migrateWithdrawalHoldPeriod');
if (isMain) {
  (async () => {
    try {
      await mongoose.connect(process.env.MONGODB_URI);
      logger.info('🔧 Migrating withdrawal hold period...');
      const count = await migrateWithdrawalHoldPeriod();
      logger.info(`🔧 Done. ${count} document(s) migrated.`);
    } catch (err) {
      logger.error('❌ Migration error:', err);
    } finally {
      await mongoose.connection.close();
    }
  })();
}

export default migrateWithdrawalHoldPeriod;
