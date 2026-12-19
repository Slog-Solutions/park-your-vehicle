// backend/tests/unit/payment.service.test.js
// Unit tests for functions in services/payment.service.js
import { describe, it, expect, vi, afterEach } from 'vitest';
import crypto from 'crypto';
import razorpay from '../../config/razorpay.js';
import cashfree from '../../config/cashfree.js';
import * as availabilityService from '../../services/availabilityService.js';
import {
  getActiveSlotAvailability,
  createRazorpayOrder,
  createCashfreeOrder,
  normalizeToPaise,
  calculateFee,
  verifyPaymentSignature,
  verifyWebhookSignature,
} from '../../services/payment.service.js';

// ─── normalizeToPaise ────────────────────────────────────────────────────────

describe('normalizeToPaise', () => {
  it('should convert rupees to paise by default', () => {
    expect(normalizeToPaise(100)).toBe(10000);
    expect(normalizeToPaise(1.5)).toBe(150);
    expect(normalizeToPaise(49.99)).toBe(4999);
  });

  it('should return the value as-is when isPaise=true', () => {
    expect(normalizeToPaise(5000, { isPaise: true })).toBe(5000);
  });

  it('should return null for zero or negative amounts', () => {
    expect(normalizeToPaise(0)).toBeNull();
    expect(normalizeToPaise(-10)).toBeNull();
  });

  it('should return null for NaN or non-numeric input', () => {
    expect(normalizeToPaise('abc')).toBeNull();
    expect(normalizeToPaise(NaN)).toBeNull();
  });

  it('should round to nearest integer paise', () => {
    // 10.005 * 100 = 1000.5 → rounds to 1001
    expect(normalizeToPaise(10.005)).toBe(1001);
  });
});

// ─── calculateFee ────────────────────────────────────────────────────────────

describe('calculateFee', () => {
  it('should return zeroed fee object when fee is null', () => {
    const result = calculateFee(null);
    expect(result.originalAmount).toBe(0);
    expect(result.finalAmount).toBe(0);
    expect(result.discountAmount).toBe(0);
  });

  it('should calculate percentage discount correctly', () => {
    const fee = { amount: 200, discountType: 'percentage', discountValue: 10 };
    const result = calculateFee(fee);
    expect(result.originalAmount).toBe(200);
    expect(result.discountAmount).toBe(20);
    expect(result.finalAmount).toBe(180);
  });

  it('should calculate flat discount correctly', () => {
    const fee = { amount: 200, discountType: 'flat', discountValue: 50 };
    const result = calculateFee(fee);
    expect(result.originalAmount).toBe(200);
    expect(result.discountAmount).toBe(50);
    expect(result.finalAmount).toBe(150);
  });

  it('should not allow negative final amount', () => {
    const fee = { amount: 100, discountType: 'flat', discountValue: 200 };
    const result = calculateFee(fee);
    expect(result.finalAmount).toBe(0);
  });

  it('should return amounts rounded to 2 decimal places', () => {
    const fee = { amount: 100, discountType: 'percentage', discountValue: 33.333 };
    const result = calculateFee(fee);
    expect(result.discountAmount).toBe(Number(result.discountAmount.toFixed(2)));
    expect(result.finalAmount).toBe(Number(result.finalAmount.toFixed(2)));
  });

  it('should handle zero discount', () => {
    const fee = { amount: 150, discountType: 'flat', discountValue: 0 };
    const result = calculateFee(fee);
    expect(result.finalAmount).toBe(150);
  });
});

// ─── verifyPaymentSignature ───────────────────────────────────────────────────

