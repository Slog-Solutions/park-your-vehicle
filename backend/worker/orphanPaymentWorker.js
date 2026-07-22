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

export const startOrphanPaymentWorker = () => {
  // Run every 5 minutes
  cron.schedule('*/5 * * * *', async () => {
    try {
      const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);

      const orphanRecords = await PaymentRecord.find({
        status: 'captured',
        createdAt: { $lte: tenMinutesAgo }
      });

      if (!orphanRecords.length) return;

      for (const record of orphanRecords) {
        // Double check booking status
        const booking = await Booking.findById(record.bookingId);
        
        // If booking doesn't exist, or it is cancelled, or paymentStatus is not 'paid'
        // And record status is still 'captured', it means it is an orphan payment.
        if (!booking || booking.paymentStatus !== 'paid' || booking.status === 'cancelled') {
          console.log(`[OrphanPaymentWorker] Detected orphan payment ${record.razorpayPaymentId} for order ${record.razorpayOrderId}`);
          
          try {
            // Initiate refund via Razorpay
            const refund = await razorpay.payments.refund(record.razorpayPaymentId, {
              amount: record.amount, // in paise
              speed: "optimum",
              notes: {
                reason: "auto_refund_orphan_payment",
                bookingId: record.bookingId.toString()
              }
            });

            console.log(`[OrphanPaymentWorker] Refund initiated for ${record.razorpayPaymentId}:`, refund.id);

            // Update record
            record.status = 'refund_pending';
            record.metadata = { ...record.metadata, refundId: refund.id };
            await record.save();

            // Mark booking as refunded (if it exists)
            if (booking && booking.paymentStatus !== 'refunded') {
              booking.paymentStatus = 'refunded';
              booking.status = 'cancelled';
              await booking.save();
            }

          } catch (refundErr) {
            console.error(`[OrphanPaymentWorker] Failed to refund ${record.razorpayPaymentId}:`, refundErr.message || refundErr);
          }
        } else if (booking && booking.paymentStatus === 'paid') {
           // It's not orphan, somehow record status is out of sync, fix it silently
           record.verifyProcessed = true;
           await record.save();
        }
      }
    } catch (err) {
      console.error('[OrphanPaymentWorker] Error in job execution:', err);
    }
  });
};
