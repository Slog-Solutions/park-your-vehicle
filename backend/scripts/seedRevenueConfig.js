// backend/scripts/seedRevenueConfig.js
// ────────────────────────────────────────────────────────────────────
// One-time seeder for RevenueConfig initial defaults.
//
// This script inserts the following documents ONLY if none exist:
//   1. Global Default   (scope: 'global')
//   2. Government Type  (scope: 'vendor_type', vendorType: 'government')
//   3. Private Type     (scope: 'vendor_type', vendorType: 'private')
//   4. Home Owner Type  (scope: 'vendor_type', vendorType: 'home')
//
// These are INITIAL seed values only. Once the Super Admin edits
// them from the admin panel, the database becomes the sole source
// of truth. No future code deployment is required for rule changes.
//
// Usage:
//   node --experimental-modules backend/scripts/seedRevenueConfig.js
//   OR called from server startup (auto-seed on first boot)
// ────────────────────────────────────────────────────────────────────
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import RevenueConfig from '../models/RevenueConfig.js';
import { logger } from '../utils/logger.js';

dotenv.config();

const SEED_DATA = [
  // ── Global Default ──────────────────────────────────────────────
  {
    scope: 'global',
    vendorType: null,
    vendorId: null,
    parkingSpaceId: null,
    commissionRule: {
      type: 'percentage',
      value: 10,        // 10% global default commission
      minAmount: 0,
      maxAmount: null,
    },
    convenienceFeeRule: {
      type: 'fixed',
      value: 10,         // ₹10 default convenience fee
      minAmount: 0,
      maxAmount: null,
      isCustomerPaid: true,
    },
    bookingFeeRule: {
      type: 'fixed',
      value: 0,
      minAmount: 0,
      maxAmount: null,
      isCustomerPaid: true,
    },
    handlingFeeRule: {
      type: 'fixed',
      value: 0,
      minAmount: 0,
      maxAmount: null,
      isCustomerPaid: true,
    },
    gatewayFeeRule: {
      type: 'percentage',
      value: 2,          // 2% Razorpay standard
      passedToCustomer: false,
    },
    gstRule: {
      percent: 18,       // 18% GST
      appliesTo: {
        parkingRevenue: false,
        platformFees: true,
        commission: true,
      },
      gstin: null,
    },
    cancellationRules: {
      enabled: true,
      tiers: [
        { hoursBeforeStart: 24,  refundPercent: 40, platformRetainFee: 0 },
        { hoursBeforeStart: 72,  refundPercent: 60, platformRetainFee: 0 },
        { hoursBeforeStart: 168, refundPercent: 85, platformRetainFee: 0 },
      ],
      noShowRefundPercent: 0,
      refundableComponents: {
        parkingRevenue: true,
        convenienceFee: false,
        handlingFee: false,
        bookingFee: false,
        gstOnParkingRevenue: true,
        gstOnPlatformFees: false,
      },
      vendorEarningOnRefund: 'zero',
    },
    lateExitRule: {
      graceMinutes: 10,
      feeType: 'hourly_multiplier',
      multiplier: 1.5,
      fixedFine: 100,
      autoCompleteAfterHours: 24,
    },
    withdrawalRule: {
      // Settleable immediately by default — see the field's own schema
      // comment in RevenueConfig.js for what actually enforces this.
      holdPeriodHours: 0,
      settlementCycle: 'weekly',
      minWithdrawalAmount: 500,
      maxWithdrawalAmount: 200000,
      requireAdminApproval: true,
      autoApprovalLimit: 5000,
      processingFee: {
        type: 'fixed',
        value: 0,
      },
      dailyWithdrawalLimit: 100000,
      monthlyWithdrawalLimit: 1000000,
      minWalletReserveAmount: 0,
    },
    isActive: true,
  },

  // ── Government Vendor Type ──────────────────────────────────────
  {
    scope: 'vendor_type',
    vendorType: 'government',
    vendorId: null,
    parkingSpaceId: null,
    commissionRule: {
      type: 'percentage',
      value: 0,          // 0% commission for government
      minAmount: 0,
      maxAmount: null,
    },
    isActive: true,
  },

  // ── Private Vendor Type ─────────────────────────────────────────
  {
    scope: 'vendor_type',
    vendorType: 'private',
    vendorId: null,
    parkingSpaceId: null,
    commissionRule: {
      type: 'percentage',
      value: 5,          // 5% commission for private
      minAmount: 0,
      maxAmount: null,
    },
    isActive: true,
  },

  // ── Home Owner Vendor Type ──────────────────────────────────────
  {
    scope: 'vendor_type',
    vendorType: 'home',
    vendorId: null,
    parkingSpaceId: null,
    commissionRule: {
      type: 'percentage',
      value: 8,          // 8% commission for home owners
      minAmount: 0,
      maxAmount: null,
    },
    isActive: true,
  },
];

/**
 * Seed RevenueConfig collection. Idempotent — only inserts documents
 * that do not already exist (matched by scope + vendorType + vendorId + parkingSpaceId).
 * Can be called safely on every server startup.
 *
 * For the `global` scope, we use Mongoose `.create()` so all schema
 * defaults are stored (this is the fallback for all fields).
 *
 * For override scopes (`vendor_type`, `vendor_override`, `parking_override`),
 * we use raw MongoDB `.insertOne()` so ONLY the explicitly-provided fields
 * are stored. This ensures the 4-tier merge engine correctly inherits
 * non-overridden fields (like GST, convenience fees, etc.) from lower tiers.
 *
 * @returns {number} Number of documents inserted
 */
export async function seedRevenueConfig() {
  let inserted = 0;
  const collection = RevenueConfig.collection;

  for (const seed of SEED_DATA) {
    const filter = {
      scope: seed.scope,
      vendorType: seed.vendorType || null,
      vendorId: seed.vendorId || null,
      parkingSpaceId: seed.parkingSpaceId || null,
    };

    const exists = await collection.findOne(filter);
    if (!exists) {
      if (seed.scope === 'global') {
        // Global: use Mongoose to fill ALL schema defaults (this is the base layer)
        await RevenueConfig.create(seed);
      } else {
        // Override scopes: use raw insert to store ONLY the explicitly-set fields.
        // This prevents Mongoose defaults from polluting the override document,
        // which would cause the merge engine to use the default instead of
        // inheriting from the global tier.
        const now = new Date();
        await collection.insertOne({
          ...seed,
          createdAt: now,
          updatedAt: now,
        });
      }
      inserted++;
      logger.info(`  ✅ Seeded RevenueConfig: scope=${seed.scope} vendorType=${seed.vendorType || 'n/a'}`);
    }
  }
  if (inserted === 0) {
    logger.info('  ℹ️  RevenueConfig already seeded — no changes.');
  }
  return inserted;
}

// ── Standalone CLI runner ─────────────────────────────────────────
// When executed directly with `node scripts/seedRevenueConfig.js`
const isMain = process.argv[1]?.includes('seedRevenueConfig');
if (isMain) {
  (async () => {
    try {
      await mongoose.connect(process.env.MONGODB_URI);
      logger.info('🌱 Seeding RevenueConfig...');
      const count = await seedRevenueConfig();
      logger.info(`🌱 Done. ${count} document(s) inserted.`);
    } catch (err) {
      logger.error('❌ Seed error:', err);
    } finally {
      await mongoose.connection.close();
    }
  })();
}

export default seedRevenueConfig;
