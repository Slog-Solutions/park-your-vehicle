import { getRedisClient } from '../config/redis.js';
import parkingSearchService from './parkingSearch.service.js';
import crypto from 'crypto';
import { logger } from '../utils/logger.js';

const CACHE_TTL_SECONDS = 60; // 1 minute search cache
const CACHE_PREFIX = 'parking:search:';

// In-memory map to deduplicate concurrent identical requests during cache miss (prevents cache stampede)
const inflightRequests = new Map();

/**
 * Generates a stable deterministic hash key from a query object.
 */
function generateCacheKey(queryObj) {
  const str = JSON.stringify(queryObj, Object.keys(queryObj).sort());
  const hash = crypto.createHash('sha256').update(str).digest('hex');
  return `${CACHE_PREFIX}${hash}`;
}

/**
 * Gets parking spaces with Single-Tier Pure Redis caching.
 */
export async function getParkingSpacesCached({ query, protocol, host }) {
  const cacheKey = generateCacheKey(query);
  const redis = getRedisClient();

  // 1. Check Redis Cache
  if (redis && redis.status === 'ready') {
    try {
      const cachedData = await redis.get(cacheKey);
      if (cachedData) {
        logger.info(`🟢 [REDIS CACHE HIT] GET /api/parking [Key: ${cacheKey}]`);
        return JSON.parse(cachedData);
      }
    } catch (err) {
      logger.warn('[Parking Cache] Redis GET fallback:', err.message);
    }
  }

  // 2. Prevent Cache Stampede: If an identical DB query is already in-flight, reuse it
  if (inflightRequests.has(cacheKey)) {
    return inflightRequests.get(cacheKey);
  }

  logger.info(`🟡 [REDIS CACHE MISS] GET /api/parking — Fetching from DB...`);

  // 3. Cache Miss — Run DB search & store in Redis
  const fetchPromise = (async () => {
    try {
      const results = await parkingSearchService.getParkingSpaces({ query, protocol, host });

      // Save to Redis asynchronously
      if (redis && redis.status === 'ready') {
        redis
          .set(cacheKey, JSON.stringify(results), 'EX', CACHE_TTL_SECONDS)
          .then(() => {
            logger.info(`💾 [REDIS CACHE SAVED] GET /api/parking — Cached for ${CACHE_TTL_SECONDS}s [Key: ${cacheKey}]`);
          })
          .catch((err) => {
            logger.warn('[Parking Cache] Redis write error:', err.message);
          });
      }

      return results;
    } finally {
      inflightRequests.delete(cacheKey);
    }
  })();

  inflightRequests.set(cacheKey, fetchPromise);
  return fetchPromise;
}

/**
 * Invalidate all parking search caches in Redis using non-blocking SCAN.
 */
export async function bustParkingSearchCache() {
  const redis = getRedisClient();
  if (!redis || redis.status !== 'ready') return;

  try {
    let cursor = '0';
    let totalDeleted = 0;
    do {
      const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', `${CACHE_PREFIX}*`, 'COUNT', 100);
      cursor = nextCursor;
      if (keys && keys.length > 0) {
        const count = await redis.del(...keys);
        totalDeleted += count;
      }
    } while (cursor !== '0');

    if (totalDeleted > 0) {
      logger.info(`🗑️ [REDIS SEARCH CACHE CLEARED] Deleted ${totalDeleted} keys matching "${CACHE_PREFIX}*"`);
    }
  } catch (err) {
    logger.warn('[Parking Cache] Bust error:', err.message);
  }
}
