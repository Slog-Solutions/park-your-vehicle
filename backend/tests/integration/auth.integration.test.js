// backend/tests/integration/auth.integration.test.js
// Integration tests for /api/auth routes — uses MongoMemoryServer + supertest
import { describe, it, expect, vi, beforeAll } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createTestApp } from '../helpers/testApp.js';
import { createBuyer, generateAccessToken } from '../helpers/testFactory.js';

// Mock external services that auth uses to avoid real HTTP calls in tests
vi.mock('../../utils/email.js', () => ({
  sendVerificationEmail: vi.fn().mockResolvedValue(true),
  sendPasswordResetEmail: vi.fn().mockResolvedValue(true),
}));
vi.mock('../../utils/sendBulkSms.js', () => ({
  sendBulkSms: vi.fn().mockResolvedValue({ success: true }),
}));
vi.mock('../../services/NotificationService.js', () => ({
  saveDeviceToken: vi.fn((req, res) => res.json({ success: true })),
}));
vi.mock('firebase-admin', () => ({
  default: { auth: () => ({ verifyIdToken: vi.fn().mockResolvedValue({ uid: 'firebase_uid' }) }) },
}));

let app;

beforeAll(() => {
  app = createTestApp();
});

// ─── POST /api/auth/register ──────────────────────────────────────────────────

describe('POST /api/auth/register', () => {
  it('should register a new user successfully', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'New User',
        email: `newuser_${Date.now()}@test.com`,
        password: 'Password123!',
      });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('message');
  });

  it('should return 400 for missing name', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'noname@test.com', password: 'Password123!' });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('errors');
  });

  it('should return 400 for invalid email', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'User', email: 'not-an-email', password: 'Password123!' });

    expect(res.status).toBe(400);
  });

  it('should return 400 for password shorter than 6 characters', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'User', email: 'short@test.com', password: '123' });

    expect(res.status).toBe(400);
  });

  it('should return 400 or 409 for duplicate email', async () => {
    const email = `dup_${Date.now()}@test.com`;
    await request(app).post('/api/auth/register').send({ name: 'User1', email, password: 'Password123!' });

    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'User2', email, password: 'Password123!' });

    expect([400, 409]).toContain(res.status);
  });
});

// ─── POST /api/auth/login ─────────────────────────────────────────────────────

describe('POST /api/auth/login', () => {
  it('should login successfully with correct credentials', async () => {
    // Create user via register first
    const email = `login_${Date.now()}@test.com`;
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Login User', email, password: 'Password123!' });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'Password123!' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('token');
    expect(res.body).toHaveProperty('accessToken');
    expect(res.body).toHaveProperty('refreshToken');

    const expectedYearExp = Math.floor(Date.now() / 1000) + Math.round(365.25 * 24 * 3600);
    const decodedAccess = jwt.decode(res.body.accessToken);
    const decodedRefresh = jwt.decode(res.body.refreshToken);
    expect(decodedAccess.exp).toBeGreaterThan(expectedYearExp - 60);
    expect(decodedAccess.exp).toBeLessThan(expectedYearExp + 60);
    expect(decodedRefresh.exp).toBeGreaterThan(expectedYearExp - 60);
    expect(decodedRefresh.exp).toBeLessThan(expectedYearExp + 60);

    const setCookieHeader = res.headers['set-cookie']?.find((c) => c.startsWith('refreshToken='));
    expect(setCookieHeader).toBeDefined();
    expect(setCookieHeader).toContain('Max-Age=31557600');
  });

  it('should return 400 or 401 for wrong password', async () => {
    const email = `wrongpass_${Date.now()}@test.com`;
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'User', email, password: 'Password123!' });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'WrongPassword!' });

    expect([400, 401]).toContain(res.status);
  });

  it('should return 400 or 401 for non-existent user', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ghost@test.com', password: 'Password123!' });

    expect([400, 401, 404]).toContain(res.status);
  });

  it('should return 400 for invalid email format', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: 'Password123!' });

    expect(res.status).toBe(400);
  });
});

// ─── GET /api/auth/me ──────────────────────────────────────────────────────────

