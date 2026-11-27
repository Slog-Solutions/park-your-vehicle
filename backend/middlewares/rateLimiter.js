import rateLimit, { MemoryStore } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { getRedisClient } from '../config/redis.js';

/**
 * HybridRateLimitStore
 * Uses Redis via rate-limit-redis when Redis is connected and fully ready.
 * Transparently falls back to in-memory store if Redis is unavailable, disconnected,
 * or throws errors during command execution.
 */
class HybridRateLimitStore {
  constructor(prefix) {
    this.prefix = prefix;
    this.redisStore = null;
    this.memoryStore = new MemoryStore();
    this.options = null;
  }

  init(options) {
    this.options = options;
    this.memoryStore.init(options);
    this._checkRedis();
  }

  _checkRedis() {
    try {
      const client = getRedisClient();
      // Only attach Redis when client is fully 'ready' (not connecting/reconnecting)
      if (client && client.status === 'ready' && !this.redisStore) {
        const store = new RedisStore({
          sendCommand: async (...args) => {
            return await Promise.race([
              client.call(...args),
              new Promise((_, reject) => setTimeout(() => reject(new Error('RateLimit Redis call timeout')), 300)),
            ]);
          },
          prefix: `rl:${this.prefix}:`,
        });
        store.init(this.options);
        this.redisStore = store;
      } else if (!client || client.status !== 'ready') {
        this.redisStore = null;
      }
    } catch {
      this.redisStore = null;
    }
  }

  get activeStore() {
    this._checkRedis();
    return this.redisStore || this.memoryStore;
  }

  async increment(key) {
    try {
      const store = this.activeStore;
      if (store === this.memoryStore) {
        return await this.memoryStore.increment(key);
      }
      return await Promise.race([
        store.increment(key),
        new Promise((_, reject) => setTimeout(() => reject(new Error('RateLimit store increment timeout')), 400)),
      ]);
    } catch (err) {
      this.redisStore = null;
      return await this.memoryStore.increment(key);
    }
  }

  async decrement(key) {
    try {
      const store = this.activeStore;
      if (store === this.memoryStore) {
        return await this.memoryStore.decrement(key);
      }
      return await Promise.race([
        store.decrement(key),
        new Promise((_, reject) => setTimeout(() => reject(new Error('RateLimit store decrement timeout')), 400)),
      ]);
    } catch {
      this.redisStore = null;
      return await this.memoryStore.decrement(key);
    }
  }

  async resetKey(key) {
    try {
      const store = this.activeStore;
      if (store === this.memoryStore) {
        return await this.memoryStore.resetKey(key);
      }
      return await Promise.race([
        store.resetKey(key),
        new Promise((_, reject) => setTimeout(() => reject(new Error('RateLimit store resetKey timeout')), 400)),
      ]);
    } catch {
      this.redisStore = null;
      return await this.memoryStore.resetKey(key);
    }
  }

  async resetAll() {
    try {
      const store = this.activeStore;
      if (store === this.memoryStore) {
        return await this.memoryStore.resetAll();
      }
      return await Promise.race([
        store.resetAll(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('RateLimit store resetAll timeout')), 400)),
      ]);
    } catch {
      this.redisStore = null;
      return await this.memoryStore.resetAll();
    }
  }
}

/**
 * Helper to determine if rate limiting should be skipped.
 * Automatically skips when DISABLE_RATE_LIMITING=true is set in .env for load tests.
 */
const shouldSkip = (customSkip) => (req) => {
  if (process.env.DISABLE_RATE_LIMITING === 'true' || process.env.NODE_ENV === 'test') {
    return true;
  }
  if (req.headers['x-bypass-rate-limit'] === process.env.LOAD_TEST_SECRET && process.env.LOAD_TEST_SECRET) {
    return true;
  }
  if (typeof customSkip === 'function') {
    return customSkip(req);
  }
  return req.method === 'OPTIONS';
};

/**
 * Factory helper for creating rate limiters with hybrid Redis/Memory stores.
 */
export const createLimiter = ({
  windowMs,
  max,
  message,
  prefix,
  skip,
}) => {
  return rateLimit({
    windowMs,
    max,
    message: { success: false, message },
    standardHeaders: true,
    legacyHeaders: false,
    store: new HybridRateLimitStore(prefix),
    skip: shouldSkip(skip),
  });
};

/**
 * Global rate limiter: 120 requests / 1 minute per IP across all /api routes.
 * Skips health check probes and incoming payment webhooks (which use crypto signature verification).
 */
export const globalLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: 120,
  message: 'Too many requests from this IP. Please slow down and try again shortly.',
  prefix: 'global',
  skip: (req) => {
    if (req.method === 'OPTIONS') return true;
    const url = req.originalUrl || req.url || '';
    if (url.includes('/health')) return true;
    if (url.includes('/webhook')) return true;
    return false;
  },
});

/**
 * Strict authentication limiter: 20 attempts / 15 minutes per IP.
 */
export const authLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many authentication attempts from this IP. Please try again in 15 minutes.',
  prefix: 'auth',
});

/**
 * Strict OTP limiter: 5 requests / 15 minutes per IP.
 * Prevents SMS toll fraud / cost abuse and brute force.
 */
export const otpLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Too many OTP requests. Please wait 15 minutes before requesting another OTP.',
  prefix: 'otp',
});

/**
 * Payment limiter: 30 requests / 15 minutes per IP.
 * Prevents payment order flooding and checkout abuse.
 */
export const paymentLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Payment request limit reached. Please wait a few minutes before trying again.',
  prefix: 'payment',
});

/**
 * Booking limiter: 30 requests / 15 minutes per IP.
 * Prevents mass reservation / slot hoarding attacks.
 */
export const bookingLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Booking request limit reached. Please wait before creating more bookings.',
  prefix: 'booking',
});

/**
 * Search & nearby spaces limiter: 60 requests / 1 minute per IP.
 * Prevents geospatial database query exhaustion.
 */
export const searchLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: 60,
  message: 'Search query rate limit exceeded. Please wait a moment before searching again.',
  prefix: 'search',
});

/**
 * File upload limiter: 20 requests / 15 minutes per IP.
 * Prevents disk storage and memory exhaustion from repeated uploads.
 */
export const uploadLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Upload limit exceeded. Please try again later.',
  prefix: 'upload',
});

/**
 * Public enquiry limiter: 15 submissions / 15 minutes per IP.
 * Prevents automated enquiry form spam while allowing legitimate sellers & buyers.
 */
export const enquiryLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Too many enquiries submitted from this IP. Please wait a few minutes before trying again.',
  prefix: 'enquiry',
});
