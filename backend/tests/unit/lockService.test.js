// backend/tests/unit/lockService.test.js
// Unit tests for distributed Redis locking and fallback behavior in services/lockService.js
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as redisConfig from '../../config/redis.js';
import { logger } from '../../utils/logger.js';
import { acquireLock, withLock } from '../../services/lockService.js';

describe('lockService.js', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('acquireLock', () => {
    it('falls back to acquired=true no-op when Redis client is unavailable or not ready', async () => {
      vi.spyOn(redisConfig, 'getRedisClient').mockReturnValue(null);
      const lock1 = await acquireLock('lock:slot:1', 5000);
      expect(lock1.acquired).toBe(true);
      await expect(lock1.release()).resolves.toBeUndefined();

      vi.spyOn(redisConfig, 'getRedisClient').mockReturnValue({ status: 'reconnecting' });
      const lock2 = await acquireLock('lock:slot:1', 5000);
      expect(lock2.acquired).toBe(true);
    });

    it('acquires Redis NX PX lock when OK and releases via Lua eval script', async () => {
      const mockClient = {
        status: 'ready',
        set: vi.fn().mockResolvedValue('OK'),
        eval: vi.fn().mockResolvedValue(1),
      };
      vi.spyOn(redisConfig, 'getRedisClient').mockReturnValue(mockClient);

      const lock = await acquireLock('lock:parking:123', 4000);
      expect(lock.acquired).toBe(true);
      expect(mockClient.set).toHaveBeenCalledWith(
        'lock:parking:123',
        expect.any(String),
        'NX',
        'PX',
        4000
      );

      await lock.release();
      expect(mockClient.eval).toHaveBeenCalledWith(
        expect.stringContaining('redis.call("del", KEYS[1])'),
        1,
        'lock:parking:123',
        expect.any(String)
      );
    });

    it('returns acquired=false when lock is already held by another request', async () => {
      const mockClient = {
        status: 'ready',
        set: vi.fn().mockResolvedValue(null),
      };
      vi.spyOn(redisConfig, 'getRedisClient').mockReturnValue(mockClient);

      const lock = await acquireLock('lock:parking:busy', 4000);
      expect(lock.acquired).toBe(false);
      await expect(lock.release()).resolves.toBeUndefined();
    });

    it('falls back safely when Redis set throws or release eval fails', async () => {
      const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => {});
      const mockClientErr = {
        status: 'ready',
        set: vi.fn().mockRejectedValue(new Error('ECONNRESET')),
      };
      vi.spyOn(redisConfig, 'getRedisClient').mockReturnValue(mockClientErr);

      const fallback = await acquireLock('lock:err', 1000);
      expect(fallback.acquired).toBe(true);
      expect(warnSpy).toHaveBeenCalled();

      const mockClientRelErr = {
        status: 'ready',
        set: vi.fn().mockResolvedValue('OK'),
        eval: vi.fn().mockRejectedValue(new Error('Redis dropped before release')),
      };
      vi.spyOn(redisConfig, 'getRedisClient').mockReturnValue(mockClientRelErr);

      const lock = await acquireLock('lock:rel-err', 1000);
      await expect(lock.release()).resolves.toBeUndefined();
    });
  });

  describe('withLock', () => {
    it('executes operation and releases lock on success', async () => {
      const mockClient = {
        status: 'ready',
        set: vi.fn().mockResolvedValue('OK'),
        eval: vi.fn().mockResolvedValue(1),
      };
      vi.spyOn(redisConfig, 'getRedisClient').mockReturnValue(mockClient);

      const result = await withLock('lock:op:1', 3000, async () => 'booked');
      expect(result).toBe('booked');
      expect(mockClient.eval).toHaveBeenCalledTimes(1);
    });

    it('retries when lock is temporarily contended and succeeds once released', async () => {
      const mockClient = {
        status: 'ready',
        set: vi
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce('OK'),
        eval: vi.fn().mockResolvedValue(1),
      };
      vi.spyOn(redisConfig, 'getRedisClient').mockReturnValue(mockClient);

      const result = await withLock('lock:retry:1', 3000, async () => 'acquired-on-retry');
      expect(result).toBe('acquired-on-retry');
      expect(mockClient.set).toHaveBeenCalledTimes(2);
    });

    it('throws busy error after exhausting maxAttempts (3 retries)', async () => {
      const mockClient = {
        status: 'ready',
        set: vi.fn().mockResolvedValue(null),
      };
      vi.spyOn(redisConfig, 'getRedisClient').mockReturnValue(mockClient);

      await expect(
        withLock('lock:contended:1', 3000, async () => 'never-runs')
      ).rejects.toThrow('Server busy, please try again (Failed to acquire lock)');
      expect(mockClient.set).toHaveBeenCalledTimes(3);
    });

    it('preserves operation return value even if lock release throws unexpectedly', async () => {
      const mockClient = {
        status: 'ready',
        set: vi.fn().mockResolvedValue('OK'),
        eval: vi.fn().mockRejectedValue(new Error('release error')),
      };
      vi.spyOn(redisConfig, 'getRedisClient').mockReturnValue(mockClient);
      vi.spyOn(console, 'warn').mockImplementation(() => {});

      const res = await withLock('lock:safe-finally', 3000, async () => ({ ok: true }));
      expect(res).toEqual({ ok: true });
    });
  });
});

