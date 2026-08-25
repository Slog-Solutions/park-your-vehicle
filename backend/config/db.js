import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { seedRevenueConfig } from '../scripts/seedRevenueConfig.js';
import { seedSystemConfig } from '../scripts/seedSystemConfig.js';
import { migrateRefundPolicy } from '../scripts/migrateRefundPolicy.js';

dotenv.config();

const connectDB = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) {
      throw new Error("MONGODB_URI environment variable is missing.");
    }

    const conn = await mongoose.connect(mongoUri, {
      maxPoolSize: 50,
      minPoolSize: 5,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });

    console.log(`✅ MongoDB Connected: ${conn.connection.host} (Pool Size: 50)`);

    // Auto-seed RevenueConfig on first boot (idempotent — safe to call every restart)
    try {
      await seedRevenueConfig();
    } catch (seedErr) {
      console.warn('⚠️ RevenueConfig seeder warning (non-fatal):', seedErr.message);
    }

    // Backfill refund-composition fields onto any RevenueConfig docs saved
    // before the Refund Policy admin page existed (idempotent — see script).
    try {
      await migrateRefundPolicy();
    } catch (migrateErr) {
      console.warn('⚠️ RefundPolicy migration warning (non-fatal):', migrateErr.message);
    }

    // Auto-seed SystemConfig on first boot (idempotent — safe to call every restart).
    // See backend/scripts/seedSystemConfig.js for why this is required, not optional —
    // admin.service.js's own getSettings() already expects exactly one document to exist.
    try {
      await seedSystemConfig();
    } catch (seedErr) {
      console.warn('⚠️ SystemConfig seeder warning (non-fatal):', seedErr.message);
    }
  } catch (error) {
    console.error(`❌ Database Connection Error: ${error.message}`);
    process.exit(1);
  }
};

export default connectDB;