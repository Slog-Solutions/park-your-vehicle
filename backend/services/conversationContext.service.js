/**
 * conversationContext.service.js
 * ==============================
 * Structured, user/session-scoped conversation context for multi-turn
 * parking follow-ups (venue, vehicle category, time mode, last intent).
 *
 * Uses Redis with a 10-minute TTL and an in-memory Map fallback.
 */

import { getRedisClient } from '../config/redis.js';

const CTX_TTL_SECONDS = 600;
const memoryStore = new Map();

export function createEmptyContext() {
  return {
    parking_id: null,
    parking_name: null,
    vehicle_type: null,
    vehicle_model: null,
    time_mode: 'current', // 'current' | 'future' | 'historical' | 'static'
    target_datetime: null,
    last_intent: null,
    last_search_results: [],
    active_search: null, // { search_id, type, city, area, sort_by, minimum_available, vehicle_type, status }
    active_prediction: null, // { prediction_id, parking_id, parking_name, city, area, vehicle_type, target_date_iso, day_label, target_hour, status }
    pending_clarification: null, // { type: 'location_for_search'|'vehicle_for_query'|'date_for_search'|'vehicle_for_prediction'|'location_for_prediction'|'time_for_prediction', ... }
    updated_at: null,
  };
}

function isExpired(ctx) {
  if (!ctx?.updated_at) return false;
  return Date.now() - new Date(ctx.updated_at).getTime() > CTX_TTL_SECONDS * 1000;
}

export async function getParkingContext(scopeKey) {
  if (!scopeKey) return createEmptyContext();
  const redisKey = `ai:parking_ctx:${scopeKey}`;
  try {
    const client = getRedisClient();
    if (client && client.status === 'ready') {
      const raw = await Promise.race([
        client.get(redisKey),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 500)),
      ]);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (!isExpired(parsed)) return { ...createEmptyContext(), ...parsed };
      }
    }
  } catch {
    // fall through to memoryStore
  }

  const mem = memoryStore.get(scopeKey);
  if (mem && !isExpired(mem)) {
    return { ...createEmptyContext(), ...mem };
  }
  memoryStore.delete(scopeKey);
  return createEmptyContext();
}

export async function updateParkingContext(scopeKey, patch = {}) {
  if (!scopeKey) return createEmptyContext();
  const prev = await getParkingContext(scopeKey);
  const next = {
    ...prev,
    ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)),
    updated_at: new Date().toISOString(),
  };

  memoryStore.set(scopeKey, next);
  const redisKey = `ai:parking_ctx:${scopeKey}`;
  try {
    const client = getRedisClient();
    if (client && client.status === 'ready') {
      await Promise.race([
        client.setex(redisKey, CTX_TTL_SECONDS, JSON.stringify(next)),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 500)),
      ]);
    }
  } catch {
    // non-fatal
  }
  return next;
}

export async function clearParkingContext(scopeKey) {
  if (!scopeKey) return;
  memoryStore.delete(scopeKey);
  const redisKey = `ai:parking_ctx:${scopeKey}`;
  try {
    const client = getRedisClient();
    if (client && client.status === 'ready') {
      await Promise.race([
        client.del(redisKey),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 500)),
      ]);
    }
  } catch {
    // non-fatal
  }
}
