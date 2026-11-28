import { logger } from '../utils/logger.js';
import { getRedisClient } from '../config/redis.js';

/**
 * Standard Single-Tier Redis Cache Middleware (Industry-Standard Pattern)
 * 
 * - Redis is the single source of truth across all processes and containers.
 * - Fail-open: If Redis is temporarily restarting or unavailable, requests
 *   automatically fall through to the database without throwing 500 errors.
 */
export const cacheMiddleware = (durationInSeconds, options = {}) => {
  const {
    userSpecific = false,
    prefix = '',
    keyGenerator = null,
    condition = null,
  } = options;

  return async (req, res, next) => {
    // Only cache GET requests
    if (req.method !== 'GET') {
      return next();
    }

    if (typeof condition === 'function' && !condition(req)) {
      return next();
    }

    const url = req.originalUrl || req.url;

    // Build unique cache key
    let key;
    if (typeof keyGenerator === 'function') {
      key = keyGenerator(req);
    } else {
      const userPart = userSpecific && req.user?._id ? `user:${req.user._id}:` : '';
      const prefixPart = prefix ? `${prefix}:` : '';
      key = `cache:${prefixPart}${userPart}${url}`;
    }

    const redis = getRedisClient();

    // ── 1. Check Redis Cache ──────────────────────────────────────────
    if (redis && redis.status === 'ready') {
      try {
        const cachedData = await redis.get(key);
        if (cachedData) {
          logger.info(`🟢 [REDIS CACHE HIT] ${req.method} ${url} [Key: ${key}]`);
          res.setHeader('X-Cache', 'HIT');
          return res.json(JSON.parse(cachedData));
        }
      } catch (err) {
        logger.warn(`[Redis Cache] Read error for ${url}:`, err.message);
      }
    }

    // ── 2. Cache Miss: Fetch from DB & Save to Redis ──────────────────
    logger.info(`🟡 [REDIS CACHE MISS] ${req.method} ${url} — Fetching from DB...`);
    res.setHeader('X-Cache', 'MISS');

    const originalJson = res.json.bind(res);
    res.json = (body) => {
      // Only cache successful 2xx responses
      if (res.statusCode >= 200 && res.statusCode < 300) {
        if (redis && redis.status === 'ready') {
          redis
            .setex(key, durationInSeconds, JSON.stringify(body))
            .then(() => {
              logger.info(`💾 [REDIS CACHE SAVED] ${req.method} ${url} — Cached for ${durationInSeconds}s [Key: ${key}]`);
            })
            .catch((err) => {
              logger.warn(`[Redis Cache] Write error for ${key}:`, err.message);
            });
        }
      }
      return originalJson(body);
    };

    next();
  };
};

/**
 * Invalidate a single cache key in Redis
 */
export const clearCacheKey = async (key) => {
  const fullKey = key.startsWith('cache:') ? key : `cache:${key}`;
  const redis = getRedisClient();
  if (!redis || redis.status !== 'ready') return;

  try {
    const deleted = await redis.del(fullKey);
    if (deleted > 0) {
      logger.info(`🗑️ [REDIS CACHE INVALIDATED] Cleared key: ${fullKey}`);
    }
  } catch (err) {
    logger.warn(`[Redis Cache] Invalidate key error for ${key}:`, err.message);
  }
};

/**
 * Invalidate all keys matching a pattern in Redis using SCAN (non-blocking)
 */
export const clearCachePattern = async (pattern) => {
  const redis = getRedisClient();
  if (!redis || redis.status !== 'ready') return;
  const matchPattern = pattern.startsWith('cache:') ? pattern : `cache:${pattern}`;

  try {
    let cursor = '0';
    let totalDeleted = 0;
    do {
      const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', matchPattern, 'COUNT', 100);
      cursor = nextCursor;
      if (keys && keys.length > 0) {
        const count = await redis.del(...keys);
        totalDeleted += count;
      }
    } while (cursor !== '0');

    if (totalDeleted > 0) {
      logger.info(`🗑️ [REDIS CACHE PATTERN CLEARED] Deleted ${totalDeleted} keys matching: "${matchPattern}"`);
    }
  } catch (err) {
    logger.warn(`[Redis Cache] Invalidate pattern error for ${pattern}:`, err.message);


  }
};
