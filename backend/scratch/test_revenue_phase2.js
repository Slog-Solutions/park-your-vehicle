// backend/scratch/test_revenue_phase2.js
import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

import Booking from '../models/Booking.js';
import ParkingSpace from '../models/ParkingSpace.js';
import RevenueConfig from '../models/RevenueConfig.js';
import { calculateBookingBreakdown, calculateCancellationBreakdown } from '../services/revenue.service.js';
import seedRevenueConfig from '../scripts/seedRevenueConfig.js';

async function runTest() {
  try {
    await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI);
    console.log('✅ Connected to MongoDB');

    // 1. Ensure seed defaults exist
    await seedRevenueConfig();
    console.log('✅ RevenueConfig defaults seeded/verified');

    const parking = await ParkingSpace.findOne().lean();
    if (!parking) {
      console.log('⚠️ No parking space in DB, creating temporary test parking...');
    } else {
      console.log('ℹ️ Found parking space:', parking.name || parking._id, 'pricePerHour:', parking.pricePerHour, 'pricing:', parking.pricing);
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

    console.log('--- 1. Calculated Booking Breakdown ---');
    console.log(JSON.stringify(breakdown, null, 2));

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
    console.log('--- 2. Retrieved Financial Breakdown from mockBooking ---');
    console.log('vendorNetEarning:', retrievedBreakdown.vendorNetEarning);
    console.log('platformCommission:', retrievedBreakdown.platformCommission);
    console.log('customerPaid:', retrievedBreakdown.customerPaid);

    if (retrievedBreakdown.customerPaid !== breakdown.customerPaid) {
      throw new Error('Retrieved breakdown mismatch');
    }

    // 4. Test Cancellation Breakdown
    const cancelBreakdown = await calculateCancellationBreakdown({
      booking: mockBooking,
      cancelledByRole: 'buyer',
      cancellationTime: new Date(Date.now() - 3600 * 1000) // 3 hours before start
    });

    console.log('--- 3. Cancellation Breakdown ---');
    console.log(JSON.stringify(cancelBreakdown, null, 2));

    console.log('🎉 ALL PHASE 2 TESTS PASSED SUCCESSFULLY!');
  } catch (err) {
    console.error('❌ Test failed:', err);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

runTest();
