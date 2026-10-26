// backend/scripts/verify-systemconfig-fix.mjs
//
// Standalone, benchmark-independent proof that the P0 fix in
// availabilityService.js's resolveReserve() actually eliminated the repeated
// SystemConfig.findOne() calls — against the REAL dev database, no HTTP
// server, no autocannon. Counts real query invocations by wrapping
// SystemConfig.findOne with a counter, then runs the same
// parkingSearch.service.getParkingSpaces() call path that GET /api/parking
// uses, and the same parking.service.getParkingSpaceById() path that
// GET /api/parking/:id uses.
//
// Run:  node backend/scripts/verify-systemconfig-fix.mjs
//
// Exits non-zero if SystemConfig.findOne is called more than once per
// top-level operation, so this is also usable as a regression guard (e.g. in
// CI) — not just a one-off report.

import 'dotenv/config';
import mongoose from 'mongoose';
import SystemConfig from '../models/SystemConfig.js';
import parkingSearchService from '../services/parkingSearch.service.js';
import * as parkingService from '../services/parking.service.js';
import ParkingSpace from '../models/ParkingSpace.js';
import '../models/User.js'; // registers the model .populate('owner', 'name') needs

function wrapCounter(obj, method) {
  const original = obj[method].bind(obj);
  let count = 0;
  obj[method] = (...args) => {
    count += 1;
    return original(...args);
  };
  return {
    restore: () => { obj[method] = original; },
    count: () => count,
    reset: () => { count = 0; },
  };
}

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected. Verifying SystemConfig query-count fix against the real dev DB.\n');

  const counter = wrapCounter(SystemConfig, 'findOne');
  let failed = false;

  // ── GET /api/parking path ──────────────────────────────────────────
  counter.reset();
  const searchResult = await parkingSearchService.getParkingSpaces({
    query: { page: '1', limit: '10' },
    protocol: 'http',
    host: 'localhost:5000',
  });
  const searchCalls = counter.count();
  const itemCount = searchResult?.data?.length ?? 0;
  console.log(`GET /api/parking  (${itemCount} items returned)`);
  console.log(`  SystemConfig.findOne() calls: ${searchCalls}`);
  console.log(`  Expected: at most 1 (was ~${1 + itemCount * 4} before the fix, for this page size)`);
  if (searchCalls > 1) {
    console.error('  FAIL: SystemConfig is still being queried more than once per search request.');
    failed = true;
  } else {
    console.log('  PASS');
  }

  // ── GET /api/parking/:id path ──────────────────────────────────────
  const oneSpace = await ParkingSpace.findOne({ isDeleted: { $ne: true } }).lean();
  if (oneSpace) {
    counter.reset();
    await parkingService.getParkingSpaceById({
      id: oneSpace._id.toString(),
      protocol: 'http',
      host: 'localhost:5000',
    });
    const detailCalls = counter.count();
    console.log(`\nGET /api/parking/:id  (id=${oneSpace._id})`);
    console.log(`  SystemConfig.findOne() calls: ${detailCalls}`);
    console.log('  Expected: at most 1 (was ~4 before the fix — 1 top-level + 3 more inside getAvailability(), once per vehicle type)');
    if (detailCalls > 1) {
      console.error('  FAIL: SystemConfig is still being queried more than once per detail request.');
      failed = true;
    } else {
      console.log('  PASS');
    }
  } else {
    console.log('\nGET /api/parking/:id — skipped, no non-deleted ParkingSpace found to test against.');
  }

  counter.restore();
  await mongoose.disconnect();

  console.log(failed ? '\nRESULT: FAIL' : '\nRESULT: PASS — SystemConfig N+1 fix verified against the live dev DB.');
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error('Verification script error:', err);
  process.exit(1);
});
