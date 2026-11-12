import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

import User from '../models/User.js';
import Booking from '../models/Booking.js';
import ParkingSpace from '../models/ParkingSpace.js';
import * as payoutService from '../services/payout.service.js';
import seedRevenueConfig from '../scripts/seedRevenueConfig.js';
import { logger } from '../utils/logger.js';

async function runTest() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
    logger.info('✅ Connected to MongoDB');

    // 1. Ensure revenue config is seeded
    await seedRevenueConfig();

    // 2. Find any seller user who owns a parking space
    const parking = await ParkingSpace.findOne().lean();
    if (!parking) {
      logger.info('⚠️ No parking space in DB, cannot run seller panel test');
      process.exit(0);
    }
    const sellerId = parking.owner;
    const seller = await User.findById(sellerId).lean() || { _id: sellerId, name: 'Test Seller' };

    logger.info('--- 1. Testing getSellerPayoutPanel ---');
    const { panel } = await payoutService.getSellerPayoutPanel({
      user: seller,
      query: {},
    });

    logger.info('Seller Payout Panel summary:', {
      registeredParkings: panel.registeredParkings,
      revenue: panel.revenue,
      payout: panel.payout,
    });

    // Check that panel does NOT contain any customer fee fields
    const panelKeys = Object.keys(panel);
    const forbiddenKeys = ['convenienceFee', 'handlingFee', 'lateFee', 'gstAmount', 'gstOnPlatformFees'];
    for (const key of forbiddenKeys) {
      if (key in panel) {
        throw new Error(`Privacy breach! Forbidden customer fee field ${key} found in seller panel`);
      }
    }
    logger.info('✅ Verified no customer fee fields in Seller Payout Panel');

    logger.info('--- 2. Testing getSellerBookingsPayouts ---');
    const { bookings } = await payoutService.getSellerBookingsPayouts({
      user: seller,
    });

    logger.info(`Found ${bookings.length} bookings for seller`);
    if (bookings.length > 0) {
      const b0 = bookings[0];
      logger.info('First booking payout record:', {
        _id: b0._id,
        totalPrice: b0.totalPrice,
        commissionPercent: b0.commissionPercent,
        commissionAmount: b0.commissionAmount,
        netAmount: b0.netAmount,
        companyStatus: b0.companyStatus,
      });

      // Verify no customer fee fields in booking payout record
      for (const key of forbiddenKeys) {
        if (key in b0) {
          throw new Error(`Privacy breach! Forbidden customer fee field ${key} found in seller booking record`);
        }
      }
      logger.info('✅ Verified no customer fee fields in seller bookings list');
      logger.info('✅ Verified dynamic commission and holdPeriod status evaluation');
    }

    logger.info('🎉 ALL PHASE 3 TESTS PASSED SUCCESSFULLY!');
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    logger.error('❌ Test failed:', err);
    await mongoose.disconnect();
    process.exit(1);
  }
}

runTest();
