// backend/services/payoutSettlement.service.js
// ────────────────────────────────────────────────────────────────────
// Payout Settlement — the booking-level replacement for the old
// period-based weekly payout flow (getWeeklyPayoutPreviewRows &co,
// payout.service.js), which re-derived commission from a flat
// `commissionPercent` query param instead of reading each booking's own
// financialBreakdown.vendorNetEarning (already computed once, correctly,
// by the 4-tier revenue engine — see revenue.service.js). That meant two
// sources of truth that silently disagreed whenever a vendor had a
// custom commission rule, and a `sumRevenue({sellerId})` with no period
// bound that recomputed "pending amount" as all-time-revenue minus
// all-time-payouts on every single page load.
//
// This flow settles individual BOOKINGS, not time periods:
//   - Payable amount is ALWAYS zeroIfRefunded('$financialBreakdown.
//     vendorNetEarning') — the exact same shared expression the Seller &
//     Vendor Reports page and the Payment Operations ledger already read.
//     Never re-derived from a percentage here.
//   - Every booking carries its own settlement.status (unsettled |
//     processing | settled) — a backdated booking can never fall through
//     a period boundary the way period-match settlements could.
//   - Two-phase: `process` atomically CLAIMS eligible bookings and creates
//     a 'processing' PayoutSettlement per vendor (sharing one batchId across
//     the whole run) before any money is confirmed sent; `confirm` finalizes
//     to 'paid' once the admin has actually sent the transfer; `cancel`
//     releases the claim back to 'unsettled' if something goes wrong before
//     confirmation. See docs/payout-settlement-design (design conversation)
//     for the full rationale.
//
// Claim-then-sum, never sum-then-claim: two admins triggering a payout for
// the same vendor at the same moment must never both pay the same booking.
// The claim (`updateMany` matching `settlement.status:'unsettled'`) happens
// FIRST; the total is computed only from what was actually, atomically,
// claimed. A racing second claim matches zero rows and produces a ₹0 / empty
// settlement for that vendor, not a double payment. withLock() below is an
// additional per-vendor guard on top of that atomicity, not a substitute
// for it — the correctness ultimately rests on the updateMany filter.
// ────────────────────────────────────────────────────────────────────
import mongoose from 'mongoose';
import crypto from 'crypto';
import Booking from '../models/Booking.js';
import User from '../models/User.js';
import ParkingSpace from '../models/ParkingSpace.js';
import PayoutSettlement from '../models/PayoutSettlement.js';
import CaptainProfile from '../models/CaptainProfile.model.js';
import { withLock } from './lockService.js';
import { roundMoney } from './payout.service.js';
import { resolveRevenueConfig } from './revenue.service.js';
import {
  REFUND_AMOUNT_EXPR,
  zeroIfRefunded,
} from '../helpers/refundAggregationExpr.helper.js';

const toObjectId = (id) => new mongoose.Types.ObjectId(id);

// A query FILTER for "eligible to be claimed" — deliberately NOT
// `{ 'settlement.status': 'unsettled' }`. MongoDB queries match stored
// field values, not Mongoose schema `default:`s for fields that were
// never written — every booking that existed before the `settlement`
// field was added to the schema has NO `settlement` field at all, not
// even the literal string 'unsettled'. A plain equality filter matched
// zero of them (confirmed live: 978 real bookings, 0 matches), which
// silently no-op'd the legacy cutover migration AND made every real
// payout preview/process call find nothing to settle. `$nin` treats a
// missing field the same as any other value not in the list — it
// matches "the field is either the literal string 'unsettled', or
// doesn't exist yet", which is the actually-intended "not yet claimed or
// settled" semantics. Never use a plain `'settlement.status': 'unsettled'`
// filter anywhere in this file — only as a `$set` value when WRITING it.
const UNSETTLED_FILTER = { 'settlement.status': { $nin: ['processing', 'settled'] } };

