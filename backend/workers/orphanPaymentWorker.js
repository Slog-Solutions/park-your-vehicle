import cron from 'node-cron';
import { PaymentRecord } from '../models/PaymentRecord.js';
import Booking from '../models/Booking.js';
import { ReconcilerRun } from '../models/ReconcilerRun.js';
import { ReconcilerEvent } from '../models/ReconcilerEvent.js';
import razorpay from '../config/razorpay.js';
import { isRefundEligible } from '../helpers/refundPolicy.helper.js';
import { LATE_PAYMENT_REFUND_MESSAGE } from '../services/refund.service.js';
import { applyRefundToBooking } from '../helpers/applyRefund.helper.js';
import { logger } from '../utils/logger.js';

let isReconcileRunning = false;
let lastKnownRunSummary = null;

export const getReconcilerState = () => ({
  isRunning: isReconcileRunning,
  intervalMinutes: 5,
  lastRun: lastKnownRunSummary,
});

// Razorpay's Node SDK rejects with `{ statusCode, error: { description, code } }`
// objects rather than `Error` instances, so reading `.message` alone logged `undefined`.
export const formatRazorpayError = (err) => {
  if (!err) return 'Unknown gateway error';
  if (typeof err === 'string') return err;
  const desc =
    err?.error?.description ||
    err?.error?.reason ||
    err?.description ||
    err?.message;
  const status = err?.statusCode ? ` (HTTP ${err.statusCode})` : '';
  if (desc) return `${desc}${status}`;
  try {
    return `${JSON.stringify(err)}${status}`;
  } catch {
    return `Unknown gateway error${status}`;
  }
};

const createStats = () => ({
  ordersScanned: 0,
  qrBookingsScanned: 0,
  rescued: 0,
  refunded: 0,
  skipped: 0,
  failed: 0,
  expired: 0,
});

const resolveRecipientSnapshot = async (booking, capturedPayment = null) => {
  let populated = booking;
  if (populated && typeof populated.populate === 'function') {
    try {
      const needUser = populated.user && !populated.user.name && !populated.user.email;
      const needSpace = populated.parkingSpace && !populated.parkingSpace.title;
      if (needUser || needSpace) {
        await populated.populate([
          ...(needUser ? [{ path: 'user', select: 'name email phone' }] : []),
          ...(needSpace ? [{ path: 'parkingSpace', select: 'title' }] : []),
        ]);
      }
    } catch {
      // Best-effort lookup; fall back to flat booking / Razorpay fields.
    }
  }

  const userObj =
    populated?.user && (populated.user.name || populated.user.email || populated.user.phone)
      ? populated.user
      : null;
  const userId = userObj?._id || (populated?.user && !userObj ? populated.user : null);

  const spaceObj = populated?.parkingSpace?.title ? populated.parkingSpace : null;
  const parkingSpaceId =
    spaceObj?._id || (populated?.parkingSpace && !spaceObj ? populated.parkingSpace : null);

  const paymentUpi =
    capturedPayment?.vpa ||
    capturedPayment?.sender_vpa ||
    capturedPayment?.upi?.vpa ||
    null;

  return {
    userId,
    customerName: userObj?.name || populated?.customerName || null,
    customerEmail: userObj?.email || capturedPayment?.email || null,
    customerPhone: userObj?.phone || populated?.contactNumber || capturedPayment?.contact || null,
    upiVpa: populated?.razorpayUpiVpa || paymentUpi || null,
    parkingSpaceId,
    parkingSpaceTitle: spaceObj?.title || null,
  };
};

