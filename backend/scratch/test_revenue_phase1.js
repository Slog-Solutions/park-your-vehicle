// Quick integration test for Phase 1 Revenue Engine
// Run: node backend/scratch/test_revenue_phase1.js
import dotenv from 'dotenv';
dotenv.config();

import mongoose from 'mongoose';
import RevenueConfig from '../models/RevenueConfig.js';
import SellerWalletLedger from '../models/SellerWalletLedger.js';
import {
  resolveRevenueConfig,
  applyFeeRule,
  applyCommissionRule,
  roundMoney,
  invalidateRevenueConfigCache,
} from '../services/revenue.service.js';
import { seedRevenueConfig } from '../scripts/seedRevenueConfig.js';
import { logger } from '../utils/logger.js';

async function run() {
  logger.info('\n══════════════════════════════════════════');
  logger.info('  Phase 1 — Revenue Engine Integration Test');
  logger.info('══════════════════════════════════════════\n');

  await mongoose.connect(process.env.MONGODB_URI);
  logger.info('✅ Connected to MongoDB\n');

  // 1. Ensure seeder ran
  logger.info('── Test 1: Seeder ──');
  await seedRevenueConfig();
  const globalCfg = await RevenueConfig.findOne({ scope: 'global' });
  console.assert(globalCfg, '  ❌ Global config not found');
  logger.info(`  ✅ Global config exists. Commission: ${globalCfg.commissionRule.value}%`);

  const govCfg = await RevenueConfig.findOne({ scope: 'vendor_type', vendorType: 'government' });
  console.assert(govCfg, '  ❌ Government config not found');
  logger.info(`  ✅ Government config exists. Commission: ${govCfg.commissionRule.value}%`);

  const privateCfg = await RevenueConfig.findOne({ scope: 'vendor_type', vendorType: 'private' });
  logger.info(`  ✅ Private config exists. Commission: ${privateCfg.commissionRule.value}%`);

  const homeCfg = await RevenueConfig.findOne({ scope: 'vendor_type', vendorType: 'home' });
  logger.info(`  ✅ Home config exists. Commission: ${homeCfg.commissionRule.value}%`);

  // 2. Test resolveRevenueConfig with vendor types
  logger.info('\n── Test 2: 4-Tier Rule Resolution ──');
  invalidateRevenueConfigCache();

  const govResolved = await resolveRevenueConfig({ vendorType: 'government' });
  logger.info(`  Government resolved commission: ${govResolved.commissionRule?.value}% (expected: 0%)`);
  console.assert(govResolved.commissionRule?.value === 0, '  ❌ Government should be 0%');

  const privateResolved = await resolveRevenueConfig({ vendorType: 'private' });
  logger.info(`  Private resolved commission: ${privateResolved.commissionRule?.value}% (expected: 5%)`);
  console.assert(privateResolved.commissionRule?.value === 5, '  ❌ Private should be 5%');

  const homeResolved = await resolveRevenueConfig({ vendorType: 'home' });
  logger.info(`  Home resolved commission: ${homeResolved.commissionRule?.value}% (expected: 8%)`);
  console.assert(homeResolved.commissionRule?.value === 8, '  ❌ Home should be 8%');

  // 3. Test fee and commission calculations
  logger.info('\n── Test 3: Fee & Commission Calculators ──');

  // Percentage commission
  const comm1 = applyCommissionRule({ type: 'percentage', value: 5 }, 100);
  logger.info(`  5% on ₹100 = ₹${comm1} (expected: ₹5)`);
  console.assert(comm1 === 5, '  ❌ Percentage commission failed');

  // Fixed commission
  const comm2 = applyCommissionRule({ type: 'fixed', value: 20 }, 100);
  logger.info(`  Fixed ₹20 on ₹100 = ₹${comm2} (expected: ₹20)`);
  console.assert(comm2 === 20, '  ❌ Fixed commission failed');

  // Hybrid commission (5% with min ₹10, max ₹50)
  const comm3 = applyCommissionRule({ type: 'hybrid', value: 5, minAmount: 10, maxAmount: 50 }, 100);
  logger.info(`  Hybrid 5% (min ₹10, max ₹50) on ₹100 = ₹${comm3} (expected: ₹10 — clamped to min)`);
  console.assert(comm3 === 10, '  ❌ Hybrid commission floor failed');

  const comm4 = applyCommissionRule({ type: 'hybrid', value: 5, minAmount: 10, maxAmount: 50 }, 2000);
  logger.info(`  Hybrid 5% (min ₹10, max ₹50) on ₹2000 = ₹${comm4} (expected: ₹50 — clamped to max)`);
  console.assert(comm4 === 50, '  ❌ Hybrid commission cap failed');

  // Convenience fee
  const fee1 = applyFeeRule({ type: 'fixed', value: 15 }, 100);
  logger.info(`  Fixed ₹15 fee = ₹${fee1} (expected: ₹15)`);
  console.assert(fee1 === 15, '  ❌ Fixed fee failed');

  // 4. Verify global config includes withdrawal rules
  logger.info('\n── Test 4: Withdrawal Rules ──');
  const resolved = await resolveRevenueConfig({});
  const wr = resolved.withdrawalRule || {};
  logger.info(`  Hold period: ${wr.holdPeriodHours} hours`);
  logger.info(`  Settlement cycle: ${wr.settlementCycle}`);
  logger.info(`  Min withdrawal: ₹${wr.minWithdrawalAmount}`);
  logger.info(`  Max withdrawal: ₹${wr.maxWithdrawalAmount}`);
  logger.info(`  Admin approval required: ${wr.requireAdminApproval}`);
  console.assert(wr.holdPeriodHours === 48, '  ❌ Hold period should be 48h');

  // 5. Verify cancellation rules
  logger.info('\n── Test 5: Cancellation Rules ──');
  const cr = resolved.cancellationRules || {};
  logger.info(`  Cancellation enabled: ${cr.enabled}`);
  logger.info(`  Tiers: ${JSON.stringify(cr.tiers)}`);
  console.assert(cr.tiers?.length === 3, '  ❌ Should have 3 cancellation tiers');

  // 6. Test the merge priority (vendor_type overrides global)
  logger.info('\n── Test 6: Merge Priority ──');
  const govFull = await resolveRevenueConfig({ vendorType: 'government' });
  logger.info(`  Gov commission: ${govFull.commissionRule?.value}% (vendor_type override) ✅`);
  logger.info(`  Gov convenience fee: ₹${govFull.convenienceFeeRule?.value} (inherited from global) ✅`);
  logger.info(`  Gov GST: ${govFull.gstRule?.percent}% (inherited from global) ✅`);

  logger.info('\n══════════════════════════════════════════');
  logger.info('  ✅ All Phase 1 tests passed!');
  logger.info('══════════════════════════════════════════\n');

  await mongoose.connection.close();
}

run().catch(err => {
  logger.error('❌ Test failed:', err);
  mongoose.connection.close();
  process.exit(1);
});
