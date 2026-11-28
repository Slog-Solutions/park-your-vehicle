// backend/tests/unit/helpers.test.js
import { describe, it, expect, vi } from 'vitest';
import { isRefundEligible } from '../../helpers/refundPolicy.helper.js';
import { applyRefundToBooking } from '../../helpers/applyRefund.helper.js';
import {
  ACTUAL_CUSTOMER_PAID_EXPR,
  REFUND_AMOUNT_EXPR,
  IS_REFUNDED_EXPR,
  zeroIfRefunded,
  NET_CUSTOMER_PAID_EXPR,
  PLATFORM_EARNING_EXPR,
  IS_UNSETTLED_EXPR,
  IS_PAYABLE_AND_UNSETTLED_EXPR,
  UNSETTLED_BALANCE_EXPR,
} from '../../helpers/refundAggregationExpr.helper.js';
import { calculatePrice } from '../../helpers/pricing.helper.js';
import { sendNotificationToUser } from '../../helpers/notification.helper.js';
import UserToken from '../../models/UserToken.js';
import NotificationService from '../../services/NotificationService.js';
import { logger } from '../../utils/logger.js';

describe('Helpers Test Suite', () => {
  describe('refundPolicy.helper', () => {
    it('should return false if paymentStatus is not paid', () => {
      expect(isRefundEligible({ paymentStatus: 'pending' })).toBe(false);
      expect(isRefundEligible({ paymentStatus: 'failed' })).toBe(false);
    });

    it('should return true if no cancelReason is specified (legacy backward compatibility)', () => {
      expect(isRefundEligible({ paymentStatus: 'paid' })).toBe(true);
    });

    it('should return false for non-refundable cancellation reasons', () => {
      expect(isRefundEligible({ paymentStatus: 'paid', cancelReason: 'no_show' })).toBe(false);
      expect(isRefundEligible({ paymentStatus: 'paid', cancelReason: 'no_checkout' })).toBe(false);
      expect(isRefundEligible({ paymentStatus: 'paid', cancelReason: 'payment_expired' })).toBe(false);
    });

    it('should return true for eligible cancellation reasons', () => {
      expect(isRefundEligible({ paymentStatus: 'paid', cancelReason: 'user_cancellation' })).toBe(true);
      expect(isRefundEligible({ paymentStatus: 'paid', cancelReason: 'seller_cancellation' })).toBe(true);
      expect(isRefundEligible({ paymentStatus: 'paid', cancelReason: 'admin_cancellation' })).toBe(true);
      expect(isRefundEligible({ paymentStatus: 'paid', cancelReason: 'slot_expired_before_payment' })).toBe(true);
    });
  });

  describe('applyRefund.helper', () => {
    it('should apply refund fields onto a booking document and update financialBreakdown', () => {
      const booking = {
        _id: 'booking_001',
        totalPrice: 500,
        financialBreakdown: {
          customerPaid: 500,
          platformCommission: 50,
          vendorNetEarning: 450,
        },
      };

      const result = applyRefundToBooking({
        booking,
        refundAmount: 500,
        refundPercent: 100,
        reason: 'user_cancellation',
        message: 'Full refund processed',
        razorpayRefundId: 'rfnd_12345',
        status: 'processed',
        refundedBy: 'admin_001',
      });

      expect(result.refund.amount).toBe(500);
      expect(result.refund.percent).toBe(100);
      expect(result.refund.reason).toBe('user_cancellation');
      expect(result.refund.razorpayRefundId).toBe('rfnd_12345');
      expect(result.refund.status).toBe('processed');
      expect(result.refund.refundedBy).toBe('admin_001');

      // Verify financialBreakdown zeroing on 100% refund
      expect(result.financialBreakdown.vendorNetEarning).toBe(0);
      expect(result.financialBreakdown.platformCommission).toBe(0);
    });

    it('should preserve existing refund properties when merging', () => {
      const booking = {
        _id: 'booking_002',
        totalPrice: 200,
        refund: {
          razorpayRefundId: 'rfnd_existing',
          percent: 50,
          status: 'pending',
        },
        financialBreakdown: {
          customerPaid: 200,
          platformCommission: 20,
          vendorNetEarning: 180,
        },
      };

      applyRefundToBooking({
        booking,
        refundAmount: 100,
        status: 'processed',
      });

      expect(booking.refund.razorpayRefundId).toBe('rfnd_existing');
      expect(booking.refund.status).toBe('processed');
      expect(booking.refund.amount).toBe(100);
    });

    it('should apply cancelBreakdown when provided', () => {
      const booking = {
        _id: 'booking_003',
        totalPrice: 400,
        financialBreakdown: {
          customerPaid: 400,
          platformCommission: 40,
          vendorNetEarning: 360,
        },
      };

      const cancelBreakdown = {
        cancellationFeeRetained: 100,
        postRefund: {
          platformCommission: 20,
          vendorNetEarning: 80,
        },
      };

      applyRefundToBooking({
        booking,
        refundAmount: 300,
        cancelBreakdown,
      });

      expect(booking.financialBreakdown.cancellationFeeRetained).toBe(100);
      expect(booking.financialBreakdown.platformCommission).toBe(20);
      expect(booking.financialBreakdown.vendorNetEarning).toBe(80);
    });

    it('should invoke getFinancialBreakdown fallback when financialBreakdown is missing', () => {
      const booking = {
        _id: 'booking_004',
        totalPrice: 100,
        getFinancialBreakdown: vi.fn().mockReturnValue({ customerPaid: 100 }),
      };

      applyRefundToBooking({
        booking,
        refundAmount: 50,
      });

      expect(booking.getFinancialBreakdown).toHaveBeenCalled();
      expect(booking.financialBreakdown.refundAmount).toBe(50);
    });

    it('should handle plain booking without financialBreakdown or getFinancialBreakdown method and with explicit timestamps', () => {
      const booking = {
        _id: 'booking_005',
        totalPrice: 250,
      };

      const now = new Date();
      applyRefundToBooking({
        booking,
        refundAmount: 100,
        refundRequestedAt: now,
        processedAt: now,
      });

      expect(booking.financialBreakdown).toBeDefined();
      expect(booking.financialBreakdown.refundAmount).toBe(100);
      expect(booking.refund.refundRequestedAt).toBe(now);
      expect(booking.refund.processedAt).toBe(now);
    });
  });

  describe('refundAggregationExpr.helper', () => {
    it('should verify all aggregation expressions exist and define expected Mongo conditions', () => {
      expect(ACTUAL_CUSTOMER_PAID_EXPR).toBeDefined();
      expect(REFUND_AMOUNT_EXPR).toBeDefined();
      expect(IS_REFUNDED_EXPR).toBeDefined();
      expect(NET_CUSTOMER_PAID_EXPR).toBeDefined();
      expect(PLATFORM_EARNING_EXPR).toBeDefined();
      expect(IS_UNSETTLED_EXPR).toBeDefined();
      expect(IS_PAYABLE_AND_UNSETTLED_EXPR).toBeDefined();
      expect(UNSETTLED_BALANCE_EXPR).toBeDefined();

      const zeroExpr = zeroIfRefunded('$financialBreakdown.vendorNetEarning');
      expect(zeroExpr.$cond).toBeDefined();
      expect(Array.isArray(zeroExpr.$cond)).toBe(true);
    });
  });

  describe('pricing.helper', () => {
    const baseParking = {
      pricing: {
        hourly: {
          fourWheeler: {
            rate: 50,
            slabs: [
              { fromHour: 0, toHour: 2, price: 60, type: 'fixed' },
              { fromHour: 2, toHour: 6, price: 40, type: 'increment' },
            ],
          },
          twoWheeler: {
            rate: 20,
          },
        },
        day: {
          fourWheeler: 400,
          twoWheeler: 150,
        },
        pass: {
          monthly: {
            fourWheeler: 3500,
            twoWheeler: 1200,
          },
        },
      },
    };

    it('should calculate price using hourly slabs (fixed and increment)', () => {
      // 1 hour: falls in fixed slab 0-2 hr -> 60
      const price1hr = calculatePrice({
        parking: baseParking,
        vehicleType: 'fourWheeler',
        durationType: 'hourly',
        startTime: '2026-06-01T10:00:00Z',
        endTime: '2026-06-01T11:00:00Z',
      });
      expect(price1hr).toBe(60);

      // 4 hours: fixed slab (60) + 2 hours in increment slab @ 40 -> 60 + 80 = 140
      const price4hr = calculatePrice({
        parking: baseParking,
        vehicleType: 'fourWheeler',
        durationType: 'hourly',
        startTime: '2026-06-01T10:00:00Z',
        endTime: '2026-06-01T14:00:00Z',
      });
      expect(price4hr).toBe(140);
    });

    it('should fallback to hourly rate when no slabs exist', () => {
      const price3hr = calculatePrice({
        parking: baseParking,
        vehicleType: 'twoWheeler',
        durationType: 'hourly',
        startTime: '2026-06-01T10:00:00Z',
        endTime: '2026-06-01T13:00:00Z',
      });
      expect(price3hr).toBe(60); // 3 hrs * 20
    });

    it('should calculate daily pricing', () => {
      const price1Day = calculatePrice({
        parking: baseParking,
        vehicleType: 'fourWheeler',
        durationType: 'day',
        startTime: '2026-06-01T10:00:00Z',
        endTime: '2026-06-02T10:00:00Z',
      });
      expect(price1Day).toBe(400);
    });

    it('should calculate pass pricing', () => {
      const passPrice = calculatePrice({
        parking: baseParking,
        vehicleType: 'fourWheeler',
        durationType: 'pass',
        passType: 'monthly',
      });
      expect(passPrice).toBe(3500);
    });

    it('should apply pricingOverrides (date_range and day_of_week)', () => {
      const overrideParking = {
        ...baseParking,
        pricingOverrides: [
          {
            type: 'date_range',
            startDateTime: '2026-12-25T00:00:00Z',
            endDateTime: '2026-12-26T23:59:59Z',
            pricing: {
              hourly: {
                fourWheeler: { rate: 100 },
              },
            },
          },
        ],
      };

      const surgePrice = calculatePrice({
        parking: overrideParking,
        vehicleType: 'fourWheeler',
        durationType: 'hourly',
        startTime: '2026-12-25T10:00:00Z',
        endTime: '2026-12-25T12:00:00Z',
      });
      expect(surgePrice).toBe(200); // 2 hrs * 100
    });

    it('should return 0 when vehicle type or pricing is unconfigured', () => {
      const zeroPrice = calculatePrice({
        parking: baseParking,
        vehicleType: 'heavyWheeler',
        durationType: 'hourly',
        startTime: '2026-06-01T10:00:00Z',
        endTime: '2026-06-01T12:00:00Z',
      });
      expect(zeroPrice).toBe(0);
    });
  });

  describe('notification.helper', () => {
    it('should ignore notification when booking or user is null', async () => {
      await expect(sendNotificationToUser(null, 'Title', 'Body')).resolves.not.toThrow();
      await expect(sendNotificationToUser({}, 'Title', 'Body')).resolves.not.toThrow();
    });

    it('should fetch tokens, deduplicate, send multicast notification, and clean dead tokens', async () => {
      const mockUserId = 'user_notif_123';
      const tokensInDb = [
        { token: 'token_valid_1' },
        { token: 'token_valid_1' }, // duplicate
        { token: 'token_dead_1' },
      ];

      vi.spyOn(UserToken, 'find').mockReturnValue({
        select: vi.fn().mockResolvedValue(tokensInDb),
      });

      const deleteManySpy = vi.spyOn(UserToken, 'deleteMany').mockResolvedValue({ deletedCount: 1 });

      vi.spyOn(NotificationService, 'sendToMultiple').mockResolvedValue({
        responses: [
          { success: true },
          { success: false, error: { code: 'messaging/registration-token-not-registered' } },
        ],
      });

      await sendNotificationToUser(
        { user: { _id: mockUserId } },
        'Booking Confirmed',
        'Your spot is reserved!'
      );

      expect(NotificationService.sendToMultiple).toHaveBeenCalledWith(
        ['token_valid_1', 'token_dead_1'],
        'Booking Confirmed',
        'Your spot is reserved!'
      );

      expect(deleteManySpy).toHaveBeenCalledWith({
        token: { $in: ['token_dead_1'] },
      });
    });

    it('should catch and handle errors when token querying fails', async () => {
      vi.spyOn(UserToken, 'find').mockImplementation(() => {
        throw new Error('Database disconnected');
      });
      const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});

      await sendNotificationToUser({ user: { _id: 'user_err' } }, 'Title', 'Body');

      expect(errorSpy).toHaveBeenCalled();
      errorSpy.mockRestore();
    });

    it('should return early when user has no tokens', async () => {
      vi.spyOn(UserToken, 'find').mockReturnValue({
        select: vi.fn().mockResolvedValue([]),
      });
      const sendSpy = vi.spyOn(NotificationService, 'sendToMultiple');

      await sendNotificationToUser({ user: { _id: 'user_no_tokens' } }, 'Title', 'Body');

      expect(sendSpy).not.toHaveBeenCalled();
    });
  });
});
