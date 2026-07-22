import { createClient } from "redis";
import Redis from "ioredis";

let pubClient = null;
let subClient = null;
let redisClient = null;

export const connectRedis = async () => {
  if (!process.env.REDIS_URL) {
    console.warn("⚠️  REDIS_URL not set — Redis features disabled (queues, AI context)");
    return;
  }
  try {
    redisClient = new Redis(process.env.REDIS_URL, {
      maxRetriesPerRequest: null,
      connectTimeout: 5000,
      lazyConnect: true,
    });
    
    redisClient.on('error', (err) => {
      console.warn("⚠️  redisClient connection error:", err.message);
    });
    
    await redisClient.connect();

    pubClient = createClient({ url: process.env.REDIS_URL });
    pubClient.on('error', (err) => {
      console.warn("⚠️  pubClient connection error:", err.message);
    });

    subClient = pubClient.duplicate();
    subClient.on('error', (err) => {
      console.warn("⚠️  subClient connection error:", err.message);
    });

    await Promise.all([pubClient.connect(), subClient.connect()]);
    console.log("✅ Redis connected");
  } catch (err) {
    console.error("⚠️  Redis unavailable:", err.message, "— continuing without Redis");
    redisClient = null;
    pubClient = null;
    subClient = null;
  }
};

export const getPubClient = () => pubClient;
export const getSubClient = () => subClient;
export const getRedisClient = () => redisClient;
