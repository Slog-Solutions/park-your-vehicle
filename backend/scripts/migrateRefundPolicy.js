// backend/scripts/migrateRefundPolicy.js
// ────────────────────────────────────────────────────────────────────
// One-off migration: patches the existing scope:'global' RevenueConfig
// document with the new refund-composition fields introduced alongside
// the Refund Policy admin page.
//
// seedRevenueConfig() is idempotent and skips documents that already
// exist, so it will never add these new fields to a global doc that
// was seeded before this change. This script fills that gap.
//
// Idempotent: skips a document if `cancellationRules.refundableComponents`
// is already present. Safe to run multiple times / on every deploy.
//
// Usage:
//   node backend/scripts/migrateRefundPolicy.js
// ────────────────────────────────────────────────────────────────────
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import RevenueConfig from '../models/RevenueConfig.js';
import { logger } from '../utils/logger.js';

dotenv.config();

const DEFAULT_REFUNDABLE_COMPONENTS = {
  parkingRevenue: true,
  convenienceFee: false,
  handlingFee: false,
  bookingFee: false,
  gstOnParkingRevenue: true,
  gstOnPlatformFees: false,
};

export async function migrateRefundPolicy() {
  let migrated = 0;

  // Every scope/tier that has cancellationRules.tiers set is a candidate —
  // not just 'global'. Vendor/parking overrides that customized tiers
  // before this change also need the new sub-fields and a retain-fee reset.
  const cursor = RevenueConfig.find({ 'cancellationRules.tiers.0': { $exists: true } }).cursor();

  for await (const doc of cursor) {
    const rules = doc.cancellationRules || {};
    if (rules.refundableComponents) {
      continue; // already migrated
    }

    const updatedTiers = (rules.tiers || []).map((tier) => ({
      ...tier,
      // Reset the flat retain fee to 0 — it was silently zeroing out
      // refunds on small bookings (e.g. ₹5.56 × 85% − ₹10 → ₹0).
      // Admin can raise it again from the new Refund Policy page.
      platformRetainFee: 0,
    }));

    await collection.updateOne(
      { _id: doc._id },
      {
        $set: {
          'cancellationRules.tiers': updatedTiers,
          'cancellationRules.refundableComponents': DEFAULT_REFUNDABLE_COMPONENTS,
          'cancellationRules.vendorEarningOnRefund': 'zero',
          updatedAt: new Date(),
        },
      }
    );
    migrated++;
    logger.info(`  ✅ Migrated RevenueConfig: scope=${doc.scope} vendorType=${doc.vendorType || 'n/a'} vendorId=${doc.vendorId || 'n/a'} parkingSpaceId=${doc.parkingSpaceId || 'n/a'}`);
  }

  if (migrated === 0) {
    logger.info('  ℹ️  All RevenueConfig cancellation rules already migrated — no changes.');
  }
  return migrated;
}

// ── Standalone CLI runner ─────────────────────────────────────────
const isMain = process.argv[1]?.includes('migrateRefundPolicy');
if (isMain) {
  (async () => {
    try {
      await mongoose.connect(process.env.MONGODB_URI);
      logger.info('🔧 Migrating refund policy fields...');
      const count = await migrateRefundPolicy();
      logger.info(`🔧 Done. ${count} document(s) migrated.`);
    } catch (err) {
      logger.error('❌ Migration error:', err);
    } finally {
      await mongoose.connection.close();
    }
  })();
}

export default migrateRefundPolicy;
