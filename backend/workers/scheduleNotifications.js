import { logger } from '../utils/logger.js';
import Booking from "../models/Booking.js";

export const scheduleBookingNotifications = async (booking) => {
  try {
    if (!booking || !booking.startTime || !booking.endTime) return;
    // Handled dynamically by background cron runner
  } catch (err) {
    logger.error("[Worker] Notification schedule error:", err.message || err);
  }
};