const recordReconcilerEvent = async (context, payload) => {
  try {
    const now = new Date();
    const baseFields = {
      runId: context?.runId || null,
      trigger: context?.trigger || 'cron',
      flow: payload.flow,
      outcome: payload.outcome,
      reasonCode: payload.reasonCode,
      reason: payload.reason,
      bookingId: payload.bookingId || null,
      paymentRecordId: payload.paymentRecordId || null,
      parkingSpaceId: payload.parkingSpaceId || null,
      parkingSpaceTitle: payload.parkingSpaceTitle || null,
      userId: payload.userId || null,
      customerName: payload.customerName || null,
      customerEmail: payload.customerEmail || null,
      customerPhone: payload.customerPhone || null,
      upiVpa: payload.upiVpa || null,
      razorpayOrderId: payload.razorpayOrderId || null,
      razorpayPaymentId: payload.razorpayPaymentId || null,
      razorpayQrId: payload.razorpayQrId || null,
      razorpayRefundId: payload.razorpayRefundId || null,
      amount: Number(payload.amount || 0),
      refundStatus: payload.refundStatus ?? null,
    };

    if (payload.dedupeKey) {
      await ReconcilerEvent.findOneAndUpdate(
        { dedupeKey: payload.dedupeKey },
        {
          $set: { ...baseFields, dedupeKey: payload.dedupeKey, lastOccurredAt: now },
          $setOnInsert: { occurredAt: now },
          $inc: { occurrences: 1 },
        },
        { upsert: true, new: true }
      );
      return;
    }

    await ReconcilerEvent.create({
      ...baseFields,
      dedupeKey: null,
      occurrences: 1,
      occurredAt: now,
      lastOccurredAt: now,
    });
  } catch (logErr) {
    console.warn('[Reconciler] failed to persist event:', logErr.message);
  }
};

// Emit a booking update to the owning user + provider so UIs reflect the change.
const emitBookingUpdate = async (bookingId) => {
  try {
    if (!global.io) return;
    const populated = await Booking.findById(bookingId)
      .populate('parkingSpace')
      .populate('user', 'name email phone');
    if (!populated) return;
    global.io.emit('booking-updated', { booking: populated });
    const userId = populated.user?._id?.toString() || populated.user?.toString();
    if (userId) global.io.to(`user-${userId}`).emit('booking-updated', { booking: populated });
    if (populated.providerId) {
      global.io.to(`provider-${populated.providerId}`).emit('provider-bookings', { booking: populated, type: 'updated' });
    }
  } catch (e) {
    logger.warn('[Reconciler] emit failed:', e.message);
  }
};

// Mark a booking paid from a captured Razorpay payment. This is the reconciler
// safety net for the rare case where BOTH the client verify-payment AND the
// webhook failed to run. It mirrors the essential "confirm booking" transition.
// `type` is a plain string ('fine' | 'normal' | ...) — callers resolve it from
// whatever source they have (PaymentRecord.type for order-based payments, or
// which QR field matched for QR-based payments).
const rescueBooking = async (booking, type, capturedPayment, context = {}) => {
  const wasAlreadyPaid = booking.paymentStatus === 'paid' && Boolean(booking.razorpayMethod);
  if (!wasAlreadyPaid) {
    booking.paymentStatus = 'paid';
    booking.paymentMethod = 'razorpay';
    booking.paymentId = capturedPayment.id;
    if (capturedPayment.amount) booking.totalPrice = capturedPayment.amount / 100;

    booking.razorpayMethod = capturedPayment.method || 'upi';
    booking.razorpayUpiVpa =
      capturedPayment.vpa ||
      capturedPayment.sender_vpa ||
      capturedPayment.upi?.vpa ||
      null;
    booking.razorpayBank = capturedPayment.bank || null;
    booking.razorpayWallet = capturedPayment.wallet || null;
    booking.razorpayTransactionId =
      capturedPayment.acquirer_data?.rrn ||
      capturedPayment.acquirer_data?.transaction_id ||
      null;

    if (type === 'fine') {
      booking.overdueFinePaid = true;
      if (booking.status === 'overdue') booking.status = 'active';
    } else if (!['active', 'overdue', 'completed', 'cancelled'].includes(booking.status)) {
      booking.status = 'accepted';
    }
    await booking.save();
  }

  logger.info(`[Reconciler] ✅ Rescued orphan payment ${capturedPayment.id} -> booking ${booking._id} marked paid`);
  if (context?.stats) context.stats.rescued += 1;

  const recipient = await resolveRecipientSnapshot(booking, capturedPayment);
  await recordReconcilerEvent(context, {
    flow: context.flow || (type === 'fine' ? 'fine_qr' : 'order'),
    outcome: 'rescued',
    reasonCode: 'orphan_payment_rescued',
    reason: `Captured Razorpay payment ${capturedPayment.id} had not been confirmed on booking ${booking._id}; reconciler marked booking as paid (${type === 'fine' ? 'overdue fine' : 'booking'}).`,
    dedupeKey: wasAlreadyPaid ? `rescued:${booking._id}:${capturedPayment.id}` : null,
    bookingId: booking._id,
    paymentRecordId: context.paymentRecordId || null,
    razorpayOrderId: context.razorpayOrderId || booking.orderId || null,
    razorpayPaymentId: capturedPayment.id,
    razorpayQrId: context.razorpayQrId || null,
    amount: capturedPayment.amount ? capturedPayment.amount / 100 : booking.totalPrice || 0,
    ...recipient,
  });
  await emitBookingUpdate(booking._id);
};

