import Booking from "../models/Booking.js";

export const scheduleBookingNotifications = async (booking) => {
  try {

    const startTime = new Date(booking.startTime);
    const endTime = new Date(booking.endTime);

    console.log(
      `[Cron] Booking ${booking._id} scheduled`,
      startTime,
      endTime
    );

    // nothing else needed because cron will check DB

  } catch (err) {
    console.error("Notification schedule error", err);
  }
};