/**
 * How long after checkout a booking must sit before it's settleable —
 * RevenueConfig.withdrawalRule.holdPeriodHours (backend/models/RevenueConfig.js),
 * resolved through the same cached 4-tier resolver revenue.service.js uses
 * everywhere else (60s TTL, invalidated on save via
 * invalidateRevenueConfigCache()). Global tier only — see this file's own
 * design note in resolveWindow() below for why a per-vendor hold isn't
 * supported here.
 *
 * This field existed long before this file used it: it was already
 * editable in the superadmin UI (PaymentManagementHub's "Settlement Hold"
 * card) but had never been read by any settlement logic — changing it did
 * nothing. Default is 0 (settle immediately); raise it if same-day
 * cancellations turn out to need more buffer than the two-phase
 * claim→confirm flow already provides.
 */
async function resolveHoldHours() {
  const config = await resolveRevenueConfig({});
  const hours = Number(config?.withdrawalRule?.holdPeriodHours);
  return Number.isFinite(hours) && hours > 0 ? hours : 0;
}

/**
 * Resolves a settlement run's date range. The cutoff (upper bound) is
 * "now, minus the configured hold" — with the default hold of 0 hours,
 * that's simply "now": a booking is settleable the moment it's completed
 * and paid. A non-zero hold delays same-day cancellations from being
 * locked into a payout before they've had time to resolve (refunds zero
 * vendor earning at READ time, but money already wired out cannot be
 * un-wired) — see resolveHoldHours() above for where that setting lives.
 *
 * `window` picks how far back a run reaches: 'Nd' (e.g. '3d', '7d') means
 * exactly what it says on the tin — settle whatever unsettled transactions
 * happened in the PAST N DAYS, i.e. a rolling recent sweep. Pick '3d' for a
 * quick catch-up sweep of the last few days, '30d'/'all' to sweep up
 * anything further back that an earlier, smaller-window run left behind
 * (a booking older than whatever window you've been running does NOT get
 * auto-included by a later small-window run — 'all' is how you reach it).
 */
function resolveWindow({ window, from, to, holdHours }) {
  const cutoff = new Date(Date.now() - Math.max(0, holdHours || 0) * 60 * 60 * 1000);

  if (window === 'custom') {
    if (!from) {
      const err = new Error("'from' date is required for a custom window");
      err.status = 400;
      throw err;
    }
    const rangeStart = new Date(from);
    if (Number.isNaN(rangeStart.getTime())) {
      const err = new Error(`Invalid 'from' date: ${from}`);
      err.status = 400;
      throw err;
    }
    // Never allow settling past today's own cutoff, even if the caller
    // passes a later `to` — the cutoff is the platform's own clock, not
    // a client-suppliable value.
    let rangeEnd = to ? new Date(to) : cutoff;
    if (Number.isNaN(rangeEnd.getTime()) || rangeEnd > cutoff) rangeEnd = cutoff;
    return { cutoff: rangeEnd, rangeStart, windowLabel: 'custom' };
  }

  if (window === 'all' || !window) {
    return { cutoff, rangeStart: null, windowLabel: 'all' };
  }

  // Any 'Nd' shape (e.g. '3d', '4d', '7d', '14d') — generalized rather than
  // a fixed {3d,7d} lookup so it can match any per-vendor
  // payoutSettings.scheduleDays value (1-30, admin-configurable), not just
  // two hardcoded presets.
  const daysMatch = /^(\d+)d$/.exec(window);
  if (!daysMatch) {
    const err = new Error(`Unknown window '${window}' — expected 'Nd' (e.g. '3d', '7d'), 'all', or 'custom'`);
    err.status = 400;
    throw err;
  }
  const days = parseInt(daysMatch[1], 10);
  if (days < 1 || days > 30) {
    const err = new Error('Window days must be between 1 and 30');
    err.status = 400;
    throw err;
  }
  // "Nd" = the past N days, a rolling window ending at today's cutoff — see
  // this function's own doc-comment above. A booking older than N days is
  // simply not part of THIS run; it's still sitting there `unsettled` and
  // a later 'all' (or a large enough Nd) run picks it up same as ever.
  return { cutoff, rangeStart: new Date(cutoff.getTime() - days * 24 * 60 * 60 * 1000), windowLabel: window };
}

