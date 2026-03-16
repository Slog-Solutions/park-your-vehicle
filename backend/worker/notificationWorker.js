import { Worker } from "bullmq";
import { connection } from "../queues/notificationQueue.js";
import UserToken from "../models/UserToken.js";
import NotificationService from "../service/NotificationService.js";

console.log("🔔 Notification worker started");

const worker = new Worker(
  "notificationQueue",
  async (job) => {
    const { userId } = job.data;

    const tokensDoc = await UserToken.find({ userId }).select("token -_id");

    const tokens = tokensDoc.map((t) => t.token);

    if (!tokens.length) return;

    if (job.name === "checkinReminder") {
      await NotificationService.sendToMultiple(
        tokens,
        "Parking Starting Soon",
        "Your parking booking starts in 5 minutes"
      );
    }

    if (job.name === "checkoutReminder") {
      await NotificationService.sendToMultiple(
        tokens,
        "Parking Ending Soon",
        "Your parking session will end soon. Please checkout."
      );
    }

    console.log("✅ Notification job completed:", job.name);
  },
  { connection }
);

worker.on("failed", (job, err) => {
  console.error("❌ Job failed:", err);
});