const refundOrphan = async (booking, capturedPayment, reasonBookingId, context = {}) => {
  const flow = context.flow || 'order';
  const commonMeta = {
    flow,
    bookingId: booking?._id || reasonBookingId || null,
    paymentRecordId: context.paymentRecordId || null,
    razorpayOrderId: context.razorpayOrderId || booking?.orderId || null,
    razorpayPaymentId: capturedPayment.id,
    razorpayQrId: context.razorpayQrId || null,
  };

  try {
    // Do NOT full-refund a booking that already has a refund initiated — e.g. a
    // user cancellation, which is a PARTIAL (policy %) refund. Over-refunding
    // here would pay the customer more than the cancellation policy allows.
    // These pending refunds are followed up via the admin refund panel instead.
    if (booking?.refund && (booking.refund.razorpayRefundId || ['pending', 'processed'].includes(booking.refund.status))) {
      logger.info(`[Reconciler] skip orphan refund for ${capturedPayment.id} — refund already initiated on booking ${booking._id}`);
      if (context?.stats) context.stats.skipped += 1;
      const recipient = await resolveRecipientSnapshot(booking, capturedPayment);
      await recordReconcilerEvent(context, {
        ...commonMeta,
        ...recipient,
        outcome: 'skipped',
        reasonCode: 'refund_already_initiated',
        dedupeKey: `skip_refund_init:${booking._id}:${capturedPayment.id}`,
        razorpayRefundId: booking.refund.razorpayRefundId || null,
        refundStatus: booking.refund.status || 'pending',
        amount: booking.refund.amount || (capturedPayment.amount ? capturedPayment.amount / 100 : 0),
        reason: `Skipped auto-refund because a refund was already initiated on booking ${booking._id} (status: ${booking.refund.status || 'pending'}${booking.refund.razorpayRefundId ? `, refundId: ${booking.refund.razorpayRefundId}` : ''}${booking.refund.reason ? `, origin: ${booking.refund.reason}` : ''}).`,
      });
      return;
    }

    if (booking && !isRefundEligible(booking)) {
      logger.info(`[Reconciler] skip orphan refund for ${capturedPayment.id} — booking is marked as non-refundable (cancelReason: ${booking.cancelReason})`);
      if (context?.stats) context.stats.skipped += 1;
      const recipient = await resolveRecipientSnapshot(booking, capturedPayment);
      await recordReconcilerEvent(context, {
        ...commonMeta,
        ...recipient,
        outcome: 'skipped',
        reasonCode: 'non_refundable_booking',
        dedupeKey: `skip_non_ref:${booking._id}:${capturedPayment.id}`,
        refundStatus: 'skipped',
        amount: capturedPayment.amount ? capturedPayment.amount / 100 : booking.totalPrice || 0,
        reason: `Skipped auto-refund because booking ${booking._id} is marked non-refundable (cancelReason: ${booking.cancelReason || 'unspecified'}).`,
      });
      return;
    }

    // Don't trust the local booking.refund flag as the ONLY source of truth —
    // it can be out of sync with Razorpay (a dashboard refund, a webhook that
    // updated paymentStatus but not this subfield, a prior reconciler run that
    // saved the refund but crashed before .save() landed, ...). Razorpay's own
    // amount_refunded on the payment is authoritative for how much is actually
    // left. Refunding the full original amount when part (or all) of it is
    // already gone is exactly what produced "total refund amount is greater
    // than the refund payment amount" in prod.
    const alreadyRefundedPaise = capturedPayment.amount_refunded || 0;
    const remainingPaise = capturedPayment.amount - alreadyRefundedPaise;
    if (remainingPaise <= 0) {
      logger.info(`[Reconciler] skip orphan refund for ${capturedPayment.id} — already fully refunded on Razorpay's side (amount_refunded=${alreadyRefundedPaise})`);
      if (booking && booking.paymentStatus !== 'refunded') {
        // Persist the refund data even though it was already refunded on Razorpay's side
        // so the frontend — and every superadmin report — displays the correct
        // refund amount and zeroes commission/vendor earning instead of ₹0.00
        // refund alongside full commission (the original bug).
        booking.paymentStatus = 'refunded';
        booking.status = 'cancelled';
        applyRefundToBooking({
          booking,
          refundAmount: alreadyRefundedPaise / 100,
          refundPercent: 100,
          reason: 'orphan_payment_already_refunded',
          message: LATE_PAYMENT_REFUND_MESSAGE,
          status: 'processed', // It's already on Razorpay's side, so mark as processed
          refundRequestedAt: new Date(),
          processedAt: new Date(),
        });
        await booking.save();
      }
      if (context?.stats) context.stats.refunded += 1;
      const recipient = await resolveRecipientSnapshot(booking, capturedPayment);
      await recordReconcilerEvent(context, {
        ...commonMeta,
        ...recipient,
        outcome: 'refunded',
        reasonCode: 'orphan_payment_already_refunded',
        dedupeKey: `already_ref:${capturedPayment.id}`,
        refundStatus: 'processed',
        amount: alreadyRefundedPaise / 100,
        reason: `Payment ${capturedPayment.id} was already fully refunded on Razorpay (₹${(alreadyRefundedPaise / 100).toFixed(2)}); synced booking ledger to refunded.`,
      });
      return;
    }

    const refund = await razorpay.payments.refund(capturedPayment.id, {
      amount: remainingPaise,
      speed: 'optimum',
      notes: { reason: 'auto_refund_orphan_payment', bookingId: String(reasonBookingId) },
    });

    if (booking && booking.paymentStatus !== 'refunded') {
      booking.paymentStatus = 'refunded';
      booking.status = 'cancelled';
      // Persist the refund data — and zero commission/vendor earning via
      // financialBreakdown — so the frontend and every report display the
      // correct refund amount instead of the false-zero bug that occurred
      // before this fix.
      applyRefundToBooking({
        booking,
        refundAmount: remainingPaise / 100,
        refundPercent: 100,
        reason: 'orphan_payment_reconciled',
        message: LATE_PAYMENT_REFUND_MESSAGE,
        razorpayRefundId: refund?.id || null,
        status: refund ? 'pending' : 'failed',
        refundRequestedAt: new Date(),
      });
      await booking.save();
    }
    if (context?.stats) context.stats.refunded += 1;
    const recipient = await resolveRecipientSnapshot(booking, capturedPayment);
    const refundAmountInr = remainingPaise / 100;
    const cancelDetail = booking
      ? `booking ${booking._id} was ${booking.status || 'cancelled'}${booking.cancelReason ? ` (${booking.cancelReason})` : ''}`
      : `original booking ${reasonBookingId} was deleted/not found`;
    await recordReconcilerEvent(context, {
      ...commonMeta,
      ...recipient,
      outcome: 'refunded',
      reasonCode: 'orphan_payment_reconciled',
      razorpayRefundId: refund?.id || null,
      refundStatus: refund?.status === 'processed' ? 'processed' : 'pending',
      amount: refundAmountInr,
      reason: `Auto-refunded ₹${refundAmountInr.toFixed(2)} for captured payment ${capturedPayment.id} because ${cancelDetail}.`,
    });
    logger.info(`[Reconciler] ↩ Refunded orphan payment ${capturedPayment.id} (booking cancelled/gone): ${refund.id}`);
  } catch (refundErr) {
    // Razorpay rejects a refund that would exceed the captured amount, so this
    // also safely no-ops if a partial/prior refund already covers the payment.
    const errMsg = formatRazorpayError(refundErr);
    logger.error(`[Reconciler] Failed to refund ${capturedPayment.id}:`, errMsg);
    if (context?.stats) context.stats.failed += 1;
    const recipient = await resolveRecipientSnapshot(booking, capturedPayment);
    await recordReconcilerEvent(context, {
      ...commonMeta,
      ...recipient,
      outcome: 'failed',
      reasonCode: 'refund_api_error',
      dedupeKey: `refund_err:${capturedPayment.id}`,
      refundStatus: 'failed',
      amount: capturedPayment.amount ? capturedPayment.amount / 100 : 0,
      reason: `Auto-refund failed for payment ${capturedPayment.id}: ${errMsg}`,
    });
  }
};