function createdAtRangeMatch(cutoff, rangeStart) {
  return rangeStart ? { $gte: rangeStart, $lt: cutoff } : { $lt: cutoff };
}

/**
 * Preview only — no writes. Shows exactly what a `process` call with the
 * same inputs would claim, so the superadmin sees the total before
 * committing to anything.
 */
export const previewSettlement = async ({ vendorIds, all, window, from, to }) => {
  if (!all && (!Array.isArray(vendorIds) || vendorIds.length === 0)) {
    const err = new Error('Provide vendorIds, or set all:true');
    err.status = 400;
    throw err;
  }

  const holdHours = await resolveHoldHours();
  const { cutoff, rangeStart, windowLabel } = resolveWindow({ window, from, to, holdHours });

  const match = {
    status: 'completed',
    paymentStatus: 'paid',
    ...UNSETTLED_FILTER,
    createdAt: createdAtRangeMatch(cutoff, rangeStart),
    ...(all ? {} : { providerId: { $in: vendorIds.map(toObjectId) } }),
  };

  const rows = await Booking.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$providerId',
        bookingCount: { $sum: 1 },
        // zeroIfRefunded guards against a booking that was refunded
        // AFTER completion but before this payout run — it must never
        // be counted as payable to the vendor regardless of the stored
        // vendorNetEarning snapshot.
        payableAmount: { $sum: zeroIfRefunded('$financialBreakdown.vendorNetEarning') },
        refundedWithinWindow: { $sum: { $cond: [{ $gt: [REFUND_AMOUNT_EXPR, 0] }, 1, 0] } },
      },
    },
    {
      $lookup: {
        from: User.collection.name,
        localField: '_id',
        foreignField: '_id',
        as: 'vendor',
      },
    },
    { $unwind: { path: '$vendor', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        vendorId: '$_id',
        vendorName: { $ifNull: ['$vendor.name', 'Unknown Vendor'] },
        vendorEmail: { $ifNull: ['$vendor.email', ''] },
        vendorPhone: { $ifNull: ['$vendor.phone', ''] },
        bookingCount: 1,
        payableAmount: { $round: ['$payableAmount', 2] },
        refundedWithinWindow: 1,
      },
    },
    { $sort: { payableAmount: -1 } },
  ]);

  const grandTotal = roundMoney(rows.reduce((sum, r) => sum + r.payableAmount, 0));
  const totalBookings = rows.reduce((sum, r) => sum + r.bookingCount, 0);

  return {
    cutoff,
    rangeStart,
    windowLabel,
    rows,
    grandTotal,
    vendorCount: rows.length,
    totalBookings,
  };
};

/**
 * Claims and settles (to 'processing') every eligible booking for the
 * given vendors (or every vendor with eligible bookings, if `all`).
 * Processed sequentially per vendor — this is an infrequent, admin-
 * triggered bulk action, not a request-path hot loop, so simplicity and
 * correctness win over parallelizing across vendors.
 */
