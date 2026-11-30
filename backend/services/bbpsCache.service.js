/**
 * bbpsCache.service.js
 * --------------------
 * Redis cache in front of the KwikAPI BBPS calls that are safe to reuse.
 *
 *  - Bill fetch      : cached per (opid + consumer number + opt1..opt10) for a short TTL.
 *                      Only SUCCESS responses are cached; failures always go to KwikAPI.
 *  - Biller details  : marker that on-demand details were fetched recently, so a biller
 *                      with no parameters is not re-fetched from KwikAPI on every request.
 *
 * Payments and transaction-status polling are deliberately NOT cached.
 * Without Redis (e.g. local dev without REDIS_URL) every call falls through to KwikAPI.
 */

import crypto from 'crypto';
import { getRedisClient } from '../config/redis.js';
import { logger } from '../utils/logger.js';

const BILL_TTL_SECONDS = Number(process.env.BBPS_BILL_CACHE_TTL) || 300; // 5 minutes
const BILLER_DETAILS_TTL_SECONDS = 6 * 60 * 60; // 6 hours
const BILL_PREFIX = 'bbps:bill:';
const BILLER_DETAILS_PREFIX = 'bbps:biller-details:';

// Deduplicate concurrent identical bill fetches (prevent cache stampede)
const inflightBills = new Map();

/**
 * Stable key for a bill lookup. Hashed so consumer/card numbers don't appear in Redis key names.
 * `mobile` is intentionally excluded — it is only the customer's contact number, not part of the bill identity.
 */
export function billCacheKey({ opid, number, ...opts }) {
  const parts = [String(opid), String(number)];
  for (let i = 1; i <= 10; i++) parts.push(String(opts[`opt${i}`] ?? ''));
  const hash = crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex');
  return `${BILL_PREFIX}${hash}`;
}

/**
 * Returns { result, cached }. `loader` calls KwikAPI and is only invoked on a cache miss.
 */
export async function getOrFetchBill(key, loader) {
  const redis = getRedisClient();

  if (redis && redis.status === 'ready') {
    try {
      const hit = await Promise.race([
        redis.get(key),
        new Promise((_, reject) => setTimeout(() => reject(new Error('BBPS cache timeout')), 300)),
      ]);
      if (hit) return { result: JSON.parse(hit), cached: true };
    } catch (err) {
      logger.warn('[BBPS Cache] Redis GET fallback:', err.message);
      // On error, fall through to KwikAPI
    }
  }

  // Identical request already in flight — wait for it instead of hitting KwikAPI again
  if (inflightBills.has(key)) {
    return { result: await inflightBills.get(key), cached: false };
  }

  const fetchPromise = (async () => {
    try {
      const result = await loader();

      if (redis && redis.status === 'ready' && result?.status === 'SUCCESS') {
        Promise.race([
          redis.set(key, JSON.stringify(result), 'EX', BILL_TTL_SECONDS),
          new Promise((_, reject) => setTimeout(() => reject(new Error('BBPS cache write timeout')), 500)),
        ]).catch((err) => {
          logger.warn('[BBPS Cache] Redis SET error:', err.message);
        });
      }

      return result;
    } finally {
      inflightBills.delete(key);
    }
  })();

  inflightBills.set(key, fetchPromise);
  return { result: await fetchPromise, cached: false };
}

/**
 * Drop the cached bill for a consumer once a payment goes through,
 * so the next bill fetch shows the new due amount instead of the one just paid.
 */
export async function bustBillCache(params) {
  const redis = getRedisClient();
  if (!redis || redis.status !== 'ready') return;

  try {
    await Promise.race([
      redis.del(billCacheKey(params)),
      new Promise((_, reject) => setTimeout(() => reject(new Error('BBPS cache del timeout')), 500)),
    ]);
  } catch (err) {
    logger.warn('[BBPS Cache] Redis DEL error:', err.message);
  }
}

export async function wasBillerDetailsFetchedRecently(opid) {
  const redis = getRedisClient();
  if (!redis || redis.status !== 'ready') return false;

  try {
    const exists = await Promise.race([
      redis.exists(`${BILLER_DETAILS_PREFIX}${opid}`),
      new Promise((_, reject) => setTimeout(() => reject(new Error('BBPS cache exists timeout')), 300)),
    ]);
    return exists === 1;
  } catch (err) {
    logger.warn('[BBPS Cache] Redis EXISTS error:', err.message);
    return false;
  }
}

export async function markBillerDetailsFetched(opid) {
  const redis = getRedisClient();
  if (!redis || redis.status !== 'ready') return;

  try {
    await Promise.race([
      redis.set(`${BILLER_DETAILS_PREFIX}${opid}`, '1', 'EX', BILLER_DETAILS_TTL_SECONDS),
      new Promise((_, reject) => setTimeout(() => reject(new Error('BBPS cache set timeout')), 500)),
    ]);
  } catch (err) {
    logger.warn('[BBPS Cache] Redis SET error:', err.message);
  }
}

export default {
  billCacheKey,
  getOrFetchBill,
  bustBillCache,
  wasBillerDetailsFetchedRecently,
  markBillerDetailsFetched,
};
