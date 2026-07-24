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
        await lock.release();
      }
    }
    
    attempts++;
    if (attempts < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, backoffMs));
    }
  }

  throw new Error('Server busy, please try again (Failed to acquire lock)');
};
