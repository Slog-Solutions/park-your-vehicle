// backend/tests/unit/auth.service.test.js
// Unit tests for token generation and session management in services/auth.service.js
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import jwt from 'jsonwebtoken';
import { generateAccessToken, generateRefreshToken, generateToken } from '../../services/auth.service.js';

// ─── generateAccessToken ─────────────────────────────────────────────────────

describe('generateAccessToken', () => {
  const mockUser = {
    _id: '64f1234567890abcdef12345',
    tokenVersion: 0,
    role: 'buyer',
  };

  it('should return a valid JWT string', () => {
    const token = generateAccessToken(mockUser);
    expect(typeof token).toBe('string');
    expect(token.split('.')).toHaveLength(3);
  });

  it('should encode id, tv and role in the payload', () => {
    const token = generateAccessToken(mockUser);
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    expect(decoded.id).toBe(mockUser._id);
    expect(decoded.tv).toBe(mockUser.tokenVersion);
    expect(decoded.role).toBe('buyer');
  });

  it('should NOT contain isAdmin or isSuperAdmin in the payload', () => {
    const adminUser = { ...mockUser, isAdmin: true, isSuperAdmin: true };
    const token = generateAccessToken(adminUser);
    const decoded = jwt.decode(token);
    expect(decoded).not.toHaveProperty('isAdmin');
    expect(decoded).not.toHaveProperty('isSuperAdmin');
  });

  it('should expire based on ACCESS_TOKEN_EXPIRES_IN env var', () => {
    const token = generateAccessToken(mockUser);
    const decoded = jwt.decode(token);
    // expiry should be roughly 15m from now (allow 5s drift)
    const expectedExp = Math.floor(Date.now() / 1000) + 900;
    expect(decoded.exp).toBeGreaterThan(expectedExp - 5);
    expect(decoded.exp).toBeLessThan(expectedExp + 5);
  });

  it('should use tokenVersion 0 when user.tokenVersion is undefined', () => {
    const userNoVersion = { _id: 'someid', role: 'buyer' };
    const token = generateAccessToken(userNoVersion);
    const decoded = jwt.decode(token);
    expect(decoded.tv).toBe(0);
  });
});

// ─── generateRefreshToken ─────────────────────────────────────────────────────

describe('generateRefreshToken', () => {
  const mockUser = {
    _id: '64f1234567890abcdef12345',
    tokenVersion: 1,
    role: 'buyer',
  };

  it('should return a valid JWT string', () => {
    const token = generateRefreshToken(mockUser);
    expect(typeof token).toBe('string');
    expect(token.split('.')).toHaveLength(3);
  });

  it('should encode type="refresh" in the payload', () => {
    const token = generateRefreshToken(mockUser);
    const decoded = jwt.decode(token);
    expect(decoded.type).toBe('refresh');
  });

  it('should expire in approximately 7 days', () => {
    const token = generateRefreshToken(mockUser);
    const decoded = jwt.decode(token);
    const expectedExp = Math.floor(Date.now() / 1000) + 7 * 24 * 3600;
    expect(decoded.exp).toBeGreaterThan(expectedExp - 60);
    expect(decoded.exp).toBeLessThan(expectedExp + 60);
  });

  it('access token and refresh token should be different', () => {
    const access = generateAccessToken(mockUser);
    const refresh = generateRefreshToken(mockUser);
    expect(access).not.toBe(refresh);
  });
});

// ─── generateToken (alias) ───────────────────────────────────────────────────

describe('generateToken', () => {
  it('should behave identically to generateAccessToken', () => {
    const user = { _id: 'abc123', tokenVersion: 0, role: 'buyer' };
    const tokenA = generateToken(user);
    const tokenB = generateAccessToken(user);
    // Both should decode to the same payload (iat may differ by 1s)
    const decodedA = jwt.decode(tokenA);
    const decodedB = jwt.decode(tokenB);
    expect(decodedA.id).toBe(decodedB.id);
    expect(decodedA.tv).toBe(decodedB.tv);
    expect(decodedA.role).toBe(decodedB.role);
    expect(decodedA.type).toBeUndefined(); // Not a refresh token
  });
});

