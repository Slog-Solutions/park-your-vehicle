// backend/services/refund.service.js
import razorpay from '../config/razorpay.js';
import Booking from '../models/Booking.js';
import { AuditLog } from '../models/AuditLog.js';
import { sendNotificationToUser } from '../helpers/notification.helper.js';
import { logger } from '../utils/logger.js';
import { applyRefundToBooking } from '../helpers/applyRefund.helper.js';

export const LATE_PAYMENT_REFUND_MESSAGE =
  "Funds were deducted but your slot was not reserved in time — your payment will be automatically refunded within 2-3 working days.";

/**
 * Standard Razorpay refund wrapper.
 */
export async function processRazorpayRefund(paymentId, options = {}) {
  try {
    return await razorpay.payments.refund(paymentId, options);
  } catch (e) {
    logger.error('[Razorpay Refund Error]:', e?.message || e);
    throw e;
  }
}

/**
 * Called when a payment is captured for a booking that was ALREADY auto-cancelled (its hold/payment window expired and
 * the slot was released). We must NOT resurrect the dead booking — the slot may now belong to another buyer — so we refund
 * the captured money and tell the user. Idempotent: safe to call once per late capture.
 */
export async function refundExpiredCapture({ booking, paymentId, amountPaise, record }) {
  let refund = null;
  try {
    refund = await razorpay.payments.refund(paymentId, {
      amount: amountPaise,
      speed: 'optimum',
      notes: { reason: 'slot_expired_before_payment', bookingId: String(booking._id) },
    });
  } catch (e) {
    // Razorpay rejects an over-refund, so a double-fire here safely no-ops.
    logger.error('[late-payment refund] razorpay refund failed:', e?.message || e);
  }

  booking.paymentStatus = 'refunded';
  booking.status = 'cancelled';
  booking.paymentId = paymentId;

  // Full (100%) refund — the slot was never actually reserved for this
  // capture, so nothing is retained and nothing is owed to a vendor.
  // No cancelBreakdown is available here (this path never ran the revenue
  // engine — there's no booking tier to resolve, the whole point is the
  // booking never got to exist), so applyRefundToBooking falls back to
  // its 'zero' policy default: commission & vendor earning both → 0.
  applyRefundToBooking({
    booking,
    refundAmount: amountPaise / 100,
    refundPercent: 100,
    reason: 'slot_expired_before_payment',
    message: LATE_PAYMENT_REFUND_MESSAGE,
    razorpayRefundId: refund?.id || null,
    status: refund ? 'pending' : 'failed',
    refundRequestedAt: new Date(),
  });
  await booking.save();

  if (record) {
    record.status = 'refund_pending';
    record.razorpayPaymentId = paymentId;
    record.webhookProcessed = true;
    record.verifyProcessed = true;
    await record.save();
  }

  try {
    await AuditLog.create({
      entityType: 'booking',
      entityId: booking._id,
      action: 'late_payment_auto_refund',
      previousState: { status: 'cancelled', paymentStatus: 'pending' },
      newState: { status: 'cancelled', paymentStatus: 'refunded' },
      source: 'webhook',
    });
  } catch (e) { /* audit is best-effort */ }

  try {
    if (global.io) {
      const populated = await Booking.findById(booking._id)
        .populate('parkingSpace')
        .populate('user', 'name email phone');
      global.io.emit('booking-updated', { booking: populated });
      const uid = populated?.user?._id?.toString() || populated?.user?.toString();
      if (uid) global.io.to(`user-${uid}`).emit('booking-updated', { booking: populated });
    }
    await sendNotificationToUser(booking, 'Refund initiated', LATE_PAYMENT_REFUND_MESSAGE);
  } catch (e) {
    logger.warn('[late-payment refund] notify failed:', e?.message || e);
  }
}

export default {
  LATE_PAYMENT_REFUND_MESSAGE,
  processRazorpayRefund,
  refundExpiredCapture,
};
