// backend/tests/unit/criticalControllers.test.js
// Unit tests for auth, parking, and overdue controllers (success, validation, auth, and error paths)
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import mongoose from 'mongoose';
import * as authController from '../../controllers/auth.controller.js';
import * as authService from '../../services/auth.service.js';
import * as userService from '../../services/user.service.js';
import * as parkingController from '../../controllers/parking.controller.js';
import * as parkingService from '../../services/parking.service.js';
import * as parkingMediaService from '../../services/parkingMedia.service.js';
import * as parkingCacheService from '../../services/parkingCache.service.js';
import * as parkingInsightsService from '../../services/parkingInsights.service.js';
import * as slotService from '../../services/slot.service.js';
import * as cacheMiddleware from '../../middlewares/cache.js';
import * as overdueController from '../../controllers/overdue.controller.js';
import * as availabilityService from '../../services/availabilityService.js';
import * as notificationHelper from '../../helpers/notification.helper.js';
import * as bookingChatService from '../../services/bookingChat.service.js';
import Booking from '../../models/Booking.js';
import ParkingSpace from '../../models/ParkingSpace.js';
import { StatePricing } from '../../models/statePricing.model.js';
import { AuditLog } from '../../models/AuditLog.js';

const oid = () => new mongoose.Types.ObjectId();

const mockRes = () => {
  const res = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  res.set = vi.fn().mockReturnValue(res);
  res.cookie = vi.fn().mockReturnValue(res);
  res.clearCookie = vi.fn().mockReturnValue(res);
  res.redirect = vi.fn().mockReturnValue(res);
  res.send = vi.fn().mockReturnValue(res);
  return res;
};

