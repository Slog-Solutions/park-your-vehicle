import Booking from "../models/Booking.js";

export const scheduleBookingNotifications = async (booking) => {
  try {
    if (!booking || !booking.startTime || !booking.endTime) return;
    // Handled dynamically by background cron runner
  } catch (err) {
    console.error("[Worker] Notification schedule error:", err.message || err);
  }
};
