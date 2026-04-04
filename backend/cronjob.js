// import cron from 'node-cron';
// import Booking from './models/Booking.js';
// import UserToken from './models/UserToken.js';
// import NotificationService from './service/NotificationService.js';

// // Helper: send notification to all tokens for user, skip invalid
// const sendNotificationToUser = async (booking, minutesBefore) => {
//   if (!booking.user) return;

//   try {
//     console.log(`[Reminder] Preparing to send ${minutesBefore}-min reminder for booking ${booking._id}`);

//     const tokens = (await UserToken.find({ userId: booking.user }).select('token -_id'))
//       .map(t => t.token)
//       .filter(Boolean);

//     console.log(`[Reminder] Found ${tokens.length} tokens for user ${booking.user}`);

//     if (!tokens.length) return;

//     const title = 'Parking time ending soon';
//     const body = `Your parking session will end in ${minutesBefore} minutes. Consider extending if needed.`;

//     // Send individually so that failure of one token doesn't stop others
//     for (const token of tokens) {
//       try {
//         console.log(`[Reminder] Sending notification to token: ${token}`);
//         await NotificationService.sendToDevice(token, title, body);
//         console.log(`[Reminder] Notification sent successfully to ${token}`);
//       } catch (err) {
//         if (err.code === 'messaging/registration-token-not-registered') {
//           console.warn(`[Reminder] Invalid FCM token skipped: ${token}`);
//         } else {
//           console.error(`[Reminder] FCM error for token ${token}`, err);
//         }
//       }
//     }

//     console.log(`[Reminder] Completed sending ${minutesBefore}-min reminder for booking ${booking._id}`);
//   } catch (err) {
//     console.error('[Reminder] Failed to send notification', err);
//   }
// };

// // Main cron job function
// export const startBookingReminderCron = () => {
//   console.log('Booking reminder cron started...');

//   // Run every minute
//   cron.schedule('* * * * *', async () => {
//     console.log(`[Cron] Running booking reminder check at ${new Date().toISOString()}`);
//     try {
//       const now = new Date();
//       const bookings = await Booking.find({
//         endTime: { $gte: now }
//       }).populate('user', 'name email');

//       console.log(`[Cron] Found ${bookings.length} bookings with endTime in the future`);

//       bookings.forEach(booking => {
//         console.log(`[Cron] Booking ${booking._id} status: ${booking.status}, paymentStatus: ${booking.paymentStatus}`);

//         const endTs = new Date(booking.endTime).getTime();
//         const remainingMs = endTs - now.getTime();
//         const remainingMinutes = Math.ceil(remainingMs / (1000 * 60));

//         console.log(`[Cron] Booking ${booking._id} ends in ${remainingMinutes} minutes`);

//         const reminderMinutes = [50, 25, 20, 10, 5]; // minutes before end
//         reminderMinutes.forEach(minutes => {
//           const delayMs = remainingMs - minutes * 60 * 1000;

//           if (delayMs <= 0 && delayMs > -60 * 1000) {
//             console.log(`[Cron] Triggering ${minutes}-min reminder for booking ${booking._id}`);
//             sendNotificationToUser(booking, minutes);
//           }
//         });
//       });
//     } catch (err) {
//       console.error('[Cron] Error fetching bookings', err);
//     }
//   });
// };




// const sendNotificationToUser = async (booking, minutesBefore) => {
//   if (!booking.user) return;

//   try {
//     console.log(`[Reminder] Preparing to send ${minutesBefore}-min reminder for booking ${booking._id}`);

//     const tokens = (await UserToken.find({ userId: booking.user }).select('token -_id'))
//       .map(t => t.token)
//       .filter(Boolean);

//     console.log(`[Reminder] Found ${tokens.length} tokens for user ${booking.user}`);

//     if (!tokens.length) return;

//     const title = 'Parking time ending soon';
//     const body = `Your parking session will end in ${minutesBefore} minutes. Consider extending if needed.`;

//     for (const token of tokens) {
//       try {
//         console.log(`[Reminder] Sending notification to token: ${token}`);

//         await NotificationService.sendToDevice(token, title, body);

//         console.log(`[Reminder] Notification sent successfully to ${token}`);

//       } catch (err) {

//         if (err.code === 'messaging/registration-token-not-registered') {
//           console.warn(`[Reminder] Invalid FCM token skipped: ${token}`);
//         } else {
//           console.error(`[Reminder] FCM error for token ${token}`, err);
//         }

//       }
//     }

//     console.log(`[Reminder] Completed sending ${minutesBefore}-min reminder for booking ${booking._id}`);

//   } catch (err) {
//     console.error('[Reminder] Failed to send notification', err);
//   }
// };

import cron from 'node-cron';
import Booking from './models/Booking.js';
import UserToken from './models/UserToken.js';
import NotificationService from './service/NotificationService.js';


export const sendNotificationToUser = async (booking, title, body) => {
  if (!booking.user) return;

  try {
    const userId = booking.user?._id || booking.user;

    const tokens = (await UserToken.find({ userId }).select('token -_id'))
      .map(t => t.token)
      .filter(Boolean);

    if (!tokens.length) return;

    for (const token of tokens) {
      try {
        await NotificationService.sendToDevice(token, title, body);
      } catch (err) {
        if (err.code === 'messaging/registration-token-not-registered') {
          console.warn(`Invalid token removed: ${token}`);

          // ✅ optional: delete invalid token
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
        status: { $in: ['accepted', 'active', 'overdue'] }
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

        console.log(`[Cron] Booking ${booking._id} start in ${startRemaining} min, end in ${endRemaining} min`);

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

      console.log("Overdue reminder sent:", booking._id, "at", minutesAfterEnd);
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
