import UserToken from '../models/UserToken.js';
import { firebaseApp } from '../utils/firebase.js';
import { getMessaging } from 'firebase-admin/messaging';
import OneSignalService from './OneSignalService.js';

const messaging = getMessaging(firebaseApp);

class NotificationService {
  static async sendToDevice(token, title, body, data = {}, bodyMessage = null) {
    const finalBody = bodyMessage || body;
    const message = {
      notification: { title, body: finalBody },
      data,
      token,
    };

    try {
      // FCM
      const res = await messaging.send(message);

      // OneSignal (iOS)
      const user = await UserToken.findOne({ token }).select('playerId');
      if (user?.playerId) {
        await OneSignalService.sendToUsers([user.playerId], title, finalBody, data);
      }

      return res;
    } catch (err) {
      console.error('[NotificationService] sendToDevice error:', err.message || err);
    }
  }

  static async sendToMultiple(tokens, title, body, data = {}, bodyMessage = null) {
    if (!tokens || tokens.length === 0) {
      return { successCount: 0, failureCount: 0, responses: [] };
    }

    const finalBody = bodyMessage || body;
    const message = {
      notification: { title, body: finalBody },
      data,
      tokens,
    };

    try {
      // FCM
      const fcmRes = await messaging.sendEachForMulticast(message);

      // OneSignal (iOS)
      const users = await UserToken.find({ token: { $in: tokens } }).select('playerId');
      const playerIds = users.map((u) => u.playerId).filter(Boolean);
      if (playerIds.length) {
        await OneSignalService.sendToUsers(playerIds, title, finalBody, data);
      }

      return fcmRes;
    } catch (err) {
      console.error('[NotificationService] sendToMultiple error:', err.message || err);
    }
  }
}

export const saveDeviceToken = async (req, res) => {
  try {
    const userId = req.user._id;
    const { playerId, deviceType, deviceInfo } = req.body;

    if (!playerId) {
      return res.status(400).json({ success: false, message: 'playerId is required' });
    }

    let existing = await UserToken.findOne({ userId });
    if (existing) {
      existing.playerId = playerId;
      if (deviceType) existing.deviceType = deviceType;
      if (deviceInfo) existing.deviceInfo = deviceInfo;
      await existing.save();
    } else {
      await UserToken.create({ userId, playerId, deviceType, deviceInfo });
    }

    return res.status(200).json({ success: true, message: 'OneSignal playerId saved successfully' });
  } catch (error) {
    console.error('[NotificationService] saveDeviceToken error:', error.message || error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

export default NotificationService;
