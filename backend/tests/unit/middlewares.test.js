// backend/tests/unit/middlewares.test.js
import { describe, it, expect, vi, beforeEach } from 'vitest';
import crypto from 'crypto';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import {
  protect,
  sellerOnly,
  captainOnly as authCaptainOnly,
  adminOnly as authAdminOnly,
  adminOrHiredCaptain,
  superAdminOnly,
  policeOnly,
  optionalAuth,
} from '../../middlewares/auth.js';
import {
  captainOnly as roleCaptainOnly,
  adminOnly as roleAdminOnly,
} from '../../middlewares/roles.js';
import { validate } from '../../middlewares/validation.js';
import { upload, validateUploadMagicBytes } from '../../middlewares/upload.js';
import { cacheMiddleware, clearCacheKey, clearCachePattern } from '../../middlewares/cache.js';
import { issuePartnerToken, protectPartner, requirePartnerScope } from '../../middlewares/partnerAuth.js';
import { createLimiter } from '../../middlewares/rateLimiter.js';
import { handleOperatorRequest } from '../../middlewares/operatorAccess.js';
import { notFoundHandler, errorHandler } from '../../middlewares/error.middleware.js';
import multer from 'multer';
import User from '../../models/User.js';
import PartnerClient from '../../models/PartnerClient.js';
import * as redisConfig from '../../config/redis.js';
import { z } from 'zod';

