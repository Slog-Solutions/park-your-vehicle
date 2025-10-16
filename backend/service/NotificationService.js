import { firebaseApp } from "../utils/firebase.js";
import { getMessaging } from "firebase-admin/messaging";
import UserToken from "../models/UserToken.js";

const messaging = getMessaging(firebaseApp);

class NotificationService {
  // Send a single data-only message
  static async sendDataMessage(token, payload) {
    try {
      return await messaging.send({
        token,
        data: payload.data
      });
    } catch (err) {
      // Remove invalid/stale token
      if (err.code === 'messaging/registration-token-not-registered') {
        console.log(`Token ${token} is invalid. Removing from DB.`);
        await UserToken.deleteOne({ token });
        return null;
      }
      throw err;
    }
  }

  // Send data-only message to multiple tokens
  static async sendDataMessageMultiple(tokens, payload) {
    const responses = [];
    for (const token of tokens) {
      try {
        const resp = await NotificationService.sendDataMessage(token, payload(token));
        if (resp) responses.push(resp);
      } catch (err) {
        console.error(`Error sending to token ${token}:`, err.message);
      }
    }
    return responses;
  }
}

export default NotificationService;
