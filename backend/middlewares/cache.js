import { getRedisClient } from '../config/redis.js';

/**
 * L1 High-Speed In-Memory Cache Store
 * Serves responses in 0.1ms without network round-trips.
 * Automatically falls through to L2 (Redis) and DB.
 */
const l1Cache = new Map();
const MAX_L1_ENTRIES = 500;

function setL1(key, data, durationSeconds) {
  if (l1Cache.size >= MAX_L1_ENTRIES) {
    const now = Date.now();
    for (const [k, v] of l1Cache.entries()) {
      if (v.expiresAt <= now) l1Cache.delete(k);
    }
    if (l1Cache.size >= MAX_L1_ENTRIES) {
      const keys = Array.from(l1Cache.keys()).slice(0, 50);
      keys.forEach((k) => l1Cache.delete(k));
    }
  }
  l1Cache.set(key, { data, expiresAt: Date.now() + durationSeconds * 1000 });
}

function getL1(key) {
  const item = l1Cache.get(key);
  if (!item) return null;
  if (Date.now() > item.expiresAt) {
    l1Cache.delete(key);
    return null;
  }
  return item.data;
}

function deleteL1(key) {
  l1Cache.delete(key);
}

function deleteL1Pattern(pattern) {
  const clean = pattern.replace(/^cache:/, '');
  const regexStr = clean.replace(/\*/g, '.*');
  const reg = new RegExp(regexStr);
  for (const k of l1Cache.keys()) {
    if (reg.test(k)) l1Cache.delete(k);
  }
}

/**
 * Bounded timeout helper to ensure Redis operations never hang an HTTP request.
 */
const withTimeout = (promise, ms, label = 'Redis operation') =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)),
  ]);

/**
 * Two-Tier (L1 Memory + L2 Redis) Cache Middleware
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

    // ── Tier 1: Check In-Memory L1 Cache (< 0.5ms) ──────────────────
    const l1Data = getL1(key);
    if (l1Data) {
      console.log(`🟢 [CACHE HIT (L1 Memory)] ${req.method} ${url} — Served in <0.5ms [Key: ${key}]`);
      res.setHeader('X-Cache', 'HIT-L1');
      return res.json(l1Data);
    }

    // ── Tier 2: Check Redis L2 Cache (if ready) ──────────────────────
    const redis = getRedisClient();
    if (redis && redis.status === 'ready') {
      try {
        const cachedData = await withTimeout(redis.get(key), 300, `Cache read (${key})`);
        if (cachedData) {
          const parsed = JSON.parse(cachedData);
          setL1(key, parsed, durationInSeconds); // Warm up L1
          console.log(`🟢 [CACHE HIT (L2 Redis)] ${req.method} ${url} — Served from Redis memory [Key: ${key}]`);
          res.setHeader('X-Cache', 'HIT-L2');
          return res.json(parsed);
        }
      } catch (err) {
        console.warn(`[Redis Cache] Read fallback for ${url}:`, err.message);
      }
    }

    // ── Cache Miss: Fetch from DB & Intercept Response ──────────────
    console.log(`🟡 [CACHE MISS] ${req.method} ${url} — Fetching from DB...`);
    res.setHeader('X-Cache', 'MISS');

    const originalJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        // Save to L1 in-memory immediately
        setL1(key, body, durationInSeconds);
        console.log(`💾 [CACHE SAVED] ${req.method} ${url} — Cached for ${durationInSeconds}s [Key: ${key}]`);

        // Save to L2 Redis asynchronously
        if (redis && redis.status === 'ready') {
          withTimeout(redis.setex(key, durationInSeconds, JSON.stringify(body)), 500, `Cache set (${key})`)
            .catch(() => {});
        }
      }
      return originalJson(body);
    };

    next();
  };
};

/**
 * Invalidate a single cache key across L1 and L2
 */
export const clearCacheKey = async (key) => {
  const fullKey = key.startsWith('cache:') ? key : `cache:${key}`;
  deleteL1(fullKey);
  deleteL1(key);
  console.log(`🗑️ [CACHE INVALIDATED] Cleared single key: ${fullKey}`);

  const redis = getRedisClient();
  if (!redis || redis.status !== 'ready') return;
  try {
    const deleted = await withTimeout(redis.del(fullKey), 500, `Clear key (${fullKey})`);
    if (deleted > 0) {
      console.log(`🗑️ [CACHE INVALIDATED (Redis)] Cleared single key: ${fullKey}`);
    }
  } catch (err) {
    console.warn(`[Redis Cache] Clear key error for ${key}:`, err.message);
  }
};

/**
 * Invalidate all keys matching a pattern across L1 and L2
 */
export const clearCachePattern = async (pattern) => {
  deleteL1Pattern(pattern);
  console.log(`🗑️ [CACHE PATTERN CLEARED] Cleared memory pattern: "${pattern}"`);

  const redis = getRedisClient();
  if (!redis || redis.status !== 'ready') return;
  const matchPattern = pattern.startsWith('cache:') ? pattern : `cache:${pattern}`;

  try {
    let cursor = '0';
    let totalDeleted = 0;
    do {
      const [nextCursor, keys] = await withTimeout(
        redis.scan(cursor, 'MATCH', matchPattern, 'COUNT', 100),
        500,
        `Scan keys (${matchPattern})`
      );
      cursor = nextCursor;
      if (keys && keys.length > 0) {
        const count = await withTimeout(redis.del(...keys), 500, `Delete scanned keys`);
        totalDeleted += count;
      }
    } while (cursor !== '0');

    if (totalDeleted > 0) {
      console.log(`🗑️ [CACHE PATTERN CLEARED (Redis)] Deleted ${totalDeleted} keys matching: "${matchPattern}"`);
    }
  } catch (err) {
    console.warn(`[Redis Cache] Clear pattern error for ${pattern}:`, err.message);
  }
};
