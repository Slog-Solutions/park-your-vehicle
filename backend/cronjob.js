import cron from 'node-cron';
import Booking from './models/Booking.js';
import UserToken from './models/UserToken.js';
import NotificationService from './services/NotificationService.js';
import { PAYMENT_WINDOW_MS } from './config/timings.js';


export const sendNotificationToUser = async (booking, title, body) => {
  if (!booking.user) return;

  try {
    const userId = booking.user?._id || booking.user;

    const rawTokens = (await UserToken.find({ userId }).select('token -_id'))
      .map(t => t.token)
      .filter(Boolean);

    // ✅ Deduplicate tokens so a user never receives multiple copies of the same notification
    const tokens = [...new Set(rawTokens)];

    if (!tokens.length) return;

    for (const token of tokens) {
      try {
        await NotificationService.sendToDevice(token, title, body);
      } catch (err) {
        if (err.code === 'messaging/registration-token-not-registered') {
          console.warn(`Invalid token removed: ${token}`);
          await UserToken.deleteOne({ token });
        } else {
          console.error('FCM error:', err);
        }
      }
    }
  } catch (err) {
    console.error('Notification error', err);
  }
};

// Main cron job function
export const startBookingReminderCron = () => {

  console.log('Booking reminder cron started...');

  cron.schedule('* * * * *', async () => {

    console.log(`[Cron] Running booking reminder check at ${new Date().toISOString()}`);

    try {

      const now = new Date();

      const bookings = await Booking.find({
        status: { $in: ['accepted', 'active', 'overdue', 'pending'] }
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

            console.log(`[Cron] Pass activated: ${booking._id}`);
          }

          // ✅ COMPLETE PASS
          if (
            booking.status === "active" &&
            now.getTime() >= endTs
          ) {
            booking.status = "completed";
            booking.completedAt = new Date();
            await booking.save();

            console.log(`[Cron] Pass completed: ${booking._id}`);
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

        // console.log(`[Cron] Booking ${booking._id} start in ${startRemaining} min, end in ${endRemaining} min`);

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
              console.log(`[Cron] Auto cancelled abandoned pending booking: ${booking._id}`);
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

            booking.status = "cancelled";
            booking.cancelledAt = new Date();

            await booking.save();

            console.log(`[Cron] Auto cancelled (no check-in): ${booking._id}`);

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
              console.warn('[Cron auto-cancel] emit failed', emitErr);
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
        // ✅ MARK OVERDUE
        // =========================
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

            console.log("Marked overdue AFTER GRACE:", fresh._id);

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
              console.warn('[Cron overdue mark] emit failed', emitErr);
            }
          }
        }
        // =========================
        // ✅ OVERDUE REMINDER
        // =========================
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

              // console.log("Overdue reminder sent:", booking._id, "at", minutesAfterEnd);
            }
          }
        }


        // grace notification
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
      console.error("[Cron] Error", err);
    }

  });

};

// ─── STUCK-BOOKING CLEANUP CRON ────────────────────────────────────────────
// The loop above marks a booking 'overdue' and reminds the buyer, but never
// resolves it — a buyer who never checks out stays 'overdue' forever, and
// the slot stays genuinely occupied that whole time (see the matching fix in
// controllers/booking.js, controllers/parking.js, and routes/payment.js's
// getActiveSlotAvailability, which now counts these instead of silently
// showing them as free). After STUCK_BOOKING_HOURS with no checkout,
// auto-complete it: the booking clearly happened and was paid for, the buyer
// simply never confirmed checkout, so this only frees the slot and closes
// the booking out — it does not touch payment, refund, or fine state.
const STUCK_BOOKING_HOURS = 24;