describe('GET /api/auth/me', () => {
  it('should return user profile for authenticated request', async () => {
    const user = await createBuyer();
    const token = generateAccessToken(user);

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      _id: user._id.toString(),
    });
    // Should NOT return password
    expect(res.body).not.toHaveProperty('password');
  });

  it('should return 401 without a token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('should return 401 with an invalid token', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer this.is.not.a.valid.jwt');

    expect(res.status).toBe(401);
  });
});

// ─── POST /api/auth/refresh-token ─────────────────────────────────────────────

describe('POST /api/auth/refresh-token', () => {
  it('should return 401 when no refresh token cookie is present', async () => {
    const res = await request(app).post('/api/auth/refresh-token');
    expect(res.status).toBe(401);
  });

  it('should rotate 1y access and refresh tokens when valid refreshToken cookie is sent', async () => {
    const email = `refresh_${Date.now()}@test.com`;
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Refresh User', email, password: 'Password123!' });

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'Password123!' });

    const refreshCookie = loginRes.headers['set-cookie']?.find((c) => c.startsWith('refreshToken='));
    expect(refreshCookie).toBeDefined();

    const refreshRes = await request(app)
      .post('/api/auth/refresh-token')
      .set('Cookie', refreshCookie);

    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.accessToken).toBeDefined();
    expect(refreshRes.body.refreshToken).toBeDefined();

    const expectedYearExp = Math.floor(Date.now() / 1000) + Math.round(365.25 * 24 * 3600);
    expect(jwt.decode(refreshRes.body.accessToken).exp).toBeGreaterThan(expectedYearExp - 60);
    expect(jwt.decode(refreshRes.body.refreshToken).exp).toBeGreaterThan(expectedYearExp - 60);
    const rotatedCookie = refreshRes.headers['set-cookie']?.find((c) => c.startsWith('refreshToken='));
    expect(rotatedCookie).toContain('Max-Age=31557600');
  });
});

// ─── POST /api/auth/logout ────────────────────────────────────────────────────

describe('POST /api/auth/logout', () => {
  it('should logout successfully for an authenticated user', async () => {
    const user = await createBuyer();
    const token = generateAccessToken(user);

    const res = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);

    // Accept 200 OK
    expect(res.status).toBe(200);
  });

  it('should return 401 when logging out without a token', async () => {
    const res = await request(app).post('/api/auth/logout');
    expect(res.status).toBe(401);
  });
});

// ─── POST /api/auth/send-otp-login & verify-phone-otp-login ───────────────────

describe('POST /api/auth/send-otp-login & verify-phone-otp-login', () => {
  it('should send an OTP to mobile number and allow login with that OTP', async () => {
    // 1. Send OTP
    const sendRes = await request(app)
      .post('/api/auth/send-otp-login')
      .send({ phone: '9876543210' });

    expect(sendRes.status).toBe(200);
    expect(sendRes.body.message).toContain('OTP sent');

    // 2. Fetch the user to get generated OTP
    const User = (await import('../../models/User.js')).default;
    const user = await User.findOne({ phone: '+919876543210' });
    expect(user).toBeDefined();
    expect(user.otp).toBeDefined();

    // 3. Verify OTP with incorrect code
    const wrongRes = await request(app)
      .post('/api/auth/verify-phone-otp-login')
      .send({ phone: '9876543210', code: '000000' });
    expect(wrongRes.status).toBe(400);

    // 4. Verify OTP with correct code
    const verifyRes = await request(app)
      .post('/api/auth/verify-phone-otp-login')
      .send({ phone: '9876543210', code: user.otp, name: 'OTP User' });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.token).toBeDefined();
    expect(verifyRes.body.user).toBeDefined();
    expect(verifyRes.body.user.phoneVerified).toBe(true);

    // 5. Test alias routes: /send-phone-otp-login and /verify-otp-login
    const aliasSend = await request(app)
      .post('/api/auth/send-phone-otp-login')
      .send({ phone: '9876543210' });
    expect(aliasSend.status).toBe(200);

    const updatedUser = await User.findOne({ phone: '+919876543210' });
    const aliasVerify = await request(app)
      .post('/api/auth/verify-otp-login')
      .send({ phone: '+91 98765 43210', code: updatedUser.otp });
    expect(aliasVerify.status).toBe(200);
    expect(aliasVerify.body.token).toBeDefined();
  });
});


