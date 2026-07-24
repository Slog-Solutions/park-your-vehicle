import "dotenv/config";
import { Worker } from "bullmq";
import { connectRedis, getRedisClient } from "../../../config/redis.js";
import { processNotificationJob } from "../notification/notification.service.js";

(async () => {
  await connectRedis();

  const worker = new Worker(
    "notifications",
    async (job) => {
      await processNotificationJob(job);
    },
    {
      connection: getRedisClient(),
      concurrency: 5,
    }
  );

  worker.on("completed", (job) => console.log(`✅ Job ${job.id} (${job.name}) completed`));
  worker.on("failed", (job, err) => console.error(`❌ Job ${job?.id} failed:`, err.message));

  console.log("🚀 Notification worker started");
})();