export const processSettlement = async ({ vendorIds, all, window, from, to, note, paymentMethod, user }) => {
  if (!all && (!Array.isArray(vendorIds) || vendorIds.length === 0)) {
    const err = new Error('Provide vendorIds, or set all:true');
    err.status = 400;
    throw err;
  }

  const holdHours = await resolveHoldHours();
  const { cutoff, rangeStart, windowLabel } = resolveWindow({ window, from, to, holdHours });
  const rangeMatch = createdAtRangeMatch(cutoff, rangeStart);

  let targetVendorIds;
  if (all) {
    targetVendorIds = await Booking.distinct('providerId', {
      status: 'completed',
      paymentStatus: 'paid',
      ...UNSETTLED_FILTER,
      createdAt: rangeMatch,
      providerId: { $ne: null },
    });
  } else {
    targetVendorIds = vendorIds.map(toObjectId);
  }

  if (targetVendorIds.length === 0) {
    const err = new Error('No vendors have eligible unsettled bookings in this window');
    err.status = 400;
    throw err;
  }

  const batchId = `payout-${cutoff.toISOString().slice(0, 10)}-${crypto.randomBytes(4).toString('hex')}`;
  const now = new Date();
  const settlements = [];
  const skipped = [];

  for (const vendorId of targetVendorIds) {
    const result = await withLock(`payout-settlement:${vendorId}`, 30000, async () => {
      const eligibleMatch = {
        providerId: vendorId,
        status: 'completed',
        paymentStatus: 'paid',
        ...UNSETTLED_FILTER,
        createdAt: rangeMatch,
      };

      // Shell created BEFORE the claim so there's a real _id to stamp onto
      // claimed bookings. Starts at amount:0 — filled in once we know
      // exactly what was claimed, never estimated in advance.
      const shell = await PayoutSettlement.create({
        seller: vendorId,
        amount: 0,
        grossRevenue: 0,
        commissionPercent: 0,
        commissionAmount: 0,
        netAmount: 0,
        periodStart: rangeStart || new Date(0),
        periodEnd: cutoff,
        status: 'processing',
        paymentMethod: paymentMethod || 'manual',
        batchId,
        payoutType: 'booking_batch',
        note: note || null,
        cutoffAt: cutoff,
        windowLabel,
        bookingCount: 0,
        paidBy: user._id,
        paidAt: null,
      });

      // THE atomic claim. Only rows still 'unsettled' at this exact
      // instant match — a concurrent claim (another admin, or this same
      // vendor appearing in two overlapping runs) can never double-claim
      // the same booking.
      const claim = await Booking.updateMany(eligibleMatch, {
        $set: {
          'settlement.status': 'processing',
          'settlement.settlementId': shell._id,
          'settlement.claimedAt': now,
        },
      });

      if (claim.modifiedCount === 0) {
        await PayoutSettlement.deleteOne({ _id: shell._id });
        return { skipped: true, vendorId };
      }

      // Freeze the per-booking payable amount NOW, via a pipeline update
      // reusing the exact same expression the read side uses — so what
      // gets paid is provably the same number the reports showed. Once
      // frozen here, a later refund on this booking cannot retroactively
      // change what this settlement already committed to.
      await Booking.updateMany({ 'settlement.settlementId': shell._id }, [
        { $set: { 'settlement.settledAmount': zeroIfRefunded('$financialBreakdown.vendorNetEarning') } },
      ]);

      const [sum] = await Booking.aggregate([
        { $match: { 'settlement.settlementId': shell._id } },
        {
          $group: {
            _id: null,
            total: { $sum: '$settlement.settledAmount' },
            count: { $sum: 1 },
            earliestCreatedAt: { $min: '$createdAt' },
          },
        },
      ]);

      const payableAmount = roundMoney(sum?.total || 0);
      const bookingCount = sum?.count || 0;

      const finalDoc = await PayoutSettlement.findOneAndUpdate(
        { _id: shell._id },
        {
          $set: {
            amount: payableAmount,
            netAmount: payableAmount,
            bookingCount,
            periodStart: sum?.earliestCreatedAt || rangeStart || new Date(0),
          },
        },
        { new: true }
      ).lean();

      return { skipped: false, settlement: finalDoc };
    });

    if (result.skipped) {
      skipped.push(result.vendorId);
    } else {
      settlements.push(result.settlement);
    }
  }

  if (settlements.length === 0) {
    const err = new Error('Every targeted vendor was already claimed by a concurrent payout run — nothing to process');
    err.status = 409;
    throw err;
  }

  const totalAmount = roundMoney(settlements.reduce((sum, s) => sum + s.amount, 0));
  const totalBookings = settlements.reduce((sum, s) => sum + s.bookingCount, 0);

  return {
    batchId,
    cutoff,
    rangeStart,
    windowLabel,
    vendorCount: settlements.length,
    skippedVendorCount: skipped.length,
    totalAmount,
    totalBookings,
    settlements,
  };
};

