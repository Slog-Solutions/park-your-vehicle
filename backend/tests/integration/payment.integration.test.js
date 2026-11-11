// backend/tests/integration/payment.integration.test.js
// Integration tests for /api/payment routes
import { describe, it, expect, vi, beforeAll } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
import { createTestApp } from '../helpers/testApp.js';
import {
  createBuyer,
  createSeller,
  createParkingSpace,
  createBooking,
  generateAccessToken,
} from '../helpers/testFactory.js';

// Mock Razorpay SDK orders create to avoid external calls
vi.mock('../../config/razorpay.js', () => ({
  default: {
    orders: {
      create: vi.fn().mockResolvedValue({
        id: 'order_mock_12345',
        amount: 10000,
        currency: 'INR',
        receipt: 'rcpt_123',
        status: 'created',
      }),
    },
  },
}));

vi.mock('../../services/lockService.js', () => ({
  withLock: vi.fn(async (key, ttl, fn) => fn()),
}));
vi.mock('../../utils/sendBulkSms.js', () => ({
  sendBulkSms: vi.fn().mockResolvedValue({ success: true }),
}));

let app;

beforeAll(() => {
  app = createTestApp();
});

// ─── POST /api/payment/initiate-payment ───────────────────────────────────────

describe('POST /api/payment/initiate-payment', () => {
  it('should return 401 when unauthenticated', async () => {
    const res = await request(app).post('/api/payment/initiate-payment').send({});
    expect(res.status).toBe(401);
  });

  it('should return 400 when bookingId is missing', async () => {
    const buyer = await createBuyer();
    const token = generateAccessToken(buyer);

    const res = await request(app)
      .post('/api/payment/initiate-payment')
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ success: false });
  });

  it('should return 404 when booking does not exist', async () => {
    const buyer = await createBuyer();
    const token = generateAccessToken(buyer);

    const res = await request(app)
      .post('/api/payment/initiate-payment')
      .set('Authorization', `Bearer ${token}`)
      .send({ bookingId: '64f1234567890abcdef12345' });

    expect(res.status).toBe(404);
  });

  it('should return 403 when user attempts to pay for someone else booking', async () => {
    const buyer1 = await createBuyer();
    const buyer2 = await createBuyer();
    const seller = await createSeller();
    const space = await createParkingSpace(seller);
    const booking = await createBooking(buyer1, space);
    const token2 = generateAccessToken(buyer2); // Attacker tries to initiate payment

    const res = await request(app)
      .post('/api/payment/initiate-payment')
      .set('Authorization', `Bearer ${token2}`)
      .send({ bookingId: booking._id });

    expect(res.status).toBe(403);
    expect(res.body.message).toContain('not authorized');
  });

  it('should initiate payment successfully for the booking owner', async () => {
    const buyer = await createBuyer();
    const seller = await createSeller();
    const space = await createParkingSpace(seller);
    const booking = await createBooking(buyer, space, {
      totalPrice: 100,
      financialBreakdown: { customerPaid: 100 },
    });
    const token = generateAccessToken(buyer);

    const res = await request(app)
      .post('/api/payment/initiate-payment')
      .set('Authorization', `Bearer ${token}`)
      .send({ bookingId: booking._id });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('orderId');
  });
});

// ─── POST /api/payment/webhook ────────────────────────────────────────────────

describe('POST /api/payment/webhook', () => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || 'test_webhook_secret_placeholder';

  it('should reject webhook request with invalid signature', async () => {
    const body = JSON.stringify({ event: 'payment.captured' });

    const res = await request(app)
      .post('/api/payment/webhook')
      .set('x-razorpay-signature', 'invalid_signature_hex')
      .send(body);

    expect(res.status).toBe(400);
  });

  it('should accept webhook request with valid HMAC SHA256 signature', async () => {
    const payload = JSON.stringify({
      event: 'payment.failed',
      payload: { payment: { entity: { id: 'pay_test' } } },
    });
    const signature = crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('hex');

    const res = await request(app)
      .post('/api/payment/webhook')
      .set('x-razorpay-signature', signature)
      .set('Content-Type', 'application/json')
      .send(payload);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('received', true);
  });
});

// ─── GET /api/payment/invoice/:bookingId ──────────────────────────────────────

describe('GET /api/payment/invoice/:bookingId', () => {
  it('should return 401 when unauthenticated', async () => {
    const res = await request(app).get('/api/payment/invoice/64f1234567890abcdef12345');
    expect(res.status).toBe(401);
  });
});

