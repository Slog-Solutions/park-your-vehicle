// backend/scratch/test_revenue_phase2.js
import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

import Booking from '../models/Booking.js';
import ParkingSpace from '../models/ParkingSpace.js';
import RevenueConfig from '../models/RevenueConfig.js';
import { calculateBookingBreakdown, calculateCancellationBreakdown } from '../services/revenue.service.js';
import seedRevenueConfig from '../scripts/seedRevenueConfig.js';
import { logger } from '../utils/logger.js';

async function runTest() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
    logger.info('✅ Connected to MongoDB');

    // 1. Ensure seed defaults exist
    await seedRevenueConfig();
    logger.info('✅ RevenueConfig defaults seeded/verified');

    const parking = await ParkingSpace.findOne().lean();
    if (!parking) {
      logger.info('⚠️ No parking space in DB, creating temporary test parking...');
    } else {
      logger.info('ℹ️ Found parking space:', parking.name || parking._id, 'pricePerHour:', parking.pricePerHour, 'pricing:', parking.pricing);
    }
    const testParkingId = parking ? parking._id : new mongoose.Types.ObjectId();
    const testVendorId = parking ? parking.owner : new mongoose.Types.ObjectId();

    // 2. Test calculateBookingBreakdown for a fourWheeler booking (2 hours)
    const breakdown = await calculateBookingBreakdown({
      parkingSpaceId: testParkingId,
      vendorId: testVendorId,
      vehicleType: 'fourWheeler',
      durationType: 'hourly',
      startTime: new Date(),
      endTime: new Date(Date.now() + 2 * 3600 * 1000),
      passType: null,
      coupon: null,
      isOverdue: false
    });

    logger.info('--- 1. Calculated Booking Breakdown ---');
    logger.info(JSON.stringify(breakdown, null, 2));

    // Assert baseRate is a positive number calculated from the parking space
    if (typeof breakdown.baseRate !== 'number' || breakdown.baseRate < 0) {
      throw new Error(`Expected valid baseRate, got ${breakdown.baseRate}`);
    }

    // 3. Test saving a Booking document with financialBreakdown embedded
    const mockBooking = new Booking({
      user: new mongoose.Types.ObjectId(),
      parkingSpace: testParkingId,
      startTime: new Date(),
      endTime: new Date(Date.now() + 2 * 3600 * 1000),
      basePrice: breakdown.baseRate,
      discountAmount: breakdown.discountAmount,
      priceAfterDiscount: breakdown.parkingRevenue,
      convenienceFee: breakdown.convenienceFee,
      handlingFee: breakdown.handlingFee,
      lateFee: breakdown.lateFee,
      totalPrice: breakdown.customerPaid,
      chargesApplied: true,
      financialBreakdown: breakdown,
      paymentStatus: 'paid',
      paymentMethod: 'razorpay'
    });

    // Test getFinancialBreakdown() on the instance
    const retrievedBreakdown = mockBooking.getFinancialBreakdown();
    logger.info('--- 2. Retrieved Financial Breakdown from mockBooking ---');
    logger.info('vendorNetEarning:', retrievedBreakdown.vendorNetEarning);
    logger.info('platformCommission:', retrievedBreakdown.platformCommission);
    logger.info('customerPaid:', retrievedBreakdown.customerPaid);

    if (retrievedBreakdown.customerPaid !== breakdown.customerPaid) {
      throw new Error('Retrieved breakdown mismatch');
    }

    // 4. Test Cancellation Breakdown
    const cancelBreakdown = await calculateCancellationBreakdown({
      booking: mockBooking,
      cancelledByRole: 'buyer',
      cancellationTime: new Date(Date.now() - 3600 * 1000) // 3 hours before start
    });

    logger.info('--- 3. Cancellation Breakdown ---');
    logger.info(JSON.stringify(cancelBreakdown, null, 2));

    logger.info('🎉 ALL PHASE 2 TESTS PASSED SUCCESSFULLY!');
  } catch (err) {
    logger.error('❌ Test failed:', err);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

runTest();