/** processing -> paid. Bookings -> settled. Final; cannot be undone via cancel after this. */
export const confirmSettlement = async ({ batchId, user }) => {
  const settlements = await PayoutSettlement.find({ batchId, status: 'processing' });
  if (settlements.length === 0) {
    const err = new Error(`No processing settlements found for batch ${batchId}`);
    err.status = 404;
    throw err;
  }

  const now = new Date();
  const settlementIds = settlements.map((s) => s._id);

  await PayoutSettlement.updateMany(
    { _id: { $in: settlementIds } },
    { $set: { status: 'paid', confirmedAt: now, confirmedBy: user._id, paidAt: now } }
  );

  await Booking.updateMany(
    { 'settlement.settlementId': { $in: settlementIds } },
    { $set: { 'settlement.status': 'settled', 'settlement.settledAt': now } }
  );

  return {
    batchId,
    confirmedVendorCount: settlements.length,
    totalAmount: roundMoney(settlements.reduce((sum, s) => sum + s.amount, 0)),
  };
};

/** processing -> cancelled. Releases claimed bookings back to unsettled. Safety valve only — cannot cancel an already-paid batch. */
export const cancelSettlement = async ({ batchId, user, reason }) => {
  const settlements = await PayoutSettlement.find({ batchId, status: 'processing' });
  if (settlements.length === 0) {
    const err = new Error(`No processing settlements found for batch ${batchId} (already confirmed, cancelled, or unknown batch)`);
    err.status = 404;
    throw err;
  }

  const now = new Date();
  const settlementIds = settlements.map((s) => s._id);

  await PayoutSettlement.updateMany(
    { _id: { $in: settlementIds } },
    { $set: { status: 'cancelled', cancelledAt: now, cancelledBy: user._id, note: reason || null } }
  );

  await Booking.updateMany(
    { 'settlement.settlementId': { $in: settlementIds } },
    {
      $set: { 'settlement.status': 'unsettled' },
      $unset: { 'settlement.settlementId': '', 'settlement.claimedAt': '', 'settlement.settledAmount': '' },
    }
  );

  return { batchId, cancelledVendorCount: settlements.length };
};

/** Paginated settlement batch history for the superadmin panel. */
export const listSettlements = async ({ page = 1, limit = 25, vendorId, status }) => {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 25));
  const match = {};
  if (vendorId) match.seller = toObjectId(vendorId);
  if (status) match.status = status;

  const [rows, totalCount] = await Promise.all([
    PayoutSettlement.find(match)
      .populate('seller', 'name email phone')
      .populate('paidBy', 'name')
      .populate('confirmedBy', 'name')
      .sort('-createdAt')
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    PayoutSettlement.countDocuments(match),
  ]);

  return { rows, totalCount, page: pageNum, totalPages: Math.ceil(totalCount / limitNum) };
};

/**
 * Seller-facing balance — deliberately minimal. Returns ONLY the vendor's
 * own net earning: current unsettled balance, what's currently processing
 * (with an ETA), and the last confirmed settlement. No commission, no GST,
 * no gross revenue breakdown — the reason this exists at all is to replace
 * a seller panel that showed recomputed numbers the vendor had no way to
 * verify against anything.
 */
