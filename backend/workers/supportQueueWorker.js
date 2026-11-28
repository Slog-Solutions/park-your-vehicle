import "../config/loadEnv.js";
import { Worker } from "bullmq";
import { connectRedis, getQueueRedisClient, getRedisClient } from "../config/redis.js";
import { processNotificationJob } from "../services/supportNotification.service.js";
import { logger } from '../utils/logger.js';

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

  worker.on("completed", (job) => logger.info(`✅ Job ${job.id} (${job.name}) completed`));
  worker.on("failed", (job, err) => logger.error(`❌ Job ${job?.id} failed:`, err.message));

  logger.info("🚀 Notification worker started");
})();
