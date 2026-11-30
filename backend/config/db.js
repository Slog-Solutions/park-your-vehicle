import mongoose from 'mongoose';
import dotenv from 'dotenv';
import dns from 'dns';
import { seedRevenueConfig } from '../scripts/seedRevenueConfig.js';
import { seedSystemConfig } from '../scripts/seedSystemConfig.js';
import { migrateRefundPolicy } from '../scripts/migrateRefundPolicy.js';
import { migrateLegacySettlements } from '../scripts/migrateLegacySettlements.js';
import { migrateWithdrawalHoldPeriod } from '../scripts/migrateWithdrawalHoldPeriod.js';
import { backfillParkingId } from '../scripts/backfillParkingId.js';
import { logger } from '../utils/logger.js';
import { seedDefaultTopicsIfNeeded } from '../services/aiSupport.service.js';

dotenv.config({ quiet: true });

// Fix for Windows DNS resolution issues with MongoDB Atlas mongodb+srv URIs
try {
  dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
} catch {
  // Ignored if custom DNS servers cannot be set
}

// Extend Mongoose buffering timeout so operations don't prematurely abort at 10s
mongoose.set('bufferTimeoutMS', 30000);

// Attach connection lifecycle listeners
mongoose.connection.on('disconnected', () => {
  logger.warn('⚠️ MongoDB connection lost. Attempting to reconnect...');
});
mongoose.connection.on('reconnected', () => {
  logger.info('✅ MongoDB reconnected successfully');
});
mongoose.connection.on('error', (err) => {
  logger.error(`❌ MongoDB connection error: ${err?.message || err}`);
});

const connectDB = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) {
      throw new Error("MONGODB_URI environment variable is missing.");
    }

    const conn = await mongoose.connect(mongoUri, {
      maxPoolSize: 10,
      minPoolSize: 1, // Keep 1 warm socket alive so login queries never suffer cold-start handshake timeout
      maxIdleTimeMS: 45000,
      serverSelectionTimeoutMS: 30000, // 30s instead of 5s to survive transient latency / Atlas handshakes
      connectTimeoutMS: 30000,
      socketTimeoutMS: 45000,
      waitQueueTimeoutMS: 15000,
      appName: `pyv-backend-${process.env.NODE_ENV || 'dev'}`,
    });

    logger.info(`✅ MongoDB Connected: ${conn.connection.host} (Pool Size: 10)`);

    // Run boot seeders & idempotent migrations concurrently to avoid sequential Atlas round-trip delays
    await Promise.allSettled([
      seedRevenueConfig().catch((e) => logger.warn('⚠️ RevenueConfig seeder (non-fatal):', e.message)),
      migrateRefundPolicy().catch((e) => logger.warn('⚠️ RefundPolicy migration (non-fatal):', e.message)),
      migrateWithdrawalHoldPeriod().catch((e) => logger.warn('⚠️ Withdrawal hold period (non-fatal):', e.message)),
      seedSystemConfig().catch((e) => logger.warn('⚠️ SystemConfig seeder (non-fatal):', e.message)),
      migrateLegacySettlements().catch((e) => logger.warn('⚠️ Legacy settlement cutover (non-fatal):', e.message)),
      backfillParkingId().catch((e) => logger.warn('⚠️ ParkingId backfill (non-fatal):', e.message)),
      seedDefaultTopicsIfNeeded().catch((e) => logger.warn('⚠️ AI Support Topics seeder (non-fatal):', e.message)),
    ]);
  } catch (error) {
    logger.error(`❌ Database Connection Error: ${error.message}`);
    process.exit(1);
  }
};

export default connectDB;
