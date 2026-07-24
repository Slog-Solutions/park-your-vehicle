import cron from 'node-cron';
import { PaymentRecord } from '../models/PaymentRecord.js';
import Booking from '../models/Booking.js';
import Razorpay from 'razorpay';
import dotenv from 'dotenv';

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
    console.warn('[Reconciler] emit failed:', e.message);
  }
};

// Mark a booking paid from a captured Razorpay payment. This is the reconciler
// safety net for the rare case where BOTH the client verify-payment AND the
// webhook failed to run. It mirrors the essential "confirm booking" transition.
const rescueBooking = async (booking, record, capturedPayment) => {
  if (booking.paymentStatus !== 'paid') {
    booking.paymentStatus = 'paid';
    booking.paymentMethod = 'razorpay';
    booking.paymentId = capturedPayment.id;
    if (capturedPayment.amount) booking.totalPrice = capturedPayment.amount / 100;

    if (record.type === 'fine') {
      booking.overdueFinePaid = true;
      if (booking.status === 'overdue') booking.status = 'active';
    } else if (!['active', 'overdue', 'completed', 'cancelled'].includes(booking.status)) {
      booking.status = 'accepted';
    }
    await booking.save();
  }

  record.status = 'captured';
  record.razorpayPaymentId = capturedPayment.id;
  record.webhookProcessed = true;
  record.verifyProcessed = true;
  await record.save();

  console.log(`[Reconciler] ✅ Rescued orphan payment ${capturedPayment.id} -> booking ${booking._id} marked paid`);
  await emitBookingUpdate(booking._id);
};

const refundOrphan = async (booking, record, capturedPayment) => {
  try {
    const refund = await razorpay.payments.refund(capturedPayment.id, {
      amount: capturedPayment.amount,
      speed: 'optimum',
      notes: { reason: 'auto_refund_orphan_payment', bookingId: String(record.bookingId) },
    });
    record.status = 'refund_pending';
    record.razorpayPaymentId = capturedPayment.id;
    record.metadata = { ...(record.metadata || {}), refundId: refund.id };
    await record.save();

    if (booking && booking.paymentStatus !== 'refunded') {
      booking.paymentStatus = 'refunded';
      booking.status = 'cancelled';
      await booking.save();
    }
    console.log(`[Reconciler] ↩ Refunded orphan payment ${capturedPayment.id} (booking missing/cancelled): ${refund.id}`);
  } catch (refundErr) {
    console.error(`[Reconciler] Failed to refund ${capturedPayment.id}:`, refundErr.message || refundErr);
  }
};

// Find the captured payment (if any) for a Razorpay order.
const findCapturedPayment = async (orderId) => {
  try {
    const res = await razorpay.orders.fetchPayments(orderId);
    const items = res?.items || [];
    return items.find((p) => p.status === 'captured') || null;
  } catch (e) {
    console.warn(`[Reconciler] fetchPayments failed for ${orderId}:`, e.message);
    return null;
  }
};

const reconcileOnce = async () => {
  // Records old enough that the webhook + client callback have had time to run,
  // but still not in a terminal state — these are the candidates to reconcile.
  const cutoff = new Date(Date.now() - 5 * 60 * 1000);
  const staleCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const pending = await PaymentRecord.find({
    status: { $in: ['created', 'captured'] },
    createdAt: { $lte: cutoff },
  }).limit(100);

  if (!pending.length) return;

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
        // Money WAS captured at Razorpay.
        if (booking && booking.status !== 'cancelled') {
          await rescueBooking(booking, record, capturedPayment); // recover the payment
        } else {
          await refundOrphan(booking, record, capturedPayment);  // booking gone/cancelled → refund
        }
      } else if (record.createdAt <= staleCutoff && record.status === 'created') {
        // No payment ever captured and the order is a day old → abandoned checkout.
        record.status = 'failed';
        await record.save();
      }
    } catch (err) {
      console.error(`[Reconciler] error on record ${record._id}:`, err.message || err);
    }
  }
};

export const startOrphanPaymentWorker = () => {
  // Reconcile every 5 minutes: rescue captured-but-unconfirmed payments,
  // refund captured payments whose booking is gone, expire abandoned orders.
  cron.schedule('*/5 * * * *', async () => {
    try {
      await reconcileOnce();
    } catch (err) {
      console.error('[Reconciler] job execution error:', err);
    }
  });
};
