import { logger } from '../utils/logger.js';
import Redis from "ioredis";

let pubClient = null;
let subClient = null;
let redisClient = null;
let queueRedisClient = null;

export const connectRedis = async () => {
  if (!process.env.REDIS_URL) {
    logger.warn("⚠️  REDIS_URL not set — Redis features disabled (queues, AI context)");
    return;
  }
  try {
    // Primary client (ioredis) for cache, rate limiting, and locks:
    // - enableOfflineQueue: false ensures commands fail immediately instead of queuing/hanging when Redis drops or reconnects
    // - commandTimeout: 1500 prevents sluggish network calls from stalling Express requests
    // - maxRetriesPerRequest: 1 ensures quick fallback
    redisClient = new Redis(process.env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      commandTimeout: 1500,
      enableOfflineQueue: false,
      lazyConnect: true,
      retryStrategy(times) {
        // Stop retrying after 3 failed attempts to avoid blocking resources
        if (times > 3) {
          logger.warn("⚠️  Redis: Reconnect limit (3 attempts) reached — pausing retries");
          return null;
        }
        return Math.min(times * 500, 2000);
      },
    });

    let lastLoggedError = '';
    let lastLoggedTime = 0;
    redisClient.on('error', (err) => {
      if (err.code === 'ECONNRESET' || err.message?.includes('ECONNRESET')) return;
      if (err.message?.includes('enableOfflineQueue')) return;
      // Deduplicate repeated connection timeout errors within 15 seconds
      const now = Date.now();
      if (err.message === lastLoggedError && now - lastLoggedTime < 15000) {
        return;
      }
      lastLoggedError = err.message;
      lastLoggedTime = now;
      logger.warn("⚠️  redisClient connection error:", err.message);
    });
    
    await redisClient.connect();
    logger.info("✅ Redis connected");
  } catch (err) {
    logger.error("⚠️  Redis unavailable:", err.message, "— continuing without Redis");
    try {
      redisClient?.disconnect(false);
    } catch {}
    redisClient = null;
  }
};

export const getRedisClient = () => redisClient;

/**
 * Dedicated client for BullMQ queues/workers where BullMQ strictly requires
 * maxRetriesPerRequest: null and enableOfflineQueue: true.
 */
export const getQueueRedisClient = () => {
  if (!queueRedisClient && redisClient) {
    queueRedisClient = redisClient.duplicate({
      maxRetriesPerRequest: null,
      enableOfflineQueue: true,
    });
    queueRedisClient.on('error', (err) => {
      if (err.code === 'ECONNRESET' || err.message?.includes('ECONNRESET')) return;
      logger.warn("⚠️  queueRedisClient connection error:", err.message);
    });
  }
  return queueRedisClient;
};

// Kept for backwards compatibility if referenced by legacy modules
export const getPubClient = () => pubClient;
export const getSubClient = () => subClient;