describe('Critical Controllers Test Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    delete global.io;
  });

  afterEach(() => {
    delete global.io;
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. Auth Controller
  // ═══════════════════════════════════════════════════════════════════════════
  describe('auth.controller.js', () => {
    it('handles register, login, forgot/reset password, email verify & resend', async () => {
      vi.spyOn(authService, 'register').mockResolvedValue({ message: 'User registered' });
      const r1 = mockRes();
      await authController.register({ body: { name: 'A', email: 'a@b.com', password: 'pw' } }, r1);
      expect(r1.status).toHaveBeenCalledWith(201);

      vi.spyOn(authService, 'register').mockRejectedValue(Object.assign(new Error('Exists'), { status: 400 }));
      const r1e = mockRes();
      await authController.register({ body: {} }, r1e);
      expect(r1e.status).toHaveBeenCalledWith(400);

      vi.spyOn(authService, 'login').mockResolvedValue({ token: 'jwt', user: {} });
      const r2 = mockRes();
      await authController.login({ body: { email: 'a@b.com', password: 'pw' } }, r2);
      expect(r2.json).toHaveBeenCalledWith({ token: 'jwt', user: {} });

      vi.spyOn(authService, 'login').mockResolvedValue({ token: 'jwt', accessToken: 'jwt', refreshToken: 'ref_tok', user: {} });
      const r2c = mockRes();
      await authController.login({ body: { email: 'a@b.com', password: 'pw' } }, r2c);
      expect(r2c.cookie).toHaveBeenCalledWith(
        'refreshToken',
        'ref_tok',
        expect.objectContaining({
          httpOnly: true,
          path: '/api/auth',
          maxAge: 365.25 * 24 * 60 * 60 * 1000,
        })
      );

      // Verify setRefreshTokenCookie defaults to 1y when env is unset and parses 1y / 365d / 7d overrides
      const prevRefreshExp = process.env.REFRESH_TOKEN_EXPIRES_IN;
      try {
        delete process.env.REFRESH_TOKEN_EXPIRES_IN;
        const rDefault = mockRes();
        authController.setRefreshTokenCookie(rDefault, 'ref_default');
        expect(rDefault.cookie).toHaveBeenCalledWith(
          'refreshToken',
          'ref_default',
          expect.objectContaining({ maxAge: 365.25 * 24 * 60 * 60 * 1000 })
        );

        process.env.REFRESH_TOKEN_EXPIRES_IN = '365d';
        const r365d = mockRes();
        authController.setRefreshTokenCookie(r365d, 'ref_365d');
        expect(r365d.cookie).toHaveBeenCalledWith(
          'refreshToken',
          'ref_365d',
          expect.objectContaining({ maxAge: 365 * 24 * 60 * 60 * 1000 })
        );

        process.env.REFRESH_TOKEN_EXPIRES_IN = '7d';
        const r7d = mockRes();
        authController.setRefreshTokenCookie(r7d, 'ref_7d');
        expect(r7d.cookie).toHaveBeenCalledWith(
          'refreshToken',
          'ref_7d',
          expect.objectContaining({ maxAge: 7 * 24 * 60 * 60 * 1000 })
        );
      } finally {
        if (prevRefreshExp === undefined) delete process.env.REFRESH_TOKEN_EXPIRES_IN;
        else process.env.REFRESH_TOKEN_EXPIRES_IN = prevRefreshExp;
      }

      vi.spyOn(authService, 'login').mockRejectedValue(Object.assign(new Error('Invalid'), { status: 401 }));
      const r2e = mockRes();
      await authController.login({ body: {} }, r2e);
      expect(r2e.status).toHaveBeenCalledWith(401);

      vi.spyOn(authService, 'forgotPassword').mockResolvedValue({ message: 'sent' });
      const r3 = mockRes();
      await authController.forgotPassword({ body: { email: 'a@b.com' } }, r3);
      expect(r3.json).toHaveBeenCalledWith({ message: 'sent' });

      vi.spyOn(authService, 'resetPassword').mockResolvedValue({ message: 'updated' });
      const r4 = mockRes();
      await authController.resetPassword({ params: { token: 't' }, body: { password: 'p' } }, r4);
      expect(r4.json).toHaveBeenCalledWith({ message: 'updated' });

      vi.spyOn(authService, 'verifyEmail').mockResolvedValue({ message: 'ok' });
      const r5 = mockRes();
      await authController.verifyEmail({ params: { token: 't' } }, r5);
      expect(r5.json).toHaveBeenCalledWith({ message: 'ok' });

      vi.spyOn(authService, 'resendVerification').mockResolvedValue({ message: 'resent' });
      const r6 = mockRes();
      await authController.resendVerification({ body: { email: 'a@b.com' } }, r6);
      expect(r6.json).toHaveBeenCalledWith({ message: 'resent' });
    });

    it('handles phone OTP, social logins, operator login & role selection', async () => {
      vi.spyOn(authService, 'sendPhoneOtp').mockResolvedValue({ message: 'sent' });
      vi.spyOn(authService, 'verifyPhoneOtp').mockResolvedValue({ message: 'verified' });
      vi.spyOn(authService, 'sendPhoneOtpLogin').mockResolvedValue({ message: 'sent' });
      vi.spyOn(authService, 'verifyPhoneOtpLogin').mockResolvedValue({ token: 'tok' });
      vi.spyOn(authService, 'googleAuth').mockResolvedValue({ token: 'g' });
      vi.spyOn(authService, 'firebaseLogin').mockResolvedValue({ token: 'fb' });
      vi.spyOn(authService, 'appleLogin').mockResolvedValue({ token: 'ap' });
      vi.spyOn(authService, 'selectRole').mockResolvedValue({ success: true });
      vi.spyOn(authService, 'operatorLogin').mockResolvedValue({ token: 'op' });
      vi.spyOn(authService, 'changeOperatorPassword').mockResolvedValue({ message: 'changed' });

      for (const [fn, req] of [
        [authController.sendPhoneOtp, { body: { phone: '9999' } }],
        [authController.verifyPhoneOtp, { body: { phone: '9999', code: '123456' } }],
        [authController.sendPhoneOtpLogin, { body: { phone: '9999' } }],
        [authController.verifyPhoneOtpLogin, { body: { phone: '9999', code: '123456' } }],
        [authController.googleAuth, { body: { credential: 'c' } }],
        [authController.firebaseLogin, { body: { token: 't' } }],
        [authController.appleLogin, { body: { identityToken: 'it' } }],
        [authController.selectRole, { user: { _id: 'u1' }, body: { role: 'buyer' } }],
        [authController.operatorLogin, { body: { username: 'op', password: 'pw' } }],
        [authController.changeOperatorPassword, { operator: { _id: 'op1' }, body: { currentPassword: 'a', newPassword: 'b' } }],
      ]) {
        const res = mockRes();
        await fn(req, res);
        expect(res.json).toHaveBeenCalled();
      }

      // Error branch checks across auth handlers
      vi.spyOn(authService, 'appleLogin').mockRejectedValue(Object.assign(new Error('bad'), { status: 401 }));
      const errRes = mockRes();
      await authController.appleLogin({ body: {} }, errRes);
      expect(errRes.status).toHaveBeenCalledWith(401);

      vi.spyOn(authService, 'operatorLogin').mockRejectedValue(new Error('crash'));
      const errRes2 = mockRes();
      await authController.operatorLogin({ body: {} }, errRes2);
      expect(errRes2.status).toHaveBeenCalledWith(500);

      for (const [svcMethod, ctrlFn, req, expected500] of [
        ['sendPhoneOtp', authController.sendPhoneOtp, { body: {} }, 500],
        ['verifyPhoneOtp', authController.verifyPhoneOtp, { body: {} }, 500],
        ['verifyEmail', authController.verifyEmail, { params: { token: 't' } }, 500],
        ['resendVerification', authController.resendVerification, { body: {} }, 500],
        ['forgotPassword', authController.forgotPassword, { body: {} }, 500],
        ['resetPassword', authController.resetPassword, { params: { token: 't' }, body: {} }, 500],
        ['googleAuth', authController.googleAuth, { body: {} }, 500],
        ['firebaseLogin', authController.firebaseLogin, { body: {} }, 401],
        ['sendPhoneOtpLogin', authController.sendPhoneOtpLogin, { body: {} }, 500],
        ['verifyPhoneOtpLogin', authController.verifyPhoneOtpLogin, { body: {} }, 500],
        ['selectRole', authController.selectRole, { user: { _id: 'u1' }, body: {} }, 500],
        ['changeOperatorPassword', authController.changeOperatorPassword, { operator: { _id: 'op1' }, body: {} }, 500],
      ]) {
        vi.spyOn(authService, svcMethod).mockRejectedValueOnce(Object.assign(new Error('svc'), { status: 400 }));
        const r400 = mockRes();
        await ctrlFn(req, r400);
        expect(r400.status).toHaveBeenCalledWith(400);

        vi.spyOn(authService, svcMethod).mockRejectedValueOnce(new Error('boom'));
        const r500 = mockRes();
        await ctrlFn(req, r500);
        expect(r500.status).toHaveBeenCalledWith(expected500);
      }
    });

    it('handles user profile, onboarding, terms, refresh token & logout', async () => {
      vi.spyOn(userService, 'setOnlineStatus').mockResolvedValue({ online: true });
      vi.spyOn(userService, 'getMe').mockResolvedValue({ _id: 'u1' });
      vi.spyOn(userService, 'updateProfile').mockResolvedValue({ name: 'B' });
      vi.spyOn(userService, 'onBoarding').mockResolvedValue({ success: true });
      vi.spyOn(userService, 'acceptTerms').mockResolvedValue({ termsAccepted: true });
      vi.spyOn(userService, 'getMyOnboarding').mockResolvedValue({ status: 'approved' });
      vi.spyOn(userService, 'requestOnboardingUpdate').mockResolvedValue({ requested: true });
      vi.spyOn(userService, 'approveUpdateRequest').mockResolvedValue({ approved: true });
      vi.spyOn(userService, 'deleteAccount').mockResolvedValue({ deleted: true });

      const meOpRes = mockRes();
      await authController.getMe(
        { operator: { _id: 'op1', name: 'Op', username: 'op', operatorPermissions: [], operatorProfile: {} }, operatorSeller: { name: 'Sel' } },
        meOpRes
      );
      expect(meOpRes.json).toHaveBeenCalledWith(expect.objectContaining({ user: expect.any(Object) }));

      for (const [fn, req, expectedStatus] of [
        [authController.setOnlineStatus, { user: { _id: 'u1' }, body: { online: true } }, null],
        [authController.getMe, { user: { _id: 'u1' } }, null],
        [authController.updateProfile, { user: { _id: 'u1' }, body: { name: 'B' } }, null],
        [authController.onBoarding, { user: { _id: 'u1' }, files: {}, body: {} }, 201],
        [authController.acceptTerms, { user: { _id: 'u1' } }, null],
        [authController.getMyOnboarding, { user: { _id: 'u1' } }, null],
        [authController.requestOnboardingUpdate, { user: { _id: 'u1' }, body: {} }, null],
        [authController.approveUpdateRequest, { params: { profileId: 'p1' } }, null],
        [authController.deleteAccount, { user: { _id: 'u1' } }, null],
      ]) {
        const res = mockRes();
        await fn(req, res);
        if (expectedStatus) expect(res.status).toHaveBeenCalledWith(expectedStatus);
        expect(res.json).toHaveBeenCalled();
      }

      // Refresh & Logout
      vi.spyOn(authService, 'refreshSession').mockResolvedValue({
        accessToken: 'new_acc',
        refreshToken: 'new_ref',
      });
      const refRes = mockRes();
      await authController.refreshTokenHandler({ cookies: { refreshToken: 'old_ref' } }, refRes);
      expect(refRes.cookie).toHaveBeenCalledWith('refreshToken', 'new_ref', expect.any(Object));
      expect(refRes.status).toHaveBeenCalledWith(200);

      vi.spyOn(authService, 'refreshSession').mockRejectedValue(Object.assign(new Error('Expired'), { status: 401 }));
      const refFail = mockRes();
      await authController.refreshTokenHandler({ cookies: {} }, refFail);
      expect(refFail.status).toHaveBeenCalledWith(401);

      vi.spyOn(authService, 'revokeUserTokens').mockResolvedValue();
      const outRes = mockRes();
      await authController.logout({ user: { _id: 'u1' } }, outRes);
      expect(outRes.clearCookie).toHaveBeenCalledWith('refreshToken', { path: '/api/auth' });
      expect(outRes.status).toHaveBeenCalledWith(200);

      for (const [svcMethod, ctrlFn, req] of [
        ['setOnlineStatus', authController.setOnlineStatus, { user: { _id: 'u1' }, body: {} }],
        ['getMe', authController.getMe, { user: { _id: 'u1' } }],
        ['updateProfile', authController.updateProfile, { user: { _id: 'u1' }, body: {} }],
        ['onBoarding', authController.onBoarding, { user: { _id: 'u1' }, files: {}, body: {} }],
        ['acceptTerms', authController.acceptTerms, { user: { _id: 'u1' } }],
        ['getMyOnboarding', authController.getMyOnboarding, { user: { _id: 'u1' } }],
        ['requestOnboardingUpdate', authController.requestOnboardingUpdate, { user: { _id: 'u1' }, body: {} }],
        ['approveUpdateRequest', authController.approveUpdateRequest, { params: { profileId: 'p1' } }],
        ['deleteAccount', authController.deleteAccount, { user: { _id: 'u1' } }],
      ]) {
        vi.spyOn(userService, svcMethod).mockRejectedValueOnce(Object.assign(new Error('err'), { status: 403 }));
        const r403 = mockRes();
        await ctrlFn(req, r403);
        expect(r403.status).toHaveBeenCalledWith(403);

        vi.spyOn(userService, svcMethod).mockRejectedValueOnce(new Error('boom'));
        const r500 = mockRes();
        await ctrlFn(req, r500);
        expect(r500.status).toHaveBeenCalledWith(500);
      }
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. Parking Controller
  // ═══════════════════════════════════════════════════════════════════════════
  describe('parking.controller.js', () => {
    const reqBase = (extra = {}) => ({
      user: { _id: oid(), role: 'seller' },
      params: { id: oid().toString() },
      query: {},
      body: {},
      protocol: 'https',
      get: () => 'api.test.com',
      ...extra,
    });

    it('handles CRUD, online toggle, slots, reserve percent, pricing & insights with cache busting', async () => {
      vi.spyOn(parkingMediaService, 'processUploadedPhotos').mockResolvedValue(['p.jpg']);
      vi.spyOn(parkingCacheService, 'bustParkingSearchCache').mockResolvedValue(true);
      vi.spyOn(cacheMiddleware, 'clearCachePattern').mockResolvedValue(true);

      vi.spyOn(parkingService, 'registerParkingSpace').mockResolvedValue({ data: { _id: '1' } });
      vi.spyOn(parkingService, 'getParkingSpaceAvailability').mockResolvedValue({ availability: [] });
      vi.spyOn(parkingService, 'updateParkingSpace').mockResolvedValue({ _id: '1' });
      vi.spyOn(parkingService, 'setOnlineStatus').mockResolvedValue({ message: 'Status updated' });
      vi.spyOn(parkingService, 'deleteParkingSpace').mockResolvedValue({ message: 'Removed' });
      vi.spyOn(parkingCacheService, 'getParkingSpacesCached').mockResolvedValue({ data: [] });
      vi.spyOn(parkingService, 'getParkingSpaceById').mockResolvedValue({ _id: '1' });
      vi.spyOn(parkingService, 'getMyParkingSpaces').mockResolvedValue([]);
      vi.spyOn(parkingService, 'updateParkingSlots').mockResolvedValue({ message: 'ok' });
      vi.spyOn(parkingService, 'updateReservePercent').mockResolvedValue({ walkInReservePercent: 20 });
      vi.spyOn(parkingInsightsService, 'getParkingSpaceInsights').mockResolvedValue({ score: 90 });

      for (const [fn, req, expectedStatus] of [
        [parkingController.registerParkingSpace, reqBase(), 201],
        [parkingController.getParkingSpaceAvailability, reqBase(), 200],
        [parkingController.updateParkingSpace, reqBase(), null],
        [parkingController.setOnlineStatus, reqBase({ body: { isOnline: true } }), null],
        [parkingController.deleteParkingSpace, reqBase(), null],
        [parkingController.getParkingSpaces, reqBase(), null],
        [parkingController.getParkingSpaceById, reqBase(), null],
        [parkingController.getMyParkingSpaces, reqBase(), null],
        [parkingController.updateParkingSlots, reqBase({ body: { totalSpots: 10 } }), null],
        [parkingController.updateReservePercent, reqBase({ body: { walkInReservePercent: 20 } }), null],
        [parkingController.updateParkingPricing, reqBase(), null],
        [parkingController.getParkingSpaceInsights, reqBase({ query: { days: '7' } }), 200],
      ]) {
        const res = mockRes();
        await fn(req, res);
        if (expectedStatus) expect(res.status).toHaveBeenCalledWith(expectedStatus);
        expect(res.json).toHaveBeenCalled();
      }

      // Validation & Auth guards
      const unauth = mockRes();
      await parkingController.registerParkingSpace({ user: null }, unauth);
      expect(unauth.status).toHaveBeenCalledWith(401);

      const badBool = mockRes();
      await parkingController.setOnlineStatus(reqBase({ body: { isOnline: 'yes' } }), badBool);
      expect(badBool.status).toHaveBeenCalledWith(400);

      const badSpots = mockRes();
      await parkingController.updateParkingSlots(reqBase({ body: { totalSpots: 0 } }), badSpots);
      expect(badSpots.status).toHaveBeenCalledWith(400);

      const missingReserve = mockRes();
      await parkingController.updateReservePercent(reqBase({ body: {} }), missingReserve);
      expect(missingReserve.status).toHaveBeenCalledWith(400);

      // Error/catch paths for parking handlers
      for (const [svcObj, svcMethod, ctrlFn, req] of [
        [parkingService, 'registerParkingSpace', parkingController.registerParkingSpace, reqBase()],
        [parkingService, 'getParkingSpaceAvailability', parkingController.getParkingSpaceAvailability, reqBase()],
        [parkingService, 'updateParkingSpace', parkingController.updateParkingSpace, reqBase()],
        [parkingService, 'setOnlineStatus', parkingController.setOnlineStatus, reqBase({ body: { isOnline: true } })],
        [parkingService, 'deleteParkingSpace', parkingController.deleteParkingSpace, reqBase()],
        [parkingCacheService, 'getParkingSpacesCached', parkingController.getParkingSpaces, reqBase()],
        [parkingService, 'getParkingSpaceById', parkingController.getParkingSpaceById, reqBase()],
        [parkingService, 'getMyParkingSpaces', parkingController.getMyParkingSpaces, reqBase()],
        [parkingService, 'updateParkingSlots', parkingController.updateParkingSlots, reqBase({ body: { totalSpots: 5 } })],
        [parkingService, 'updateReservePercent', parkingController.updateReservePercent, reqBase({ body: { walkInReservePercent: 15 } })],
        [parkingService, 'updateParkingPricing', undefined, null],
      ]) {
        if (!ctrlFn) continue;
        vi.spyOn(svcObj, svcMethod).mockRejectedValueOnce(Object.assign(new Error('nf'), { status: 404 }));
        const r404 = mockRes();
        await ctrlFn(req, r404);
        expect(r404.status).toHaveBeenCalledWith(404);

        vi.spyOn(svcObj, svcMethod).mockRejectedValueOnce(new Error('crash'));
        const r500 = mockRes();
        await ctrlFn(req, r500);
        expect(r500.status).toHaveBeenCalledWith(500);
      }
    });

    it('getSlotGrid handles unauthorized, layout-enabled, and legacy grid spaces', async () => {
      const ownerId = oid();
      const spaceId = oid().toString();

      vi.spyOn(ParkingSpace, 'findById').mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: spaceId, owner: oid() }),
      });
      const forbiddenRes = mockRes();
      await parkingController.getSlotGrid(reqBase({ user: { _id: ownerId } }), forbiddenRes);
      expect(forbiddenRes.status).toHaveBeenCalledWith(403);

      // Layout-enabled space
      vi.spyOn(ParkingSpace, 'findById').mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: spaceId, title: 'Lot', owner: ownerId, slotMode: 'manual' }),
      });
      vi.spyOn(slotService, 'getLiveStatus').mockResolvedValue({
        summary: { total: 2, free: 1, occupied: 1, overdue: 0, blocked: 0, arriving: 0 },
        slots: [
          { id: 's1', code: 'L1-A1', label: 'A1', levelName: 'L1', status: 'free', booking: null, block: null },
          { id: 's2', code: 'L1-A2', label: 'A2', levelName: 'L1', status: 'occupied', booking: { id: 'b1' }, block: null },
        ],
      });
      const layoutRes = mockRes();
      await parkingController.getSlotGrid(reqBase({ user: { _id: ownerId } }), layoutRes);
      expect(layoutRes.json).toHaveBeenCalledWith(expect.objectContaining({ slotMode: 'manual', totalSpots: 2 }));

      // Legacy grid space
      vi.spyOn(ParkingSpace, 'findById').mockReturnValue({
        lean: vi.fn().mockResolvedValue({ _id: spaceId, title: 'Legacy', owner: ownerId, slotMode: 'none', totalSpots: 4, availableSpots: 2 }),
      });
      vi.spyOn(Booking, 'find').mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([{ _id: 'b1', status: 'active', vehicleNumber: 'KA01AB1234' }]),
        }),
      });
      const legacyRes = mockRes();
      await parkingController.getSlotGrid(reqBase({ user: { _id: ownerId } }), legacyRes);
      expect(legacyRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          totalSpots: 4,
          summary: expect.objectContaining({ total: 4, booked: 1 }),
        })
      );
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. Overdue Controller
  // ═══════════════════════════════════════════════════════════════════════════
  describe('overdue.controller.js', () => {
    it('getOverdueBookings scopes to seller spaces and estimates late fee', async () => {
      const sellerId = oid();

      vi.spyOn(ParkingSpace, 'find').mockReturnValue({
        select: vi.fn().mockResolvedValue([]),
      });
      const emptyRes = mockRes();
      await overdueController.getOverdueBookings({ user: { _id: sellerId } }, emptyRes);
      expect(emptyRes.json).toHaveBeenCalledWith({ bookings: [] });

      vi.spyOn(ParkingSpace, 'find').mockReturnValue({
        select: vi.fn().mockResolvedValue([{ _id: oid() }]),
      });
      vi.spyOn(Booking, 'find').mockReturnValue({
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockReturnValue({
            sort: vi.fn().mockResolvedValue([
              {
                _id: 'ov_1',
                parkingSpace: { address: { state: 'KA' } },
                user: { name: 'John' },
                vehicleNumber: 'KA01AB1234',
                vehicleType: 'fourWheeler',
                startedAt: new Date(Date.now() - 7200000),
                sessionEndAt: new Date(Date.now() - 3600000),
                overdueFinePaid: false,
              },
            ]),
          }),
        }),
      });
      vi.spyOn(StatePricing, 'findOne').mockResolvedValue({ lateFee: { amount: 50, discountType: 'flat', discountValue: 0 } });

      const res = mockRes();
      await overdueController.getOverdueBookings({ user: { _id: sellerId } }, res);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        bookings: [expect.objectContaining({ bookingId: 'ov_1', estimatedFine: 50 })],
      });
    });

    it('forceCheckoutBooking validates authorization/status, applies fine, saves, logs audit, and emits socket', async () => {
      const sellerId = oid();
      const bId = oid();

      vi.spyOn(Booking, 'findById').mockReturnValue({ populate: vi.fn().mockResolvedValue(null) });
      const r404 = mockRes();
      await overdueController.forceCheckoutBooking({ params: { id: bId }, user: { _id: sellerId } }, r404);
      expect(r404.status).toHaveBeenCalledWith(404);

      const bookingDoc = {
        _id: bId,
        user: oid(),
        providerId: sellerId,
        vehicleType: 'fourWheeler',
        status: 'overdue',
        overdueFinePaid: false,
        totalPrice: 100,
        parkingSpace: { _id: oid(), owner: sellerId, address: { state: 'KA' } },
        save: vi.fn().mockResolvedValue(true),
      };

      vi.spyOn(Booking, 'findById').mockReturnValue({ populate: vi.fn().mockResolvedValue(bookingDoc) });
      const r403 = mockRes();
      await overdueController.forceCheckoutBooking({ params: { id: bId }, user: { _id: oid() } }, r403);
      expect(r403.status).toHaveBeenCalledWith(403);

      bookingDoc.status = 'active';
      const r400 = mockRes();
      await overdueController.forceCheckoutBooking({ params: { id: bId }, user: { _id: sellerId } }, r400);
      expect(r400.status).toHaveBeenCalledWith(400);

      bookingDoc.status = 'overdue';
      vi.spyOn(StatePricing, 'findOne').mockResolvedValue({ lateFee: { amount: 40, discountType: 'flat', discountValue: 0 } });
      vi.spyOn(AuditLog, 'create').mockResolvedValue({});
      vi.spyOn(notificationHelper, 'sendNotificationToUser').mockResolvedValue();
      vi.spyOn(bookingChatService, 'deleteBookingChatForBooking').mockResolvedValue();
      vi.spyOn(availabilityService, 'getAvailability').mockResolvedValue({ available: 5 });

      vi.spyOn(Booking, 'findById')
        .mockReturnValueOnce({ populate: vi.fn().mockResolvedValue(bookingDoc) })
        .mockReturnValueOnce({
          populate: vi.fn().mockReturnValue({
            populate: vi.fn().mockResolvedValue({ _id: bId, status: 'completed' }),
          }),
        });

      const roomEmit = vi.fn();
      global.io = { emit: vi.fn(), to: vi.fn().mockReturnValue({ emit: roomEmit }) };

      const r200 = mockRes();
      await overdueController.forceCheckoutBooking({ params: { id: bId }, user: { _id: sellerId } }, r200);
      expect(bookingDoc.status).toBe('completed');
      expect(bookingDoc.lateFee).toBe(40);
      expect(bookingDoc.totalPrice).toBe(140);
      expect(r200.status).toHaveBeenCalledWith(200);
      expect(global.io.emit).toHaveBeenCalledWith('parking-updated', expect.objectContaining({ availableSpots: 5 }));
    });
  });
});
