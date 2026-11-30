// backend/tests/unit/config.test.js
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  HOLD_WINDOW_MS,
  PAYMENT_WINDOW_MS,
  HOLD_WINDOW_SEC,
  PAYMENT_WINDOW_SEC,
} from '../../config/timings.js';
import cloudinary from '../../config/cloudinary.js';
import razorpay from '../../config/razorpay.js';
import {
  connectRedis,
  getRedisClient,
  getQueueRedisClient,
  getPubClient,
  getSubClient,
} from '../../config/redis.js';
import { logger } from '../../utils/logger.js';

describe('Config Test Suite', () => {
  describe('timings.js', () => {
    it('should verify reservation and payment window durations', () => {
      expect(HOLD_WINDOW_MS).toBe(180 * 1000);
      expect(PAYMENT_WINDOW_MS).toBe(180 * 1000);
      expect(HOLD_WINDOW_SEC).toBe(180);
      expect(PAYMENT_WINDOW_SEC).toBe(180);
    });
  });

  describe('cloudinary.js', () => {
    it('should export configured cloudinary instance', () => {
      expect(cloudinary).toBeDefined();
      expect(cloudinary.config).toBeDefined();
      expect(typeof cloudinary.uploader.upload).toBe('function');
    });
  });

  describe('razorpay.js', () => {
    it('should export configured razorpay client', () => {
      expect(razorpay).toBeDefined();
      expect(razorpay.orders).toBeDefined();
      expect(typeof razorpay.orders.create).toBe('function');
      expect(typeof razorpay.payments.fetch).toBe('function');
    });
  });

  describe('redis.js', () => {
    const originalRedisUrl = process.env.REDIS_URL;

    afterEach(() => {
      if (originalRedisUrl !== undefined) {
        process.env.REDIS_URL = originalRedisUrl;
      } else {
        delete process.env.REDIS_URL;
      }
    });

    it('should safely bypass connecting when REDIS_URL is not set', async () => {
      delete process.env.REDIS_URL;
      const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => {});

      await connectRedis();

      expect(getRedisClient()).toBeNull();
      expect(getPubClient()).toBeNull();
      expect(getSubClient()).toBeNull();
      expect(getQueueRedisClient()).toBeNull();

      warnSpy.mockRestore();
    });

    it('should return null or mock instance for getters when uninitialized', () => {
      expect(getPubClient()).toBeNull();
      expect(getSubClient()).toBeNull();
    });

    it('should handle connectRedis connection failure gracefully', async () => {
      process.env.REDIS_URL = 'redis://invalid-host:6379';
      const errSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});

      await connectRedis();

      expect(errSpy).toHaveBeenCalledWith(
        expect.stringContaining('Redis unavailable:'),
        expect.anything(),
        expect.anything()
      );
      expect(getRedisClient()).toBeNull();
      errSpy.mockRestore();
    });
  });
});
