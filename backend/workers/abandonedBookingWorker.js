import cron from 'node-cron';
import Booking from '../models/Booking.js';
import { logger } from '../utils/logger.js';

// to handle the PENDING status booking when user not paid within 15 mins so then PENDING -> UNPAID
// NOTE: 3 minutes was too short — Razorpay/Cashfree webhooks + redirects can easily exceed that,
// causing paid bookings to be auto-cancelled before the webhook/verify-payment could mark them paid.
// 15 minutes gives enough headroom for all gateway flows including UPI collect & net-banking.

export const startAbandonedBookingWorker = () => {
  // Run every 1 minute
  cron.schedule('*/1 * * * *', async () => {
    try {
      const cutoff = new Date(Date.now() - 15 * 60 * 1000); // 15 minutes ago (was 3 min — caused paid bookings to get cancelled)

      // Find all bookings still stuck in pending after 15 mins.
      // paymentId: null guard ensures we never cancel a booking that already
      // received a Razorpay webhook (which sets paymentId before updating status).
      const abandonedBookings = await Booking.find({
        status: 'pending',
        paymentStatus: 'pending',
        paymentId: null,           // skip bookings where gateway already captured payment
        createdAt: { $lte: cutoff }
      });

      if (abandonedBookings.length > 0) {
        logger.info(`[Worker] Found ${abandonedBookings.length} abandoned bookings (>15 mins, no payment captured). Marking them unpaid/cancelled.`);

        for (const booking of abandonedBookings) {
          booking.status = 'cancelled';
          booking.paymentStatus = 'unpaid';
          await booking.save();

          // Optionally notify clients that the booking expired
          if (global.io) {
            const userId = booking.user?._id?.toString() || booking.user?.toString();
            if (userId) global.io.to(`user-${userId}`).emit('booking-updated', { booking, reason: 'timeout' });
          }
        }
      }
    } catch (error) {
      logger.error('[Worker] Error processing abandoned bookings:', error.message);
    }
  });
};
