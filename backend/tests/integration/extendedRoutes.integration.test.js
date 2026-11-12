// backend/tests/integration/extendedRoutes.integration.test.js
import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createTestApp } from '../helpers/testApp.js';
import { createBuyer, generateAccessToken, createParkingSpace } from '../helpers/testFactory.js';
import { Coupon } from '../../models/coupon.model.js';

describe('Extended Routes Integration Test Suite', () => {
  const app = createTestApp();
  let user, token;

  beforeEach(async () => {
    user = await createBuyer({ email: `ext_${Date.now()}_${Math.random().toString(36).substring(7)}@test.com` });
    token = generateAccessToken(user);
  });

  describe('User Terms Routes (/api/user-terms)', () => {
    it('should return full terms content with sections', async () => {
      const res = await request(app).get('/api/user-terms');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.title).toBe('Terms & Conditions (User)');
      expect(Array.isArray(res.body.data.sections)).toBe(true);
      expect(res.body.data.sections.length).toBeGreaterThan(0);
    });

    it('should return a specific section by ID', async () => {
      const res = await request(app).get('/api/user-terms/1');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.section.id).toBe(1);
      expect(res.body.data.section.title).toBe('Introduction');
    });

    it('should return 404 for non-existent section ID', async () => {
      const res = await request(app).get('/api/user-terms/999');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('Section 999 not found');
    });
  });

  describe('Banner Routes (/api/banner)', () => {
    it('should return public active banners', async () => {
      const res = await request(app).get('/api/banner');

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.banners || res.body.data || res.body)).toBe(true);
    });
  });

  describe('Ratings Routes (/api/ratings)', () => {
    it('should return 401 when fetching user ratings without auth', async () => {
      const res = await request(app).get(`/api/ratings/user/${user._id}`);
      expect(res.status).toBe(401);
    });

    it('should return ratings for parking space', async () => {
      const space = await createParkingSpace(user);
      const res = await request(app).get(`/api/ratings/parking/${space._id}`);

      expect(res.status).toBe(200);
    });
  });

  describe('Coupon Routes (/api/coupon)', () => {
    it('should return 401 when accessing /api/coupon/available without auth', async () => {
      const res = await request(app).get('/api/coupon/available');
      expect(res.status).toBe(401);
    });

    it('should return available active coupons for authenticated user', async () => {
      const now = new Date();
      await Coupon.create({
        code: `SAVE${Date.now()}`.slice(0, 10),
        discountType: 'percentage',
        discountValue: 15,
        validFrom: new Date(now.getTime() - 3600000),
        validTill: new Date(now.getTime() + 86400000),
        isActive: true,
      });

      const res = await request(app)
        .get('/api/coupon/available?vehicleNumber=KA01AB1234')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('should apply coupon and calculate discount', async () => {
      const uniqueCode = `OFF${Date.now()}`.slice(0, 10);
      const now = new Date();
      await Coupon.create({
        code: uniqueCode,
        discountType: 'flat',
        discountValue: 50,
        minimumOrderAmount: 100,
        validFrom: new Date(now.getTime() - 3600000),
        validTill: new Date(now.getTime() + 86400000),
        isActive: true,
      });

      const res = await request(app)
        .post('/api/coupon/apply-coupon')
        .set('Authorization', `Bearer ${token}`)
        .send({
          code: uniqueCode,
          vehicleNumber: 'DL01XY9999',
          totalAmount: 250,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.discount).toBe(50);
      expect(res.body.data.finalAmount).toBe(200);
    });
  });

  describe('Stats Routes (/api/stats)', () => {
    it('should return 401 when accessing /api/stats/me without auth', async () => {
      const res = await request(app).get('/api/stats/me');
      expect(res.status).toBe(401);
    });

    it('should return user stats when authenticated', async () => {
      const res = await request(app)
        .get('/api/stats/me')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.buyer).toBeDefined();
      expect(res.body.provider).toBeDefined();
    });
  });
});
