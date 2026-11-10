// backend/tests/unit/controllers.test.js
import { describe, it, expect, vi, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import * as bookingController from '../../controllers/booking.controller.js';
import * as bookingService from '../../services/booking.service.js';
import * as overdueController from '../../controllers/overdue.controller.js';
import * as ratingController from '../../controllers/rating.controller.js';
import * as statsController from '../../controllers/stats.controller.js';
import * as layoutController from '../../controllers/layout.controller.js';
import * as layoutService from '../../services/layout.service.js';
import * as slotService from '../../services/slot.service.js';
import * as operatorController from '../../controllers/operator.controller.js';
import * as operatorService from '../../services/operator.service.js';
import * as statePricingController from '../../controllers/statePricing.controller.js';
import * as bannerController from '../../controllers/banner.controller.js';
import * as partnershipBannerController from '../../controllers/partnershipBanner.controller.js';
import * as couponController from '../../controllers/coupon.controller.js';

import Booking from '../../models/Booking.js';
import ParkingSpace from '../../models/ParkingSpace.js';
import { StatePricing } from '../../models/statePricing.model.js';
import Rating from '../../models/Rating.js';
import { Coupon } from '../../models/coupon.model.js';
import { Banner } from '../../models/banner.model.js';
import { PartnershipBanner } from '../../models/partnershipBanner.model.js';

describe('Controllers Test Suite', () => {
  const mockResponse = () => {
    const res = {};
    res.status = vi.fn().mockReturnValue(res);
    res.json = vi.fn().mockReturnValue(res);
    res.set = vi.fn().mockReturnValue(res);
    res.setHeader = vi.fn().mockReturnValue(res);
    res.send = vi.fn().mockReturnValue(res);
    return res;
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  // =========================================================================
  // 1. Booking Controller (all 22 delegated endpoints)
  // =========================================================================
  describe('booking.controller.js', () => {
    const bookingMethods = [
      'holdSlot',
      'releaseSlot',
      'createBooking',
      'createSellerWalkInBooking',
      'sendSellerCheckinOtp',
      'sendSellerCheckoutOtp',
      'getSellerCheckoutReadiness',
      'getMyBookings',
      'getProviderBookings',
      'updateBookingStatus',
      'getBookingById',
      'deleteById',
      'generateOTP',
      'verifyOTP',
      'verifySecondOtp',
      'extendBooking',
      'getMyAllPasses',
      'getMyPassDetails',
      'getProviderPassBookings',
      'getPassHistory',
      'passCheckin',
      'passCheckOut',
    ];

    bookingMethods.forEach((methodName) => {
      describe(`${methodName}`, () => {
        it('should return result data on success', async () => {
          if (!bookingService[methodName]) return;
          const fakeResult = { statusCode: 200, data: { success: true, method: methodName } };
          vi.spyOn(bookingService, methodName).mockResolvedValue(fakeResult);

          const req = { user: { _id: 'u1' }, body: {}, params: { id: 'b1' }, query: {} };
          const res = mockResponse();

          await bookingController[methodName](req, res);

          expect(res.status).toHaveBeenCalledWith(200);
          expect(res.json).toHaveBeenCalledWith(fakeResult.data);
        });

        it('should handle null result from service with 500', async () => {
          if (!bookingService[methodName]) return;
          vi.spyOn(bookingService, methodName).mockResolvedValue(null);

          const req = { user: { _id: 'u1' }, body: {}, params: { id: 'b1' }, query: {} };
          const res = mockResponse();

          await bookingController[methodName](req, res);

          expect(res.status).toHaveBeenCalledWith(500);
          expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ success: false, message: 'No result returned from booking service' })
          );
        });

        it('should catch error and return error status or 500', async () => {
          if (!bookingService[methodName]) return;
          const error = new Error(`Failure in ${methodName}`);
          error.statusCode = 400;
          vi.spyOn(bookingService, methodName).mockRejectedValue(error);

          const req = { user: { _id: 'u1' }, body: {}, params: { id: 'b1' }, query: {} };
          const res = mockResponse();

          await bookingController[methodName](req, res);

          expect(res.status).toHaveBeenCalledWith(400);
          expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ success: false, message: `Failure in ${methodName}` })
          );
        });
      });
    });
  });

  // =========================================================================
  // 2. Layout Controller (all 12 run-wrapped endpoints)
  // =========================================================================
  describe('layout.controller.js', () => {
    const layoutEndpoints = [
      { name: 'getDraft', fn: 'getDraft', service: layoutService, status: 200 },
      { name: 'saveDraft', fn: 'saveDraft', service: layoutService, status: 200 },
      { name: 'previewPublish', fn: 'previewPublish', service: layoutService, status: 200 },
      { name: 'publish', fn: 'publishLayout', service: layoutService, status: 200 },
      { name: 'setSlotMode', fn: 'setSlotMode', service: layoutService, status: 200 },
      { name: 'getPublished', fn: 'getPublished', service: layoutService, status: 200 },
      { name: 'getSlotAvailability', fn: 'getSlotAvailability', service: layoutService, status: 200 },
      { name: 'getLive', fn: 'getLiveStatus', service: slotService, status: 200 },
      { name: 'getTimeline', fn: 'getTimeline', service: slotService, status: 200 },
      { name: 'createBlock', fn: 'createBlock', service: slotService, status: 201 },
      { name: 'deleteBlock', fn: 'deleteBlock', service: slotService, status: 200 },
      { name: 'moveBookingSlot', fn: 'moveBookingSlot', service: slotService, status: 200 },
    ];

    layoutEndpoints.forEach(({ name, fn, service, status }) => {
      describe(`${name}`, () => {
        it(`should execute successfully and return ${status} with data`, async () => {
          if (!service[fn]) return;
          vi.spyOn(layoutService, 'getOwnedSpace').mockResolvedValue({ _id: 'space1' });
          vi.spyOn(service, fn).mockResolvedValue({ layoutSuccess: true });

          const req = { params: { id: 'space1' }, user: { _id: 'u1' }, body: {}, query: {} };
          const res = mockResponse();

          await layoutController[name](req, res);

          expect(res.status).toHaveBeenCalledWith(status);
          expect(res.json).toHaveBeenCalledWith({ success: true, data: { layoutSuccess: true } });
        });

        it('should map error with error.status properly', async () => {
          if (!service[fn]) return;
          vi.spyOn(layoutService, 'getOwnedSpace').mockResolvedValue({ _id: 'space1' });
          const err = new Error('Layout not found');
          err.status = 404;
          err.code = 'LAYOUT_NOT_FOUND';
          vi.spyOn(service, fn).mockRejectedValue(err);

          const req = { params: { id: 'space1' }, user: { _id: 'u1' }, body: {}, query: {} };
          const res = mockResponse();

          await layoutController[name](req, res);

          expect(res.status).toHaveBeenCalledWith(404);
          expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ success: false, message: 'Layout not found', code: 'LAYOUT_NOT_FOUND' })
          );
        });

        it('should return 500 when error has no status', async () => {
          if (!service[fn]) return;
          vi.spyOn(layoutService, 'getOwnedSpace').mockResolvedValue({ _id: 'space1' });
          vi.spyOn(service, fn).mockRejectedValue(new Error('Fatal layout engine error'));

          const req = { params: { id: 'space1' }, user: { _id: 'u1' }, body: {}, query: {} };
          const res = mockResponse();

          await layoutController[name](req, res);

          expect(res.status).toHaveBeenCalledWith(500);
          expect(res.json).toHaveBeenCalledWith({ success: false, message: 'Server error' });
        });
      });
    });
  });

  // =========================================================================
  // 3. Operator Controller (all 10 run-wrapped endpoints)
  // =========================================================================
  describe('operator.controller.js', () => {
    const operatorEndpoints = [
      { name: 'getPermissions', fn: 'getPermissionCatalog', status: 200 },
      { name: 'createOperator', fn: 'createOperator', status: 201 },
      { name: 'listOperators', fn: 'listOperators', status: 200 },
      { name: 'getOperator', fn: 'getOperator', status: 200 },
      { name: 'updateOperator', fn: 'updateOperator', status: 200 },
      { name: 'setPermissions', fn: 'setPermissions', status: 200 },
      { name: 'setStatus', fn: 'setStatus', status: 200 },
      { name: 'resetPassword', fn: 'resetPassword', status: 200 },
      { name: 'deleteOperator', fn: 'deleteOperator', status: 200 },
      { name: 'getActivity', fn: 'getActivity', status: 200 },
    ];

    operatorEndpoints.forEach(({ name, fn, status }) => {
      describe(`${name}`, () => {
        it(`should execute successfully and return status ${status}`, async () => {
          if (!operatorService[fn]) return;
          vi.spyOn(operatorService, fn).mockResolvedValue({ opDone: true });

          const req = { params: { id: 'op1' }, user: { _id: 'seller1' }, body: {}, query: {} };
          const res = mockResponse();

          await operatorController[name](req, res);

          expect(res.status).toHaveBeenCalledWith(status);
          expect(res.json).toHaveBeenCalledWith({ success: true, data: { opDone: true } });
        });

        it('should catch service error and return error.status', async () => {
          if (!operatorService[fn]) return;
          const err = new Error('Permission denied');
          err.status = 403;
          vi.spyOn(operatorService, fn).mockRejectedValue(err);

          const req = { params: { id: 'op1' }, user: { _id: 'seller1' }, body: {}, query: {} };
          const res = mockResponse();

          await operatorController[name](req, res);

          expect(res.status).toHaveBeenCalledWith(403);
          expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ success: false, message: 'Permission denied' })
          );
        });
      });
    });
  });

  // =========================================================================
  // 4. Overdue Controller
  // =========================================================================
  describe('overdue.controller.js', () => {
    it('getOverdueBookings should return empty array if seller has no parking spaces', async () => {
      vi.spyOn(ParkingSpace, 'find').mockReturnValue({
        select: vi.fn().mockResolvedValue([]),
      });

      const req = { user: { _id: new mongoose.Types.ObjectId(), isSuperAdmin: false } };
      const res = mockResponse();

      await overdueController.getOverdueBookings(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({ bookings: [] });
    });

    it('forceCheckoutBooking should return 404 if booking not found', async () => {
      vi.spyOn(Booking, 'findById').mockReturnValue({
        populate: vi.fn().mockResolvedValue(null),
      });

      const req = { params: { id: new mongoose.Types.ObjectId() }, user: { isSuperAdmin: true } };
      const res = mockResponse();

      await overdueController.forceCheckoutBooking(req, res);

      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.json).toHaveBeenCalledWith({ message: 'Booking not found' });
    });

    it('forceCheckoutBooking should return 403 if seller is not owner', async () => {
      const otherSeller = new mongoose.Types.ObjectId();
      const currentSeller = new mongoose.Types.ObjectId();

      const mockBooking = {
        _id: new mongoose.Types.ObjectId(),
        parkingSpace: { owner: otherSeller },
      };

      vi.spyOn(Booking, 'findById').mockReturnValue({
        populate: vi.fn().mockResolvedValue(mockBooking),
      });

      const req = { params: { id: mockBooking._id }, user: { _id: currentSeller, isSuperAdmin: false } };
      const res = mockResponse();

      await overdueController.forceCheckoutBooking(req, res);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({ message: 'Not authorized for this booking' });
    });

    it('forceCheckoutBooking should return 400 if booking is not overdue', async () => {
      const sellerId = new mongoose.Types.ObjectId();
      const mockBooking = {
        _id: new mongoose.Types.ObjectId(),
        parkingSpace: { owner: sellerId },
        status: 'confirmed',
      };

      vi.spyOn(Booking, 'findById').mockReturnValue({
        populate: vi.fn().mockResolvedValue(mockBooking),
      });

      const req = { params: { id: mockBooking._id }, user: { _id: sellerId, isSuperAdmin: false } };
      const res = mockResponse();

      await overdueController.forceCheckoutBooking(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('is not overdue') }));
    });
  });

  // =========================================================================
  // 5. Rating Controller
  // =========================================================================
  describe('rating.controller.js', () => {
    it('createRating should require authentication', async () => {
      const res = mockResponse();
      await ratingController.createRating({ body: {} }, res);
      expect(res.status).toHaveBeenCalledWith(401);
    });

    it('createRating should validate score and bookingId', async () => {
      const res = mockResponse();
      const req = { user: { _id: new mongoose.Types.ObjectId() }, body: {} };

      await ratingController.createRating(req, res);
      expect(res.status).toHaveBeenCalledWith(400);

      req.body = { bookingId: 'b1', score: 10 };
      await ratingController.createRating(req, res);
      expect(res.status).toHaveBeenCalledWith(400);
    });

    it('getRatingsForUser should require userId', async () => {
      const res = mockResponse();
      await ratingController.getRatingsForUser({ params: {} }, res);
      expect(res.status).toHaveBeenCalledWith(400);
    });

    it('getRatingsForParking should validate parkingSpaceId', async () => {
      const res = mockResponse();
      await ratingController.getRatingsForParking({ params: {} }, res);
      expect(res.status).toHaveBeenCalledWith(400);

      await ratingController.getRatingsForParking({ params: { parkingSpaceId: 'invalid-id' } }, res);
      expect(res.status).toHaveBeenCalledWith(400);
    });
  });

  // =========================================================================
  // 6. Stats Controller
  // =========================================================================
  describe('stats.controller.js', () => {
    it('getMyStats should aggregate buyer and provider stats', async () => {
      const userId = new mongoose.Types.ObjectId();
      const req = { user: { _id: userId } };
      const res = mockResponse();

      vi.spyOn(Booking, 'aggregate').mockResolvedValue([
        { _id: null, totalBookings: 5, cancelledBookings: 1, paidBookings: 4 },
      ]);

      vi.spyOn(ParkingSpace, 'find').mockReturnValue({
        select: vi.fn().mockResolvedValue([]),
      });

      vi.spyOn(Rating, 'aggregate').mockResolvedValue([]);

      await statsController.getMyStats(req, res);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          buyer: expect.any(Object),
          provider: expect.any(Object),
          ratings: expect.any(Object),
        })
      );
    });
  });

  // =========================================================================
  // 7. State Pricing Controller
  // =========================================================================
  describe('statePricing.controller.js', () => {
    it('getAllStatePricing should return all state pricing docs', async () => {
      vi.spyOn(StatePricing, 'find').mockReturnValue({
        sort: vi.fn().mockResolvedValue([{ state: 'maharashtra', fee: 50 }]),
      });

      const res = mockResponse();
      await statePricingController.getAllStatePricing({}, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: expect.any(Array),
        })
      );
    });

    it('getStatePricingByState should return 404 when state not found', async () => {
      vi.spyOn(StatePricing, 'findOne').mockReturnValue({
        lean: vi.fn().mockResolvedValue(null),
      });

      const res = mockResponse();
      await statePricingController.getStatePricingByState({ params: { state: 'goa' } }, res);

      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: false, message: 'State not found' })
      );
    });
  });

  // =========================================================================
  // 8. Coupon Controller
  // =========================================================================
  describe('coupon.controller.js', () => {
    it('createCoupon should return 400 when missing required fields', async () => {
      const res = mockResponse();
      await couponController.createCoupon({ body: {} }, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: false, message: 'Required fields missing' })
      );
    });

    it('getCoupon should return 200 with list of coupons', async () => {
      vi.spyOn(Coupon, 'find').mockReturnValue({
        sort: vi.fn().mockResolvedValue([{ code: 'SAVE10', discountValue: 10 }]),
      });

      const res = mockResponse();
      await couponController.getCoupon({}, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, count: 1 })
      );
    });

    it('deleteCoupon should return 404 when coupon not found', async () => {
      vi.spyOn(Coupon, 'findByIdAndDelete').mockResolvedValue(null);

      const res = mockResponse();
      await couponController.deleteCoupon({ params: { id: 'c1' } }, res);

      expect(res.status).toHaveBeenCalledWith(404);
    });
  });

  // =========================================================================
  // 9. Banner & Partnership Banner Controllers
  // =========================================================================
  describe('banner.controller.js & partnershipBanner.controller.js', () => {
    it('getBanners should return active banners', async () => {
      vi.spyOn(Banner, 'find').mockReturnValue({
        sort: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([{ title: 'Welcome Banner', isActive: true }]),
        }),
      });

      const res = mockResponse();
      await bannerController.getBanners({}, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: expect.any(Array) })
      );
    });

    it('getPartnershipBanners should return active partnership banners', async () => {
      vi.spyOn(PartnershipBanner, 'find').mockReturnValue({
        sort: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([{ title: 'Partner Deal', isActive: true }]),
        }),
      });

      const res = mockResponse();
      await partnershipBannerController.getPartnershipBanners({}, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, data: expect.any(Array) })
      );
    });
  });
});
