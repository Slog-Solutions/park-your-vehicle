import UserToken from '../models/UserToken.js';
import NotificationService from '../services/NotificationService.js';

/**
 * Helper to send FCM notifications to all unique registered device tokens for a booking's user.
 * @param {Object} booking - Booking mongoose document or object containing user ID
 * @param {string} title - Notification title
 * @param {string} body - Notification message body
 */
export const sendNotificationToUser = async (booking, title, body) => {
  if (!booking || !booking.user) return;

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