describe('Middlewares Test Suite', () => {
  const mockResponse = () => {
    const res = {};
    res.status = vi.fn().mockReturnValue(res);
    res.json = vi.fn().mockReturnValue(res);
    res.setHeader = vi.fn().mockReturnValue(res);
    res.send = vi.fn().mockReturnValue(res);
    res.statusCode = 200;
    return res;
  };

  describe('auth.js - protect', () => {
    beforeEach(() => {
      vi.restoreAllMocks();
    });

    it('should return 401 when no token is present', async () => {
      const req = { headers: {} };
      const res = mockResponse();
      const next = vi.fn();

      await protect(req, res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ message: 'Not authorized, no token' });
      expect(next).not.toHaveBeenCalled();
    });

    it('ignores literal "Bearer null" and falls back to cookie token when present', async () => {
      const token = jwt.sign({ id: 'cookie_user_1' }, process.env.JWT_SECRET);
      const req = {
        headers: { authorization: 'Bearer null' },
        cookies: { accessToken: token },
      };
      const res = mockResponse();
      const next = vi.fn();

      vi.spyOn(User, 'findById').mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue({ _id: 'cookie_user_1', role: 'buyer' }),
        }),
      });

      await protect(req, res, next);
      expect(next).toHaveBeenCalledTimes(1);
      expect(req.user.id).toBe('cookie_user_1');
    });

    it('should return 401 when token verification fails', async () => {
      const req = { headers: { authorization: 'Bearer invalid.token.value' } };
      const res = mockResponse();
      const next = vi.fn();

      await protect(req, res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ message: 'Not authorized, token failed' });
    });

    it('should return 401 when user is not found in database', async () => {
      const token = jwt.sign({ id: 'user_not_in_db' }, process.env.JWT_SECRET);
      const req = { headers: { authorization: `Bearer ${token}` } };
      const res = mockResponse();
      const next = vi.fn();

      vi.spyOn(User, 'findById').mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue(null),
        }),
      });

      await protect(req, res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({ message: 'Not authorized, user not found' });
    });

    it('should return 401 when tokenVersion mismatch indicates session revoked', async () => {
      const token = jwt.sign({ id: 'user_revoked', tv: 1 }, process.env.JWT_SECRET);
      const req = { headers: { authorization: `Bearer ${token}` } };
      const res = mockResponse();
      const next = vi.fn();

      vi.spyOn(User, 'findById').mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue({ _id: 'user_revoked', tokenVersion: 2 }),
        }),
      });

      await protect(req, res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Session has been revoked or expired. Please log in again.',
      });
    });

    it('should authenticate user and call next() with valid Bearer token', async () => {
      const token = jwt.sign({ id: 'user_valid', tv: 0 }, process.env.JWT_SECRET);
      const req = { headers: { authorization: `Bearer ${token}` } };
      const res = mockResponse();
      const next = vi.fn();

      const userDoc = { _id: 'user_valid', tokenVersion: 0, role: 'buyer', email: 'test@example.com' };
      vi.spyOn(User, 'findById').mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue(userDoc),
        }),
      });

      await protect(req, res, next);
      expect(req.user).toEqual(userDoc);
      expect(next).toHaveBeenCalled();
    });

    it('should accept accessToken cookie fallback', async () => {
      const token = jwt.sign({ id: 'user_cookie', tv: 0 }, process.env.JWT_SECRET);
      const req = { headers: {}, cookies: { accessToken: token } };
      const res = mockResponse();
      const next = vi.fn();

      const userDoc = { _id: 'user_cookie', tokenVersion: 0, role: 'buyer' };
      vi.spyOn(User, 'findById').mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue(userDoc),
        }),
      });

      await protect(req, res, next);
      expect(req.user).toEqual(userDoc);
      expect(next).toHaveBeenCalled();
    });
  });

  describe('auth.js - role guards', () => {
    it('sellerOnly should allow seller and reject others or operators', () => {
      const res = mockResponse();
      const next = vi.fn();

      // Seller allowed
      sellerOnly({ user: { role: 'seller' } }, res, next);
      expect(next).toHaveBeenCalled();

      // Operator acting for seller rejected
      next.mockClear();
      sellerOnly({ user: { role: 'seller' }, operator: { _id: 'op1' } }, res, next);
      expect(res.status).toHaveBeenCalledWith(403);

      // Buyer rejected
      next.mockClear();
      sellerOnly({ user: { role: 'buyer' } }, res, next);
      expect(res.status).toHaveBeenCalledWith(403);
    });

    it('captainOnly should check isCaptain flag', () => {
      const res = mockResponse();
      const next = vi.fn();

      authCaptainOnly({ user: { isCaptain: true } }, res, next);
      expect(next).toHaveBeenCalled();

      next.mockClear();
      authCaptainOnly({ user: { isCaptain: false } }, res, next);
      expect(res.status).toHaveBeenCalledWith(403);
    });

    it('adminOnly should check isAdmin flag', () => {
      const res = mockResponse();
      const next = vi.fn();

      authAdminOnly({ user: { isAdmin: true } }, res, next);
      expect(next).toHaveBeenCalled();

      next.mockClear();
      authAdminOnly({ user: { isAdmin: false } }, res, next);
      expect(res.status).toHaveBeenCalledWith(403);
    });

    it('adminOrHiredCaptain should allow admin or hired captain', () => {
      const res = mockResponse();
      const next = vi.fn();

      adminOrHiredCaptain({ user: { isAdmin: true } }, res, next);
      expect(next).toHaveBeenCalled();

      next.mockClear();
      adminOrHiredCaptain({ user: { isCaptain: true, isCaptainHired: true } }, res, next);
      expect(next).toHaveBeenCalled();

      next.mockClear();
      adminOrHiredCaptain({ user: { isCaptain: true, isCaptainHired: false } }, res, next);
      expect(res.status).toHaveBeenCalledWith(403);
    });

    it('superAdminOnly should check isSuperAdmin flag', () => {
      const res = mockResponse();
      const next = vi.fn();

      superAdminOnly({ user: { isSuperAdmin: true } }, res, next);
      expect(next).toHaveBeenCalled();

      next.mockClear();
      superAdminOnly({ user: { isSuperAdmin: false } }, res, next);
      expect(res.status).toHaveBeenCalledWith(403);
    });

    it('policeOnly should check isPolice flag', () => {
      const res = mockResponse();
      const next = vi.fn();

      policeOnly({ user: { isPolice: true } }, res, next);
      expect(next).toHaveBeenCalled();

      next.mockClear();
      policeOnly({ user: { isPolice: false } }, res, next);
      expect(res.status).toHaveBeenCalledWith(403);
    });

    it('optionalAuth should populate req.user if valid token, but not fail if no token', async () => {
      const token = jwt.sign({ id: 'user_opt', tv: 0 }, process.env.JWT_SECRET);
      const req = { headers: { authorization: `Bearer ${token}` } };
      const res = mockResponse();
      const next = vi.fn();

      vi.spyOn(User, 'findById').mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue({ _id: 'user_opt', role: 'buyer', tokenVersion: 0 }),
        }),
      });

      await optionalAuth(req, res, next);
      expect(req.user).toBeDefined();
      expect(next).toHaveBeenCalled();

      // No token
      const reqNoToken = { headers: {} };
      const next2 = vi.fn();
      await optionalAuth(reqNoToken, res, next2);
      expect(reqNoToken.user).toBeUndefined();
      expect(next2).toHaveBeenCalled();
    });
  });

  describe('roles.js middleware', () => {
    it('roleCaptainOnly checks authentication and isCaptain property', () => {
      const res = mockResponse();
      const next = vi.fn();

      roleCaptainOnly({}, res, next);
      expect(res.status).toHaveBeenCalledWith(401);

      roleCaptainOnly({ user: { isCaptain: false } }, res, next);
      expect(res.status).toHaveBeenCalledWith(403);

      roleCaptainOnly({ user: { isCaptain: true } }, res, next);
      expect(next).toHaveBeenCalled();
    });

    it('roleAdminOnly checks authentication and isAdmin property', () => {
      const res = mockResponse();
      const next = vi.fn();

      roleAdminOnly({}, res, next);
      expect(res.status).toHaveBeenCalledWith(401);

      roleAdminOnly({ user: { isAdmin: false } }, res, next);
      expect(res.status).toHaveBeenCalledWith(403);

      roleAdminOnly({ user: { isAdmin: true } }, res, next);
      expect(next).toHaveBeenCalled();
    });

    it('roleCaptainOnly and roleAdminOnly should handle unexpected errors with 500', () => {
      const explodingReq = {
        get user() {
          throw new Error('Explosion');
        },
      };
      const res = mockResponse();
      const next = vi.fn();

      roleCaptainOnly(explodingReq, res, next);
      expect(res.status).toHaveBeenCalledWith(500);

      res.status.mockClear();
      roleAdminOnly(explodingReq, res, next);
      expect(res.status).toHaveBeenCalledWith(500);
    });
  });

  describe('validation.js middleware', () => {
    const schema = {
      body: z.object({
        name: z.string().min(2),
        age: z.number().positive(),
      }),
      query: z.object({
        page: z.string().optional(),
      }),
      params: z.object({
        id: z.string(),
      }),
    };

    it('should pass and sanitize inputs when validation succeeds', () => {
      const req = {
        body: { name: 'Alice', age: 25 },
        query: { page: '1' },
        params: { id: 'item_123' },
        baseUrl: '/api',
        path: '/items',
        method: 'POST',
      };
      const res = mockResponse();
      const next = vi.fn();

      validate(schema)(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(req.body.name).toBe('Alice');
    });

    it('should return 400 with VALIDATION_ERROR when validation fails', () => {
      const req = {
        body: { name: 'A', age: -5 },
        query: {},
        params: {},
        headers: {},
        baseUrl: '/api',
        path: '/items',
        method: 'POST',
      };
      const res = mockResponse();
      const next = vi.fn();

      validate(schema)(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          error: expect.objectContaining({
            code: 'VALIDATION_ERROR',
          }),
        })
      );
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('upload.js - validateUploadMagicBytes & fileFilter', () => {
    it('fileFilter should accept image mimetypes and reject non-image formats', () => {
      const cb = vi.fn();
      upload.fileFilter({}, { mimetype: 'image/jpeg' }, cb);
      expect(cb).toHaveBeenCalledWith(null, true);

      cb.mockClear();
      upload.fileFilter({}, { mimetype: 'application/pdf' }, cb);
      expect(cb).toHaveBeenCalledWith(expect.any(Error), false);

      cb.mockClear();
      upload.fileFilter({}, null, cb);
      expect(cb).toHaveBeenCalledWith(expect.any(Error), false);
    });

    it('should accept valid PNG image magic bytes and assign randomFilename', () => {
      // 89 50 4E 47 0D 0A 1A 0A
      const pngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
      const req = {
        file: {
          originalname: 'photo.png',
          buffer: pngBuffer,
        },
      };
      const res = mockResponse();
      const next = vi.fn();

      validateUploadMagicBytes(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(req.file.randomFilename).toBeDefined();
      expect(req.file.randomFilename.endsWith('.png')).toBe(true);
    });

    it('should accept files as array or object and handle fallback extension', () => {
      const pngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
      const jpgBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

      // Array format
      const reqArray = {
        files: [
          { originalname: 'a.png', buffer: pngBuffer },
          { originalname: 'b.jpg', buffer: jpgBuffer },
        ],
      };
      const res = mockResponse();
      const next = vi.fn();
      validateUploadMagicBytes(reqArray, res, next);
      expect(next).toHaveBeenCalled();
      expect(reqArray.files[0].randomFilename.endsWith('.png')).toBe(true);

      // Object format with fallback extension
      const reqObj = {
        files: {
          docs: [{ originalname: '', buffer: jpgBuffer }],
        },
      };
      next.mockClear();
      validateUploadMagicBytes(reqObj, res, next);
      expect(next).toHaveBeenCalled();
      expect(reqObj.files.docs[0].randomFilename.endsWith('.jpg')).toBe(true);
    });

    it('should reject file when magic bytes do not match allowed image formats', () => {
      const fakeBuffer = Buffer.from('<?php echo "malicious"; ?>');
      const req = {
        file: {
          originalname: 'script.php',
          buffer: fakeBuffer,
        },
      };
      const res = mockResponse();
      const next = vi.fn();

      validateUploadMagicBytes(req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          message: expect.stringContaining('failed image signature validation'),
        })
      );
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('cache.js - cache hit, miss & invalidation', () => {
    it('should bypass non-GET requests immediately', async () => {
      const req = { method: 'POST' };
      const res = mockResponse();
      const next = vi.fn();

      const middleware = cacheMiddleware(60);
      await middleware(req, res, next);

      expect(next).toHaveBeenCalled();
    });

    it('should bypass when condition function returns false', async () => {
      const req = { method: 'GET', query: { skipCache: 'true' } };
      const res = mockResponse();
      const next = vi.fn();

      const middleware = cacheMiddleware(60, {
        condition: (r) => r.query.skipCache !== 'true',
      });
      await middleware(req, res, next);

      expect(next).toHaveBeenCalled();
    });

    it('should serve from cache on HIT', async () => {
      const fakeRedis = {
        status: 'ready',
        get: vi.fn().mockResolvedValue(JSON.stringify({ fromRedis: true })),
      };
      vi.spyOn(redisConfig, 'getRedisClient').mockReturnValue(fakeRedis);

      const req = { method: 'GET', originalUrl: '/api/spaces/123' };
      const res = mockResponse();
      const next = vi.fn();

      const middleware = cacheMiddleware(30);
      await middleware(req, res, next);

      expect(res.setHeader).toHaveBeenCalledWith('X-Cache', 'HIT');
      expect(res.json).toHaveBeenCalledWith({ fromRedis: true });
      expect(next).not.toHaveBeenCalled();
    });

    it('should fetch from DB on MISS and store in Redis on 2xx', async () => {
      const fakeRedis = {
        status: 'ready',
        get: vi.fn().mockResolvedValue(null),
        setex: vi.fn().mockResolvedValue('OK'),
      };
      vi.spyOn(redisConfig, 'getRedisClient').mockReturnValue(fakeRedis);

      const req = { method: 'GET', originalUrl: '/api/spaces/456' };
      const res = mockResponse();
      const next = vi.fn();

      const middleware = cacheMiddleware(60);
      await middleware(req, res, next);

      expect(res.setHeader).toHaveBeenCalledWith('X-Cache', 'MISS');
      expect(next).toHaveBeenCalled();

      // Trigger response json on 200 OK
      res.statusCode = 200;
      res.json({ id: 456, name: 'Downtown Parking' });
      expect(fakeRedis.setex).toHaveBeenCalled();
    });

    it('clearCacheKey and clearCachePattern should invalidate redis keys', async () => {
      const fakeRedis = {
        status: 'ready',
        del: vi.fn().mockResolvedValue(1),
        scan: vi.fn()
          .mockResolvedValueOnce(['42', ['cache:item:1']])
          .mockResolvedValueOnce(['0', ['cache:item:2']]),
      };
      const spy = vi.spyOn(redisConfig, 'getRedisClient').mockReturnValue(fakeRedis);

      await clearCacheKey('my-key');
      expect(fakeRedis.del).toHaveBeenCalledWith('cache:my-key');

      await clearCachePattern('item:*');
      expect(fakeRedis.scan).toHaveBeenCalled();
      spy.mockRestore();
    });
  });

  describe('operatorAccess.js - handleOperatorRequest', () => {
    it('should reject invalid or deleted operator sessions with 401', async () => {
      const res = mockResponse();
      const next = vi.fn();
      const operator = { isActive: false };

      await handleOperatorRequest({}, res, next, operator, { tv: 0 });
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'OPERATOR_SESSION_INVALID' })
      );
    });

    it('should reject when owning seller account is missing or deleted', async () => {
      const res = mockResponse();
      const next = vi.fn();
      const operator = {
        isActive: true,
        operatorOf: 'seller_123',
        tokenVersion: 0,
      };

      vi.spyOn(User, 'findById').mockReturnValue({
        select: vi.fn().mockResolvedValue(null),
      });

      await handleOperatorRequest({}, res, next, operator, { tv: 0 });
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'OPERATOR_SELLER_UNAVAILABLE' })
      );
    });

    it('should allow self routes without seller proxying', async () => {
      const res = mockResponse();
      const next = vi.fn();
      const operator = {
        _id: 'op_self',
        isActive: true,
        operatorOf: 'seller_123',
        tokenVersion: 0,
      };
      const seller = { _id: 'seller_123', role: 'seller', isActive: true };

      vi.spyOn(User, 'findById').mockReturnValue({
        select: vi.fn().mockResolvedValue(seller),
      });

      const req = {
        method: 'GET',
        baseUrl: '/api/auth',
        route: { path: '/me' },
      };

      await handleOperatorRequest(req, res, next, operator, { tv: 0 });
      expect(next).toHaveBeenCalled();
      expect(req.user).toEqual(operator);
      expect(req.operatorSeller).toEqual(seller);
    });

    it('should reject non-self routes when operator mustChangePassword', async () => {
      const res = mockResponse();
      const next = vi.fn();
      const operator = {
        isActive: true,
        operatorOf: 'seller_123',
        mustChangePassword: true,
        tokenVersion: 0,
      };
      const seller = { _id: 'seller_123', role: 'seller', isActive: true };

      vi.spyOn(User, 'findById').mockReturnValue({
        select: vi.fn().mockResolvedValue(seller),
      });

      const req = {
        method: 'GET',
        baseUrl: '/api/parking',
        route: { path: '/my-spaces' },
      };

      await handleOperatorRequest(req, res, next, operator, { tv: 0 });
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'PASSWORD_CHANGE_REQUIRED' })
      );
    });

    it('should reject route forbidden for operators', async () => {
      const res = mockResponse();
      const next = vi.fn();
      const operator = {
        isActive: true,
        operatorOf: 'seller_123',
        mustChangePassword: false,
        tokenVersion: 0,
      };
      const seller = { _id: 'seller_123', role: 'seller', isActive: true };

      vi.spyOn(User, 'findById').mockReturnValue({
        select: vi.fn().mockResolvedValue(seller),
      });

      const req = {
        method: 'DELETE',
        baseUrl: '/api/users',
        route: { path: '/secret' },
      };

      await handleOperatorRequest(req, res, next, operator, { tv: 0 });
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'OPERATOR_ROUTE_FORBIDDEN' })
      );
    });

    it('should switch req.user to seller and call next() when operator has permission', async () => {
      const res = mockResponse();
      const next = vi.fn();
      const operator = {
        _id: 'op_granted',
        isActive: true,
        operatorOf: 'seller_123',
        mustChangePassword: false,
        tokenVersion: 0,
        operatorPermissions: ['parking.operate'],
      };
      const seller = { _id: 'seller_123', role: 'seller', isActive: true };

      vi.spyOn(User, 'findById').mockReturnValue({
        select: vi.fn().mockResolvedValue(seller),
      });

      const req = {
        method: 'GET',
        baseUrl: '/api/parking',
        route: { path: '/my-spaces' },
      };

      await handleOperatorRequest(req, res, next, operator, { tv: 0 });
      expect(next).toHaveBeenCalled();
      expect(req.user).toEqual(seller);
      expect(req.operator).toEqual(operator);
    });
  });

  describe('partnerAuth.js', () => {
    const dummyApiKey = 'pk_test_12345';
    const dummyApiSecret = 'sk_test_67890';
    const keyHash = crypto.createHash('sha256').update(dummyApiKey).digest('hex');
    const secretHash = crypto.createHash('sha256').update(dummyApiSecret).digest('hex');

    it('issuePartnerToken should validate apiKey and apiSecret', async () => {
      const res = mockResponse();
      await issuePartnerToken({ headers: {}, body: {} }, res);
      expect(res.status).toHaveBeenCalledWith(400);

      // Partner not found
      vi.spyOn(PartnerClient, 'findOne').mockResolvedValue(null);
      await issuePartnerToken({ headers: { 'x-api-key': dummyApiKey, 'x-api-secret': dummyApiSecret } }, res);
      expect(res.status).toHaveBeenCalledWith(401);

      // Secret mismatch
      const mockClient = {
        _id: new mongoose.Types.ObjectId(),
        code: 'PARTNER_1',
        name: 'Partner One',
        apiKeyHash: keyHash,
        apiSecretHash: 'different_hash',
        allowedIps: [],
        scopes: ['booking.read'],
      };
      PartnerClient.findOne.mockResolvedValue(mockClient);
      await issuePartnerToken({ headers: { 'x-api-key': dummyApiKey, 'x-api-secret': dummyApiSecret } }, res);
      expect(res.status).toHaveBeenCalledWith(401);

      // Allowed IP check failure
      mockClient.apiSecretHash = secretHash;
      mockClient.allowedIps = ['192.168.1.100'];
      const reqWrongIp = {
        headers: { 'x-api-key': dummyApiKey, 'x-api-secret': dummyApiSecret, 'x-forwarded-for': '10.0.0.1' },
      };
      await issuePartnerToken(reqWrongIp, res);
      expect(res.status).toHaveBeenCalledWith(403);

      // Success
      const reqCorrectIp = {
        headers: { 'x-api-key': dummyApiKey, 'x-api-secret': dummyApiSecret, 'x-forwarded-for': '192.168.1.100' },
      };
      await issuePartnerToken(reqCorrectIp, res);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          token: expect.any(String),
          tokenType: 'Bearer',
        })
      );
    });

    it('protectPartner should verify token and check IP restrictions', async () => {
      const res = mockResponse();
      const next = vi.fn();

      // Missing token
      await protectPartner({ headers: {} }, res, next);
      expect(res.status).toHaveBeenCalledWith(401);

      // Invalid token
      await protectPartner({ headers: { authorization: 'Bearer bad.partner.token' } }, res, next);
      expect(res.status).toHaveBeenCalledWith(401);

      const clientId = new mongoose.Types.ObjectId();
      const validToken = jwt.sign(
        { type: 'partner', partnerClientId: clientId.toString(), partnerCode: 'PARTNER_1', scopes: ['booking.read'] },
        process.env.JWT_SECRET
      );

      // Partner client not found
      vi.spyOn(PartnerClient, 'findOne').mockResolvedValue(null);
      await protectPartner({ headers: { authorization: `Bearer ${validToken}` } }, res, next);
      expect(res.status).toHaveBeenCalledWith(401);

      // Successful verification
      const partnerDoc = {
        _id: clientId,
        code: 'PARTNER_1',
        name: 'Partner One',
        scopes: ['booking.read', 'booking.write'],
        allowedIps: [],
      };
      PartnerClient.findOne.mockResolvedValue(partnerDoc);

      const validReq = {
        headers: { authorization: `Bearer ${validToken}` },
      };
      await protectPartner(validReq, res, next);
      expect(next).toHaveBeenCalled();
      expect(validReq.partner.code).toBe('PARTNER_1');
    });

    it('requirePartnerScope should guard routes based on granted scopes', () => {
      const reqWithScopes = {
        partner: { scopes: ['parking.read', 'parking.write'] },
      };
      const res = mockResponse();
      const next = vi.fn();

      const middleware = requirePartnerScope('parking.read', 'parking.write');
      middleware(reqWithScopes, res, next);
      expect(next).toHaveBeenCalled();

      // Missing scope
      next.mockClear();
      const strictMiddleware = requirePartnerScope('admin.all');
      strictMiddleware(reqWithScopes, res, next);
      expect(res.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('rateLimiter.js', () => {
    it('should create limiter and use memory store when redis is null', () => {
      const spy = vi.spyOn(redisConfig, 'getRedisClient').mockReturnValue(null);
      const limiter = createLimiter({
        windowMs: 60000,
        max: 10,
        message: 'Rate limit exceeded',
        prefix: 'test_mem',
      });
      expect(limiter).toBeDefined();
      spy.mockRestore();
    });

    it('should attach redis store when client is ready with call method', () => {
      const redisMock = {
        status: 'ready',
        call: vi.fn().mockResolvedValue('mock-sha'),
      };
      const spy = vi.spyOn(redisConfig, 'getRedisClient').mockReturnValue(redisMock);
      const limiter = createLimiter({
        windowMs: 60000,
        max: 10,
        message: 'Rate limit exceeded',
        prefix: 'test_redis',
      });
      expect(limiter).toBeDefined();
      expect(redisMock.call).toHaveBeenCalled();
      spy.mockRestore();
    });
  });

  describe('error.middleware.js', () => {
    it('notFoundHandler should return 200 HTML for root and 404 for unknown route', () => {
      const res = mockResponse();
      res.send = vi.fn().mockReturnValue(res);

      notFoundHandler({ path: '/' }, res);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.send).toHaveBeenCalledWith(expect.stringContaining('ParkYourVehicle backend is running'));

      res.status.mockClear();
      notFoundHandler({ path: '/unknown-route' }, res);
      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ message: 'Not Found' }));
    });

    it('errorHandler should handle multer upload errors and generic errors', () => {
      const res = mockResponse();

      const multerSizeErr = new multer.MulterError('LIMIT_FILE_SIZE');
      errorHandler(multerSizeErr, {}, res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('File size too large') }));

      const multerCountErr = new multer.MulterError('LIMIT_FILE_COUNT');
      errorHandler(multerCountErr, {}, res);
      expect(res.status).toHaveBeenCalledWith(400);

      // Generic error in dev vs prod
      const origEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      errorHandler(new Error('Internal database fault'), {}, res);
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ message: 'Internal server error' }));

      process.env.NODE_ENV = 'development';
      errorHandler(new Error('Dev stack error message'), {}, res);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ message: 'Dev stack error message' }));

      process.env.NODE_ENV = origEnv;
    });
  });
});
