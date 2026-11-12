import cron from 'node-cron';
import Booking from '../models/Booking.js';
import { logger } from '../utils/logger.js';

// to handle the PENDING status booking when user not paid within 3 mins so then PENDING -> UNPAID

export const startAbandonedBookingWorker = () => {
  // Run every 1 minute
  cron.schedule('*/1 * * * *', async () => {
    try {
      const cutoff = new Date(Date.now() - 3 * 60 * 1000); // 3 minutes ago

      // Find all bookings still stuck in pending after 3 mins
      const abandonedBookings = await Booking.find({
        status: 'pending',
        paymentStatus: 'pending',
        createdAt: { $lte: cutoff }
      });

      if (abandonedBookings.length > 0) {
        logger.info(`[Worker] Found ${abandonedBookings.length} abandoned bookings (>3 mins old). Marking them unpaid/cancelled.`);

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
