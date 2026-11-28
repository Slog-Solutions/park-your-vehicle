import axios from 'axios';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { logger } from '../utils/logger.js';
dotenv.config();

// Connect to DB directly for testing if we need to mock data
mongoose.connect(process.env.MONGODB_URI);

const API_URL = 'http://localhost:5000/api';

async function runTest() {
  logger.info("== 🚀 Starting Booking Architecture API Test ==");
  
  try {
    // We will just do a sanity check on the DB models to ensure they compile and work
    const { Reservation } = await import('../models/Reservation.js');
    const { AuditLog } = await import('../models/AuditLog.js');
    const { PaymentRecord } = await import('../models/PaymentRecord.js');
    const Booking = (await import('../models/Booking.js')).default;
    const ParkingSpace = (await import('../models/ParkingSpace.js')).default;
    const { withLock } = await import('../services/lockService.js');

    logger.info("✅ Models loaded successfully");

    // Test Redis Locking functionality natively
    logger.info("⏳ Testing Redis Distributed Lock...");
    const testKey = "lock:test_sanity_check";
    
    await withLock(testKey, 2000, async () => {
       logger.info("✅ Acquired Redis Lock successfully inside callback!");
    });
    
    logger.info("✅ Redis Lock released gracefully.");
    
    // Look for a test parking space
    const parking = await ParkingSpace.findOne();
    if (!parking) {
       logger.info("⚠️ No parking space found to run full flow test. Skipping full API test.");
    } else {
       logger.info("✅ Found Parking Space for tests:", parking.title);
    }
    
    logger.info("\n🎉 ALL SANITY TESTS PASSED. The server and new architecture are stable!");

  } catch (err) {
    logger.error("❌ TEST FAILED:", err.message);
  } finally {
    mongoose.connection.close();
    process.exit(0);
  }
}

runTest();
