// backend/tests/integration/auth.integration.test.js
// Integration tests for /api/auth routes — uses MongoMemoryServer + supertest
import { describe, it, expect, vi, beforeAll } from 'vitest';
import request from 'supertest';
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