// Find the captured payment (if any) for a Razorpay order.
const findCapturedPayment = async (orderId) => {
  try {
    const res = await razorpay.orders.fetchPayments(orderId);
    const items = res?.items || [];
    return { capturedPayment: items.find((p) => p.status === 'captured') || null, error: null };
  } catch (e) {
    const errMsg = formatRazorpayError(e);
    logger.warn(`[Reconciler] fetchPayments failed for ${orderId}:`, errMsg);
    return { capturedPayment: null, error: errMsg };
  }
};

// Find the captured payment (if any) against a Razorpay QR code or Payment Link.
const findCapturedQrPayment = async (qrCodeId) => {
  // "local_<id>" is the raw-UPI-intent fallback create-buyer-qr/create-fine-qr
  // use when Razorpay's QR Code API and Payment Link API are both unavailable
  // (see payment.js) — it was never registered with Razorpay, so there is no
  // payment to fetch. Calling the API for it fails every single reconciler
  // run, forever, for as long as the booking stays unpaid; skip it entirely.
  if (String(qrCodeId).startsWith('local_')) return { capturedPayment: null, error: null };

  // Payment Links (plink_*) are created as fallback when Razorpay QR Code API
  // fails — fetch via paymentLink.fetch rather than qrCode.fetchAllPayments.
  if (String(qrCodeId).startsWith('plink_')) {
    try {
      if (!razorpay.paymentLink?.fetch) {
        return { capturedPayment: null, error: 'Razorpay paymentLink API unavailable in SDK' };
      }
      const link = await razorpay.paymentLink.fetch(qrCodeId);
      if (link?.status === 'paid') {
        const payId = link?.payments?.[0]?.payment_id || link?.payment_id;
        if (payId && razorpay.payments?.fetch) {
          const payment = await razorpay.payments.fetch(payId);
          if (payment?.status === 'captured') {
            return { capturedPayment: payment, error: null };
          }
        }
      }
      return { capturedPayment: null, error: null };
    } catch (e) {
      const errMsg = formatRazorpayError(e);
      logger.warn(`[Reconciler] paymentLink.fetch failed for ${qrCodeId}:`, errMsg);
      return { capturedPayment: null, error: errMsg };
    }
  }

  try {
    const res = await razorpay.qrCode.fetchAllPayments(qrCodeId);
    const items = res?.items || [];
    return { capturedPayment: items.find((p) => p.status === 'captured') || null, error: null };
  } catch (e) {
    const errMsg = formatRazorpayError(e);
    logger.warn(`[Reconciler] qrCode.fetchAllPayments failed for ${qrCodeId}:`, errMsg);
    return { capturedPayment: null, error: errMsg };
  }
};

