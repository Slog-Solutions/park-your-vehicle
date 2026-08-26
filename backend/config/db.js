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

    // Pool sizing measured against the live cluster, not guessed:
    //
    //   cluster-wide query rate : 1.6 /sec
    //   cluster-wide write rate : 0.01 /sec
    //   avg command latency     : ~1.15 s (M0 throttling — see below)
    //
    // Required concurrency is therefore ~2 in-flight operations
    // (1.6/sec x 1.15s). A pool of 50 PER PROCESS was ~25x oversized, and
    // that cost is not free: this Atlas M0 cluster is shared by ~10
    // separate databases/projects (arc_museum, hireportal, quickaccess,
    // dbrau_ai_platform, farmflow, ParkingSupport, ... alongside this
    // app's `test` db) and was measured at 435 of its 500 connections
    // already in use, with only 65 left. Every process running this
    // service (prod PM2 workers + dev + any local machine) was reserving
    // up to 50 of those, plus holding 5 open permanently via minPoolSize.
    // Once the cluster hits 500, new connections are REFUSED — which is
    // what "all the endpoints are down" looks like from the outside.
    //
    // minPoolSize 0 + maxIdleTimeMS lets idle connections be released
    // back to the shared cluster instead of being held hostage by an
    // idle dev box. appName makes each process attributable in Atlas's
    // own connection metrics, so this is measurable next time instead of
    // guessed at.
    const conn = await mongoose.connect(mongoUri, {
      maxPoolSize: 10,
      minPoolSize: 0,
      maxIdleTimeMS: 30000,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
      appName: `pyv-backend-${process.env.NODE_ENV || 'dev'}`,
    });

    console.log(`✅ MongoDB Connected: ${conn.connection.host} (Pool Size: 10)`);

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