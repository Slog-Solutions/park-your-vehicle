import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

import * as adminController from '../controllers/admin.controller.js';
import seedRevenueConfig from '../scripts/seedRevenueConfig.js';
import { logger } from '../utils/logger.js';

function createMockReqRes(query = {}, body = {}, params = {}) {
  const req = { query, body, params, user: { _id: new mongoose.Types.ObjectId(), role: 'admin', isSuperAdmin: true } };
  let statusCode = 200;
  let responseData = null;
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      responseData = data;
      return this;
    },
  };
  return { req, res, getResult: () => ({ statusCode, responseData }) };
}

async function runApiTest() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
    logger.info('✅ Connected to MongoDB');

    await seedRevenueConfig();

    logger.info('--- 1. Testing GET /api/admin/revenue-config ---');
    const { req: r1, res: res1, getResult: g1 } = createMockReqRes();
    await adminController.getRevenueConfigs(r1, res1);
    const { statusCode: s1, responseData: d1 } = g1();
    if (s1 !== 200 || !d1.success) throw new Error('Failed to list revenue configs');
    logger.info(`✅ Successfully listed ${d1.count} revenue configs`);

    logger.info('--- 2. Testing GET /api/admin/revenue-config/resolve for private vendorType ---');
    const { req: r2, res: res2, getResult: g2 } = createMockReqRes({ vendorType: 'private' });
    await adminController.resolveEffectiveRevenueConfig(r2, res2);
    const { statusCode: s2, responseData: d2 } = g2();
    if (s2 !== 200 || d2.config.commissionRule.value !== 5) {
      throw new Error(`Expected resolved private commission to be 5%, got ${d2?.config?.commissionRule?.value}`);
    }
    logger.info('✅ Successfully resolved private commissionRule: 5%');

    logger.info('--- 3. Testing POST /api/admin/revenue-config/preview (initial Government 0% commission) ---');
    const { req: r3, res: res3, getResult: g3 } = createMockReqRes({}, {
      basePrice: 100,
      vendorType: 'government',
      vehicleType: 'car',
      durationType: 'hourly',
    });
    await adminController.previewRevenueCalculation(r3, res3);
    const { statusCode: s3, responseData: d3 } = g3();
    if (s3 !== 200 || d3.breakdown.platformCommission !== 0) {
      throw new Error(`Expected initial Government commission to be 0, got ${d3?.breakdown?.platformCommission}`);
    }
    logger.info('✅ Rule Preview Calculator output with Government 0%:', {
      baseRate: d3.breakdown.baseRate,
      parkingRevenue: d3.breakdown.parkingRevenue,
      platformCommission: d3.breakdown.platformCommission,
      convenienceFee: d3.breakdown.convenienceFee,
      gstAmount: d3.breakdown.gstAmount,
      vendorNetEarning: d3.breakdown.vendorNetEarning,
      customerTotalPayable: d3.breakdown.customerTotalPayable,
    });

    logger.info('--- 4. Testing POST /api/admin/revenue-config to change Government commission to 2% ---');
    const { req: r4, res: res4, getResult: g4 } = createMockReqRes({}, {
      scope: 'vendor_type',
      vendorType: 'government',
      commissionRule: { type: 'percentage', value: 2 },
      isActive: true,
    });
    await adminController.upsertRevenueConfig(r4, res4);
    const { statusCode: s4, responseData: d4 } = g4();
    if (s4 !== 200 || !d4.success) throw new Error('Failed to update Government rule');
    logger.info('✅ Successfully updated Government commission rule to 2% in DB and cleared cache');

    logger.info('--- 5. Testing POST /api/admin/revenue-config/preview with updated 2% Government commission ---');
    const { req: r5, res: res5, getResult: g5 } = createMockReqRes({}, {
      basePrice: 100,
      vendorType: 'government',
      vehicleType: 'car',
      durationType: 'hourly',
    });
    await adminController.previewRevenueCalculation(r5, res5);
    const { statusCode: s5, responseData: d5 } = g5();
    if (s5 !== 200 || d5.breakdown.platformCommission !== 2) {
      throw new Error(`Expected updated Government commission to be 2, got ${d5?.breakdown?.platformCommission}`);
    }
    logger.info('✅ Rule Preview Calculator IMMEDIATELY reflects new 2% rule without restart:', {
      baseRate: d5.breakdown.baseRate,
      parkingRevenue: d5.breakdown.parkingRevenue,
      platformCommission: d5.breakdown.platformCommission,
      vendorNetEarning: d5.breakdown.vendorNetEarning,
      customerTotalPayable: d5.breakdown.customerTotalPayable,
    });

    // 6. Revert Government back to 0%
    logger.info('--- 6. Reverting Government commission rule back to 0% ---');
    const { req: r6, res: res6, getResult: g6 } = createMockReqRes({}, {
      scope: 'vendor_type',
      vendorType: 'government',
      commissionRule: { type: 'percentage', value: 0 },
      isActive: true,
    });
    await adminController.upsertRevenueConfig(r6, res6);
    logger.info('✅ Reverted Government commission back to 0%');

    logger.info('🎉 ALL PHASE 4 API TESTS PASSED SUCCESSFULLY!');
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    logger.error('❌ API Test failed:', err);
    await mongoose.disconnect();
    process.exit(1);
  }
}

runApiTest();
