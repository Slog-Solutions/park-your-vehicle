// backend/scripts/migrateLegacySettlements.js
// ────────────────────────────────────────────────────────────────────
// One-time go-live migration for the Payout Settlement system.
//
// WHY THIS EXISTS:
//
// Booking.settlement.status defaults to 'unsettled' via the schema — so
// every booking that has EVER been completed+paid, including years of
// history already paid out under the old weekly-payout flow
// (PayoutSettlement docs with payoutType 'single'/'weekly_bulk'), would
// look unsettled to the new booking-level payout flow. The first real
// "Payout Selected Vendors" click would try to re-pay every vendor for
// their entire history — money already sent once.
//
// This migration draws a line: every booking that is status:'completed' +
// paymentStatus:'paid' + settlement.status:'unsettled' AT THE MOMENT THIS
// RUNS gets marked settled under one synthetic batch, payoutType
// 'legacy_cutover', with settledAmount 0 (no real payout — this is a
// bookkeeping marker, not a transaction). From that instant forward, only
// NEWLY completed+paid bookings are 'unsettled' and eligible for real
// payout runs. This is Option A from the design discussion: a clean
// cutover, not a reconciliation against historical PayoutSettlement
// records (Option B) and not an attempt to actually re-pay outstanding
// history (Option C).
//
// RUNS EXACTLY ONCE, guarded by SystemConfig.legacySettlementMigrationDoneAt
// — NOT idempotent-by-content like migrateRefundPolicy.js. After go-live,
// new completed+paid bookings MUST stay unsettled so the real payout flow
// can claim them; a content-based idempotency check (e.g. "skip bookings
// that already have settlement.status set") would wrongly re-settle
// every booking on every boot forever, since 'unsettled' IS the schema
// default and therefore always "already set".
//
// Usage:
//   node backend/scripts/migrateLegacySettlements.js
//   (also auto-run once from config/db.js on every boot — see there; the
//   SystemConfig guard makes repeat boots into fast no-ops)
// ────────────────────────────────────────────────────────────────────
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Booking from '../models/Booking.js';
import PayoutSettlement from '../models/PayoutSettlement.js';
import SystemConfig from '../models/SystemConfig.js';

dotenv.config();

export async function migrateLegacySettlements() {
  const config = await SystemConfig.findOne();
  if (config?.legacySettlementMigrationDoneAt) {
    console.log(
      `  ℹ️  Legacy settlement cutover already ran at ${config.legacySettlementMigrationDoneAt.toISOString()} — no changes.`
    );
    return { migrated: 0, alreadyDone: true };
  }

  const now = new Date();
  const eligibleMatch = {
    status: 'completed',
    paymentStatus: 'paid',
    'settlement.status': 'unsettled',
  };

  const eligibleCount = await Booking.countDocuments(eligibleMatch);
  if (eligibleCount === 0) {
    console.log('  ℹ️  No pre-existing completed+paid bookings found — marking cutover done with nothing to migrate.');
    await SystemConfig.updateOne({}, { $set: { legacySettlementMigrationDoneAt: now } }, { upsert: true });
    return { migrated: 0, alreadyDone: false };
  }

  // Distinct vendors touched, purely for the log line / operator visibility —
  // not used for eligibility.
  const vendorIds = await Booking.distinct('providerId', eligibleMatch);

  const settlement = await PayoutSettlement.create({
    // No single seller — this batch spans every vendor with pre-existing
    // history. `seller` is `required: true` on the schema; ObjectId(0) is
    // the conventional "no specific owner" sentinel used nowhere else in
    // this collection, so it can never collide with a real user id.
    seller: new mongoose.Types.ObjectId('000000000000000000000000'),
    amount: 0,
    grossRevenue: 0,
    commissionPercent: 0,
    commissionAmount: 0,
    netAmount: 0,
    periodStart: new Date(0),
    periodEnd: now,
    status: 'paid',
    paymentMethod: 'system',
    referenceId: 'legacy-cutover',
    batchId: `legacy-cutover-${now.toISOString().slice(0, 10)}`,
    payoutType: 'legacy_cutover',
    note: `Automated go-live cutover — marks ${eligibleCount} pre-existing booking(s) across ${vendorIds.length} vendor(s) as already settled (already paid out under the previous weekly-payout flow). Not a real transaction.`,
    cutoffAt: now,
    windowLabel: 'legacy_cutover',
    bookingCount: eligibleCount,
    paidAt: now,
    confirmedAt: now,
  });

  const result = await Booking.updateMany(eligibleMatch, {
    $set: {
      'settlement.status': 'settled',
      'settlement.settlementId': settlement._id,
      'settlement.claimedAt': now,
      'settlement.settledAt': now,
      'settlement.settledAmount': 0,
    },
  });

  await SystemConfig.updateOne({}, { $set: { legacySettlementMigrationDoneAt: now } }, { upsert: true });

  console.log(
    `  ✅ Legacy settlement cutover: marked ${result.modifiedCount} booking(s) across ${vendorIds.length} vendor(s) as settled (batch ${settlement.batchId}).`
  );
  return { migrated: result.modifiedCount, alreadyDone: false, batchId: settlement.batchId };
}

// ── Standalone CLI runner ─────────────────────────────────────────
const isMain = process.argv[1]?.includes('migrateLegacySettlements');
if (isMain) {
  (async () => {
    try {
      await mongoose.connect(process.env.MONGODB_URI);
      console.log('🌱 Running legacy settlement cutover...');
      const res = await migrateLegacySettlements();
      console.log(`🌱 Done.`, res);
    } catch (err) {
      console.error('❌ Migration error:', err);
    } finally {
      await mongoose.connection.close();
    }
  })();
}

export default migrateLegacySettlements;
