import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { seedRevenueConfig } from '../scripts/seedRevenueConfig.js';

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
  } catch (error) {
    console.error(`❌ Database Connection Error: ${error.message}`);
    process.exit(1);
  }
};

export default connectDB;