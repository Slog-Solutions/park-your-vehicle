import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { protect, adminOnly, captainOnly, adminOrHiredCaptain, superAdminOnly } from './auth.js';

vi.mock('../models/User.js', () => ({
  default: { findById: vi.fn() },
}));

const makeRes = () => {
  const res = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  return res;
};

describe('protect', () => {
  const OLD_ENV = process.env.JWT_SECRET;
  beforeEach(() => {
    process.env.JWT_SECRET = 'test-secret';
    vi.clearAllMocks();
  });
  afterEach(() => {
    process.env.JWT_SECRET = OLD_ENV;
  });

  it('rejects requests with no Authorization header', async () => {
    const req = { headers: {} };
    const res = makeRes();
    const next = vi.fn();

    await protect(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects an invalid/expired token', async () => {
    const req = { headers: { authorization: 'Bearer not-a-real-token' } };
    const res = makeRes();
    const next = vi.fn();

    await protect(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects a valid token whose user no longer exists', async () => {
    const token = jwt.sign({ id: 'missing-user-id' }, process.env.JWT_SECRET);
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = makeRes();
    const next = vi.fn();

    User.findById.mockReturnValue({ select: vi.fn().mockResolvedValue(null) });

    await protect(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('attaches req.user and calls next() for a valid token + existing user', async () => {
    const token = jwt.sign({ id: 'user-123' }, process.env.JWT_SECRET);
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = makeRes();
    const next = vi.fn();
    const fakeUser = { _id: 'user-123', isAdmin: false };

    User.findById.mockReturnValue({ select: vi.fn().mockResolvedValue(fakeUser) });

    await protect(req, res, next);

    expect(req.user).toBe(fakeUser);
    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });
});

describe('role middlewares', () => {
  const next = () => {};

  it('adminOnly allows admins and blocks everyone else', () => {
    const res = makeRes();
    adminOnly({ user: { isAdmin: true } }, res, () => expect(true).toBe(true));
    expect(res.status).not.toHaveBeenCalled();

    const res2 = makeRes();
    adminOnly({ user: { isAdmin: false } }, res2, next);
    expect(res2.status).toHaveBeenCalledWith(403);

    const res3 = makeRes();
    adminOnly({ user: null }, res3, next);
    expect(res3.status).toHaveBeenCalledWith(403);
  });

  it('captainOnly allows captains and blocks everyone else', () => {
    const res = makeRes();
    captainOnly({ user: { isCaptain: true } }, res, () => {});
    expect(res.status).not.toHaveBeenCalled();

    const res2 = makeRes();
    captainOnly({ user: { isCaptain: false } }, res2, next);
    expect(res2.status).toHaveBeenCalledWith(403);
  });

  it('adminOrHiredCaptain allows admins', () => {
    const res = makeRes();
    adminOrHiredCaptain({ user: { isAdmin: true } }, res, () => {});
    expect(res.status).not.toHaveBeenCalled();
  });

  it('adminOrHiredCaptain allows a hired captain', () => {
    const res = makeRes();
    adminOrHiredCaptain({ user: { isCaptain: true, isCaptainHired: true } }, res, () => {});
    expect(res.status).not.toHaveBeenCalled();
  });

  it('adminOrHiredCaptain blocks an un-hired captain', () => {
    const res = makeRes();
    adminOrHiredCaptain({ user: { isCaptain: true, isCaptainHired: false } }, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('superAdminOnly returns 401 (not a crash) when req.user is missing', () => {
    const res = makeRes();
    superAdminOnly({ user: null }, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('superAdminOnly blocks a non-super-admin with 403', () => {
    const res = makeRes();
    superAdminOnly({ user: { isSuperAdmin: false } }, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('superAdminOnly allows a super admin through', () => {
    const res = makeRes();
    superAdminOnly({ user: { isSuperAdmin: true } }, res, () => expect(true).toBe(true));
    expect(res.status).not.toHaveBeenCalled();
  });
});
