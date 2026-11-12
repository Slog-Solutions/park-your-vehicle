import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { initMongoProfiler } from '../services/mongoProfiler.service.js';
import { seedRevenueConfig } from '../scripts/seedRevenueConfig.js';
import { seedSystemConfig } from '../scripts/seedSystemConfig.js';
import { migrateRefundPolicy } from '../scripts/migrateRefundPolicy.js';
import { migrateLegacySettlements } from '../scripts/migrateLegacySettlements.js';
import { migrateWithdrawalHoldPeriod } from '../scripts/migrateWithdrawalHoldPeriod.js';
import { backfillParkingId } from '../scripts/backfillParkingId.js';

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
    // Initialize Mongoose APM Command Profiler for slow-query tracking
    initMongoProfiler(mongoose.connection);

    const conn = await mongoose.connect(mongoUri, {
      monitorCommands: true,
      maxPoolSize: 10,
      minPoolSize: 0,
      maxIdleTimeMS: 30000,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
      // The driver's default waitQueueTimeoutMS is 0, i.e. WAIT FOREVER for
      // a free pool connection. That is what turns a 1.15s throttle into the
      // observed 10s / 20s / 60s response times: once every pooled
      // connection is busy waiting on the throttled cluster, each new
      // request silently queues behind them with no deadline, and latency
      // compounds instead of failing. A bounded wait makes the request fail
      // in ~10s with a real error the caller can surface, instead of hanging
      // a browser tab for a minute — and stops one slow endpoint from
      // dragging every other route down with it.
      waitQueueTimeoutMS: 10000,
      appName: `pyv-backend-${process.env.NODE_ENV || 'dev'}`,
    });

    console.log(`✅ MongoDB Connected: ${conn.connection.host} (Pool Size: 10)`);

    // Run boot seeders & idempotent migrations concurrently to avoid sequential Atlas round-trip delays
    await Promise.allSettled([
      seedRevenueConfig().catch((e) => console.warn('⚠️ RevenueConfig seeder (non-fatal):', e.message)),
      migrateRefundPolicy().catch((e) => console.warn('⚠️ RefundPolicy migration (non-fatal):', e.message)),
      migrateWithdrawalHoldPeriod().catch((e) => console.warn('⚠️ Withdrawal hold period (non-fatal):', e.message)),
      seedSystemConfig().catch((e) => console.warn('⚠️ SystemConfig seeder (non-fatal):', e.message)),
      migrateLegacySettlements().catch((e) => console.warn('⚠️ Legacy settlement cutover (non-fatal):', e.message)),
      backfillParkingId().catch((e) => console.warn('⚠️ ParkingId backfill (non-fatal):', e.message)),
    ]);
  } catch (error) {
    console.error(`❌ Database Connection Error: ${error.message}`);
    process.exit(1);
  }
};

export default connectDB;