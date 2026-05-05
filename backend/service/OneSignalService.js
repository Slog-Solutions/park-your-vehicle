import axios from "axios";

class OneSignalService {
  static async sendToUsers(playerIds, title, message, data = {}) {
    if (!playerIds || playerIds.length === 0) return;

    try {
      const response = await axios.post(
        "https://onesignal.com/api/v1/notifications",
        {
          app_id: process.env.ONESIGNAL_APP_ID,
          include_player_ids: playerIds,
          headings: { en: title },
          contents: { en: message },
          data,
        },
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Basic ${process.env.ONESIGNAL_API_KEY}`,
          },
        }
      );

      console.log("OneSignal Success:", response.data);
      return response.data;
    } catch (error) {
      console.error("OneSignal Error:", error.response?.data || error.message);
    }
  }
}

export default OneSignalService;