// Order-based flow (initiate-payment / verify-payment / webhook): reconciled
// via the PaymentRecord created at order-creation time.
const reconcileOrderPayments = async (cutoff, staleCutoff, context = {}) => {
  const pending = await PaymentRecord.find({
    status: { $in: ['created', 'captured'] },
    createdAt: { $lte: cutoff },
  }).limit(100);

  if (context?.stats) context.stats.ordersScanned += pending.length;

  for (const record of pending) {
    try {
      const booking = await Booking.findById(record.bookingId);

      // Already reconciled elsewhere — just sync the record.
      if (booking && booking.paymentStatus === 'paid' && booking.status !== 'cancelled') {
        if (record.status !== 'captured' || !record.verifyProcessed) {
          record.status = 'captured';
          record.verifyProcessed = true;
          await record.save();
        }
        continue;
      }

      const { capturedPayment, error: fetchError } = await findCapturedPayment(record.razorpayOrderId);
      if (fetchError) {
        if (context?.stats) context.stats.failed += 1;
        const recipient = await resolveRecipientSnapshot(booking);
        await recordReconcilerEvent(context, {
          flow: 'order',
          outcome: 'failed',
          reasonCode: 'gateway_fetch_error',
          dedupeKey: `fetch_order_err:${record.razorpayOrderId}`,
          bookingId: booking?._id || record.bookingId || null,
          paymentRecordId: record._id,
          razorpayOrderId: record.razorpayOrderId,
          amount: record.amount ? record.amount / 100 : booking?.totalPrice || 0,
          reason: `Razorpay orders.fetchPayments failed for ${record.razorpayOrderId}: ${fetchError}`,
          ...recipient,
        });
        continue;
      }

      if (capturedPayment) {
        const eventCtx = {
          ...context,
          flow: 'order',
          paymentRecordId: record._id,
          razorpayOrderId: record.razorpayOrderId,
        };
        if (booking && booking.status !== 'cancelled') {
          await rescueBooking(booking, record.type, capturedPayment, eventCtx);
        } else {
          await refundOrphan(booking, capturedPayment, record.bookingId, eventCtx);
        }
        record.status = 'captured';
        record.razorpayPaymentId = capturedPayment.id;
        record.webhookProcessed = true;
        record.verifyProcessed = true;
        await record.save();
      } else if (record.createdAt <= staleCutoff && record.status === 'created') {
        // No payment ever captured and the order is a day old → abandoned checkout.
        record.status = 'failed';
        await record.save();
        if (context?.stats) context.stats.expired += 1;
      }
    } catch (err) {
      const errMsg = formatRazorpayError(err);
      logger.error(`[Reconciler] order record error ${record._id}:`, errMsg);
      if (context?.stats) context.stats.failed += 1;
      await recordReconcilerEvent(context, {
        flow: 'order',
        outcome: 'failed',
        reasonCode: 'reconcile_processing_error',
        dedupeKey: `order_proc_err:${record._id}`,
        bookingId: record.bookingId || null,
        paymentRecordId: record._id,
        razorpayOrderId: record.razorpayOrderId,
        amount: record.amount ? record.amount / 100 : 0,
        reason: `Order reconciliation error for ${record.razorpayOrderId || record._id}: ${errMsg}`,
      });
    }
  }
};

