// backend/tests/unit/refund.service.test.js
// Unit tests for services/refund.service.js (processRazorpayRefund & refundExpiredCapture)
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import razorpay from '../../config/razorpay.js';
import Booking from '../../models/Booking.js';
import { AuditLog } from '../../models/AuditLog.js';
import * as notificationHelper from '../../helpers/notification.helper.js';
import {
  LATE_PAYMENT_REFUND_MESSAGE,
  processRazorpayRefund,
  refundExpiredCapture,
} from '../../services/refund.service.js';

describe('refund.service.js', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    delete global.io;
  });

  afterEach(() => {
    delete global.io;
  });

  describe('processRazorpayRefund', () => {
    it('calls razorpay.payments.refund and returns refund result', async () => {
      const mockRefund = { id: 'rfnd_ok_1', amount: 5000, status: 'processed' };
      const spy = vi.spyOn(razorpay.payments, 'refund').mockResolvedValue(mockRefund);

      const result = await processRazorpayRefund('pay_123', { amount: 5000, speed: 'optimum' });

      expect(spy).toHaveBeenCalledWith('pay_123', { amount: 5000, speed: 'optimum' });
      expect(result).toEqual(mockRefund);
    });

    it('logs and rethrows when Razorpay refund API fails', async () => {
      vi.spyOn(razorpay.payments, 'refund').mockRejectedValue(new Error('Refund already processed'));

      await expect(processRazorpayRefund('pay_dup', { amount: 5000 })).rejects.toThrow(
        'Refund already processed'
      );
    });
  });

  describe('refundExpiredCapture', () => {
    const makeBooking = () => ({
      _id: 'booking_late_1',
      user: 'user_1',
      totalPrice: 100,
      status: 'cancelled',
      paymentStatus: 'pending',
      financialBreakdown: {
        customerPaid: 100,
        platformCommission: 10,
        vendorNetEarning: 90,
      },
      save: vi.fn().mockResolvedValue(true),
    });

    const makeRecord = () => ({
      status: 'created',
      razorpayPaymentId: null,
      webhookProcessed: false,
      verifyProcessed: false,
      save: vi.fn().mockResolvedValue(true),
    });

    it('processes full refund, updates booking & payment record, logs audit, emits socket, and notifies user', async () => {
      const booking = makeBooking();
      const record = makeRecord();

      vi.spyOn(razorpay.payments, 'refund').mockResolvedValue({ id: 'rfnd_late_123' });
      vi.spyOn(AuditLog, 'create').mockResolvedValue({});
      const notifySpy = vi
        .spyOn(notificationHelper, 'sendNotificationToUser')
        .mockResolvedValue(undefined);

      const populatedBooking = { _id: 'booking_late_1', user: { _id: 'user_1' } };
      vi.spyOn(Booking, 'findById').mockReturnValue({
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockResolvedValue(populatedBooking),
        }),
      });

      const roomEmit = vi.fn();
      global.io = {
        emit: vi.fn(),
        to: vi.fn().mockReturnValue({ emit: roomEmit }),
      };

      await refundExpiredCapture({
        booking,
        paymentId: 'pay_late_1',
        amountPaise: 10000,
        record,
      });

      expect(razorpay.payments.refund).toHaveBeenCalledWith('pay_late_1', {
        amount: 10000,
        speed: 'optimum',
        notes: { reason: 'slot_expired_before_payment', bookingId: 'booking_late_1' },
      });
      expect(booking.paymentStatus).toBe('refunded');
      expect(booking.status).toBe('cancelled');
      expect(booking.paymentId).toBe('pay_late_1');
      expect(booking.refund.amount).toBe(100);
      expect(booking.refund.percent).toBe(100);
      expect(booking.refund.razorpayRefundId).toBe('rfnd_late_123');
      expect(booking.refund.status).toBe('pending');
      expect(booking.refund.message).toBe(LATE_PAYMENT_REFUND_MESSAGE);
      expect(booking.save).toHaveBeenCalledTimes(1);

      expect(record.status).toBe('refund_pending');
      expect(record.razorpayPaymentId).toBe('pay_late_1');
      expect(record.webhookProcessed).toBe(true);
      expect(record.verifyProcessed).toBe(true);
      expect(record.save).toHaveBeenCalledTimes(1);

      expect(AuditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'late_payment_auto_refund',
          entityId: 'booking_late_1',
        })
      );
      expect(global.io.emit).toHaveBeenCalledWith('booking-updated', { booking: populatedBooking });
      expect(global.io.to).toHaveBeenCalledWith('user-user_1');
      expect(roomEmit).toHaveBeenCalledWith('booking-updated', { booking: populatedBooking });
      expect(notifySpy).toHaveBeenCalledWith(booking, 'Refund initiated', LATE_PAYMENT_REFUND_MESSAGE);
    });

    it('marks refund.status as failed when Razorpay refund rejects (duplicate/failed refund), without throwing', async () => {
      const booking = makeBooking();

      vi.spyOn(razorpay.payments, 'refund').mockRejectedValue(new Error('Already fully refunded'));
      vi.spyOn(AuditLog, 'create').mockRejectedValue(new Error('Audit DB glitch'));
      vi.spyOn(notificationHelper, 'sendNotificationToUser').mockRejectedValue(
        new Error('FCM down')
      );

      await expect(
        refundExpiredCapture({
          booking,
          paymentId: 'pay_dup_1',
          amountPaise: 10000,
          record: null,
        })
      ).resolves.toBeUndefined();

      expect(booking.paymentStatus).toBe('refunded');
      expect(booking.refund.status).toBe('failed');
      expect(booking.refund.razorpayRefundId).toBeUndefined();
      expect(booking.save).toHaveBeenCalledTimes(1);
    });

    it('processes a Cashfree refund when late capture belongs to a Cashfree order', async () => {
      const { default: cashfree } = await import('../../config/cashfree.js');
      const booking = makeBooking({
        paymentMethod: 'cashfree',
        cashfreeOrderId: 'cf_order_late_1',
        orderId: 'cf_order_late_1',
        paymentId: null,
      });

      const refundSpy = vi.spyOn(cashfree, 'PGOrderCreateRefund').mockResolvedValue({
        data: {
          cf_refund_id: 'cf_rfnd_late_1',
          refund_id: 'rfnd_late_1',
          refund_amount: 100,
          refund_status: 'SUCCESS',
        },
      });
      vi.spyOn(Booking, 'findById').mockReturnValue({
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockResolvedValue(booking),
        }),
      });
      vi.spyOn(AuditLog, 'create').mockResolvedValue({});
      vi.spyOn(notificationHelper, 'sendNotificationToUser').mockResolvedValue();

      await refundExpiredCapture({
        booking,
        paymentId: 'cf_pay_1',
        amountPaise: 10000,
        record: {
          gateway: 'cashfree',
          cashfreeOrderId: 'cf_order_late_1',
          save: vi.fn().mockResolvedValue(true),
        },
      });

      expect(refundSpy).toHaveBeenCalledWith(
        'cf_order_late_1',
        expect.objectContaining({
          refund_amount: 100,
        })
      );
      expect(booking.paymentStatus).toBe('refunded');
      expect(booking.refund.status).toBe('processed');
      expect(booking.save).toHaveBeenCalledTimes(1);
    });
  });
});
