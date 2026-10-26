import { getRedisClient } from '../config/redis.js';

export const acquireLock = async (key, ttlMs = 10000) => {
  const client = getRedisClient();
  if (!client) {
    // Fallback if Redis is unavailable
    return {
      acquired: true, // We assume true and will rely on MongoDB optimistic locking
      release: async () => {},
    };
  }

  const value = Date.now().toString();
  // NX = Only set if not exists, PX = Expire in milliseconds
  const result = await client.set(key, value, 'NX', 'PX', ttlMs);
  
  if (result === 'OK') {
    return {
      acquired: true,
      release: async () => {
        // Safe release via Lua script (only delete if value matches)
        const luaScript = `
          if redis.call("get", KEYS[1]) == ARGV[1] then
            return redis.call("del", KEYS[1])
          else
            return 0
          end
        `;
        await client.eval(luaScript, 1, key, value);
      }
    };
  }

  return { acquired: false, release: async () => {} };
};

export const withLock = async (key, ttlMs, operation) => {
  let attempts = 0;
  const maxAttempts = 3;
  const backoffMs = 500;

  while (attempts < maxAttempts) {
    const lock = await acquireLock(key, ttlMs);
    
    if (lock.acquired) {
      try {
        return await operation();
      } finally {
        // A `finally` that throws REPLACES whatever the try block just
        // returned — including a fully successful, already-committed
        // operation() result — with the release error instead. That
        // turned "the payout settled fine" into a false 500 for the
        // caller, who had no way to tell the two apart. The lock has a
        // TTL either way, so a failed release just means it expires a
        // little late — swallow it here rather than let it erase a
        // genuine success.
        try {
          await lock.release();
        } catch (releaseError) {
          console.error(`withLock: failed to release lock '${key}' (will expire via TTL):`, releaseError);
        }
      }
    }
    
    attempts++;
    if (attempts < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, backoffMs));
    }
  }

  throw new Error('Server busy, please try again (Failed to acquire lock)');
};
