import cron from 'node-cron';
import Booking from '../models/Booking.js';
import { PAYMENT_WINDOW_MS } from '../config/timings.js';
import { sendNotificationToUser } from '../helpers/notification.helper.js';
import RevenueConfig from '../models/RevenueConfig.js';
import { logger, formatIstIsoTimestamp } from '../utils/logger.js';

// Main cron job function
export const startBookingReminderCron = () => {

  logger.info('Booking reminder cron started...');

  cron.schedule('* * * * *', async () => {

    logger.info(`[Cron] Running booking reminder check at ${formatIstIsoTimestamp()}`);

    try {

      const now = new Date();
      const globalConfig = await RevenueConfig.findOne({ scope: 'global' });
      const autoCompleteHours = globalConfig?.lateExitRule?.autoCompleteAfterHours || 24;
      const autoCompleteThresholdMinutes = autoCompleteHours * 60;

      const nowMs = now.getTime();
      const fiveMinsFromNow = new Date(nowMs + 5 * 60000);
      const thirtyMinsFromNow = new Date(nowMs + 30 * 60000);
      const tenMinsAgo = new Date(nowMs - 10 * 60000);
      const paymentWindowCutoff = new Date(nowMs - PAYMENT_WINDOW_MS);

      const bookings = await Booking.find({
        $or: [
          // 1. Pass activation
          { isPass: true, status: 'accepted', paymentStatus: 'paid', startTime: { $lte: now } },
          // 2. Pass completion
          { isPass: true, status: 'active', $or: [{ passEnd: { $lte: now } }, { endTime: { $lte: now } }] },
          // 3. Check-in reminder
          { status: 'accepted', checkinReminderSent: false, startTime: { $lte: fiveMinsFromNow, $gt: now } },
          // 4. Auto cancel no check-in
          { status: 'accepted', paymentStatus: 'paid', startedAt: null, endTime: { $lte: now } },
          // 5. Checkout reminder
          { status: 'active', isPass: { $ne: true }, checkoutReminderSent: false, endTime: { $lte: thirtyMinsFromNow, $gt: now } },
          // 6. Grace notification
          { status: 'active', isPass: { $ne: true }, graceNotified: false, endTime: { $lte: now, $gt: tenMinsAgo } },
          // 7. Mark overdue
          { status: 'active', isPass: { $ne: true }, overdueFinePaid: false, endTime: { $lte: tenMinsAgo } },
          // 8. Overdue reminders & auto-complete
          { status: 'overdue' },
          // 9. Pending payment timeout
          { paymentStatus: 'pending', status: { $in: ['pending', 'accepted', 'confirmed'] }, createdAt: { $lte: paymentWindowCutoff } }
        ]
      }).populate('user', 'name email');

      for (const booking of bookings) {

        // 🔥 NEVER TOUCH if fine already paid
        if (booking.overdueFinePaid === true) {
          continue;
        }
        // ✅ skip invalid
        if (!booking.startTime || !booking.endTime) continue;

        // =========================
        // ✅ PASS BOOKING FLOW
        // =========================
        if (booking.isPass && booking.status !== "completed" && booking.status !== "cancelled") {

          const startTs = new Date(booking.startTime).getTime();
          const endTs = new Date(booking.passEnd || booking.endTime).getTime();

          // ✅ ACTIVATE PASS
          if (
            booking.paymentStatus === "paid" &&
            booking.status === "accepted" &&
            now.getTime() >= startTs
          ) {
            booking.status = "active";
            await booking.save();

            logger.info(`[Cron] Pass activated: ${booking._id}`);
          }

          // ✅ COMPLETE PASS
          if (
            booking.status === "active" &&
            now.getTime() >= endTs
          ) {
            booking.status = "completed";
            booking.completedAt = new Date();
            await booking.save();

            logger.info(`[Cron] Pass completed: ${booking._id}`);
          }

          continue;
        }

        const startTs = new Date(booking.startTime).getTime();
        const endTs = new Date(booking.sessionEndAt || booking.endTime).getTime();

        if (isNaN(startTs) || isNaN(endTs)) continue;

        const startRemaining = Math.ceil((startTs - now.getTime()) / 60000);
        const endRemaining = Math.ceil((endTs - now.getTime()) / 60000);
        const GRACE_MINUTES = 10;

        // minutes passed after session end
        const minutesAfterEnd = Math.floor(
          (now.getTime() - endTs) / 60000
        );

        // logger.info(`[Cron] Booking ${booking._id} start in ${startRemaining} min, end in ${endRemaining} min`);

        // 🚫 prevent re-processing
        if (booking.status === "cancelled" || booking.status === "completed") continue;

        // =========================
        // ✅ CHECK-IN REMINDER
        // =========================
        if (startRemaining <= 5 && startRemaining > 3 && !booking.checkinReminderSent) {
          await sendNotificationToUser(
            booking,
            "Check-in Reminder",
            "Your parking starts in 5 minutes."
          );

          booking.checkinReminderSent = true;
          await booking.save();
        }

        // =========================
        // ✅ AUTO CANCEL PENDING PAYMENTS (payment window TTL)
        // =========================
        if (booking.paymentStatus === "pending") {
          const createdMs = new Date(booking.createdAt).getTime();
          if (now.getTime() - createdMs > PAYMENT_WINDOW_MS) {
            // Payment window elapsed with no payment — release the slot.
            // Atomic + conditional: only cancel if it is STILL pending, so a
            // payment that landed in this same tick (webhook/verify flipped it
            // to 'paid') is never clobbered back to cancelled. This is one half
            // of the pay-after-expiry fix — the other half (refund a capture
            // that arrives AFTER this cancel) lives in the webhook/verify path.
            const cancelled = await Booking.findOneAndUpdate(
              { _id: booking._id, paymentStatus: 'pending', status: { $in: ['pending', 'accepted', 'confirmed'] } },
              { status: 'cancelled', cancelledAt: new Date() },
              { new: true }
            );
            if (cancelled) {
              logger.info(`[Cron] Auto cancelled abandoned pending booking: ${booking._id}`);
              if (global.io) {
                global.io.emit('slot-freed', {
                  parkingSpaceId: booking.parkingSpace,
                  vehicleType: booking.vehicleType,
                });
              }
            }
          }
          continue; // Don't process other reminders for pending bookings
        }

        // =========================
        // ✅ AUTO CANCEL (NO CHECK-IN)
        // =========================

        if (booking.paymentStatus === "paid" && booking.status === "accepted" && !booking.startedAt) {
          if (endRemaining <= 0) {

            booking.cancelReason = 'no_show';
            booking.status = "cancelled";
            booking.cancelledAt = new Date();

            await booking.save();

            logger.info(`[Cron] Auto cancelled (no check-in): ${booking._id}`);

            await sendNotificationToUser(
              booking,
              "Booking Cancelled",
              "You did not check-in on time."
            );

            // ✅ Emit socket events so apps update realtime
            try {
              const freshPopulated = await Booking.findById(booking._id)
                .populate('parkingSpace')
                .populate('user', 'name email');

              if (global.io) {
                const userIdStr = freshPopulated.user?._id?.toString() || freshPopulated.user?.toString();
                if (userIdStr) {
                  global.io.to(`user-${userIdStr}`).to(userIdStr).emit('booking-updated', { booking: freshPopulated });
                }
                if (freshPopulated.providerId) {
                  global.io.to(`provider-${freshPopulated.providerId}`).emit('provider-bookings', {
                    booking: freshPopulated,
                    type: 'updated',
                  });
                }
              }
            } catch (emitErr) {
              logger.warn('[Cron auto-cancel] emit failed', emitErr);
            }

            continue;
          }
        }

        // =========================
        // ✅ CHECKOUT REMINDER
        // =========================
        const durationMinutes = Math.ceil((endTs - startTs) / 60000);

        let reminderTime = 10;
        if (durationMinutes >= 60) reminderTime = 30;

        if (endRemaining <= reminderTime && endRemaining > reminderTime - 2 && !booking.checkoutReminderSent) {
          await sendNotificationToUser(
            booking,
            "Checkout Reminder",
            `Your parking will end in ${reminderTime} minutes.`
          );

          booking.checkoutReminderSent = true;
          await booking.save();
        }

        // =========================
        // ✅ MARK OVERDUE (AFTER GRACE)
        // =========================
        if (minutesAfterEnd >= GRACE_MINUTES) {

          const fresh = await Booking.findById(booking._id);
          if (!fresh) continue;

          if (
            fresh.status === "active" &&
            fresh.overdueFinePaid === false
          ) {
            fresh.status = "overdue";
            await fresh.save();

            logger.info("Marked overdue AFTER GRACE:", fresh._id);

            await sendNotificationToUser(
              fresh,
              "Overdue Started",
              "Your parking session exceeded grace time. Please pay fine."
            );

            // ✅ Emit socket events for realtime update
            try {
              const freshPopulated = await Booking.findById(fresh._id)
                .populate('parkingSpace')
                .populate('user', 'name email');

              if (global.io) {
                const userIdStr = freshPopulated.user?._id?.toString() || freshPopulated.user?.toString();
                if (userIdStr) {
                  global.io.to(`user-${userIdStr}`).to(userIdStr).emit('booking-updated', { booking: freshPopulated });
                }
                if (freshPopulated.providerId) {
                  global.io.to(`provider-${freshPopulated.providerId}`).emit('provider-bookings', {
                    booking: freshPopulated,
                    type: 'updated',
                  });
                }
              }
            } catch (emitErr) {
              logger.warn('[Cron overdue mark] emit failed', emitErr);
            }
          }
        }
        // =========================
        // ✅ OVERDUE REMINDER (NO EXTRA FIELD)
        // =========================
        if (
          booking.status === "overdue" &&
          !booking.overdueFinePaid
        ) {
          const reminderStart = GRACE_MINUTES + 1; // 15 min

          if (minutesAfterEnd >= reminderStart) {

            const diff = minutesAfterEnd - reminderStart;

            // ✅ send at 15, 25, 35, 45...
            if (diff % 10 === 0) {

              await sendNotificationToUser(
                booking,
                "Overdue Alert",
                "Your booking is overdue. Pay now to avoid additional fine."
              );

              // logger.info("Overdue reminder sent:", booking._id, "at", minutesAfterEnd);
            }
          }
        }

        // =========================
        // ✅ AUTO COMPLETE OVERDUE BOOKINGS (NO CHECKOUT)
        // =========================
        if (booking.status === "overdue" && minutesAfterEnd >= autoCompleteThresholdMinutes) {
          booking.status = "completed";
          booking.completedAt = new Date();
          booking.completionReason = "auto_complete_overdue";
          await booking.save();
          
          logger.info(`[Cron] Auto completed overdue booking: ${booking._id}`);
          
          await sendNotificationToUser(
            booking,
            "Booking Auto-Closed",
            "Your overdue parking session has been auto-closed."
          );
          
          try {
            const freshPopulated = await Booking.findById(booking._id)
              .populate('parkingSpace')
              .populate('user', 'name email');

            if (global.io) {
              const userIdStr = freshPopulated.user?._id?.toString() || freshPopulated.user?.toString();
              if (userIdStr) {
                global.io.to(`user-${userIdStr}`).to(userIdStr).emit('booking-updated', { booking: freshPopulated });
              }
              if (freshPopulated.providerId) {
                global.io.to(`provider-${freshPopulated.providerId}`).emit('provider-bookings', {
                  booking: freshPopulated,
                  type: 'updated',
                });
              }
            }
          } catch (emitErr) {
            logger.warn('[Cron auto-complete] emit failed', emitErr);
          }
          continue;
        }

        // =========================
        // ✅ GRACE PERIOD NOTIFICATION
        // =========================
        if (
          minutesAfterEnd >= 0 &&
          minutesAfterEnd < GRACE_MINUTES &&
          !booking.graceNotified
        ) {
          await sendNotificationToUser(
            booking,
            "Grace Period Started",
            "You have 10 minutes to checkout before fine applies."
          );

          booking.graceNotified = true;
          await booking.save();
        }
      }

    } catch (err) {
      logger.error("[Cron] Error", err);
    }

  });

};
