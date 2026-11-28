// backend/tests/setup.js
// Global test setup: sets env vars for all tests and connects DB-backed suites to MongoMemoryServer
import fs from 'fs';
import path from 'path';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let mongod;
let currentInstanceDbPath;

function canReadDir(dirPath) {
  try {
    fs.accessSync(dirPath, fs.constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

function canWriteDir(dirPath) {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    const probe = path.join(dirPath, `.probe_${process.pid}_${Date.now()}`);
    fs.mkdirSync(probe);
    fs.rmSync(probe, { recursive: true, force: true });
    return true;
  } catch {
    return false;
  }
}

// Prefer pre-cached D:\ binary when accessible; otherwise fall back to workspace cache
const downloadDir =
  process.env.MONGOMS_DOWNLOAD_DIR ||
  (fs.existsSync('D:\\mongodb-binaries') && canReadDir('D:\\mongodb-binaries')
    ? 'D:\\mongodb-binaries'
    : path.resolve(process.cwd(), '.mongodb-binaries'));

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

function testRequiresMongo() {
  const rawPath = (typeof expect !== 'undefined' && expect.getState?.().testPath) || '';
  const normalized = rawPath.replace(/\\/g, '/');
  if (normalized.endsWith('/bookingWorkflow.e2e.test.js')) {
    return false;
  }
  return normalized.includes('/tests/integration/') || normalized.endsWith('/models.test.js');
}

beforeAll(async () => {
  if (!testRequiresMongo()) {
    return;
  }

  // Reuse shared MongoMemoryServer started by tests/globalSetup.js when available,
  // isolating each concurrent Vitest worker into its own database so files can run in parallel.
  if (process.env.VITEST_SHARED_MONGO === '1' && process.env.MONGODB_URI) {
    if (mongoose.connection.readyState === 0) {
      const workerId = process.env.VITEST_POOL_ID || process.env.VITEST_WORKER_ID || String(process.pid);
      await mongoose.connect(process.env.MONGODB_URI, {
        dbName: `parkfinder_test_w_${workerId}`,
      });
    }
    return;
  }

  const dbPathDir =
    process.env.MONGOMS_DB_PATH ||
    (fs.existsSync('D:\\') && canWriteDir('D:\\mongodb-data-temp')
      ? 'D:\\mongodb-data-temp'
      : path.resolve(process.cwd(), '.mongodb-data-temp'));

  fs.mkdirSync(dbPathDir, { recursive: true });
  currentInstanceDbPath = path.join(
    dbPathDir,
    `db_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
  );
  fs.mkdirSync(currentInstanceDbPath, { recursive: true });

  mongod = await MongoMemoryServer.create({
    binary: {
      downloadDir,
      version: '7.0.14',
    },
    // No `spawn: { timeout }`: that caps the mongod's whole lifetime (SIGTERM after N ms), not startup.
    instance: {
      dbPath: currentInstanceDbPath,
      launchTimeout: 60000,
    },
  });
  const uri = mongod.getUri();
  process.env.MONGODB_URI = uri;

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(uri);
  }
});

afterAll(async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongod) {
    await mongod.stop();
    mongod = undefined;
  }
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