// QR-based flow (create-qr / create-buyer-qr / create-fine-qr): these payments
// have no Razorpay order and never get a PaymentRecord, so the webhook
// (qr_code.credited) is normally the only confirmation path. This sweep is the
// missing safety net — poll Razorpay directly for each outstanding QR.
export const reconcileQrPayments = async (cutoff = new Date(), context = {}) => {
  const candidates = await Booking.find({
    $and: [
      { $or: [{ qrCodeId: { $ne: null } }, { fineQrId: { $ne: null } }] },
      {
        $or: [
          { paymentStatus: { $nin: ['paid', 'refunded'] } },
          { paymentStatus: 'paid', razorpayMethod: null },
          { paymentStatus: 'paid', razorpayMethod: { $exists: false } }
        ]
      }
    ],
    createdAt: { $lte: cutoff },
  }).limit(100);

  if (context?.stats) context.stats.qrBookingsScanned += candidates.length;

  for (const booking of candidates) {
    try {
      if (booking.fineQrId) {
        const { capturedPayment, error: fineErr } = await findCapturedQrPayment(booking.fineQrId);
        if (fineErr) {
          if (context?.stats) context.stats.failed += 1;
          const recipient = await resolveRecipientSnapshot(booking);
          await recordReconcilerEvent(context, {
            flow: 'fine_qr',
            outcome: 'failed',
            reasonCode: 'gateway_fetch_error',
            dedupeKey: `fetch_qr_err:${booking.fineQrId}`,
            bookingId: booking._id,
            razorpayQrId: booking.fineQrId,
            amount: booking.totalPrice || 0,
            reason: `Gateway payment lookup failed for fine QR ${booking.fineQrId}: ${fineErr}`,
            ...recipient,
          });
        } else if (capturedPayment) {
          const eventCtx = { ...context, flow: 'fine_qr', razorpayQrId: booking.fineQrId };
          if (booking.status !== 'cancelled') {
            await rescueBooking(booking, 'fine', capturedPayment, eventCtx);
          } else {
            await refundOrphan(booking, capturedPayment, booking._id, eventCtx);
          }
          continue;
        }
      }
      if (booking.qrCodeId) {
        const { capturedPayment, error: qrErr } = await findCapturedQrPayment(booking.qrCodeId);
        if (qrErr) {
          if (context?.stats) context.stats.failed += 1;
          const recipient = await resolveRecipientSnapshot(booking);
          await recordReconcilerEvent(context, {
            flow: 'qr',
            outcome: 'failed',
            reasonCode: 'gateway_fetch_error',
            dedupeKey: `fetch_qr_err:${booking.qrCodeId}`,
            bookingId: booking._id,
            razorpayQrId: booking.qrCodeId,
            amount: booking.totalPrice || 0,
            reason: `Gateway payment lookup failed for QR/Link ${booking.qrCodeId}: ${qrErr}`,
            ...recipient,
          });
        } else if (capturedPayment) {
          const eventCtx = { ...context, flow: 'qr', razorpayQrId: booking.qrCodeId };
          if (booking.status !== 'cancelled') {
            await rescueBooking(booking, 'normal', capturedPayment, eventCtx);
          } else {
            await refundOrphan(booking, capturedPayment, booking._id, eventCtx);
          }
        }
      }
    } catch (err) {
      const errMsg = formatRazorpayError(err);
      logger.error(`[Reconciler] QR booking error ${booking._id}:`, errMsg);
      if (context?.stats) context.stats.failed += 1;
      const recipient = await resolveRecipientSnapshot(booking);
      await recordReconcilerEvent(context, {
        flow: 'qr',
        outcome: 'failed',
        reasonCode: 'reconcile_processing_error',
        dedupeKey: `qr_proc_err:${booking._id}`,
        bookingId: booking._id,
        razorpayQrId: booking.qrCodeId || booking.fineQrId || null,
        amount: booking.totalPrice || 0,
        reason: `QR reconciliation error for booking ${booking._id}: ${errMsg}`,
        ...recipient,
      });
    }
  }
};