describe('verifyPaymentSignature', () => {
  const keySecret = 'test_key_secret_placeholder_32chars';

  const makeSignature = (orderId, paymentId) =>
    crypto
      .createHmac('sha256', keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

  it('should return true for a valid payment signature', () => {
    const orderId = 'order_test_12345';
    const paymentId = 'pay_test_67890';
    const signature = makeSignature(orderId, paymentId);

    expect(
      verifyPaymentSignature({ orderId, paymentId, signature, keySecret })
    ).toBe(true);
  });

  it('should return false for a tampered signature', () => {
    const orderId = 'order_test_12345';
    const paymentId = 'pay_test_67890';
    const signature = makeSignature(orderId, paymentId);
    const tampered = signature.replace(/a/g, 'b');

    expect(
      verifyPaymentSignature({ orderId, paymentId, signature: tampered, keySecret })
    ).toBe(false);
  });

  it('should return false if any parameter is missing', () => {
    expect(verifyPaymentSignature({ orderId: 'o', paymentId: null, signature: 'x', keySecret })).toBe(false);
    expect(verifyPaymentSignature({ orderId: null, paymentId: 'p', signature: 'x', keySecret })).toBe(false);
    expect(verifyPaymentSignature({ orderId: 'o', paymentId: 'p', signature: null, keySecret })).toBe(false);
  });

  it('should use process.env.RAZORPAY_KEY_SECRET as fallback', () => {
    const orderId = 'order_env_test';
    const paymentId = 'pay_env_test';
    const envSecret = process.env.RAZORPAY_KEY_SECRET;
    const signature = crypto
      .createHmac('sha256', envSecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    // No keySecret passed — falls back to env var
    expect(
      verifyPaymentSignature({ orderId, paymentId, signature })
    ).toBe(true);
  });
});

// ─── verifyWebhookSignature ───────────────────────────────────────────────────

describe('verifyWebhookSignature', () => {
  const secret = 'test_webhook_secret_32char_long!!';

  const makeWebhookSignature = (rawBody) =>
    crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');

  it('should return true for a valid webhook signature', () => {
    const rawBody = JSON.stringify({ event: 'payment.captured' });
    const signature = makeWebhookSignature(rawBody);
    expect(verifyWebhookSignature({ rawBody, signature, secret })).toBe(true);
  });

  it('should return false for a tampered webhook body', () => {
    const rawBody = JSON.stringify({ event: 'payment.captured' });
    const signature = makeWebhookSignature(rawBody);
    const tamperedBody = JSON.stringify({ event: 'payment.failed' });
    expect(verifyWebhookSignature({ rawBody: tamperedBody, signature, secret })).toBe(false);
  });

  it('should return false if any parameter is missing', () => {
    expect(verifyWebhookSignature({ rawBody: null, signature: 'x', secret })).toBe(false);
    expect(verifyWebhookSignature({ rawBody: 'x', signature: null, secret })).toBe(false);
    expect(verifyWebhookSignature({ rawBody: 'x', signature: 'x', secret: null })).toBe(false);
  });
});

// ─── getActiveSlotAvailability & createRazorpayOrder ─────────────────────────

describe('getActiveSlotAvailability & createRazorpayOrder', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns null when parking space availability is not found', async () => {
    vi.spyOn(availabilityService, 'getAvailability').mockResolvedValue(null);
    const result = await getActiveSlotAvailability('space_missing', 'fourWheeler');
    expect(result).toBeNull();
  });

  it('returns parking and availableForWalkIn spots when availability exists', async () => {
    const mockSpace = { _id: 'space_1', title: 'Central Lot' };
    vi.spyOn(availabilityService, 'getAvailability').mockResolvedValue({
      parking: mockSpace,
      availableForWalkIn: 6,
    });

    const result = await getActiveSlotAvailability('space_1', 'fourWheeler');
    expect(result).toEqual({ parking: mockSpace, availableSpots: 6 });
  });

  it('creates a Razorpay order with expected parameters', async () => {
    const createSpy = vi
      .spyOn(razorpay.orders, 'create')
      .mockResolvedValue({ id: 'order_rzp_123', amount: 15000, currency: 'INR' });

    const order = await createRazorpayOrder({
      amount: 15000,
      receipt: 'rcpt_1',
      notes: { bookingId: 'b_1' },
    });

    expect(createSpy).toHaveBeenCalledWith({
      amount: 15000,
      currency: 'INR',
      receipt: 'rcpt_1',
      notes: { bookingId: 'b_1' },
    });
    expect(order.id).toBe('order_rzp_123');
  });
});

// ─── createCashfreeOrder ─────────────────────────────────────────────────────

describe('createCashfreeOrder', () => {
  const prevBackendUrl = process.env.BACKEND_URL;

  afterEach(() => {
    vi.restoreAllMocks();
    if (prevBackendUrl === undefined) {
      delete process.env.BACKEND_URL;
    } else {
      process.env.BACKEND_URL = prevBackendUrl;
    }
  });

  it('sanitizes customer_id/phone and omits non-HTTPS notify_url for local dev', async () => {
    delete process.env.BACKEND_URL;
    const pgCreateSpy = vi.spyOn(cashfree, 'PGCreateOrder').mockResolvedValue({
      data: {
        order_id: 'cf_order_1',
        payment_session_id: 'session_abc',
        order_status: 'ACTIVE',
      },
    });

    const data = await createCashfreeOrder({
      orderId: 'cf_order_1',
      amountRupees: 150.5,
      customer: {
        id: 'user@123!#$',
        name: 'Kunal',
        email: 'kunal@example.com',
        phone: '+91-98765-43210',
      },
      returnUrl: 'http://localhost:5173/bookings?cf_order_id={order_id}',
    });

    expect(pgCreateSpy).toHaveBeenCalledTimes(1);
    const reqPayload = pgCreateSpy.mock.calls[0][0];
    expect(reqPayload.order_amount).toBe(150.5);
    expect(reqPayload.customer_details.customer_id).toBe('user123');
    expect(reqPayload.customer_details.customer_phone).toBe('9876543210');
    expect(reqPayload.order_meta.return_url).toBe('http://localhost:5173/bookings?cf_order_id={order_id}');
    expect(reqPayload.order_meta.notify_url).toBeUndefined();
    expect(data.payment_session_id).toBe('session_abc');
  });

  it('includes HTTPS notify_url and falls back phone/id when invalid', async () => {
    const pgCreateSpy = vi.spyOn(cashfree, 'PGCreateOrder').mockResolvedValue({
      data: { order_id: 'cf_order_2', payment_session_id: 'session_xyz' },
    });

    await createCashfreeOrder({
      orderId: 'cf_order_2',
      amountRupees: 50,
      customer: { id: '!!!', phone: '123' },
      returnUrl: 'https://app.example/bookings?cf_order_id={order_id}',
      notifyUrl: 'https://api.parkyourvehicle.example/api/payment/cashfree-webhook',
    });

    const reqPayload = pgCreateSpy.mock.calls[0][0];
    expect(reqPayload.customer_details.customer_id).toMatch(/^cust_\d+$/);
    expect(reqPayload.customer_details.customer_phone).toBe('9999999999');
    expect(reqPayload.order_meta.notify_url).toBe(
      'https://api.parkyourvehicle.example/api/payment/cashfree-webhook'
    );
  });
});

