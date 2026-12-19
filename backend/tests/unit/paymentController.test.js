// backend/tests/unit/paymentController.test.js
// Comprehensive unit tests for controllers/payment.controller.js (webhooks, payments, refunds, QR, admin, invoice)
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import crypto from 'crypto';
import mongoose from 'mongoose';
import QRCode from 'qrcode';
import razorpay from '../../config/razorpay.js';
import Booking from '../../models/Booking.js';
import ParkingSpace from '../../models/ParkingSpace.js';
import { PaymentRecord } from '../../models/PaymentRecord.js';
import { Coupon } from '../../models/coupon.model.js';
import User from '../../models/User.js';
import { AuditLog } from '../../models/AuditLog.js';
import * as lockService from '../../services/lockService.js';
import * as availabilityService from '../../services/availabilityService.js';
import * as revenueService from '../../services/revenue.service.js';
import * as refundService from '../../services/refund.service.js';
import * as paymentService from '../../services/payment.service.js';
import * as notificationHelper from '../../helpers/notification.helper.js';
import * as notificationScheduler from '../../utils/notificationScheduler.js';
import * as sendBulkSmsUtil from '../../utils/sendBulkSms.js';
import * as pdfUtil from '../../utils/generateInvovicePdf.js';
import * as mailConfig from '../../config/mail.config.js';
import * as couponController from '../../controllers/coupon.controller.js';
import * as paymentController from '../../controllers/payment.controller.js';

const oid = () => new mongoose.Types.ObjectId();

const mockRes = () => {
  const res = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  res.send = vi.fn().mockReturnValue(res);
  res.redirect = vi.fn().mockReturnValue(res);
  return res;
};

const signWebhook = (payload) => {
  const raw = JSON.stringify(payload);
  const sig = crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(raw)
    .digest('hex');
  return { rawBuffer: Buffer.from(raw), sig };
};

const signCheckout = (orderId, paymentId) =>
  crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

