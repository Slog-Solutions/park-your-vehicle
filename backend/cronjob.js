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


import cron from 'node-cron';
import Booking from './models/Booking.js';
import UserToken from './models/UserToken.js';
import NotificationService from './service/NotificationService.js';
// import { releaseParkingSpot } from './controllers/booking.js';

// Helper: send notification to all tokens for user, skip invalid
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

        // ✅ skip invalid
        if (!booking.startTime || !booking.endTime) continue;

        const startTs = new Date(booking.startTime).getTime();
        const endTs = new Date(booking.sessionEndAt || booking.endTime).getTime();

        if (isNaN(startTs) || isNaN(endTs)) continue;

        const startRemaining = Math.ceil((startTs - now.getTime()) / 60000);
        const endRemaining = Math.ceil((endTs - now.getTime()) / 60000);

        console.log(`[Cron] Booking ${booking._id} start in ${startRemaining} min, end in ${endRemaining} min`);

        // 🚫 prevent re-processing
        if (booking.status === "cancelled" || booking.status === "completed") continue;

        // =========================
        // ✅ CHECK-IN REMINDER
        // =========================
        if (
          startRemaining <= 5 &&
          startRemaining > 3 &&
          !booking.checkinReminderSent
        ) {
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
        // if (
        //   booking.paymentStatus === "paid" &&
        //   booking.status === "accepted"
        // ) {
        //   // 10 min grace after end
        //   if (endRemaining <= -10) {

        //     booking.status = "cancelled";
        //     booking.cancelledAt = new Date();

        //     await booking.save();

        //     console.log(`[Cron] Auto cancelled (no check-in): ${booking._id}`);

        //     // ✅ release slot ONLY if it was occupied
        //     try {
        //       if (booking.parkingSpace && booking.startedAt) {
        //         await releaseParkingSpot(booking.parkingSpace, booking);
        //       }
        //     } catch (err) {
        //       console.warn("Slot release failed:", err);
        //     }

        //     // ✅ notify user
        //     await sendNotificationToUser(
        //       booking,
        //       "Booking Cancelled",
        //       "Your booking was cancelled because you did not check in on time."
        //     );

        //     continue; // ⛔ stop further processing
        //   }
        // }

        if (
  booking.paymentStatus === "paid" &&
  booking.status === "accepted" &&
  !booking.startedAt
) {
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

        if (
          endRemaining <= reminderTime &&
          endRemaining > reminderTime - 2 &&
          !booking.checkoutReminderSent
        ) {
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
  //       if (
  //         endRemaining <= 0 &&
  //         booking.status === "active" &&
  //         booking.overdueFinePaid === false
  //       ) {
  //        booking.status = "overdue";
  // booking.overdueFinePaid = false;

  // await booking.save();

  // console.log(`[Cron] Booking overdue: ${booking._id}`);
  //       }
        if (
          endRemaining <= 0 &&
          booking.status === "active"
        ) {
          const overdueBooking = await Booking.findOneAndUpdate(
            {
              _id: booking._id,
              status: "active",
              overdueFinePaid: { $ne: true },
            },
            {
              $set: {
                status: "overdue",
                overdueFinePaid: false,
              },
            },
            { new: true }
          );

          if (!overdueBooking) {
            continue;
          }

          console.log(`[Cron] Booking overdue: ${overdueBooking._id}`);
        }

        // =========================
        // ✅ OVERDUE REMINDER
        // =========================
        if (
          booking.status === "overdue" &&
          booking.overdueStartAt &&
          !booking.overdueFinePaid
        ) {
          const overdueMinutes = Math.floor(
            (now.getTime() - new Date(booking.overdueStartAt).getTime()) / 60000
          );

          if (overdueMinutes >= 5 && !booking.overdueReminderSent) {
            await sendNotificationToUser(
              booking,
              "Overdue Alert",
              "Your booking is overdue. Pay now to avoid additional fine."
            );

            booking.overdueReminderSent = true;
            await booking.save();
          }
        }

      }

    } catch (err) {
      console.error("[Cron] Error", err);
    }

  });

};
