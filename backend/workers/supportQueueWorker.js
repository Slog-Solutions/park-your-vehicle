import "dotenv/config";
import { Worker } from "bullmq";
import { connectRedis, getQueueRedisClient, getRedisClient } from "../config/redis.js";
import { processNotificationJob } from "../services/supportNotification.service.js";

(async () => {
  await connectRedis();

  const client = getQueueRedisClient?.() || getRedisClient();
  const worker = new Worker(
    "notifications",
    async (job) => {
      await processNotificationJob(job);
    },
    {
      connection: client,
      concurrency: 5,
    }
  );

  worker.on("completed", (job) => console.log(`✅ Job ${job.id} (${job.name}) completed`));
  worker.on("failed", (job, err) => console.error(`❌ Job ${job?.id} failed:`, err.message));

  console.log("🚀 Notification worker started");
})();
