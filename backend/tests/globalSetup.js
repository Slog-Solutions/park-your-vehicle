// backend/tests/globalSetup.js
// Starts a single shared MongoMemoryServer once per Vitest run when DB-backed suites are included.
import fs from 'fs';
import path from 'path';
import { MongoMemoryServer } from 'mongodb-memory-server';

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

function runNeedsMongo() {
  if (process.env.VITEST_SKIP_MONGO === '1') return false;
  const args = process.argv.slice(2).map((a) => a.replace(/\\/g, '/'));
  // Explicit exclude of models.test.js with tests/unit means pure unit run
  if (args.includes('tests/unit') && args.some((a) => a.includes('models.test.js'))) {
    const idx = args.findIndex((a) => a === '--exclude');
    if (idx !== -1) return false;
  }
  return args.some(
    (a) =>
      a === 'tests' ||
      a === 'tests/unit' ||
      a.includes('integration') ||
      a.endsWith('models.test.js')
  );
}

let mongod;
let dbPath;

export async function setup() {
  if (!runNeedsMongo()) {
    return;
  }

  const downloadDir =
    process.env.MONGOMS_DOWNLOAD_DIR ||
    (fs.existsSync('D:\\mongodb-binaries') && canReadDir('D:\\mongodb-binaries')
      ? 'D:\\mongodb-binaries'
      : path.resolve(process.cwd(), '.mongodb-binaries'));

  const dbPathBase =
    process.env.MONGOMS_DB_PATH ||
    (fs.existsSync('D:\\') && canWriteDir('D:\\mongodb-data-temp')
      ? 'D:\\mongodb-data-temp'
      : path.resolve(process.cwd(), '.mongodb-data-temp'));

  fs.mkdirSync(dbPathBase, { recursive: true });
  dbPath = path.join(dbPathBase, `db_shared_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  fs.mkdirSync(dbPath, { recursive: true });

  process.env.MONGOMS_DOWNLOAD_DIR = downloadDir;
  process.env.MONGOMS_VERSION = '7.0.14';

  mongod = await MongoMemoryServer.create({
    binary: {
      downloadDir,
      version: '7.0.14',
    },
    // NOTE: do NOT pass `spawn: { timeout }` here. Node's child_process `timeout` is a lifetime cap
    // (SIGTERM after N ms), so it killed this shared mongod 60s into the run and every
    // integration suite still running after that saw ECONNREFUSED. `launchTimeout` is the
    // startup-only limit and is the one we want.
    instance: {
      dbPath,
      launchTimeout: 60000,
    },
  });

  process.env.MONGODB_URI = mongod.getUri();
  process.env.VITEST_SHARED_MONGO = '1';
}

export async function teardown() {
  if (mongod) {
    await mongod.stop();
    mongod = undefined;
  }
  if (dbPath && fs.existsSync(dbPath)) {
    try {
      fs.rmSync(dbPath, { recursive: true, force: true });
    } catch {}
  }
}

