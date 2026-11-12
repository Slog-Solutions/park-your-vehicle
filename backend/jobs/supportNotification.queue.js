import { Queue } from "bullmq";
import { getQueueRedisClient, getRedisClient } from "../config/redis.js";
import { logger } from '../utils/logger.js';

let notificationQueue = null;

const getQueue = () => {
  if (!notificationQueue) {
    const client = getQueueRedisClient?.() || getRedisClient();
    if (!client) return null;
    notificationQueue = new Queue("notifications", {
      connection: client,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 1000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });
  }
  return notificationQueue;
};

// Silently skip if Redis is not configured — never blocks the main request
export default {
  add: async (name, data) => {
    try {
      const q = getQueue();
      if (!q) return; // Redis not running, skip gracefully
      await Promise.race([
        q.add(name, data),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("queue timeout")), 2000)
        ),
      ]);
    } catch (err) {
      logger.warn("[QUEUE] Skipped job:", name, "-", err.message);
    }
  },
};
