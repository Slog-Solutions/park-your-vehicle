import cron from 'node-cron';
import { PaymentRecord } from '../models/PaymentRecord.js';
import Booking from '../models/Booking.js';
import Razorpay from 'razorpay';
import dotenv from 'dotenv';
import { isRefundEligible } from '../helpers/refundPolicy.helper.js';
import { LATE_PAYMENT_REFUND_MESSAGE } from '../services/refund.service.js';
import { applyRefundToBooking } from '../helpers/applyRefund.helper.js';
import { logger } from '../utils/logger.js';

dotenv.config();

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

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
const rescueBooking = async (booking, type, capturedPayment) => {
  if (booking.paymentStatus !== 'paid' || !booking.razorpayMethod) {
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
  await emitBookingUpdate(booking._id);
};

const refundOrphan = async (booking, capturedPayment, reasonBookingId) => {
  try {
    // Do NOT full-refund a booking that already has a refund initiated — e.g. a
    // user cancellation, which is a PARTIAL (policy %) refund. Over-refunding
    // here would pay the customer more than the cancellation policy allows.
    // These pending refunds are followed up via the admin refund panel instead.
    if (booking?.refund && (booking.refund.razorpayRefundId || ['pending', 'processed'].includes(booking.refund.status))) {
      logger.info(`[Reconciler] skip orphan refund for ${capturedPayment.id} — refund already initiated on booking ${booking._id}`);
      return;
    }

    if (booking && !isRefundEligible(booking)) {
      logger.info(`[Reconciler] skip orphan refund for ${capturedPayment.id} — booking is marked as non-refundable (cancelReason: ${booking.cancelReason})`);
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
        });
        await booking.save();
      }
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
    logger.info(`[Reconciler] ↩ Refunded orphan payment ${capturedPayment.id} (booking cancelled/gone): ${refund.id}`);
  } catch (refundErr) {
    // Razorpay rejects a refund that would exceed the captured amount, so this
    // also safely no-ops if a partial/prior refund already covers the payment.
    logger.error(`[Reconciler] Failed to refund ${capturedPayment.id}:`, refundErr.message || refundErr);
  }
};

// Find the captured payment (if any) for a Razorpay order.
const findCapturedPayment = async (orderId) => {
  try {
    const res = await razorpay.orders.fetchPayments(orderId);
    const items = res?.items || [];
    return items.find((p) => p.status === 'captured') || null;
  } catch (e) {
    logger.warn(`[Reconciler] fetchPayments failed for ${orderId}:`, e.message);
    return null;
  }
};

// Find the captured payment (if any) against a Razorpay QR code.
const findCapturedQrPayment = async (qrCodeId) => {
  // "local_<id>" is the raw-UPI-intent fallback create-buyer-qr/create-fine-qr
  // use when Razorpay's QR Code API and Payment Link API are both unavailable
  // (see payment.js) — it was never registered with Razorpay, so there is no
  // payment to fetch. Calling the API for it fails every single reconciler
  // run, forever, for as long as the booking stays unpaid; skip it entirely.
  if (String(qrCodeId).startsWith('local_')) return null;
  try {
    const res = await razorpay.qrCode.fetchAllPayments(qrCodeId);
    const items = res?.items || [];
    return items.find((p) => p.status === 'captured') || null;
  } catch (e) {
    logger.warn(`[Reconciler] qrCode.fetchAllPayments failed for ${qrCodeId}:`, e.message);
    return null;
  }
};

// Order-based flow (initiate-payment / verify-payment / webhook): reconciled
// via the PaymentRecord created at order-creation time.
const reconcileOrderPayments = async (cutoff, staleCutoff) => {
  const pending = await PaymentRecord.find({
    status: { $in: ['created', 'captured'] },
    createdAt: { $lte: cutoff },
  }).limit(100);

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

      const capturedPayment = await findCapturedPayment(record.razorpayOrderId);

      if (capturedPayment) {
        if (booking && booking.status !== 'cancelled') {
          await rescueBooking(booking, record.type, capturedPayment);
        } else {
          await refundOrphan(booking, capturedPayment, record.bookingId);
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
      }
    } catch (err) {
      logger.error(`[Reconciler] order record error ${record._id}:`, err.message || err);
    }
  }
};

// QR-based flow (create-qr / create-buyer-qr / create-fine-qr): these payments
// have no Razorpay order and never get a PaymentRecord, so the webhook
// (qr_code.credited) is normally the only confirmation path. This sweep is the
// missing safety net — poll Razorpay directly for each outstanding QR.
export const reconcileQrPayments = async (cutoff = new Date()) => {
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

  for (const booking of candidates) {
    try {
      if (booking.fineQrId) {
        const capturedPayment = await findCapturedQrPayment(booking.fineQrId);
        if (capturedPayment) {
          if (booking.status !== 'cancelled') {
            await rescueBooking(booking, 'fine', capturedPayment);
          } else {
            await refundOrphan(booking, capturedPayment, booking._id);
          }
          continue;
        }
      }
      if (booking.qrCodeId) {
        const capturedPayment = await findCapturedQrPayment(booking.qrCodeId);
        if (capturedPayment) {
          if (booking.status !== 'cancelled') {
            await rescueBooking(booking, 'normal', capturedPayment);
          } else {
            await refundOrphan(booking, capturedPayment, booking._id);
          }
        }
      }
    } catch (err) {
      logger.error(`[Reconciler] QR booking error ${booking._id}:`, err.message || err);
    }
  }
};

export const reconcileOnce = async () => {
  // Records/bookings old enough that the webhook + client callback have had
  // time to run, but still not in a terminal state — these are the candidates.
  const cutoff = new Date(Date.now() - 5 * 60 * 1000);
  const staleCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);

  await reconcileOrderPayments(cutoff, staleCutoff);
  await reconcileQrPayments(new Date());
};

export const startOrphanPaymentWorker = () => {
  // Reconcile every 5 minutes: rescue captured-but-unconfirmed payments
  // (order-based AND QR-based), refund captured payments whose booking was
  // cancelled, and expire abandoned orders.
  cron.schedule('*/5 * * * *', async () => {
    try {
      await reconcileOnce();
    } catch (err) {
      logger.error('[Reconciler] job execution error:', err);
    }
  });
};