export const startStuckBookingCleanupCron = () => {
  console.log(`[Cron] Stuck-booking cleanup registered (hourly, ${STUCK_BOOKING_HOURS}h threshold).`);

  cron.schedule('15 * * * *', async () => {
    try {
      const cutoffMs = Date.now() - STUCK_BOOKING_HOURS * 60 * 60 * 1000;
      const overdue = await Booking.find({ status: 'overdue' });

      let cleaned = 0;
      for (const booking of overdue) {
        try {
          const effectiveEndTs = new Date(booking.sessionEndAt || booking.endTime).getTime();
          if (isNaN(effectiveEndTs) || effectiveEndTs > cutoffMs) continue;

          booking.status = 'completed';
          booking.completedAt = new Date();
          await booking.save();
          cleaned++;

          console.log(`[Cron] Auto-completed stuck-overdue booking ${booking._id} (overdue ${STUCK_BOOKING_HOURS}h+, never checked out)`);

          await sendNotificationToUser(
            booking,
            'Booking Closed',
            'Your overdue parking session was automatically closed after 24 hours. Contact support if this is unexpected.'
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
              global.io.emit('slot-freed', {
                parkingSpaceId: booking.parkingSpace,
                vehicleType: booking.vehicleType,
              });
            }
          } catch (emitErr) {
            console.warn('[Cron stuck-cleanup] emit failed', emitErr);
          }
        } catch (bookingErr) {
          console.error(`[Cron stuck-cleanup] failed for booking ${booking._id}:`, bookingErr.message || bookingErr);
        }
      }

      if (cleaned) {
        console.log(`[Cron] Stuck-booking cleanup auto-completed ${cleaned} booking(s).`);
      }
    } catch (err) {
      console.error('[Cron] Stuck-booking cleanup error:', err.message || err);
    }
  });
};

// ─── BBPS SYNC CRON ───────────────────────────────────────────────────────────
// Runs every Sunday at 2:00 AM to refresh all biller data from KwikAPI.
// Biller details are fetched in batches (15/run) to stay within rate limits.
// Full biller-details sync may take several runs over the week if there are many billers.

export const startBbpsSyncCron = () => {
  console.log('[BBPS Cron] Weekly sync cron registered (Sun 2:00 AM).');

  // Step 1 & 2: Sync categories + biller list — every Sunday 2:00 AM
  cron.schedule('0 2 * * 0', async () => {
    console.log('[BBPS Cron] Starting weekly category + biller list sync...');
    try {
      const { syncServiceCategories, syncBillerList } = await import('./services/bbps.service.js');
      await syncServiceCategories();
      await syncBillerList();
      console.log('[BBPS Cron] Category + biller list sync complete.');
    } catch (err) {
      console.error('[BBPS Cron] Sync error:', err.message);
    }
  });

  // Step 3: Fetch biller details in batches — every day at 3:00 AM
  // Will process 15 pending billers per run until all are fetched.
  // Once all fetched, does nothing (details_fetched = true skips them).
  cron.schedule('0 3 * * *', async () => {
    console.log('[BBPS Cron] Running biller details batch sync...');
    try {
      const { syncBillerDetails } = await import('./services/bbps.service.js');
      const result = await syncBillerDetails(15);
      console.log('[BBPS Cron] Biller details batch result:', result);
    } catch (err) {
      console.error('[BBPS Cron] Biller details sync error:', err.message);
    }
  });
};
// ─── RECHARGE SYNC CRON ───────────────────────────────────────────────────────
export const startRechargeSyncCron = () => {
  console.log('[Recharge Cron] Weekly operator + plan sync cron registered.');

  // Sync Prepaid + DTH operator list every Sunday 3:00 AM
  cron.schedule('0 3 * * 0', async () => {
    console.log('[Recharge Cron] Syncing operators...');
    try {
      const { syncRechargeOperators } = await import('./services/recharge.service.js');
      const result = await syncRechargeOperators();
      console.log('[Recharge Cron] Operators sync done:', result);
    } catch (err) {
      console.error('[Recharge Cron] Operator sync error:', err.message);
    }
  });

  // Sync mobile plans in batch — daily 4:00 AM (10 combos per run)
  cron.schedule('0 4 * * *', async () => {
    console.log('[Recharge Cron] Syncing mobile plans batch...');
    try {
      const { syncAllMobilePlansBatch } = await import('./services/recharge.service.js');
      const result = await syncAllMobilePlansBatch(10);
      console.log('[Recharge Cron] Mobile plans sync done:', result);
    } catch (err) {
      console.error('[Recharge Cron] Mobile plans sync error:', err.message);
    }
  });

  // Sync DTH plans in batch — daily 4:30 AM (15 operators per run)
  cron.schedule('30 4 * * *', async () => {
    console.log('[Recharge Cron] Syncing DTH plans batch...');
    try {
      const { syncAllDthPlansBatch } = await import('./services/recharge.service.js');
      const result = await syncAllDthPlansBatch(15);
      console.log('[Recharge Cron] DTH plans sync done:', result);
    } catch (err) {
      console.error('[Recharge Cron] DTH plans sync error:', err.message);
    }
  });
};
