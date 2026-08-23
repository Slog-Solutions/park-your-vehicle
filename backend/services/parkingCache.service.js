import { getRedisClient } from '../config/redis.js';
import parkingSearchService from './parkingSearch.service.js';
import crypto from 'crypto';

const CACHE_TTL_SECONDS = 60; // 1 minute cache
const CACHE_PREFIX = 'parking:search:';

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
 * Gets parking spaces with Redis caching if available.
 */
export async function getParkingSpacesCached({ query, protocol, host }) {
  const redis = getRedisClient();

  // If no Redis, just pass through to DB directly
  if (!redis) {
    return parkingSearchService.getParkingSpaces({ query, protocol, host });
  }

  const cacheKey = generateCacheKey(query);

  try {
    const cachedData = await redis.get(cacheKey);
    if (cachedData) {
      return JSON.parse(cachedData);
    }
  } catch (err) {
    console.warn('Redis GET error in parkingSearchCache:', err.message);
    // On error, just fallback to DB
  }

  // If there's already an identical request in-flight, wait for it
  if (inflightRequests.has(cacheKey)) {
    return inflightRequests.get(cacheKey);
  }

  // Cache miss - query DB, but wrap in a promise that we store in inflightRequests
  const fetchPromise = (async () => {
    try {
      const results = await parkingSearchService.getParkingSpaces({ query, protocol, host });

      try {
        // Fire and forget caching (no await needed for UI response)
        redis.set(cacheKey, JSON.stringify(results), 'EX', CACHE_TTL_SECONDS).catch(err => {
          console.warn('Redis SET error in parkingSearchCache:', err.message);
        });
      } catch (err) {
        // Ignore sync errors
      }

      return results;
    } finally {
      // Always remove from inflight map once done
      inflightRequests.delete(cacheKey);
    }
  })();

  inflightRequests.set(cacheKey, fetchPromise);
  return fetchPromise;
}

/**
 * Invalidate all parking search caches.
 * Useful when a parking space is updated/deleted/added.
 */
export async function bustParkingSearchCache() {
  const redis = getRedisClient();
  if (!redis) return;

  try {
    // Use SCAN or KEYS to find all parking search caches and delete them.
    // For small data sets, KEYS is okay.
    const keys = await redis.keys(`${CACHE_PREFIX}*`);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  } catch (err) {
    console.warn('Redis cache bust error:', err.message);
  }
}

export default {
  getParkingSpacesCached,
  bustParkingSearchCache
};
