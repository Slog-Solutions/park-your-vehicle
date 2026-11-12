// backend/scripts/backfillParkingId.js
// ────────────────────────────────────────────────────────────────────
// One-time backfill for ParkingSpace.parkingId — the new human-facing
// unique ID (e.g. "PYV-7F3K9A"), added alongside the Vehicle Tracker admin
// page so parking spaces can be found/typed/read-aloud without a Mongo
// ObjectId. New documents get one automatically via the schema's
// pre('validate') hook (see models/ParkingSpace.js) — this script only
// covers documents that existed before that hook did.
//
// Content-idempotent (unlike migrateLegacySettlements.js, this field has no
// schema default, so "missing" unambiguously means "not yet backfilled" —
// no separate SystemConfig done-flag needed): every run only touches
// documents where parkingId is still unset, so it's safe to call on every
// boot forever, and safe to re-run manually if interrupted mid-way.
//
// Usage:
//   node backend/scripts/backfillParkingId.js
//   (also auto-run on every boot from config/db.js — see there)
// ────────────────────────────────────────────────────────────────────
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import ParkingSpace, { generateParkingId } from '../models/ParkingSpace.js';
import { logger } from '../utils/logger.js';

dotenv.config();

export async function backfillParkingId() {
  const pending = await ParkingSpace.find({ parkingId: { $exists: false } })
    .select('_id')
    .lean();

  if (!pending.length) {
    logger.info('  ℹ️  All parking spaces already have a parkingId — no changes.');
    return { backfilled: 0 };
  }

  // Track codes assigned within this run too, not just what's already in the
  // DB — two docs in the same batch could otherwise generate the same code
  // and both pass an exists-check that ran before either was saved.
  const usedThisRun = new Set(
    (await ParkingSpace.find({ parkingId: { $exists: true } }).select('parkingId -_id').lean())
      .map((d) => d.parkingId)
  );

  let backfilled = 0;
  for (const { _id } of pending) {
    let code;
    do {
      code = generateParkingId();
    } while (usedThisRun.has(code));
    usedThisRun.add(code);

    // updateOne bypasses the pre('validate') hook (Mongoose hooks only run
    // on .save()/.create()), which is exactly what we want here — this
    // script IS the assignment, not a second generator racing the hook.
    //
    // overwriteImmutable is REQUIRED: Mongoose silently strips `immutable:
    // true` paths (see models/ParkingSpace.js) from query-style updates
    // unless told otherwise — without this, updateOne "succeeds" (matches
    // the doc, no error) but $set.parkingId is dropped before it ever
    // reaches MongoDB, so nothing is actually persisted. Caught by the
    // idempotency test: a second run kept finding the same docs "pending".
    await ParkingSpace.updateOne({ _id }, { $set: { parkingId: code } }, { overwriteImmutable: true });
    backfilled++;
  }

  logger.info(`  ✅ Backfilled parkingId onto ${backfilled} pre-existing parking space(s).`);
  return { backfilled };
}

// Allow `node backend/scripts/backfillParkingId.js` standalone, same as the
// other one-off scripts in this folder.
if (import.meta.url === `file://${process.argv[1]}`) {
  mongoose
    .connect(process.env.MONGODB_URI)
    .then(async () => {
      await backfillParkingId();
      await mongoose.disconnect();
      process.exit(0);
    })
    .catch((err) => {
      logger.error('❌ backfillParkingId failed:', err);
      process.exit(1);
    });
}