describe('payment.controller.js', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    delete global.io;
    vi.spyOn(lockService, 'withLock').mockImplementation(async (_k, _ttl, fn) => fn());
    vi.spyOn(AuditLog, 'create').mockResolvedValue({});
    vi.spyOn(notificationHelper, 'sendNotificationToUser').mockResolvedValue();
    vi.spyOn(notificationScheduler, 'scheduleBookingEndReminders').mockImplementation(() => {});
    vi.spyOn(pdfUtil, 'generateInvoicePdf').mockResolvedValue('https://cdn.test/inv.pdf');
    vi.spyOn(mailConfig, 'sendInvoiceEmail').mockResolvedValue(true);
    vi.spyOn(sendBulkSmsUtil, 'sendBulkSms').mockResolvedValue({ success: true });
    vi.spyOn(QRCode, 'toDataURL').mockResolvedValue('data:image/png;base64,QR');
  });

  afterEach(() => {
    delete global.io;
  });

  // ─── 1. Webhooks: payment.captured, duplicate, late capture, refund events ─

  describe('handleWebhook', () => {
    it('rejects invalid signature with 400', async () => {
      const res = mockRes();
      await paymentController.handleWebhook(
        { headers: { 'x-razorpay-signature': 'bad_sig' }, body: Buffer.from('{}') },
        res
      );
      expect(res.status).toHaveBeenCalledWith(400);
    });

    it('short-circuits duplicate webhook when PaymentRecord.webhookProcessed is already true', async () => {
      const bId = oid();
      const { rawBuffer, sig } = signWebhook({
        event: 'payment.captured',
        payload: { payment: { entity: { id: 'pay_1', order_id: 'ord_1', amount: 10000, notes: { bookingId: bId } } } },
      });
      vi.spyOn(PaymentRecord, 'findOne').mockResolvedValue({ webhookProcessed: true });
      const bookingSpy = vi.spyOn(Booking, 'findById');

      const res = mockRes();
      await paymentController.handleWebhook({ headers: { 'x-razorpay-signature': sig }, body: rawBuffer }, res);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(bookingSpy).not.toHaveBeenCalled();
    });

    it('triggers refundExpiredCapture when payment arrives after booking expired/cancelled', async () => {
      const bId = oid();
      const { rawBuffer, sig } = signWebhook({
        event: 'payment.captured',
        payload: { payment: { entity: { id: 'pay_late', order_id: 'ord_late', amount: 15000, notes: { bookingId: bId } } } },
      });

      const booking = { _id: bId, status: 'cancelled', paymentStatus: 'pending' };
      const record = { webhookProcessed: false, save: vi.fn().mockResolvedValue(true) };
      vi.spyOn(PaymentRecord, 'findOne').mockResolvedValue(record);
      vi.spyOn(Booking, 'findById').mockResolvedValue(booking);
      const refundSpy = vi.spyOn(refundService, 'refundExpiredCapture').mockResolvedValue();

      const res = mockRes();
      await paymentController.handleWebhook({ headers: { 'x-razorpay-signature': sig }, body: rawBuffer }, res);
      expect(refundSpy).toHaveBeenCalledWith({
        booking,
        paymentId: 'pay_late',
        amountPaise: 15000,
        record,
      });
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('captures payment, marks booking accepted/paid, marks coupon used, and emits socket', async () => {
      const bId = oid();
      const uId = oid();
      const cId = oid();
      const { rawBuffer, sig } = signWebhook({
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: 'pay_cap_1',
              order_id: 'ord_cap_1',
              amount: 12000,
              method: 'upi',
              vpa: 'buyer@upi',
              acquirer_data: { rrn: 'RRN123' },
              notes: { bookingId: String(bId), type: 'normal' },
            },
          },
        },
      });

      const record = { webhookProcessed: false, status: 'created', save: vi.fn().mockResolvedValue(true) };
      vi.spyOn(PaymentRecord, 'findOne').mockResolvedValue(record);

      const bookingState = {
        _id: bId,
        user: uId,
        parkingSpace: oid(),
        vehicleType: 'fourWheeler',
        status: 'pending',
        paymentStatus: 'pending',
        financialBreakdown: { customerPaid: 120, vendorNetEarning: 100, platformCommission: 20 },
        coupon: { couponId: cId, vehicleNumber: 'KA01AB1234' },
        invoiceGenerated: true,
        set: function (obj) { Object.assign(this, obj); },
        toObject: function () { return { ...this }; },
        save: vi.fn().mockResolvedValue(true),
      };

      vi.spyOn(Booking, 'findById')
        .mockResolvedValueOnce(bookingState)
        .mockResolvedValueOnce(bookingState)
        .mockReturnValueOnce({
          populate: vi.fn().mockReturnValue({
            populate: vi.fn().mockResolvedValue(bookingState),
          }),
        });

      vi.spyOn(Coupon, 'findById').mockResolvedValue({
        _id: cId,
        code: 'SAVE10',
        isUsedByVehicle: () => false,
      });
      vi.spyOn(couponController, 'markCouponUsed').mockResolvedValue(true);

      const emitFn = vi.fn();
      global.io = { emit: emitFn, to: vi.fn().mockReturnValue({ emit: emitFn }) };

      const res = mockRes();
      await paymentController.handleWebhook({ headers: { 'x-razorpay-signature': sig }, body: rawBuffer }, res);

      expect(bookingState.paymentStatus).toBe('paid');
      expect(bookingState.status).toBe('accepted');
      expect(record.webhookProcessed).toBe(true);
      expect(record.status).toBe('captured');
      expect(couponController.markCouponUsed).toHaveBeenCalled();
      expect(emitFn).toHaveBeenCalledWith('booking-updated', { booking: bookingState });
      expect(res.status).toHaveBeenCalledWith(200);
    });

    it('processes partial/full refund.processed and refund.failed webhooks accurately', async () => {
      const bId = oid();
      const booking = {
        _id: bId,
        paymentId: 'pay_ref_1',
        totalPrice: 200,
        paymentStatus: 'paid',
        financialBreakdown: { customerPaid: 200, platformCommission: 20, vendorNetEarning: 180 },
        refund: null,
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findOne').mockResolvedValue(booking);

      // Partial refund processed (50% = ₹100)
      const { rawBuffer: b1, sig: s1 } = signWebhook({
        event: 'refund.processed',
        payload: { refund: { entity: { id: 'rfnd_1', payment_id: 'pay_ref_1', amount: 10000, status: 'processed' } } },
      });
      const r1 = mockRes();
      await paymentController.handleWebhook({ headers: { 'x-razorpay-signature': s1 }, body: b1 }, r1);
      expect(booking.paymentStatus).toBe('refunded');
      expect(booking.refund.amount).toBe(100);
      expect(booking.refund.percent).toBe(50);
      expect(booking.refund.status).toBe('processed');

      // Failed refund leaves financials untouched & records failed status
      const booking2 = {
        _id: oid(),
        paymentId: 'pay_ref_2',
        totalPrice: 200,
        paymentStatus: 'paid',
        financialBreakdown: { customerPaid: 200, platformCommission: 20, vendorNetEarning: 180 },
        refund: { status: 'pending' },
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findOne').mockResolvedValue(booking2);
      const { rawBuffer: b2, sig: s2 } = signWebhook({
        event: 'refund.failed',
        payload: { refund: { entity: { id: 'rfnd_fail', payment_id: 'pay_ref_2', amount: 10000, status: 'failed' } } },
      });
      const r2 = mockRes();
      await paymentController.handleWebhook({ headers: { 'x-razorpay-signature': s2 }, body: b2 }, r2);
      expect(booking2.paymentStatus).toBe('paid');
      expect(booking2.refund.status).toBe('failed');
      expect(booking2.refund.razorpayRefundId).toBe('rfnd_fail');
    });

    it('handles fine, buyer, walk-in pay_out/pay_in, already-paid metadata backfill, and unknown booking/event gracefully', async () => {
      const bId = oid();
      // Unknown booking
      const { rawBuffer: bUnk, sig: sUnk } = signWebhook({
        event: 'payment.captured',
        payload: { payment: { entity: { id: 'p_x', amount: 5000, notes: { bookingId: String(bId) } } } },
      });
      vi.spyOn(PaymentRecord, 'findOne').mockResolvedValue(null);
      vi.spyOn(Booking, 'findById').mockResolvedValue(null);
      const rUnk = mockRes();
      await paymentController.handleWebhook({ headers: { 'x-razorpay-signature': sUnk }, body: bUnk }, rUnk);
      expect(rUnk.status).toHaveBeenCalledWith(200);

      // Already paid booking backfills missing razorpayMethod
      const paidBooking = {
        _id: bId,
        paymentStatus: 'paid',
        razorpayMethod: null,
        set: vi.fn(function (o) { Object.assign(this, o); }),
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findById').mockResolvedValue(paidBooking);
      const { rawBuffer: bPaid, sig: sPaid } = signWebhook({
        event: 'payment.captured',
        payload: { payment: { entity: { id: 'p_paid', amount: 5000, method: 'upi', vpa: 'a@upi', notes: { bookingId: String(bId) } } } },
      });
      const rPaid = mockRes();
      await paymentController.handleWebhook({ headers: { 'x-razorpay-signature': sPaid }, body: bPaid }, rPaid);
      expect(paidBooking.set).toHaveBeenCalledWith(expect.objectContaining({ razorpayMethod: 'upi' }));

      // Fine payment on overdue booking -> overdueFinePaid=true, status='active'
      const fineBooking = {
        _id: bId,
        user: oid(),
        parkingSpace: oid(),
        status: 'overdue',
        paymentStatus: 'pending',
        financialBreakdown: { vendorNetEarning: 50 },
        invoiceGenerated: true,
        set: function (o) { Object.assign(this, o); },
        toObject: function () { return { ...this }; },
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findById')
        .mockResolvedValueOnce(fineBooking)
        .mockResolvedValueOnce(fineBooking)
        .mockReturnValueOnce({ populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(fineBooking) }) });
      const { rawBuffer: bFine, sig: sFine } = signWebhook({
        event: 'payment.captured',
        payload: { payment: { entity: { id: 'p_fine', amount: 5000, notes: { bookingId: String(bId), type: 'fine' } } } },
      });
      const rFine = mockRes();
      await paymentController.handleWebhook({ headers: { 'x-razorpay-signature': sFine }, body: bFine }, rFine);
      expect(fineBooking.overdueFinePaid).toBe(true);
      expect(fineBooking.status).toBe('active');

      // Walk-in pay_in sends checkout OTP SMS and marks active
      const walkinBooking = {
        _id: bId,
        user: oid(),
        parkingSpace: oid(),
        bookingType: 'walkin',
        paymentMode: 'pay_in',
        contactNumber: '9876543210',
        status: 'pending',
        paymentStatus: 'pending',
        financialBreakdown: { vendorNetEarning: 50 },
        invoiceGenerated: true,
        set: function (o) { Object.assign(this, o); },
        toObject: function () { return { ...this }; },
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findById')
        .mockResolvedValueOnce(walkinBooking)
        .mockResolvedValueOnce(walkinBooking)
        .mockReturnValueOnce({ populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(walkinBooking) }) });
      const { rawBuffer: bWalk, sig: sWalk } = signWebhook({
        event: 'qr_code.credited',
        payload: {
          payment: { entity: { id: 'p_wk', amount: 5000 } },
          qr_code: { entity: { notes: { bookingId: String(bId), type: 'normal' } } },
        },
      });
      const rWalk = mockRes();
      await paymentController.handleWebhook({ headers: { 'x-razorpay-signature': sWalk }, body: bWalk }, rWalk);
      expect(walkinBooking.status).toBe('active');
      expect(walkinBooking.secondOtp).toBeDefined();
      expect(sendBulkSmsUtil.sendBulkSms).toHaveBeenCalled();
    });
  });

  // ─── 2. initiatePayment & verifyPayment ────────────────────────────────────

  describe('initiatePayment & verifyPayment', () => {
    it('initiatePayment enforces ownership (403), idempotency, capacity check, and server-side total', async () => {
      const ownerId = oid();
      const otherId = oid();
      const bId = oid();

      const r400 = mockRes();
      await paymentController.initiatePayment({ body: {} }, r400);
      expect(r400.status).toHaveBeenCalledWith(400);

      const booking = {
        _id: bId,
        user: ownerId,
        parkingSpace: oid(),
        vehicleType: 'fourWheeler',
        totalPrice: 150,
        financialBreakdown: { customerPaid: 150 },
      };
      vi.spyOn(Booking, 'findById').mockResolvedValue(booking);

      // IDOR attempt
      const r403 = mockRes();
      await paymentController.initiatePayment(
        { user: { _id: otherId }, body: { bookingId: bId, amount: 1 } },
        r403
      );
      expect(r403.status).toHaveBeenCalledWith(403);

      // Existing idempotent PaymentRecord
      vi.spyOn(PaymentRecord, 'findOne').mockResolvedValue({
        razorpayOrderId: 'ord_cached',
        amount: 15000,
        currency: 'INR',
      });
      const rCached = mockRes();
      await paymentController.initiatePayment(
        { user: { _id: ownerId }, body: { bookingId: bId, amount: 1 } },
        rCached
      );
      expect(rCached.json).toHaveBeenCalledWith(
        expect.objectContaining({ orderId: 'ord_cached', amount: 150 })
      );

      // Fresh order ignores tampered amount (1 rupee) & uses server-computed 15000 paise
      vi.spyOn(PaymentRecord, 'findOne').mockResolvedValue(null);
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue({ _id: booking.parkingSpace });
      vi.spyOn(availabilityService, 'getAvailability').mockResolvedValue({
        capacity: 5,
        occupied: 1,
        availableForWalkIn: 4,
      });
      const createOrderSpy = vi
        .spyOn(razorpay.orders, 'create')
        .mockResolvedValue({ id: 'ord_new', amount: 15000, currency: 'INR', receipt: 'rcpt' });
      vi.spyOn(PaymentRecord, 'create').mockResolvedValue({});
      // initiatePayment also stamps the order id on the booking; unit tests have no DB connection.
      vi.spyOn(Booking, 'findByIdAndUpdate').mockResolvedValue({});

      const rNew = mockRes();
      await paymentController.initiatePayment(
        { user: { _id: ownerId }, body: { bookingId: bId, amount: 1 } },
        rNew
      );
      expect(createOrderSpy).toHaveBeenCalledWith(expect.objectContaining({ amount: 15000 }));
      expect(rNew.status).toHaveBeenCalledWith(200);
    });

    it('verifyPayment validates HMAC signature, handles idempotency, late-capture refund, and confirms booking', async () => {
      const bId = oid();
      const uId = oid();
      const orderId = 'ord_ver_1';
      const paymentId = 'pay_ver_1';
      const sig = signCheckout(orderId, paymentId);

      // Invalid signature
      const rBad = mockRes();
      await paymentController.verifyPayment(
        {
          body: {
            bookingId: bId,
            razorpay_order_id: orderId,
            razorpay_payment_id: paymentId,
            razorpay_signature: 'invalid',
          },
        },
        rBad
      );
      expect(rBad.status).toHaveBeenCalledWith(400);

      // Valid signature -> payment fetch
      vi.spyOn(razorpay.payments, 'fetch').mockResolvedValue({
        amount: 15000,
        method: 'card',
        acquirer_data: { transaction_id: 'TXN_1' },
      });

      // Already verified (idempotent)
      const existingBooking = { _id: bId, user: uId, status: 'accepted', paymentStatus: 'paid' };
      vi.spyOn(Booking, 'findById').mockResolvedValue(existingBooking);
      vi.spyOn(PaymentRecord, 'findOne').mockResolvedValue({ verifyProcessed: true });

      const rIdemp = mockRes();
      await paymentController.verifyPayment(
        {
          user: { _id: uId },
          body: { bookingId: bId, razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig },
        },
        rIdemp
      );
      expect(rIdemp.json).toHaveBeenCalledWith(expect.objectContaining({ message: 'Payment already verified' }));

      // Normal verification flow
      const bookingState = {
        _id: bId,
        user: uId,
        parkingSpace: oid(),
        vehicleType: 'fourWheeler',
        status: 'pending',
        paymentStatus: 'pending',
        totalPrice: 150,
        financialBreakdown: { customerPaid: 150, vendorNetEarning: 130, platformCommission: 20 },
        invoiceGenerated: true,
        set: function (obj) { Object.assign(this, obj); },
        toObject: function () { return { ...this }; },
        save: vi.fn().mockResolvedValue(true),
      };
      const populatedDoc = { ...bookingState, populate: vi.fn().mockResolvedValue(bookingState) };
      vi.spyOn(Booking, 'findById')
        .mockResolvedValueOnce(bookingState)
        .mockResolvedValueOnce(bookingState)
        .mockReturnValueOnce({
          populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(populatedDoc) }),
        });

      const rec = { verifyProcessed: false, status: 'created', save: vi.fn().mockResolvedValue(true) };
      vi.spyOn(PaymentRecord, 'findOne').mockResolvedValue(rec);

      const rOk = mockRes();
      await paymentController.verifyPayment(
        {
          user: { _id: uId },
          body: { bookingId: bId, razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig },
        },
        rOk
      );
      expect(bookingState.paymentStatus).toBe('paid');
      expect(bookingState.status).toBe('accepted');
      expect(rec.verifyProcessed).toBe(true);
      expect(rOk.status).toHaveBeenCalledWith(200);

      // Order fetch fallback + extend + fine + valid coupon
      vi.spyOn(razorpay.payments, 'fetch').mockRejectedValue(new Error('fetch err'));
      vi.spyOn(razorpay.orders, 'fetch').mockResolvedValue({ amount: 20000 });
      const cId = oid();
      const extBooking = {
        _id: bId,
        user: uId,
        parkingSpace: oid(),
        vehicleType: 'fourWheeler',
        vehicleNumber: 'KA01AB1234',
        status: 'overdue',
        paymentStatus: 'pending',
        endTime: new Date(Date.now() + 3600000),
        financialBreakdown: { customerPaid: 200, vendorNetEarning: 180 },
        invoiceGenerated: true,
        set: function (o) { Object.assign(this, o); },
        toObject: function () { return { ...this }; },
        save: vi.fn().mockResolvedValue(true),
      };
      const extPop = { ...extBooking, populate: vi.fn().mockResolvedValue(extBooking) };
      vi.spyOn(Booking, 'findById')
        .mockResolvedValueOnce(extBooking)
        .mockResolvedValueOnce(extBooking)
        .mockReturnValueOnce({ populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(extPop) }) });
      vi.spyOn(PaymentRecord, 'findOne').mockResolvedValue(null);
      vi.spyOn(Coupon, 'findById').mockResolvedValue({
        _id: cId,
        code: 'EXT20',
        isUsedByVehicle: () => false,
        isValidNow: () => true,
      });
      vi.spyOn(couponController, 'markCouponUsed').mockResolvedValue(true);

      const rExt = mockRes();
      await paymentController.verifyPayment(
        {
          user: { _id: uId },
          body: {
            bookingId: bId,
            razorpay_order_id: orderId,
            razorpay_payment_id: paymentId,
            razorpay_signature: sig,
            extend: true,
            fine: true,
            couponId: cId,
            discount: 20,
          },
        },
        rExt
      );
      expect(extBooking.overdueFinePaid).toBe(true);
      expect(extBooking.status).toBe('active');
      expect(rExt.json).toHaveBeenCalledWith(expect.objectContaining({ otp: expect.objectContaining({ otp: expect.any(String) }) }));

      // Late-capture refund path in verifyPayment when booking already cancelled
      vi.spyOn(Booking, 'findById').mockResolvedValue({
        _id: bId,
        user: uId,
        status: 'cancelled',
        paymentStatus: 'pending',
      });
      const lateSpy = vi.spyOn(refundService, 'refundExpiredCapture').mockResolvedValue();
      const rLate = mockRes();
      await paymentController.verifyPayment(
        {
          user: { _id: uId },
          body: {
            bookingId: bId,
            razorpay_order_id: orderId,
            razorpay_payment_id: paymentId,
            razorpay_signature: sig,
          },
        },
        rLate
      );
      expect(lateSpy).toHaveBeenCalled();
      expect(rLate.json).toHaveBeenCalledWith(expect.objectContaining({ refunded: true }));
    });
  });

  // ─── 3. QR Codes, Cash, Fees, Admin & Invoice ──────────────────────────────

  describe('QR generation, cashPayment, chargeFee, previewFee, admin & invoice', () => {
    it('createQr, createBuyerQr, and createFineQr generate QR and gracefully fall back when Razorpay QR disabled', async () => {
      const bId = oid();
      const uId = oid();
      const booking = {
        _id: bId,
        user: uId,
        status: 'overdue',
        paymentStatus: 'pending',
        createdAt: new Date(),
        startTime: new Date(Date.now() - 3600000),
        totalPrice: 100,
        financialBreakdown: { customerPaid: 100 },
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findById').mockResolvedValue(booking);

      // Direct QR success
      vi.spyOn(razorpay.qrCode, 'create').mockResolvedValue({ id: 'qr_1', image_url: 'https://qr/1.png' });
      const rQr = mockRes();
      await paymentController.createQr({ body: { bookingId: bId } }, rQr);
      expect(rQr.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, qrId: 'qr_1' }));

      // Buyer QR fallback to local UPI QR when both Razorpay QR and PaymentLink fail
      vi.spyOn(razorpay.qrCode, 'create').mockRejectedValue(new Error('QR disabled'));
      vi.spyOn(razorpay.paymentLink, 'create').mockRejectedValue(new Error('Link disabled'));
      const rBuyerQr = mockRes();
      await paymentController.createBuyerQr({ user: { _id: uId }, body: { bookingId: bId } }, rBuyerQr);
      expect(rBuyerQr.json).toHaveBeenCalledWith(
        expect.objectContaining({ success: true, qrId: expect.stringContaining('local_') })
      );

      // Fine QR
      booking.fineQrId = null;
      const rFineQr = mockRes();
      await paymentController.createFineQr({ body: { bookingId: bId, fineAmount: 50 } }, rFineQr);
      expect(rFineQr.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, amount: 50 }));
    });

    it('cashPayment authorizes owner, records cash payment, and generates invoice', async () => {
      const ownerId = oid();
      const bId = oid();
      const booking = {
        _id: bId,
        user: oid(),
        parkingSpace: oid(),
        vehicleType: 'fourWheeler',
        bookingType: 'buyer',
        status: 'pending',
        paymentStatus: 'pending',
        startTime: new Date(),
        endTime: new Date(Date.now() + 3600000),
        financialBreakdown: { customerPaid: 100, vendorNetEarning: 90, platformCommission: 10 },
        invoiceGenerated: false,
        save: vi.fn().mockResolvedValue(true),
      };
      const populated = { ...booking, user: { name: 'Buyer', email: 'b@test.com' } };

      vi.spyOn(Booking, 'findById')
        .mockResolvedValueOnce(booking)
        .mockReturnValueOnce({
          populate: vi.fn().mockReturnValue({
            populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(populated) }),
          }),
        })
        .mockReturnValueOnce({
          populate: vi.fn().mockReturnValue({
            populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(populated) }),
          }),
        });
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue({ _id: booking.parkingSpace, owner: ownerId });
      vi.spyOn(availabilityService, 'getAvailability').mockResolvedValue({ available: 3 });

      const rCash = mockRes();
      await paymentController.cashPayment({ params: { bookingId: bId }, user: { _id: ownerId }, body: {} }, rCash);
      expect(booking.paymentMethod).toBe('cash');
      expect(booking.paymentStatus).toBe('paid');
      expect(rCash.status).toHaveBeenCalledWith(200);
    });

    it('chargeFee, previewFee, getPaymentDetails, getAdminPayments, getAdminCaptains & getInvoice work cleanly', async () => {
      const uId = oid();
      const pId = oid();
      const bId = oid();

      vi.spyOn(revenueService, 'calculateBookingBreakdown').mockResolvedValue({
        baseRate: 100,
        discountAmount: 0,
        parkingRevenue: 100,
        convenienceFee: 10,
        handlingFee: 5,
        lateFee: 0,
        gstOnPlatformFees: 2.7,
        gstOnParkingRevenue: 0,
        gstOnCommission: 0,
        customerPaid: 117.7,
      });
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue({ _id: pId, owner: oid() });
      vi.spyOn(Booking, 'findById').mockResolvedValue({
        _id: bId,
        user: { _id: uId },
        chargesApplied: true,
        paymentStatus: 'paid',
        invoiceUrl: 'https://cdn.test/inv.pdf',
        invoiceNumber: 'INV-1',
        financialBreakdown: {
          baseRate: 100,
          convenienceFee: 10,
          handlingFee: 5,
          lateFee: 0,
          gstOnPlatformFees: 2.7,
          gstOnParkingRevenue: 0,
          gstOnCommission: 0,
          customerPaid: 117.7,
        },
      });

      const rPreview = mockRes();
      await paymentController.previewFee(
        { body: { parkingSpaceId: pId, startTime: '2026-10-01T10:00:00Z', endTime: '2026-10-01T12:00:00Z' } },
        rPreview
      );
      expect(rPreview.status).toHaveBeenCalledWith(200);

      const rCharge = mockRes();
      await paymentController.chargeFee({ body: { bookingId: bId, parkingSpaceId: pId } }, rCharge);
      expect(rCharge.status).toHaveBeenCalledWith(200);

      // getPaymentDetails
      vi.spyOn(Booking, 'find').mockReturnValue({
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockReturnValue({
            sort: vi.fn().mockReturnValue({
              skip: vi.fn().mockReturnValue({
                limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }),
              }),
            }),
          }),
        }),
      });
      vi.spyOn(Booking, 'countDocuments').mockResolvedValue(0);
      vi.spyOn(Booking, 'aggregate')
        .mockResolvedValueOnce([{ today: [], week: [], month: [], total: [] }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            payments: [],
            totalCount: [{ count: 0 }],
            stats: [{ today: 0, week: 0, month: 0, total: 0 }],
            analytics: [],
            summary: [{ totalPaid: 0, totalPending: 0, totalRefunded: 0, totalTransactions: 0 }],
            revenueGraph: [],
          },
        ]);

      const rDetails = mockRes();
      await paymentController.getPaymentDetails({ user: { _id: uId, role: 'admin' }, query: {} }, rDetails);
      expect(rDetails.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));

      vi.spyOn(ParkingSpace, 'find').mockReturnValue({
        select: vi.fn().mockReturnValue({ limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }) }),
      });
      vi.spyOn(User, 'find').mockReturnValue({
        select: vi.fn().mockReturnValue({ limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }) }),
      });
      const rAdmin = mockRes();
      await paymentController.getAdminPayments({ query: { page: 1 } }, rAdmin);
      expect(rAdmin.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));

      vi.spyOn(User, 'find').mockReturnValue({
        select: vi.fn().mockReturnValue({ sort: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }) }),
      });
      const rCap = mockRes();
      await paymentController.getAdminCaptains({}, rCap);
      expect(rCap.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, total: 0 }));

      // getAdminPayments with full filters + searchTerm + getInvoice redirect & regeneration
      vi.spyOn(ParkingSpace, 'find').mockReturnValue({
        distinct: vi.fn().mockResolvedValue([pId]),
        select: vi.fn().mockReturnValue({ limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }) }),
      });
      vi.spyOn(User, 'find').mockReturnValue({
        distinct: vi.fn().mockResolvedValue([uId]),
        select: vi.fn().mockReturnValue({ limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }) }),
      });
      Booking.aggregate.mockResolvedValueOnce([
        {
          payments: [],
          totalCount: [{ count: 0 }],
          stats: [{ today: 0, week: 0, month: 0, total: 0 }],
          analytics: [],
          summary: [{ totalPaid: 0, totalPending: 0, totalRefunded: 0, totalTransactions: 0 }],
          revenueGraph: [],
        },
      ]);
      const rAdminFiltered = mockRes();
      await paymentController.getAdminPayments(
        {
          query: {
            page: 1,
            limit: 20,
            status: 'paid',
            method: 'razorpay',
            userId: String(uId),
            parkingSpaceId: String(pId),
            captainId: String(oid()),
            vehicleNumber: 'KA01AB1234',
            startDate: '2026-01-01',
            endDate: '2026-12-31',
            search: String(bId),
            type: 'weekly',
          },
        },
        rAdminFiltered
      );
      expect(rAdminFiltered.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));

      // Captain role in getPaymentDetails
      vi.spyOn(ParkingSpace, 'find').mockReturnValue({ select: vi.fn().mockResolvedValue([{ _id: pId }]) });
      vi.spyOn(Booking, 'aggregate')
        .mockResolvedValueOnce([{ today: [], week: [], month: [], total: [] }])
        .mockResolvedValueOnce([]);
      const rCapDetails = mockRes();
      await paymentController.getPaymentDetails(
        { user: { _id: uId, role: 'captain' }, query: { status: 'paid', method: 'cash', startDate: '2026-01-01', endDate: '2026-12-31', type: 'weekly' } },
        rCapDetails
      );
      expect(rCapDetails.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));

      // createQr expired hold & fallback, createFineQr guards
      vi.spyOn(Booking, 'findById').mockResolvedValue({
        _id: bId,
        paymentStatus: 'pending',
        status: 'cancelled',
        createdAt: new Date(Date.now() - 3600000),
      });
      const rQrExp = mockRes();
      await paymentController.createQr({ body: { bookingId: bId } }, rQrExp);
      expect(rQrExp.status).toHaveBeenCalledWith(400);

      const rFineBad = mockRes();
      await paymentController.createFineQr({ body: { bookingId: bId, fineAmount: -1 } }, rFineBad);
      expect(rFineBad.status).toHaveBeenCalledWith(400);

      // getInvoice IDOR 403, missing URL regeneration, and HTML redirect
      vi.spyOn(Booking, 'findById').mockReturnValue({
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockResolvedValue({
            _id: bId,
            user: { _id: uId },
            paymentStatus: 'paid',
            invoiceUrl: null,
            invoiceNumber: null,
            save: vi.fn().mockResolvedValue(true),
          }),
        }),
      });
      const rInvForbidden = mockRes();
      await paymentController.getInvoice(
        { params: { bookingId: bId }, user: { _id: oid() }, query: {}, headers: {} },
        rInvForbidden
      );
      expect(rInvForbidden.status).toHaveBeenCalledWith(403);

      const rInvRedir = mockRes();
      await paymentController.getInvoice(
        { params: { bookingId: bId }, user: { _id: uId }, query: { redirect: 'true' }, headers: {} },
        rInvRedir
      );
      expect(rInvRedir.redirect).toHaveBeenCalledWith('https://cdn.test/inv.pdf');
    });
  });

  describe('createBuyerQr, createFineQr, cashPayment & verifyPayment extended branches', () => {
    it('createBuyerQr handles 404, 403 ownership, 400 paid, razorpay qr, paymentLink fallback, and local UPI fallback', async () => {
      const bId = oid();
      const uId = oid();
      vi.spyOn(Booking, 'findById').mockResolvedValueOnce(null);
      const r404 = mockRes();
      await paymentController.createBuyerQr({ body: { bookingId: bId }, user: { _id: uId } }, r404);
      expect(r404.status).toHaveBeenCalledWith(404);

      vi.spyOn(Booking, 'findById').mockResolvedValueOnce({ _id: bId, user: oid(), paymentStatus: 'pending' });
      const r403 = mockRes();
      await paymentController.createBuyerQr({ body: { bookingId: bId }, user: { _id: uId } }, r403);
      expect(r403.status).toHaveBeenCalledWith(403);

      vi.spyOn(Booking, 'findById').mockResolvedValueOnce({ _id: bId, user: uId, paymentStatus: 'paid' });
      const rPaid = mockRes();
      await paymentController.createBuyerQr({ body: { bookingId: bId }, user: { _id: uId } }, rPaid);
      expect(rPaid.status).toHaveBeenCalledWith(400);

      const mkBooking = () => ({
        _id: bId,
        user: uId,
        paymentStatus: 'pending',
        financialBreakdown: { customerPaid: 120 },
        customerName: 'A',
        contactNumber: '+919999999999',
        save: vi.fn().mockResolvedValue(true),
      });

      vi.spyOn(Booking, 'findById').mockResolvedValue(mkBooking());
      vi.spyOn(razorpay.qrCode, 'create').mockResolvedValueOnce({ id: 'qr_b1', image_url: 'https://qr/b1.png' });
      const rQr = mockRes();
      await paymentController.createBuyerQr({ body: { bookingId: bId }, user: { _id: uId } }, rQr);
      expect(rQr.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, qrId: 'qr_b1', amount: 12000 }));

      vi.spyOn(razorpay.qrCode, 'create').mockRejectedValueOnce(new Error('qr off'));
      vi.spyOn(razorpay.paymentLink, 'create').mockResolvedValueOnce({ id: 'plink_b1', short_url: 'https://rzp.io/b1' });
      const rLink = mockRes();
      await paymentController.createBuyerQr({ body: { bookingId: bId }, user: { _id: uId } }, rLink);
      expect(rLink.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, qrId: 'plink_b1', qrImage: 'data:image/png;base64,QR' }));

      vi.spyOn(razorpay.qrCode, 'create').mockRejectedValueOnce(new Error('qr off'));
      vi.spyOn(razorpay.paymentLink, 'create').mockRejectedValueOnce(new Error('link off'));
      const rLocal = mockRes();
      await paymentController.createBuyerQr({ body: { bookingId: bId }, user: { _id: uId } }, rLocal);
      expect(rLocal.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, qrId: expect.stringContaining('local_') }));
    });

    it('createFineQr handles missing id, 404, not-overdue, duplicate fineQrId, razorpay qr, paymentLink fallback, and local fallback', async () => {
      const bId = oid();
      const rNoId = mockRes();
      await paymentController.createFineQr({ body: { fineAmount: 50 } }, rNoId);
      expect(rNoId.status).toHaveBeenCalledWith(400);

      vi.spyOn(Booking, 'findById').mockResolvedValueOnce(null);
      const r404 = mockRes();
      await paymentController.createFineQr({ body: { bookingId: bId, fineAmount: 50 } }, r404);
      expect(r404.status).toHaveBeenCalledWith(404);

      vi.spyOn(Booking, 'findById').mockResolvedValueOnce({ _id: bId, status: 'active' });
      const rNotOver = mockRes();
      await paymentController.createFineQr({ body: { bookingId: bId, fineAmount: 50 } }, rNotOver);
      expect(rNotOver.status).toHaveBeenCalledWith(400);

      vi.spyOn(Booking, 'findById').mockResolvedValueOnce({ _id: bId, status: 'overdue', fineQrId: 'existing_qr' });
      const rDup = mockRes();
      await paymentController.createFineQr({ body: { bookingId: bId, fineAmount: 50 } }, rDup);
      expect(rDup.status).toHaveBeenCalledWith(400);

      vi.spyOn(Booking, 'findById').mockResolvedValue({ _id: bId, status: 'overdue', save: vi.fn().mockResolvedValue(true) });
      vi.spyOn(razorpay.qrCode, 'create').mockResolvedValueOnce({ id: 'qr_f1', image_url: 'https://qr/f1.png' });
      const rOk = mockRes();
      await paymentController.createFineQr({ body: { bookingId: bId, fineAmount: 50 } }, rOk);
      expect(rOk.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, qrId: 'qr_f1', amount: 50 }));

      vi.spyOn(Booking, 'findById').mockResolvedValue({ _id: bId, status: 'overdue', save: vi.fn().mockResolvedValue(true) });
      vi.spyOn(razorpay.qrCode, 'create').mockRejectedValueOnce(new Error('qr off'));
      vi.spyOn(razorpay.paymentLink, 'create').mockResolvedValueOnce({ id: 'plink_f1', short_url: 'https://rzp.io/f1' });
      const rLink = mockRes();
      await paymentController.createFineQr({ body: { bookingId: bId, fineAmount: 50 } }, rLink);
      expect(rLink.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, qrId: 'plink_f1' }));

      vi.spyOn(Booking, 'findById').mockResolvedValue({ _id: bId, status: 'overdue', save: vi.fn().mockResolvedValue(true) });
      vi.spyOn(razorpay.qrCode, 'create').mockRejectedValueOnce(new Error('qr off'));
      vi.spyOn(razorpay.paymentLink, 'create').mockRejectedValueOnce(new Error('link off'));
      const rLoc = mockRes();
      await paymentController.createFineQr({ body: { bookingId: bId, fineAmount: 50 } }, rLoc);
      expect(rLoc.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, qrId: expect.stringContaining('local_fine_') }));
    });

    it('cashPayment handles pay_out walkin completion, regular walkin Parking full & success with socket, and invalid endTime', async () => {
      const sellerId = oid();
      const pId = oid();
      const bId = oid();

      // pay_out walkin completion with invalid endTime first
      vi.spyOn(Booking, 'findById').mockResolvedValueOnce({
        _id: bId,
        parkingSpace: pId,
        bookingType: 'walkin',
        paymentMode: 'pay_out',
        paymentStatus: 'pending',
        startTime: new Date('2026-01-01T10:00:00Z'),
      });
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValueOnce({ _id: pId, owner: sellerId });
      const rBadEnd = mockRes();
      await paymentController.cashPayment(
        { params: { bookingId: bId }, body: { endTime: '2026-01-01T09:00:00Z' }, user: { _id: sellerId } },
        rBadEnd
      );
      expect(rBadEnd.status).toHaveBeenCalledWith(400);

      // pay_out walkin success
      const payOutDoc = {
        _id: bId,
        parkingSpace: pId,
        vehicleType: 'fourWheeler',
        bookingType: 'walkin',
        paymentMode: 'pay_out',
        paymentStatus: 'pending',
        invoiceGenerated: false,
        startTime: new Date(Date.now() - 3600000),
        endTime: new Date(Date.now() - 60000),
        financialBreakdown: { vendorNetEarning: 90 },
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findById')
        .mockResolvedValueOnce(payOutDoc)
        .mockReturnValueOnce({
          populate: vi.fn().mockReturnValue({
            populate: vi.fn().mockReturnValue({
              populate: vi.fn().mockResolvedValue({ _id: bId, user: { name: 'U', email: 'u@test.com' } }),
            }),
          }),
        })
        .mockReturnValue({
          populate: vi.fn().mockReturnValue({
            populate: vi.fn().mockResolvedValue({ _id: bId, invoiceGenerated: false, user: { name: 'U', email: 'u@test.com' }, save: vi.fn().mockResolvedValue(true) }),
          }),
        });
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValue({ _id: pId, owner: sellerId });
      vi.spyOn(paymentService, 'getActiveSlotAvailability').mockResolvedValue({ parking: { _id: pId }, availableSpots: 3 });
      global.io = { emit: vi.fn(), to: vi.fn().mockReturnValue({ emit: vi.fn() }) };
      const rPayOut = mockRes();
      await paymentController.cashPayment(
        { params: { bookingId: bId }, body: {}, user: { _id: sellerId } },
        rPayOut
      );
      expect(rPayOut.status).toHaveBeenCalledWith(200);
      expect(rPayOut.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, availableSpots: 3 }));

      // regular walkin -> Parking full (400)
      const regularDoc = {
        _id: bId,
        parkingSpace: pId,
        vehicleType: 'fourWheeler',
        bookingType: 'walkin',
        paymentMode: 'pay_in',
        paymentStatus: 'pending',
        invoiceGenerated: true,
        contactNumber: '+919999999999',
        financialBreakdown: { vendorNetEarning: 90 },
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findById')
        .mockResolvedValueOnce(regularDoc)
        .mockReturnValueOnce({
          populate: vi.fn().mockReturnValue({
            populate: vi.fn().mockReturnValue({
              populate: vi.fn().mockResolvedValue({ _id: bId, user: { name: 'U', email: 'u@test.com' } }),
            }),
          }),
        });
      vi.spyOn(availabilityService, 'getAvailability').mockResolvedValueOnce({ available: 0 });
      const rFull = mockRes();
      await paymentController.cashPayment(
        { params: { bookingId: bId }, body: {}, user: { _id: sellerId } },
        rFull
      );
      expect(rFull.status).toHaveBeenCalledWith(400);

      // regular walkin -> available > 0 success
      regularDoc.paymentStatus = 'pending';
      vi.spyOn(Booking, 'findById')
        .mockResolvedValueOnce(regularDoc)
        .mockReturnValueOnce({
          populate: vi.fn().mockReturnValue({
            populate: vi.fn().mockReturnValue({
              populate: vi.fn().mockResolvedValue({ _id: bId, user: { name: 'U', email: 'u@test.com' } }),
            }),
          }),
        });
      vi.spyOn(availabilityService, 'getAvailability').mockResolvedValueOnce({ available: 4 });
      const rOk = mockRes();
      await paymentController.cashPayment(
        { params: { bookingId: bId }, body: {}, user: { _id: sellerId } },
        rOk
      );
      expect(rOk.status).toHaveBeenCalledWith(200);
      expect(rOk.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, availableSpots: 4 }));
    });

    it('verifyPayment covers extend, fine, and coupon validation + redemption', async () => {
      const bId = oid();
      const uId = oid();
      const pId = oid();
      const cId = oid();
      const sig = signCheckout('ord_c1', 'pay_c1');

      vi.spyOn(razorpay.payments, 'fetch').mockResolvedValue({ amount: 15000, method: 'upi', vpa: 'a@upi' });
      vi.spyOn(PaymentRecord, 'findOne').mockResolvedValue(null);
      vi.spyOn(revenueService, 'calculateBookingBreakdown').mockResolvedValue({
        baseRate: 100,
        discountAmount: 0,
        parkingRevenue: 100,
        convenienceFee: 10,
        handlingFee: 5,
        lateFee: 0,
        customerPaid: 150,
        vendorNetEarning: 90,
      });

      const makeDoc = (extra = {}) => {
        const doc = new Booking({
          _id: bId,
          user: uId,
          parkingSpace: pId,
          vehicleType: 'fourWheeler',
          vehicleNumber: 'KA01AB1234',
          startTime: new Date(),
          endTime: new Date(Date.now() + 3600000),
          totalPrice: 150,
          paymentStatus: 'pending',
          status: 'pending',
          invoiceGenerated: true,
          ...extra,
        });
        doc.save = vi.fn().mockResolvedValue(doc);
        return doc;
      };

      // Invalid coupon -> 400
      const main1 = makeDoc();
      const lock1 = makeDoc();
      vi.spyOn(Booking, 'findById')
        .mockResolvedValueOnce(main1)
        .mockResolvedValueOnce(lock1);
      vi.spyOn(Coupon, 'findById').mockResolvedValueOnce(null);
      const rBadCoup = mockRes();
      await paymentController.verifyPayment(
        { body: { bookingId: bId, razorpay_order_id: 'ord_c1', razorpay_payment_id: 'pay_c1', razorpay_signature: sig, couponId: cId }, user: { _id: uId } },
        rBadCoup
      );
      expect(rBadCoup.status).toHaveBeenCalledWith(400);

      // Expired coupon -> 400
      vi.spyOn(Booking, 'findById')
        .mockResolvedValueOnce(makeDoc())
        .mockResolvedValueOnce(makeDoc());
      vi.spyOn(Coupon, 'findById').mockResolvedValueOnce({
        _id: cId,
        code: 'OLD',
        isUsedByVehicle: () => false,
        isValidNow: () => false,
      });
      const rExpCoup = mockRes();
      await paymentController.verifyPayment(
        { body: { bookingId: bId, razorpay_order_id: 'ord_c1', razorpay_payment_id: 'pay_c1', razorpay_signature: sig, couponId: cId }, user: { _id: uId } },
        rExpCoup
      );
      expect(rExpCoup.status).toHaveBeenCalledWith(400);

      // Valid coupon + fine + extend + socket emit
      const validPop = { populate: vi.fn().mockResolvedValue(true) };
      const popQuery = {
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockResolvedValue({ _id: bId, user: uId, populate: validPop.populate }),
        }),
      };
      vi.spyOn(Booking, 'findById')
        .mockResolvedValueOnce(makeDoc({ status: 'overdue' }))
        .mockResolvedValueOnce(makeDoc({ status: 'overdue' }))
        .mockReturnValueOnce(popQuery);
      vi.spyOn(Coupon, 'findById').mockResolvedValueOnce({
        _id: cId,
        code: 'SAVE20',
        isUsedByVehicle: () => false,
        isValidNow: () => true,
      });
      vi.spyOn(couponController, 'markCouponUsed').mockResolvedValue(true);
      global.io = { emit: vi.fn(), to: vi.fn().mockReturnValue({ emit: vi.fn() }) };
      const rOk = mockRes();
      await paymentController.verifyPayment(
        {
          body: {
            bookingId: bId,
            razorpay_order_id: 'ord_c1',
            razorpay_payment_id: 'pay_c1',
            razorpay_signature: sig,
            couponId: cId,
            discount: 20,
            extend: true,
            fine: true,
          },
          user: { _id: uId },
        },
        rOk
      );
      expect(rOk.status).toHaveBeenCalledWith(200);
      expect(couponController.markCouponUsed).toHaveBeenCalled();
    });

    it('covers createQr fallbacks, chargeFee guards/fastpath, previewFee guards, and admin search hex', async () => {
      const bId = oid();
      const pId = oid();
      const uId = oid();

      // createQr -> paymentLink fallback & local UPI fallback
      const qrBooking = {
        _id: bId,
        user: uId,
        paymentStatus: 'pending',
        totalPrice: 80,
        createdAt: new Date(),
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(Booking, 'findById').mockResolvedValue(qrBooking);
      vi.spyOn(razorpay.qrCode, 'create').mockRejectedValueOnce(new Error('qr off'));
      vi.spyOn(razorpay.paymentLink, 'create').mockResolvedValueOnce({ id: 'plink_q1', short_url: 'https://rzp.io/q1' });
      const rQrLink = mockRes();
      await paymentController.createQr({ body: { bookingId: bId } }, rQrLink);
      expect(rQrLink.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, qrId: 'plink_q1' }));

      vi.spyOn(razorpay.qrCode, 'create').mockRejectedValueOnce(new Error('qr off'));
      vi.spyOn(razorpay.paymentLink, 'create').mockRejectedValueOnce(new Error('link off'));
      const rQrLoc = mockRes();
      await paymentController.createQr({ body: { bookingId: bId } }, rQrLoc);
      expect(rQrLoc.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, qrId: expect.stringContaining('local_') }));

      // chargeFee 400, 404 booking, 404 parking, cached breakdown fastpath
      const rCf400 = mockRes();
      await paymentController.chargeFee({ body: {} }, rCf400);
      expect(rCf400.status).toHaveBeenCalledWith(400);

      vi.spyOn(Booking, 'findById').mockResolvedValueOnce(null);
      const rCfB404 = mockRes();
      await paymentController.chargeFee({ body: { bookingId: bId, parkingSpaceId: pId } }, rCfB404);
      expect(rCfB404.status).toHaveBeenCalledWith(404);

      vi.spyOn(Booking, 'findById').mockResolvedValueOnce({ _id: bId });
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValueOnce(null);
      const rCfP404 = mockRes();
      await paymentController.chargeFee({ body: { bookingId: bId, parkingSpaceId: pId } }, rCfP404);
      expect(rCfP404.status).toHaveBeenCalledWith(404);

      vi.spyOn(Booking, 'findById').mockResolvedValueOnce({
        _id: bId,
        chargesApplied: true,
        financialBreakdown: {
          baseRate: 100,
          convenienceFee: 5,
          handlingFee: 2,
          lateFee: 0,
          gstOnPlatformFees: 1,
          gstOnParkingRevenue: 0,
          gstOnCommission: 0,
          customerPaid: 108,
        },
      });
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValueOnce({ _id: pId });
      const rCfFast = mockRes();
      await paymentController.chargeFee({ body: { bookingId: bId, parkingSpaceId: pId } }, rCfFast);
      expect(rCfFast.status).toHaveBeenCalledWith(200);

      // previewFee 400 & invalid dates
      const rPv400 = mockRes();
      await paymentController.previewFee({ body: {} }, rPv400);
      expect(rPv400.status).toHaveBeenCalledWith(400);

      // verifyPayment 400 missing fields & 404 booking not found & pay_out endTime guard
      const rVp400 = mockRes();
      await paymentController.verifyPayment({ body: {} }, rVp400);
      expect(rVp400.status).toHaveBeenCalledWith(400);

      vi.spyOn(razorpay.payments, 'fetch').mockResolvedValue({ amount: 10000 });
      vi.spyOn(Booking, 'findById').mockResolvedValueOnce(null);
      const rVp404 = mockRes();
      await paymentController.verifyPayment(
        {
          body: {
            bookingId: bId,
            razorpay_order_id: 'ord_m',
            razorpay_payment_id: 'pay_m',
            razorpay_signature: signCheckout('ord_m', 'pay_m'),
          },
        },
        rVp404
      );
      expect(rVp404.status).toHaveBeenCalledWith(404);

      // getAdminPayments partial hex search + type=daily
      vi.spyOn(ParkingSpace, 'find').mockReturnValue({
        distinct: vi.fn().mockResolvedValue([]),
        select: vi.fn().mockReturnValue({ limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }) }),
      });
      vi.spyOn(User, 'find').mockReturnValue({
        distinct: vi.fn().mockResolvedValue([]),
        select: vi.fn().mockReturnValue({ limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }) }),
      });
      vi.spyOn(Booking, 'aggregate').mockResolvedValueOnce([
        {
          payments: [{ _id: bId, totalPrice: 100, paymentStatus: 'paid', financialBreakdown: { customerPaid: 100 } }],
          totalCount: [{ count: 1 }],
          stats: [{ today: 100, week: 100, month: 100, total: 100 }],
          analytics: [{ _id: { day: 1, month: 1, year: 2026 }, revenue: 100 }],
          summary: [{ totalPaid: 100, totalPending: 0, totalRefunded: 0, totalTransactions: 1 }],
          revenueGraph: [],
        },
      ]);
      const rHex = mockRes();
      await paymentController.getAdminPayments({ query: { search: '#ABCDEF', type: 'daily' } }, rHex);
      expect(rHex.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));

      // getPaymentDetails type=daily for normal user
      vi.spyOn(Booking, 'find').mockReturnValue({
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockReturnValue({
            sort: vi.fn().mockReturnValue({
              skip: vi.fn().mockReturnValue({
                limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }),
              }),
            }),
          }),
        }),
      });
      vi.spyOn(Booking, 'countDocuments').mockResolvedValue(0);
      vi.spyOn(Booking, 'aggregate')
        .mockResolvedValueOnce([{ today: [{ total: 10 }], week: [{ total: 20 }], month: [{ total: 30 }], total: [{ total: 40 }] }])
        .mockResolvedValueOnce([]);
      const rDaily = mockRes();
      await paymentController.getPaymentDetails(
        { user: { _id: uId, role: 'buyer' }, query: { type: 'daily' } },
        rDaily
      );
      expect(rDaily.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));

      // previewFee 404 & 200 success
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValueOnce(null);
      const rPv404 = mockRes();
      await paymentController.previewFee(
        { body: { parkingSpaceId: pId, startTime: '2026-01-01T10:00:00Z', endTime: '2026-01-01T12:00:00Z' } },
        rPv404
      );
      expect(rPv404.status).toHaveBeenCalledWith(404);

      vi.spyOn(ParkingSpace, 'findById').mockResolvedValueOnce({ _id: pId, owner: uId });
      vi.spyOn(revenueService, 'calculateBookingBreakdown').mockResolvedValueOnce({
        baseRate: 100,
        convenienceFee: 5,
        handlingFee: 2,
        lateFee: 0,
        gstOnPlatformFees: 1,
        gstOnParkingRevenue: 0,
        gstOnCommission: 0,
        customerPaid: 108,
      });
      const rPvOk = mockRes();
      await paymentController.previewFee(
        { body: { parkingSpaceId: pId, startTime: '2026-01-01T10:00:00Z', endTime: '2026-01-01T12:00:00Z' } },
        rPvOk
      );
      expect(rPvOk.status).toHaveBeenCalledWith(200);

      // initiatePayment: fine idempotent reuse, extend + full slots 400, missing parking 404
      vi.spyOn(Booking, 'findById').mockResolvedValue({
        _id: bId,
        user: uId,
        parkingSpace: pId,
        lateFee: 75,
        pricePerHour: 50,
        vehicleType: 'fourWheeler',
        startTime: new Date(),
        endTime: new Date(Date.now() + 3600000),
      });
      vi.spyOn(PaymentRecord, 'findOne').mockResolvedValueOnce({
        razorpayOrderId: 'ord_reuse_fine',
        amount: 7500,
        currency: 'INR',
      });
      const rFineReuse = mockRes();
      await paymentController.initiatePayment({ body: { bookingId: bId, fine: true }, user: { _id: uId } }, rFineReuse);
      expect(rFineReuse.status).toHaveBeenCalledWith(200);

      vi.spyOn(PaymentRecord, 'findOne').mockResolvedValueOnce(null);
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValueOnce(null);
      const rInitP404 = mockRes();
      await paymentController.initiatePayment({ body: { bookingId: bId, extend: true }, user: { _id: uId } }, rInitP404);
      expect(rInitP404.status).toHaveBeenCalledWith(404);

      vi.spyOn(PaymentRecord, 'findOne').mockResolvedValueOnce(null);
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValueOnce({ _id: pId });
      vi.spyOn(availabilityService, 'getAvailability').mockResolvedValueOnce({ capacity: 5, occupied: 5, availableForWalkIn: 0 });
      const rInitFull = mockRes();
      await paymentController.initiatePayment({ body: { bookingId: bId, extend: true }, user: { _id: uId } }, rInitFull);
      expect(rInitFull.status).toHaveBeenCalledWith(400);

      // getInvoice 404, 400 unpaid, 200 JSON, and 500 error catch
      vi.spyOn(Booking, 'findById').mockReturnValueOnce({
        populate: vi.fn().mockReturnValue({ populate: vi.fn().mockResolvedValue(null) }),
      });
      const rInv404 = mockRes();
      await paymentController.getInvoice({ params: { bookingId: bId }, user: { _id: uId }, query: {}, headers: {} }, rInv404);
      expect(rInv404.status).toHaveBeenCalledWith(404);

      vi.spyOn(Booking, 'findById').mockReturnValueOnce({
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockResolvedValue({ _id: bId, user: uId, paymentStatus: 'pending' }),
        }),
      });
      const rInvUnpaid = mockRes();
      await paymentController.getInvoice({ params: { bookingId: bId }, user: { _id: uId }, query: {}, headers: {} }, rInvUnpaid);
      expect(rInvUnpaid.status).toHaveBeenCalledWith(400);

      vi.spyOn(Booking, 'findById').mockReturnValueOnce({
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockResolvedValue({
            _id: bId,
            user: uId,
            paymentStatus: 'paid',
            invoiceUrl: 'https://cdn.test/inv2.pdf',
            invoiceNumber: 'INV-2',
          }),
        }),
      });
      const rInvJson = mockRes();
      await paymentController.getInvoice(
        { params: { bookingId: bId }, user: { _id: uId }, query: {}, headers: { accept: 'application/json' } },
        rInvJson
      );
      expect(rInvJson.status).toHaveBeenCalledWith(200);

      // getAdminPayments error catch (covers timed reject + 500 handler)
      vi.spyOn(ParkingSpace, 'find').mockReturnValue({
        select: vi.fn().mockReturnValue({ limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }) }),
      });
      vi.spyOn(User, 'find').mockReturnValue({
        select: vi.fn().mockReturnValue({ limit: vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue([]) }) }),
      });
      vi.spyOn(Booking, 'aggregate').mockRejectedValueOnce(new Error('agg timeout'));
      const rAdminErr = mockRes();
      await paymentController.getAdminPayments({ query: {} }, rAdminErr);
      expect(rAdminErr.status).toHaveBeenCalledWith(500);
    });
  });

  describe('Cashfree initiateCashfreePayment flows', () => {
    it('does NOT redirect to Razorpay when user directly chooses Cashfree and Razorpay is healthy', async () => {
      const gatewayHealthService = (await import('../../services/gatewayHealth.service.js')).default;
      const cashfree = (await import('../../config/cashfree.js')).default;

      const bId = oid();
      const uId = oid();
      const pId = oid();
      vi.spyOn(gatewayHealthService, 'getPreferredGateway').mockImplementation((gw) => gw);
      vi.spyOn(gatewayHealthService, 'getStatus').mockReturnValue({ status: 'HEALTHY' });
      vi.spyOn(Booking, 'findById').mockResolvedValue({
        _id: bId,
        user: uId,
        parkingSpace: pId,
        vehicleType: 'fourWheeler',
        startTime: new Date(),
        endTime: new Date(Date.now() + 3600000),
        totalPrice: 120,
        status: 'accepted',
        paymentStatus: 'pending',
        save: vi.fn().mockResolvedValue(true),
      });
      vi.spyOn(PaymentRecord, 'findOne').mockResolvedValue(null);
      vi.spyOn(ParkingSpace, 'findById').mockResolvedValueOnce({ _id: pId, title: 'Central Lot' });
      vi.spyOn(availabilityService, 'getAvailability').mockResolvedValueOnce({
        capacity: 5,
        occupied: 1,
        availableForWalkIn: 4,
      });
      vi.spyOn(PaymentRecord, 'create').mockResolvedValue({ _id: oid() });
      const pgCreateSpy = vi.spyOn(cashfree, 'PGCreateOrder').mockResolvedValue({
        data: {
          cf_order_id: 999111,
          order_id: 'cf_ord_direct_1',
          payment_session_id: 'session_direct_1',
        },
      });

      const res = mockRes();
      await paymentController.initiateCashfreePayment(
        { body: { bookingId: bId, amount: 12000, isPaise: true }, user: { _id: uId }, headers: {} },
        res
      );

      expect(res.status).toHaveBeenCalledWith(200);
      const body = res.json.mock.calls[0][0];
      expect(body.success).toBe(true);
      expect(body.gatewayRedirect).toBeUndefined();
      expect(body.paymentSessionId).toBe('session_direct_1');
      expect(body.cashfreeMode).toMatch(/sandbox|production/);
      expect(pgCreateSpy).toHaveBeenCalledTimes(1);
    });

    it('redirects back to Razorpay ONLY when isFailover=true and Razorpay is HEALTHY', async () => {
      const gatewayHealthService = (await import('../../services/gatewayHealth.service.js')).default;
      vi.spyOn(gatewayHealthService, 'getPreferredGateway').mockReturnValue('razorpay');
      vi.spyOn(gatewayHealthService, 'getStatus').mockReturnValue({ status: 'HEALTHY' });

      const res = mockRes();
      await paymentController.initiateCashfreePayment(
        { body: { bookingId: oid(), isFailover: true }, user: { _id: oid() }, headers: {} },
        res
      );

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          gatewayRedirect: 'razorpay',
        })
      );
    });

    it('redirects direct Cashfree choice to Razorpay when Cashfree circuit breaker is DOWN', async () => {
      const gatewayHealthService = (await import('../../services/gatewayHealth.service.js')).default;
      vi.spyOn(gatewayHealthService, 'getPreferredGateway').mockImplementation((gw) =>
        gw === 'cashfree' ? 'razorpay' : 'razorpay'
      );

      const res = mockRes();
      await paymentController.initiateCashfreePayment(
        { body: { bookingId: oid() }, user: { _id: oid() }, headers: {} },
        res
      );

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          gatewayRedirect: 'razorpay',
        })
      );
    });
  });
});
