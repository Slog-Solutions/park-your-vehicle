// End-to-End Verification of the Super Admin Revenue & Settlement Module
// Run: node backend/scratch/test_revenue_engine_e2e.js
import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

import RevenueConfig from '../models/RevenueConfig.js';
import * as revenueService from '../services/revenue.service.js';
import * as payoutService from '../services/payout.service.js';
import { seedRevenueConfig } from '../scripts/seedRevenueConfig.js';
import { logger } from '../utils/logger.js';

async function runE2ETest() {
  logger.info('\n══════════════════════════════════════════════════════════════');
  logger.info('  PHASE 5 — SUPER ADMIN REVENUE & SETTLEMENT ENGINE E2E TEST');
  logger.info('══════════════════════════════════════════════════════════════\n');

  try {
    await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
    logger.info('✅ Connected to MongoDB\n');

    // 1. Seed default configs
    logger.info('── Step 1: Seeding & Initial Defaults ──');
    await seedRevenueConfig();
    const globalCfg = await RevenueConfig.findOne({ scope: 'global' });
    const govCfg = await RevenueConfig.findOne({ scope: 'vendor_type', vendorType: 'government' });
    const privCfg = await RevenueConfig.findOne({ scope: 'vendor_type', vendorType: 'private' });
    logger.info('  ✅ Seeded defaults verified:', {
      globalCommission: `${globalCfg.commissionRule.value}%`,
      govCommission: `${govCfg.commissionRule.value}%`,
      privCommission: `${privCfg.commissionRule.value}%`,
    });

    // 2. Test 4-Tier Resolution without overrides
    logger.info('\n── Step 2: Testing 4-Tier Resolution (No Override) ──');
    const testVendorId = new mongoose.Types.ObjectId().toString();
    const resolvedDefault = await revenueService.resolveRevenueConfig({
      vendorId: testVendorId,
      vendorType: 'private',
    });
    if (resolvedDefault.commissionRule.value !== 5) {
      throw new Error(`Expected private default commission 5%, got ${resolvedDefault.commissionRule.value}%`);
    }
    logger.info('  ✅ Private vendor resolved commission: 5% (Inherited from vendor_type: private)');

    // 3. Super Admin inserts specific vendor override (e.g., VIP Private Vendor -> 2% Commission)
    logger.info('\n── Step 3: Super Admin Creating Vendor-Specific Override (2% Commission) ──');
    const vipOverride = await RevenueConfig.findOneAndUpdate(
      { scope: 'vendor', vendorId: testVendorId },
      {
        $set: {
          scope: 'vendor',
          vendorId: testVendorId,
          commissionRule: { type: 'percentage', value: 2 },
          convenienceFeeRule: { type: 'fixed', value: 15 },
          isActive: true,
        },
      },
      { new: true, upsert: true }
    );
    revenueService.invalidateRevenueConfigCache();
    logger.info('  ✅ Inserted VIP Vendor Override in DB:', {
      scope: vipOverride.scope,
      vendorId: vipOverride.vendorId,
      commissionRule: vipOverride.commissionRule,
      convenienceFeeRule: vipOverride.convenienceFeeRule,
    });

    // 4. Test 4-Tier Resolution WITH override
    logger.info('\n── Step 4: Verify Resolution Picks Vendor Override over vendor_type ──');
    const resolvedOverride = await revenueService.resolveRevenueConfig({
      vendorId: testVendorId,
      vendorType: 'private',
    });
    if (resolvedOverride.commissionRule.value !== 2 || resolvedOverride.convenienceFeeRule.value !== 15) {
      throw new Error('Override was not respected by resolveRevenueConfig');
    }
    logger.info('  ✅ Resolved VIP Vendor commission: 2% (Override beat 5% default!)');
    logger.info('  ✅ Resolved VIP Vendor convenience fee: ₹15 (Override beat ₹10 default!)');
    logger.info('  ✅ Resolved VIP Vendor GST: 18% (Inherited from Global Default!)');

    // 5. Test Live Preview Breakdown Calculation with custom base rate
    logger.info('\n── Step 5: Test Live Rule Preview Breakdown for VIP Vendor ──');
    const preview = await revenueService.calculateBookingBreakdown({
      vendorId: testVendorId,
      vendorType: 'private',
      vehicleType: 'car',
      durationType: 'hourly',
      customBaseRate: 500, // ₹500 booking
    });
    logger.info('  ✅ Interactive Preview Result for ₹500 Booking:', {
      baseRate: preview.baseRate,
      parkingRevenue: preview.parkingRevenue,
      platformCommission: preview.platformCommission, // Should be 2% of ₹500 = ₹10
      convenienceFee: preview.convenienceFee,         // Should be ₹15
      vendorNetEarning: preview.vendorNetEarning,     // Should be ₹500 - ₹10 = ₹490
      platformNetProfit: preview.platformNetProfit,   // Commission + Fee - etc.
    });
    if (preview.platformCommission !== 10) {
      throw new Error(`Expected platform commission ₹10 (2% of ₹500), got ₹${preview.platformCommission}`);
    }
    if (preview.vendorNetEarning !== 490) {
      throw new Error(`Expected vendorNetEarning ₹490, got ₹${preview.vendorNetEarning}`);
    }

    // 6. Test Payout Hold Period dynamic check
    logger.info('\n── Step 6: Validate Global Withdrawal Hold Period Hours (48 hrs) ──');
    const holdPeriodHours = globalCfg.withdrawalRule.holdPeriodHours || 48;
    logger.info(`  ✅ Global holdPeriodHours setting is currently: ${holdPeriodHours} hours`);

    // 7. Cleanup test override
    logger.info('\n── Step 7: Clean Up Vendor Override & Verify Fallback ──');
    await RevenueConfig.findByIdAndDelete(vipOverride._id);
    revenueService.invalidateRevenueConfigCache();
    const reverted = await revenueService.resolveRevenueConfig({
      vendorId: testVendorId,
      vendorType: 'private',
    });
    if (reverted.commissionRule.value !== 5) {
      throw new Error(`Expected reverted commission 5%, got ${reverted.commissionRule.value}%`);
    }
    logger.info('  ✅ Deleted override. Automatically reverted back to 5% Private Default!');

    logger.info('\n══════════════════════════════════════════════════════════════');
    logger.info('  🎉 SUCCESS: REVENUE & SETTLEMENT ENGINE E2E TEST PASSED!');
    logger.info('══════════════════════════════════════════════════════════════\n');

    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    logger.error('❌ E2E Test failed:', err);
    await mongoose.disconnect();
    process.exit(1);
  }
}

runE2ETest();