export const reconcileOnce = async ({ trigger = 'cron', triggeredBy = null } = {}) => {
  if (isReconcileRunning) {
    return { alreadyRunning: true, lastRun: lastKnownRunSummary };
  }

  isReconcileRunning = true;
  const startedAt = new Date();
  const stats = createStats();
  let runDoc = null;

  try {
    try {
      runDoc = await ReconcilerRun.create({
        trigger,
        triggeredBy,
        status: 'running',
        startedAt,
      });
    } catch (err) {
      logger.warn('[Reconciler] could not create run record:', err.message);
    }

    const context = { runId: runDoc?._id || null, trigger, stats };

    // Records/bookings old enough that the webhook + client callback have had
    // time to run, but still not in a terminal state — these are the candidates.
    const cutoff = new Date(Date.now() - 5 * 60 * 1000);
    const staleCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);

    await reconcileOrderPayments(cutoff, staleCutoff, context);
    await reconcileQrPayments(new Date(), context);

    const finishedAt = new Date();
    const durationMs = finishedAt.getTime() - startedAt.getTime();
    const counts = {
      rescued: stats.rescued,
      refunded: stats.refunded,
      skipped: stats.skipped,
      failed: stats.failed,
      expired: stats.expired,
    };

    if (runDoc) {
      await ReconcilerRun.findByIdAndUpdate(runDoc._id, {
        $set: {
          status: 'completed',
          finishedAt,
          durationMs,
          ordersScanned: stats.ordersScanned,
          qrBookingsScanned: stats.qrBookingsScanned,
          counts,
        },
      });
    }

    lastKnownRunSummary = {
      _id: runDoc?._id || null,
      trigger,
      status: 'completed',
      startedAt,
      finishedAt,
      durationMs,
      ordersScanned: stats.ordersScanned,
      qrBookingsScanned: stats.qrBookingsScanned,
      counts,
    };

    return { alreadyRunning: false, run: lastKnownRunSummary };
  } catch (err) {
    const finishedAt = new Date();
    const durationMs = finishedAt.getTime() - startedAt.getTime();
    const errMsg = formatRazorpayError(err);

    if (runDoc) {
      try {
        await ReconcilerRun.findByIdAndUpdate(runDoc._id, {
          $set: {
            status: 'failed',
            finishedAt,
            durationMs,
            ordersScanned: stats.ordersScanned,
            qrBookingsScanned: stats.qrBookingsScanned,
            counts: {
              rescued: stats.rescued,
              refunded: stats.refunded,
              skipped: stats.skipped,
              failed: stats.failed,
              expired: stats.expired,
            },
            error: errMsg,
          },
        });
      } catch {
        // ignore logging failure
      }
    }
    throw err;
  } finally {
    isReconcileRunning = false;
  }
};

export const startOrphanPaymentWorker = () => {
  // Reconcile every 5 minutes: rescue captured-but-unconfirmed payments
  // (order-based AND QR-based), refund captured payments whose booking was
  // cancelled, and expire abandoned orders.
  cron.schedule('*/5 * * * *', async () => {
    try {
      await reconcileOnce({ trigger: 'cron' });
    } catch (err) {
      logger.error('[Reconciler] job execution error:', formatRazorpayError(err));
    }
  });
};
