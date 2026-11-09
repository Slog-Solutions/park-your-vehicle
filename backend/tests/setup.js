// backend/tests/setup.js
// Global test setup: starts MongoMemoryServer from D:\mongodb-binaries, sets env vars, tears down after all tests
import fs from 'fs';
import path from 'path';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let mongod;
let currentInstanceDbPath;

// Use D: drive for downloaded binary cache and runtime dbPath where 340+ GB is available
const downloadDir = fs.existsSync('D:\\')
  ? 'D:\\mongodb-binaries'
  : path.resolve(process.cwd(), '.mongodb-binaries');

const dbPathDir = fs.existsSync('D:\\')
  ? 'D:\\mongodb-data-temp'
  : path.resolve(process.cwd(), '.mongodb-data-temp');

if (!fs.existsSync(dbPathDir)) {
  fs.mkdirSync(dbPathDir, { recursive: true });
}

process.env.MONGOMS_DOWNLOAD_DIR = downloadDir;
process.env.MONGOMS_VERSION = '7.0.14';

// Load test environment variables before anything else
process.env.JWT_SECRET = 'test_jwt_secret_for_testing_only_minimum_32_chars_long_enough';
process.env.ACCESS_TOKEN_EXPIRES_IN = '15m';
process.env.REFRESH_TOKEN_EXPIRES_IN = '7d';
process.env.NODE_ENV = 'test';
process.env.RAZORPAY_KEY_ID = 'rzp_test_placeholder';
process.env.RAZORPAY_KEY_SECRET = 'test_key_secret_placeholder_32chars';
process.env.RAZORPAY_WEBHOOK_SECRET = 'test_webhook_secret_placeholder';
process.env.CORS_ORIGINS = 'http://localhost:5173';
// Silence noisy services in tests
process.env.DISABLE_REDIS = 'true';
process.env.DISABLE_BULLMQ = 'true';

beforeAll(async () => {
  currentInstanceDbPath = path.join(dbPathDir, `db_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`);
  fs.mkdirSync(currentInstanceDbPath, { recursive: true });

  mongod = await MongoMemoryServer.create({
    binary: {
      downloadDir,
      version: '7.0.14',
    },
    instance: {
      dbPath: currentInstanceDbPath,
      launchTimeout: 60000,
    },
    spawn: {
      timeout: 60000,
    },
  });
  const uri = mongod.getUri();
  process.env.MONGODB_URI = uri;

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(uri);
  }
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
  if (currentInstanceDbPath && fs.existsSync(currentInstanceDbPath)) {
    try {
      fs.rmSync(currentInstanceDbPath, { recursive: true, force: true });
    } catch {}
  }
});

// Clear all collections between tests to keep them isolated
afterEach(async () => {
  if (mongoose.connection.readyState !== 0) {
    const collections = mongoose.connection.collections;
    for (const key in collections) {
      await collections[key].deleteMany({});
    }
  }
});