export const getSellerBalance = async ({ sellerId }) => {
  const [unsettled, processing, lastSettlement, recentSettlements, vendor, bankDetails] = await Promise.all([
    Booking.aggregate([
      { $match: { providerId: toObjectId(sellerId), status: 'completed', paymentStatus: 'paid', ...UNSETTLED_FILTER } },
      { $group: { _id: null, total: { $sum: zeroIfRefunded('$financialBreakdown.vendorNetEarning') }, count: { $sum: 1 } } },
    ]),
    PayoutSettlement.findOne({ seller: sellerId, status: 'processing' }).sort('-createdAt').lean(),
    PayoutSettlement.findOne({ seller: sellerId, status: 'paid', payoutType: 'booking_batch' })
      .sort('-confirmedAt')
      .lean(),
    // At-a-glance recent history for the balance widget — the full
    // paginated history lives at getSellerSettlementHistory() below; this
    // is just enough for "what happened lately" without a second screen.
    PayoutSettlement.find({ seller: sellerId, status: { $in: ['paid', 'cancelled'] } })
      .sort('-createdAt')
      .limit(10)
      .select('batchId amount bookingCount status windowLabel confirmedAt cancelledAt paidAt createdAt')
      .lean(),
    User.findById(sellerId).select('payoutSettings').lean(),
    // So a vendor sees, right on their own balance page, exactly what
    // account/UPI a payout would actually be sent to — same resolver the
    // superadmin's Excel export uses (CaptainProfile first, self-service
    // override as fallback), so this can never show something different
    // from what actually ends up on the transfer.
    resolveVendorBankDetails(sellerId),
  ]);

  return {
    currentBalance: roundMoney(unsettled[0]?.total || 0),
    currentBalanceBookingCount: unsettled[0]?.count || 0,
    scheduleDays: vendor?.payoutSettings?.scheduleDays ?? 7,
    bankDetails,
    processing: processing
      ? {
          amount: processing.amount,
          bookingCount: processing.bookingCount,
          since: processing.createdAt,
          etaHours: 48,
        }
      : null,
    lastSettlement: lastSettlement
      ? {
          amount: lastSettlement.amount,
          date: lastSettlement.confirmedAt || lastSettlement.paidAt,
          reference: lastSettlement.batchId,
        }
      : null,
    recentSettlements: recentSettlements.map(settlementSummaryRow),
  };
};

// Shared by getSellerBalance's `recentSettlements` and
// getSellerSettlementHistory's full list, so the two never drift into
// showing a different date for the same settlement.
function settlementSummaryRow(s) {
  return {
    batchId: s.batchId,
    amount: s.amount,
    bookingCount: s.bookingCount,
    status: s.status,
    windowLabel: s.windowLabel,
    date: s.status === 'paid' ? (s.confirmedAt || s.paidAt)
        : s.status === 'cancelled' ? s.cancelledAt
        : s.createdAt,
  };
}

/**
 * Seller-facing: full paginated history of the vendor's own past
 * settlements — "how many transactions settled, which ones, on which
 * date." One row per payout batch; use getSellerSettlementBookings for the
 * individual bookings inside one batch.
 */
export const getSellerSettlementHistory = async ({ sellerId, page = 1, limit = 20, status }) => {
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 20));
  const match = { seller: toObjectId(sellerId) };
  // Default view omits 'processing' — it's already surfaced by
  // getSellerBalance's own `processing` field with an ETA; a vendor asking
  // "show me everything" can still pass status=processing explicitly.
  match.status = status ? status : { $in: ['paid', 'cancelled'] };

  const [rows, totalCount] = await Promise.all([
    PayoutSettlement.find(match)
      .sort('-createdAt')
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .select('batchId amount bookingCount status windowLabel periodStart periodEnd paymentMethod note confirmedAt cancelledAt paidAt createdAt')
      .lean(),
    PayoutSettlement.countDocuments(match),
  ]);

  return {
    rows: rows.map((s) => ({
      ...settlementSummaryRow(s),
      periodStart: s.periodStart,
      periodEnd: s.periodEnd,
      paymentMethod: s.paymentMethod,
      note: s.note,
    })),
    totalCount,
    page: pageNum,
    totalPages: Math.ceil(totalCount / limitNum),
  };
};

