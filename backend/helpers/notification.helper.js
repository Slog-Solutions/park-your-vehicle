import UserToken from '../models/UserToken.js';
import NotificationService from '../services/NotificationService.js';
import { logger } from '../utils/logger.js';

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

    // Send to all tokens in a single multicast batch call instead of serial loop
    const res = await NotificationService.sendToMultiple(tokens, title, body);

    // Automatically purge dead/invalid tokens from DB so they never slow down future notifications
    if (res && Array.isArray(res.responses)) {
      const deadTokens = [];
      res.responses.forEach((resp, idx) => {
        if (!resp.success) {
          const code = resp.error?.code || resp.error?.message;
          if (
            code === 'messaging/registration-token-not-registered' ||
            code === 'messaging/mismatched-credential' ||
            code === 'messaging/invalid-argument' ||
            code === 'messaging/invalid-registration-token'
          ) {
            deadTokens.push(tokens[idx]);
          }
        }
      });

      if (deadTokens.length > 0) {
        logger.warn(`[NotificationHelper] Purging ${deadTokens.length} dead token(s) for user ${userId}`);
        await UserToken.deleteMany({ token: { $in: deadTokens } }).catch(() => {});
      }
    }
  } catch (err) {
    logger.error('Notification error', err);
  }
};
