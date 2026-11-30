import { describe, it, expect, vi, beforeEach } from 'vitest';
import razorpay from '../../config/razorpay.js';
import Booking from '../../models/Booking.js';
import { PaymentRecord } from '../../models/PaymentRecord.js';
import { ReconcilerRun } from '../../models/ReconcilerRun.js';
import { ReconcilerEvent } from '../../models/ReconcilerEvent.js';
import {
  formatRazorpayError,
  reconcileOnce,
  reconcileQrPayments,
} from '../../workers/orphanPaymentWorker.js';

describe('orphanPaymentWorker.js', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    delete global.io;
  });

  describe('formatRazorpayError', () => {
    it('extracts Razorpay SDK error.description and HTTP status cleanly', () => {
      const msg = formatRazorpayError({
        statusCode: 400,
        error: { code: 'BAD_REQUEST_ERROR', description: 'The id provided does not exist' },
      });
      expect(msg).toBe('The id provided does not exist (HTTP 400)');
    });

    it('falls back cleanly for standard Error instances and unknown inputs', () => {
      expect(formatRazorpayError(new Error('Network timeout'))).toBe('Network timeout');
      expect(formatRazorpayError(null)).toBe('Unknown gateway error');
    });
  });

  describe('reconcileOnce & ReconcilerEvent persistence', () => {
    it('records ReconcilerRun + deleted-booking orphan refund + skipped duplicate + formatted QR error', async () => {
      vi.spyOn(ReconcilerRun, 'create').mockResolvedValue({ _id: 'run_1' });
      const runUpdateSpy = vi
        .spyOn(ReconcilerRun, 'findByIdAndUpdate')
        .mockResolvedValue({});
      const eventCreateSpy = vi
        .spyOn(ReconcilerEvent, 'create')
        .mockResolvedValue({});
      const eventUpsertSpy = vi
        .spyOn(ReconcilerEvent, 'findOneAndUpdate')
        .mockResolvedValue({});

      // Order flow: deleted booking -> should refund orphan and store Razorpay payer info
      const orderRecord = {
        _id: 'rec_deleted_1',
        bookingId: '507f1f77bcf86cd799439099',
        razorpayOrderId: 'order_del_1',
        amount: 25000,
        type: 'booking',
        status: 'created',
        verifyProcessed: false,
        webhookProcessed: false,
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(PaymentRecord, 'find').mockReturnValue({
        limit: vi.fn().mockResolvedValue([orderRecord]),
      });
      vi.spyOn(Booking, 'findById').mockResolvedValue(null);
      vi.spyOn(razorpay.orders, 'fetchPayments').mockResolvedValue({
        items: [
          {
            id: 'pay_orphan_del_1',
            status: 'captured',
            amount: 25000,
            amount_refunded: 0,
            vpa: 'buyer@okaxis',
            email: 'buyer@example.com',
            contact: '+919876543210',
          },
        ],
      });
      vi.spyOn(razorpay.payments, 'refund').mockResolvedValue({
        id: 'rfnd_orphan_1',
        status: 'pending',
      });

      // QR flow: 1 skipped (already refunded/pending) + 1 failing QR with SDK object error + 1 plink_
      const skippedBooking = {
        _id: '6a8d64fb5eadc0d8d4eb2ff0',
        status: 'cancelled',
        paymentStatus: 'pending',
        qrCodeId: 'qr_skip_1',
        customerName: 'Riya Sharma',
        refund: {
          status: 'pending',
          razorpayRefundId: 'rfnd_existing_1',
          amount: 120,
          reason: 'user_cancellation',
        },
        populate: vi.fn().mockResolvedValue(null),
      };
      const failingQrBooking = {
        _id: '6a8d64fb5eadc0d8d4eb2ff1',
        status: 'pending',
        paymentStatus: 'pending',
        totalPrice: 80,
        qrCodeId: 'qr_missing_1',
        customerName: 'Amit Kumar',
        populate: vi.fn().mockResolvedValue(null),
      };
      const plinkBooking = {
        _id: '6a8d64fb5eadc0d8d4eb2ff2',
        status: 'pending',
        paymentStatus: 'pending',
        totalPrice: 100,
        qrCodeId: 'plink_test_1',
        populate: vi.fn().mockResolvedValue(null),
      };

      vi.spyOn(Booking, 'find').mockReturnValue({
        limit: vi.fn().mockResolvedValue([skippedBooking, failingQrBooking, plinkBooking]),
      });

      const qrFetchSpy = vi
        .spyOn(razorpay.qrCode, 'fetchAllPayments')
        .mockImplementation(async (qrId) => {
          if (qrId === 'qr_skip_1') {
            return { items: [{ id: 'pay_skip_1', status: 'captured', amount: 12000, vpa: 'riya@ybl' }] };
          }
          throw { statusCode: 400, error: { description: 'The id provided does not exist' } };
        });

      razorpay.paymentLink = {
        fetch: vi.fn().mockResolvedValue({ id: 'plink_test_1', status: 'created' }),
      };

      const res = await reconcileOnce({ trigger: 'manual', triggeredBy: 'admin_1' });

      expect(res.alreadyRunning).toBe(false);
      expect(res.run.counts).toMatchObject({
        refunded: 1,
        skipped: 1,
        failed: 1,
        rescued: 0,
      });

      // Refunded orphan event persisted directly with Razorpay recipient info
      expect(eventCreateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          outcome: 'refunded',
          reasonCode: 'orphan_payment_reconciled',
          razorpayPaymentId: 'pay_orphan_del_1',
          razorpayRefundId: 'rfnd_orphan_1',
          upiVpa: 'buyer@okaxis',
          customerEmail: 'buyer@example.com',
          amount: 250,
        })
      );

      // Skipped & QR lookup failures deduped via findOneAndUpdate + formatted error
      expect(eventUpsertSpy).toHaveBeenCalledWith(
        { dedupeKey: 'skip_refund_init:6a8d64fb5eadc0d8d4eb2ff0:pay_skip_1' },
        expect.objectContaining({
          $set: expect.objectContaining({
            outcome: 'skipped',
            reasonCode: 'refund_already_initiated',
            customerName: 'Riya Sharma',
          }),
        }),
        expect.any(Object)
      );
      expect(eventUpsertSpy).toHaveBeenCalledWith(
        { dedupeKey: 'fetch_qr_err:qr_missing_1' },
        expect.objectContaining({
          $set: expect.objectContaining({
            outcome: 'failed',
            reasonCode: 'gateway_fetch_error',
            reason: expect.stringContaining('The id provided does not exist (HTTP 400)'),
          }),
        }),
        expect.any(Object)
      );

      // plink_ routed to paymentLink.fetch rather than qrCode.fetchAllPayments
      expect(qrFetchSpy).not.toHaveBeenCalledWith('plink_test_1');
      expect(razorpay.paymentLink.fetch).toHaveBeenCalledWith('plink_test_1');
      expect(runUpdateSpy).toHaveBeenCalledWith(
        'run_1',
        expect.objectContaining({
          $set: expect.objectContaining({
            status: 'completed',
            ordersScanned: 1,
            qrBookingsScanned: 3,
          }),
        })
      );
    });

    it('reconcileQrPayments rescues captured payment onto active booking', async () => {
      const eventCreateSpy = vi
        .spyOn(ReconcilerEvent, 'create')
        .mockResolvedValue({});

      const booking = {
        _id: 'booking_rescue_1',
        status: 'pending',
        paymentStatus: 'pending',
        totalPrice: 150,
        qrCodeId: 'qr_rescue_1',
        customerName: 'Karan Mehta',
        save: vi.fn().mockResolvedValue(true),
        populate: vi.fn().mockResolvedValue(null),
      };

      vi.spyOn(Booking, 'find').mockReturnValue({
        limit: vi.fn().mockResolvedValue([booking]),
      });
      vi.spyOn(razorpay.qrCode, 'fetchAllPayments').mockResolvedValue({
        items: [
          {
            id: 'pay_rescued_1',
            status: 'captured',
            amount: 15000,
            method: 'upi',
            vpa: 'karan@okicici',
          },
        ],
      });

      await reconcileQrPayments(new Date());

      expect(booking.paymentStatus).toBe('paid');
      expect(booking.status).toBe('accepted');
      expect(booking.save).toHaveBeenCalled();
      expect(eventCreateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          outcome: 'rescued',
          reasonCode: 'orphan_payment_rescued',
          razorpayPaymentId: 'pay_rescued_1',
          upiVpa: 'karan@okicici',
          amount: 150,
        })
      );
    });
  });
});

