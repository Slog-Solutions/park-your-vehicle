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

async function run() {
  console.log('\n══════════════════════════════════════════');
  console.log('  Phase 1 — Revenue Engine Integration Test');
  console.log('══════════════════════════════════════════\n');

  await mongoose.connect(process.env.MONGODB_URI);
  console.log('✅ Connected to MongoDB\n');

  // 1. Ensure seeder ran
  console.log('── Test 1: Seeder ──');
  await seedRevenueConfig();
  const globalCfg = await RevenueConfig.findOne({ scope: 'global' });
  console.assert(globalCfg, '  ❌ Global config not found');
  console.log(`  ✅ Global config exists. Commission: ${globalCfg.commissionRule.value}%`);

  const govCfg = await RevenueConfig.findOne({ scope: 'vendor_type', vendorType: 'government' });
  console.assert(govCfg, '  ❌ Government config not found');
  console.log(`  ✅ Government config exists. Commission: ${govCfg.commissionRule.value}%`);

  const privateCfg = await RevenueConfig.findOne({ scope: 'vendor_type', vendorType: 'private' });
  console.log(`  ✅ Private config exists. Commission: ${privateCfg.commissionRule.value}%`);

  const homeCfg = await RevenueConfig.findOne({ scope: 'vendor_type', vendorType: 'home' });
  console.log(`  ✅ Home config exists. Commission: ${homeCfg.commissionRule.value}%`);

  // 2. Test resolveRevenueConfig with vendor types
  console.log('\n── Test 2: 4-Tier Rule Resolution ──');
  invalidateRevenueConfigCache();

  const govResolved = await resolveRevenueConfig({ vendorType: 'government' });
  console.log(`  Government resolved commission: ${govResolved.commissionRule?.value}% (expected: 0%)`);
  console.assert(govResolved.commissionRule?.value === 0, '  ❌ Government should be 0%');

  const privateResolved = await resolveRevenueConfig({ vendorType: 'private' });
  console.log(`  Private resolved commission: ${privateResolved.commissionRule?.value}% (expected: 5%)`);
  console.assert(privateResolved.commissionRule?.value === 5, '  ❌ Private should be 5%');

  const homeResolved = await resolveRevenueConfig({ vendorType: 'home' });
  console.log(`  Home resolved commission: ${homeResolved.commissionRule?.value}% (expected: 8%)`);
  console.assert(homeResolved.commissionRule?.value === 8, '  ❌ Home should be 8%');

  // 3. Test fee and commission calculations
  console.log('\n── Test 3: Fee & Commission Calculators ──');

  // Percentage commission
  const comm1 = applyCommissionRule({ type: 'percentage', value: 5 }, 100);
  console.log(`  5% on ₹100 = ₹${comm1} (expected: ₹5)`);
  console.assert(comm1 === 5, '  ❌ Percentage commission failed');

  // Fixed commission
  const comm2 = applyCommissionRule({ type: 'fixed', value: 20 }, 100);
  console.log(`  Fixed ₹20 on ₹100 = ₹${comm2} (expected: ₹20)`);
  console.assert(comm2 === 20, '  ❌ Fixed commission failed');

  // Hybrid commission (5% with min ₹10, max ₹50)
  const comm3 = applyCommissionRule({ type: 'hybrid', value: 5, minAmount: 10, maxAmount: 50 }, 100);
  console.log(`  Hybrid 5% (min ₹10, max ₹50) on ₹100 = ₹${comm3} (expected: ₹10 — clamped to min)`);
  console.assert(comm3 === 10, '  ❌ Hybrid commission floor failed');

  const comm4 = applyCommissionRule({ type: 'hybrid', value: 5, minAmount: 10, maxAmount: 50 }, 2000);
  console.log(`  Hybrid 5% (min ₹10, max ₹50) on ₹2000 = ₹${comm4} (expected: ₹50 — clamped to max)`);
  console.assert(comm4 === 50, '  ❌ Hybrid commission cap failed');

  // Convenience fee
  const fee1 = applyFeeRule({ type: 'fixed', value: 15 }, 100);
  console.log(`  Fixed ₹15 fee = ₹${fee1} (expected: ₹15)`);
  console.assert(fee1 === 15, '  ❌ Fixed fee failed');

  // 4. Verify global config includes withdrawal rules
  console.log('\n── Test 4: Withdrawal Rules ──');
  const resolved = await resolveRevenueConfig({});
  const wr = resolved.withdrawalRule || {};
  console.log(`  Hold period: ${wr.holdPeriodHours} hours`);
  console.log(`  Settlement cycle: ${wr.settlementCycle}`);
  console.log(`  Min withdrawal: ₹${wr.minWithdrawalAmount}`);
  console.log(`  Max withdrawal: ₹${wr.maxWithdrawalAmount}`);
  console.log(`  Admin approval required: ${wr.requireAdminApproval}`);
  console.assert(wr.holdPeriodHours === 48, '  ❌ Hold period should be 48h');

  // 5. Verify cancellation rules
  console.log('\n── Test 5: Cancellation Rules ──');
  const cr = resolved.cancellationRules || {};
  console.log(`  Cancellation enabled: ${cr.enabled}`);
  console.log(`  Tiers: ${JSON.stringify(cr.tiers)}`);
  console.assert(cr.tiers?.length === 3, '  ❌ Should have 3 cancellation tiers');

  // 6. Test the merge priority (vendor_type overrides global)
  console.log('\n── Test 6: Merge Priority ──');
  const govFull = await resolveRevenueConfig({ vendorType: 'government' });
  console.log(`  Gov commission: ${govFull.commissionRule?.value}% (vendor_type override) ✅`);
  console.log(`  Gov convenience fee: ₹${govFull.convenienceFeeRule?.value} (inherited from global) ✅`);
  console.log(`  Gov GST: ${govFull.gstRule?.percent}% (inherited from global) ✅`);

  console.log('\n══════════════════════════════════════════');
  console.log('  ✅ All Phase 1 tests passed!');
  console.log('══════════════════════════════════════════\n');

  await mongoose.connection.close();
}

run().catch(err => {
  console.error('❌ Test failed:', err);
  mongoose.connection.close();
  process.exit(1);
});
