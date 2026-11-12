import { logger } from '../utils/logger.js';
import { getRedisClient } from "../config/redis.js";

const NOTIFICATION_CHANNEL = "support:notifications";

export const publishNotification = async (event, payload) => {
  try {
    const client = getRedisClient();
    await client.publish(NOTIFICATION_CHANNEL, JSON.stringify({ event, payload, ts: Date.now() }));
  } catch (err) {
    logger.error("[NOTIFICATION] Publish error:", err.message);
  }
};

export const processNotificationJob = async (job) => {
  const { name, data } = job;
  logger.info(`[NOTIFICATION] Processing job: ${name}`, data);

  switch (name) {
    case "new_message":
      await publishNotification("new_message", data);
      break;
    case "agent_assigned":
      await publishNotification("agent_assigned", data);
      break;
    case "ticket_status_changed":
      await publishNotification("ticket_status_changed", data);
      break;
    case "call_initiated":
      await publishNotification("call_initiated", data);
      break;
    case "call_completed":
      await publishNotification("call_completed", data);
      break;
    case "ticket_created":
      await publishNotification("ticket_created", data);
      break;
    case "escalate_to_agent":
      await publishNotification("escalate_to_agent", data);
      break;
    default:
      logger.warn("[NOTIFICATION] Unknown job:", name);
  }
};
