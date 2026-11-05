import { getRedisClient } from '../config/redis.js';
import parkingSearchService from './parkingSearch.service.js';
import crypto from 'crypto';

const CACHE_TTL_SECONDS = 60; // 1 minute cache
const CACHE_PREFIX = 'parking:search:';

// L1 In-Memory Map for sub-millisecond search query caching
const searchL1Cache = new Map();
const MAX_SEARCH_L1 = 200;

// In-memory map to deduplicate concurrent identical requests (prevent cache stampede)
const inflightRequests = new Map();

/**
 * Generates a stable hash key from an object.
 */
function generateCacheKey(queryObj) {
  const str = JSON.stringify(queryObj, Object.keys(queryObj).sort());
  const hash = crypto.createHash('sha256').update(str).digest('hex');
  return `${CACHE_PREFIX}${hash}`;
}

/**
 * Gets parking spaces with Two-Tier (L1 Memory + L2 Redis) caching.
 */
export async function getParkingSpacesCached({ query, protocol, host }) {
  const cacheKey = generateCacheKey(query);

  // 1. Check L1 In-Memory Cache (0.1ms)
  const l1Entry = searchL1Cache.get(cacheKey);
  if (l1Entry && l1Entry.expiresAt > Date.now()) {
    console.log(`🟢 [CACHE HIT (L1 Memory)] GET /api/parking — Served in <0.5ms [Key: ${cacheKey}]`);
    return l1Entry.data;
  }

  // 2. Check L2 Redis Cache (if ready)
  const redis = getRedisClient();
  if (redis && redis.status === 'ready') {
    try {
      const cachedData = await Promise.race([
        redis.get(cacheKey),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Parking cache timeout')), 300)),
      ]);
      if (cachedData) {
        const parsed = JSON.parse(cachedData);
        searchL1Cache.set(cacheKey, { data: parsed, expiresAt: Date.now() + CACHE_TTL_SECONDS * 1000 });
        console.log(`🟢 [CACHE HIT (L2 Redis)] GET /api/parking — Served from Redis memory [Key: ${cacheKey}]`);
        return parsed;
      }
    } catch (err) {
      console.warn('[Parking Cache] Redis GET fallback:', err.message);
    }
  }

  // If there's already an identical request in-flight, wait for it
  if (inflightRequests.has(cacheKey)) {
    return inflightRequests.get(cacheKey);
  }

  console.log(`🟡 [CACHE MISS] GET /api/parking — Fetching from DB...`);

  // 3. Cache Miss — Run parallelized DB search
  const fetchPromise = (async () => {
    try {
      const results = await parkingSearchService.getParkingSpaces({ query, protocol, host });

      // Save to L1 In-Memory Cache
      if (searchL1Cache.size >= MAX_SEARCH_L1) {
        const oldest = searchL1Cache.keys().next().value;
        searchL1Cache.delete(oldest);
      }
      searchL1Cache.set(cacheKey, { data: results, expiresAt: Date.now() + CACHE_TTL_SECONDS * 1000 });
      console.log(`💾 [CACHE SAVED] GET /api/parking — Cached for ${CACHE_TTL_SECONDS}s [Key: ${cacheKey}]`);

      // Save to L2 Redis asynchronously
      if (redis && redis.status === 'ready') {
        Promise.race([
          redis.set(cacheKey, JSON.stringify(results), 'EX', CACHE_TTL_SECONDS),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Parking cache write timeout')), 500)),
        ]).catch(() => {});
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
 * Invalidate all parking search caches across L1 and L2.
 */
export async function bustParkingSearchCache() {
  searchL1Cache.clear();

  const redis = getRedisClient();
  if (!redis || redis.status !== 'ready') return;

  try {
    const keys = await Promise.race([
      redis.keys(`${CACHE_PREFIX}*`),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Parking cache bust keys timeout')), 500)),
    ]);
    if (keys && keys.length > 0) {
      await Promise.race([
        redis.del(...keys),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Parking cache bust del timeout')), 500)),
      ]);
    }
  } catch (err) {
    console.warn('Redis cache bust error:', err.message);
  }
}

export default {
  getParkingSpacesCached,
  bustParkingSearchCache
};