/**
 * Seller-facing: the individual bookings paid out in ONE of this vendor's
 * own past settlements — "which are they." Ownership is enforced by
 * matching `seller` on the PayoutSettlement itself, not just trusting the
 * batchId — a vendor can never see another vendor's batch by guessing its
 * id.
 */
export const getSellerSettlementBookings = async ({ sellerId, batchId }) => {
  const settlement = await PayoutSettlement.findOne({ batchId, seller: sellerId }).lean();
  if (!settlement) {
    const err = new Error('Settlement not found');
    err.status = 404;
    throw err;
  }

  const bookings = await Booking.find({ 'settlement.settlementId': settlement._id })
    .populate('parkingSpace', 'title address city')
    .select('_id parkingSpace createdAt customerName vehicleNumber financialBreakdown settlement bookingType')
    .sort('-createdAt')
    .lean();

  return {
    batchId,
    status: settlement.status,
    amount: settlement.amount,
    date: settlement.status === 'paid' ? (settlement.confirmedAt || settlement.paidAt) : settlement.createdAt,
    bookings: bookings.map((b) => ({
      bookingId: b._id,
      date: b.createdAt,
      parkingSpace: b.parkingSpace?.title || 'Deleted Parking',
      vehicleNumber: b.vehicleNumber || '',
      customerName: b.customerName || '',
      amount: b.settlement?.settledAmount ?? 0,
    })),
  };
};

// A vendor may pay via bank transfer (accountNumber+ifscCode+bankName) or
// UPI (upiId) — validate whichever they're actually filling in, but don't
// force both. IFSC: 4 letters, a literal 0, 5 alphanumeric — the standard
// RBI format every real IFSC code follows.
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;

/**
 * A vendor's real bank details live on their CaptainProfile — filled in
 * (required, validated) during onboarding, one profile per user
 * (CaptainProfile.model.js: `user` is unique). That is the source of
 * truth, NOT the payoutSettings.bankDetails on User below, which only
 * exists as a self-service override for a vendor who needs to correct
 * something without going through a full re-KYB. CaptainProfile wins
 * whenever it has real data; the User-model field is the fallback, not
 * the other way around.
 */
async function resolveVendorBankDetails(sellerId) {
  const [profile, vendor] = await Promise.all([
    CaptainProfile.findOne({ user: sellerId }).select('bankDetails').lean(),
    User.findById(sellerId).select('payoutSettings.bankDetails').lean(),
  ]);

  if (profile?.bankDetails?.accountNumber) {
    return { ...profile.bankDetails, source: 'captainProfile' };
  }
  if (vendor?.payoutSettings?.bankDetails?.accountNumber || vendor?.payoutSettings?.bankDetails?.upiId) {
    return { ...vendor.payoutSettings.bankDetails, source: 'selfService' };
  }
  return { source: 'none' };
}

/** Vendor reads their own payout bank details — CaptainProfile first, self-service override as fallback. */
export const getSellerBankDetails = async ({ sellerId }) => {
  return resolveVendorBankDetails(sellerId);
};

/**
 * Vendor sets/updates a SELF-SERVICE OVERRIDE of their payout bank details.
 * Never touches CaptainProfile (that's the onboarding/KYB document, changed
 * through its own update-request flow) — this only fills the fallback
 * getSellerBankDetails/exportSettlementBatchExcel use when CaptainProfile
 * has nothing usable.
 */
