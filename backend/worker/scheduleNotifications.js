import { notificationQueue } from "../queues/notificationQueue.js";

const scheduleBookingNotifications = async (booking) => {
  try {
    const startTime = new Date(booking.startTime).getTime();
    const endTime = new Date(booking.endTime).getTime();

    const checkinReminderDelay = startTime - Date.now() - 5 * 60 * 1000;
    const checkoutReminderDelay = endTime - Date.now();

    if (checkinReminderDelay > 0) {
      await notificationQueue.add(
        "checkinReminder",
        {
          userId: booking.user,
          bookingId: booking._id,
        },
        {
          delay: checkinReminderDelay,
          attempts: 3,
        }
      );
    }

    if (checkoutReminderDelay > 0) {
      await notificationQueue.add(
        "checkoutReminder",
        {
          userId: booking.user,
          bookingId: booking._id,
        },
        {
          delay: checkoutReminderDelay,
          attempts: 3,
        }
      );
    }

    console.log("📅 Notification jobs scheduled:", booking._id);
  } catch (err) {
    console.error("❌ Failed to schedule notification", err);
  }
};

export { scheduleBookingNotifications };