export const updateSellerBankDetails = async ({ sellerId, accountHolderName, accountNumber, ifscCode, bankName, upiId }) => {
  const ifsc = ifscCode ? String(ifscCode).trim().toUpperCase() : null;
  if (ifsc && !IFSC_RE.test(ifsc)) {
    const err = new Error(`Invalid IFSC code '${ifsc}' — expected format like HDFC0001234`);
    err.status = 400;
    throw err;
  }
  if (ifsc && !accountNumber) {
    const err = new Error('An account number is required alongside an IFSC code');
    err.status = 400;
    throw err;
  }
  if (accountNumber && !ifsc) {
    const err = new Error('An IFSC code is required alongside an account number');
    err.status = 400;
    throw err;
  }

  const bankDetails = {
    accountHolderName: accountHolderName?.trim() || null,
    accountNumber: accountNumber?.trim() || null,
    ifscCode: ifsc,
    bankName: bankName?.trim() || null,
    upiId: upiId?.trim() || null,
    updatedAt: new Date(),
  };

  const vendor = await User.findByIdAndUpdate(
    sellerId,
    { $set: { 'payoutSettings.bankDetails': bankDetails } },
    { new: true }
  ).select('payoutSettings.bankDetails');
  if (!vendor) {
    const err = new Error('Vendor not found');
    err.status = 404;
    throw err;
  }
  return vendor.payoutSettings.bankDetails;
};

/** Superadmin sets one vendor's default payout schedule (display + default-window only — see the field's own schema comment). */
export const setVendorPayoutSchedule = async ({ vendorId, scheduleDays }) => {
  const days = Number(scheduleDays);
  if (!Number.isInteger(days) || days < 1 || days > 30) {
    const err = new Error('scheduleDays must be an integer between 1 and 30');
    err.status = 400;
    throw err;
  }
  const vendor = await User.findByIdAndUpdate(
    vendorId,
    { $set: { 'payoutSettings.scheduleDays': days } },
    { new: true }
  ).select('name payoutSettings');
  if (!vendor) {
    const err = new Error('Vendor not found');
    err.status = 404;
    throw err;
  }
  return { vendorId: vendor._id, vendorName: vendor.name, scheduleDays: vendor.payoutSettings.scheduleDays };
};

/**
 * Everything needed for the 4-sheet Excel export of one batch — Summary,
 * Parking Spaces, Transactions, Batch Info. Kept as one data-assembly
 * function; the controller owns the actual xlsx writing (matching the
 * existing exportTransactionReportExcel split in payout.controller.js).
 */
export const getSettlementBatchExportData = async ({ batchId }) => {
  const settlements = await PayoutSettlement.find({ batchId })
    .populate('seller', 'name email phone')
    .sort('-amount')
    .lean();

  if (settlements.length === 0) {
    const err = new Error(`No settlements found for batch ${batchId}`);
    err.status = 404;
    throw err;
  }

  // Bank details per vendor, resolved the same way getSellerBankDetails
  // does (CaptainProfile — filled at onboarding — first, the self-service
  // override as fallback). NOT a populate('seller', '...bankDetails')
  // select string: Mongoose doesn't reliably project a single NESTED
  // subdocument field that way, and even if it did, CaptainProfile (the
  // real source) isn't reachable through `seller` at all — it's a
  // separate collection.
  const bankDetailsByVendor = new Map(
    await Promise.all(
      settlements.map(async (s) => [s.seller?._id?.toString(), await resolveVendorBankDetails(s.seller?._id)])
    )
  );
  for (const s of settlements) {
    s.bankDetails = bankDetailsByVendor.get(s.seller?._id?.toString()) || { source: 'none' };
  }

  const settlementIds = settlements.map((s) => s._id);

  const bookings = await Booking.find({ 'settlement.settlementId': { $in: settlementIds } })
    .populate('user', 'name email')
    .populate('parkingSpace', 'title address city')
    .select(
      '_id providerId parkingSpace user customerName contactNumber vehicleNumber ' +
      'createdAt totalPrice financialBreakdown settlement bookingType'
    )
    .lean();

  const bookingsBySettlement = new Map();
  for (const b of bookings) {
    const key = b.settlement?.settlementId?.toString();
    if (!key) continue;
    if (!bookingsBySettlement.has(key)) bookingsBySettlement.set(key, []);
    bookingsBySettlement.get(key).push(b);
  }

  return { settlements, bookings, bookingsBySettlement, batchId };
};
