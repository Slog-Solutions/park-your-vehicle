// backend/tests/unit/auth.service.test.js
// Comprehensive unit tests for services/auth.service.js
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import axios from 'axios';
import admin from 'firebase-admin';
import { OAuth2Client } from 'google-auth-library';
import User from '../../models/User.js';
import * as emailUtils from '../../utils/email.js';
import * as smsUtils from '../../utils/sendBulkSms.js';
import * as cryptoHelper from '../../utils/cryptoHelper.js';
import {
  generateAccessToken,
  generateRefreshToken,
  generateToken,
  refreshSession,
  revokeUserTokens,
  operatorLogin,
  changeOperatorPassword,
  register,
  login,
  googleAuth,
  firebaseLogin,
  appleLogin,
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendVerification,
  selectRole,
  sendPhoneOtp,
  verifyPhoneOtp,
  sendPhoneOtpLogin,
  verifyPhoneOtpLogin,
} from '../../services/auth.service.js';

describe('auth.service.js', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.OPERATORS_ENABLED = 'true';
  });

  afterEach(() => {
    delete process.env.OPERATORS_ENABLED;
  });

  // ─── Token Generators ──────────────────────────────────────────────────────

  describe('generateAccessToken / generateRefreshToken / generateToken', () => {
    const mockUser = { _id: '64f1234567890abcdef12345', tokenVersion: 0, role: 'buyer' };

    it('generates valid JWT access token with id, tv, role and without admin flags', () => {
      const token = generateAccessToken({ ...mockUser, isAdmin: true, isSuperAdmin: true });
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      expect(decoded.id).toBe(mockUser._id);
      expect(decoded.tv).toBe(0);
      expect(decoded.role).toBe('buyer');
      expect(decoded).not.toHaveProperty('isAdmin');
      expect(decoded).not.toHaveProperty('isSuperAdmin');
    });

    it('defaults tokenVersion to 0 and sets 1y access token expiry by default and respects env override', () => {
      const expectedYearExp = Math.floor(Date.now() / 1000) + Math.round(365.25 * 24 * 3600);
      const token = generateAccessToken({ _id: 'someid', role: 'buyer' });
      const decoded = jwt.decode(token);
      expect(decoded.tv).toBe(0);
      expect(decoded.exp).toBeGreaterThan(expectedYearExp - 60);
      expect(decoded.exp).toBeLessThan(expectedYearExp + 60);

      const prevEnv = process.env.ACCESS_TOKEN_EXPIRES_IN;
      try {
        delete process.env.ACCESS_TOKEN_EXPIRES_IN;
        const defaultDecoded = jwt.decode(generateAccessToken({ _id: 'someid', role: 'buyer' }));
        expect(defaultDecoded.exp).toBeGreaterThan(expectedYearExp - 60);
        expect(defaultDecoded.exp).toBeLessThan(expectedYearExp + 60);

        process.env.ACCESS_TOKEN_EXPIRES_IN = '15m';
        const overrideDecoded = jwt.decode(generateAccessToken({ _id: 'someid', role: 'buyer' }));
        const expected15m = Math.floor(Date.now() / 1000) + 900;
        expect(overrideDecoded.exp).toBeGreaterThan(expected15m - 10);
        expect(overrideDecoded.exp).toBeLessThan(expected15m + 10);
      } finally {
        if (prevEnv === undefined) delete process.env.ACCESS_TOKEN_EXPIRES_IN;
        else process.env.ACCESS_TOKEN_EXPIRES_IN = prevEnv;
      }
    });

    it('generates distinct refresh token with type="refresh" and ~1y default expiry', () => {
      const access = generateAccessToken(mockUser);
      const refresh = generateRefreshToken({ ...mockUser, tokenVersion: 1 });
      expect(access).not.toBe(refresh);
      const decoded = jwt.decode(refresh);
      expect(decoded.type).toBe('refresh');
      const expectedYearExp = Math.floor(Date.now() / 1000) + Math.round(365.25 * 24 * 3600);
      expect(decoded.exp).toBeGreaterThan(expectedYearExp - 60);
      expect(decoded.exp).toBeLessThan(expectedYearExp + 60);

      const prevEnv = process.env.REFRESH_TOKEN_EXPIRES_IN;
      try {
        delete process.env.REFRESH_TOKEN_EXPIRES_IN;
        const defaultDecoded = jwt.decode(generateRefreshToken({ ...mockUser, tokenVersion: 1 }));
        expect(defaultDecoded.exp).toBeGreaterThan(expectedYearExp - 60);
        expect(defaultDecoded.exp).toBeLessThan(expectedYearExp + 60);

        process.env.REFRESH_TOKEN_EXPIRES_IN = '7d';
        const overrideDecoded = jwt.decode(generateRefreshToken({ ...mockUser, tokenVersion: 1 }));
        const expected7d = Math.floor(Date.now() / 1000) + 7 * 24 * 3600;
        expect(overrideDecoded.exp).toBeGreaterThan(expected7d - 60);
        expect(overrideDecoded.exp).toBeLessThan(expected7d + 60);
      } finally {
        if (prevEnv === undefined) delete process.env.REFRESH_TOKEN_EXPIRES_IN;
        else process.env.REFRESH_TOKEN_EXPIRES_IN = prevEnv;
      }
    });

    it('generateToken aliases generateAccessToken', () => {
      const a = jwt.decode(generateToken({ _id: 'abc', tokenVersion: 2, role: 'seller' }));
      expect(a.id).toBe('abc');
      expect(a.tv).toBe(2);
      expect(a.role).toBe('seller');
      expect(a.type).toBeUndefined();
    });
  });

  // ─── Session Refresh & Revocation ──────────────────────────────────────────

  describe('refreshSession & revokeUserTokens', () => {
    it('rejects missing, malformed, wrong-type, inactive, or revoked refresh tokens', async () => {
      await expect(refreshSession(null)).rejects.toMatchObject({ status: 401 });
      await expect(refreshSession('not-a-jwt')).rejects.toMatchObject({ status: 401 });

      const accessInstead = generateAccessToken({ _id: 'u1', role: 'buyer' });
      await expect(refreshSession(accessInstead)).rejects.toMatchObject({
        status: 401,
        message: 'Invalid token type',
      });

      const validRefresh = generateRefreshToken({ _id: 'u1', tokenVersion: 1, role: 'buyer' });
      vi.spyOn(User, 'findById').mockResolvedValue(null);
      await expect(refreshSession(validRefresh)).rejects.toMatchObject({ status: 401 });

      vi.spyOn(User, 'findById').mockResolvedValue({
        _id: 'u1',
        isActive: true,
        isDeletedAccount: false,
        tokenVersion: 2,
      });
      await expect(refreshSession(validRefresh)).rejects.toMatchObject({
        status: 401,
        message: 'Session has been revoked. Please log in again.',
      });
    });

    it('rotates access & refresh tokens when refresh token and tokenVersion match', async () => {
      const user = { _id: 'u1', role: 'buyer', isActive: true, isDeletedAccount: false, tokenVersion: 3 };
      const refresh = generateRefreshToken(user);
      vi.spyOn(User, 'findById').mockResolvedValue(user);

      const res = await refreshSession(refresh);
      expect(res.accessToken).toBeDefined();
      expect(res.refreshToken).toBeDefined();
      expect(res.user).toBe(user);
    });

    it('rejects operator refresh when owning seller is inactive or operators are disabled', async () => {
      const op = {
        _id: 'op1',
        role: 'operator',
        operatorOf: 'sel1',
        isActive: true,
        isDeletedAccount: false,
        tokenVersion: 0,
      };
      const opRefresh = generateRefreshToken(op);

      vi.spyOn(User, 'findById')
        .mockResolvedValueOnce(op)
        .mockReturnValueOnce({ select: vi.fn().mockResolvedValue({ role: 'seller', isActive: false }) });
      await expect(refreshSession(opRefresh)).rejects.toMatchObject({ status: 401 });

      process.env.OPERATORS_ENABLED = 'false';
      vi.spyOn(User, 'findById').mockResolvedValueOnce(op);
      await expect(refreshSession(opRefresh)).rejects.toMatchObject({ status: 401 });
      process.env.OPERATORS_ENABLED = 'true';
    });

    it('revokeUserTokens increments tokenVersion via findByIdAndUpdate', async () => {
      const spy = vi.spyOn(User, 'findByIdAndUpdate').mockResolvedValue({});
      await revokeUserTokens('u_revoke');
      expect(spy).toHaveBeenCalledWith('u_revoke', { $inc: { tokenVersion: 1 } });
    });
  });

  // ─── Operator Auth ─────────────────────────────────────────────────────────

  describe('operatorLogin & changeOperatorPassword', () => {
    it('rejects when operators disabled, invalid creds, inactive operator, or unavailable seller', async () => {
      process.env.OPERATORS_ENABLED = 'false';
      await expect(operatorLogin({ username: 'op', password: 'pw' })).rejects.toMatchObject({
        status: 404,
      });
      process.env.OPERATORS_ENABLED = 'true';

      vi.spyOn(User, 'findOne').mockResolvedValue(null);
      await expect(operatorLogin({ username: 'missing', password: 'pw' })).rejects.toMatchObject({
        status: 401,
      });

      const inactiveOp = {
        _id: 'op1',
        isActive: false,
        comparePassword: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(User, 'findOne').mockResolvedValue(inactiveOp);
      await expect(operatorLogin({ username: 'op1', password: 'pw' })).rejects.toMatchObject({
        status: 403,
        code: 'OPERATOR_INACTIVE',
      });

      const op = {
        _id: 'op1',
        operatorOf: 'sel1',
        isActive: true,
        comparePassword: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(User, 'findOne').mockResolvedValue(op);
      vi.spyOn(User, 'findById').mockReturnValue({
        select: vi.fn().mockResolvedValue({ role: 'buyer', isActive: true }),
      });
      await expect(operatorLogin({ username: 'op1', password: 'pw' })).rejects.toMatchObject({
        status: 403,
        code: 'OPERATOR_INACTIVE',
      });
    });

    it('logs in valid operator and updates lastLoginAt', async () => {
      const op = {
        _id: 'op1',
        name: 'Op One',
        username: 'op.one',
        role: 'operator',
        operatorOf: 'sel1',
        isActive: true,
        operatorPermissions: ['parking.operate'],
        operatorProfile: {},
        comparePassword: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(User, 'findOne').mockResolvedValue(op);
      vi.spyOn(User, 'findById').mockReturnValue({
        select: vi.fn().mockResolvedValue({ _id: 'sel1', name: 'Seller', role: 'seller', isActive: true }),
      });
      const updateSpy = vi.spyOn(User, 'updateOne').mockResolvedValue({});

      const result = await operatorLogin({ username: 'OP.ONE', password: 'secret' });
      expect(result.token).toBeDefined();
      expect(jwt.decode(result.refreshToken).type).toBe('refresh');
      expect(result.user.username).toBe('op.one');
      expect(updateSpy).toHaveBeenCalled();
    });

    it('changeOperatorPassword validates current password, rejects reuse, and increments tokenVersion', async () => {
      vi.spyOn(User, 'findOne').mockResolvedValue(null);
      await expect(
        changeOperatorPassword({ operatorId: 'op1', currentPassword: 'a', newPassword: 'b' })
      ).rejects.toMatchObject({ status: 401 });

      const op = {
        _id: 'op1',
        tokenVersion: 1,
        operatorProfile: {},
        comparePassword: vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true),
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(User, 'findOne').mockResolvedValue(op);

      await expect(
        changeOperatorPassword({ operatorId: 'op1', currentPassword: 'wrong', newPassword: 'new' })
      ).rejects.toMatchObject({ status: 401, code: 'INVALID_CURRENT_PASSWORD' });

      await expect(
        changeOperatorPassword({ operatorId: 'op1', currentPassword: 'same', newPassword: 'same' })
      ).rejects.toMatchObject({ status: 400 });

      const changed = await changeOperatorPassword({
        operatorId: 'op1',
        currentPassword: 'old',
        newPassword: 'newStrongPassword',
      });
      expect(op.tokenVersion).toBe(2);
      expect(op.mustChangePassword).toBe(false);
      expect(changed.token).toBeDefined();
    });
  });

  // ─── Email/Password Register & Login ───────────────────────────────────────

  describe('register & login', () => {
    it('register creates a new user or throws 400 if email exists', async () => {
      vi.spyOn(User, 'findOne').mockResolvedValue({ _id: 'existing' });
      await expect(register({ name: 'A', email: 'a@b.com', password: 'pw' })).rejects.toMatchObject({
        status: 400,
      });

      vi.spyOn(User, 'findOne').mockResolvedValue(null);
      const saveSpy = vi.spyOn(User.prototype, 'save').mockResolvedValue({ _id: 'new_id' });
      const res = await register({ name: 'Alice', email: 'alice@test.com', password: 'Password1!' });
      expect(saveSpy).toHaveBeenCalled();
      expect(res.message).toBe('User registered successfully.');
    });

    it('login rejects deleted accounts and bad passwords; restores expired disable and returns JWT', async () => {
      vi.spyOn(User, 'findOne').mockReturnValue({
        select: vi.fn().mockResolvedValue({ isDeletedAccount: true }),
      });
      await expect(login({ email: 'del@test.com', password: 'pw' })).rejects.toMatchObject({
        status: 403,
      });

      vi.spyOn(User, 'findOne').mockReturnValue({
        select: vi.fn().mockResolvedValue({
          isDeletedAccount: false,
          comparePassword: vi.fn().mockResolvedValue(false),
        }),
      });
      await expect(login({ email: 'a@b.com', password: 'wrong' })).rejects.toMatchObject({
        status: 401,
      });

      const activeUser = {
        _id: 'u_log',
        name: 'Alice',
        email: 'alice@test.com',
        role: 'buyer',
        onBoarding: true,
        termsAccepted: true,
        isActive: true,
        comparePassword: vi.fn().mockResolvedValue(true),
        checkAndRestoreStatus: vi.fn().mockReturnValue(true),
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(User, 'findOne').mockReturnValue({
        select: vi.fn().mockResolvedValue(activeUser),
      });

      const res = await login({ email: 'alice@test.com', password: 'Password1!' });
      expect(activeUser.save).toHaveBeenCalled();
      expect(res.token).toBeDefined();
      expect(res.accessToken).toBe(res.token);
      expect(jwt.decode(res.refreshToken).type).toBe('refresh');
      expect(res.user.email).toBe('alice@test.com');
    });
  });

  // ─── Social Auth (Google, Firebase, Apple) ─────────────────────────────────

  describe('googleAuth, firebaseLogin & appleLogin', () => {
    it('googleAuth creates user if absent and handles invalid token error', async () => {
      vi.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValue({
        getPayload: () => ({ name: 'Google User', email: 'g@test.com', sub: 'gsub_1' }),
      });
      vi.spyOn(User, 'findOne').mockResolvedValue(null);
      vi.spyOn(User.prototype, 'save').mockResolvedValue(true);

      const ok = await googleAuth({ credential: 'tok' });
      expect(ok.token).toBeDefined();
      expect(jwt.decode(ok.refreshToken).type).toBe('refresh');
      expect(ok.user.email).toBe('g@test.com');

      vi.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockRejectedValue(new Error('bad google token'));
      await expect(googleAuth({ credential: 'bad' })).rejects.toMatchObject({ status: 500 });
    });

    it('firebaseLogin creates missing user and rejects failed token verification', async () => {
      vi.spyOn(admin, 'auth').mockReturnValue({
        verifyIdToken: vi.fn().mockResolvedValue({
          uid: 'fb_1',
          email: 'fb@test.com',
          name: 'FB User',
          picture: 'https://pic',
        }),
      });
      vi.spyOn(User, 'findOne').mockResolvedValue(null);
      vi.spyOn(User, 'create').mockResolvedValue({ _id: 'u_fb', email: 'fb@test.com', role: 'buyer' });

      const ok = await firebaseLogin({ token: 'fb_tok' });
      expect(ok.token).toBeDefined();

      vi.spyOn(admin, 'auth').mockReturnValue({
        verifyIdToken: vi.fn().mockRejectedValue(new Error('expired')),
      });
      await expect(firebaseLogin({ token: 'bad' })).rejects.toMatchObject({ status: 401 });
    });

    it('appleLogin validates identityToken, fetches JWKS, verifies signature, and links/creates user', async () => {
      await expect(appleLogin({})).rejects.toMatchObject({ status: 400 });
      await expect(appleLogin({ identityToken: 'invalid' })).rejects.toMatchObject({ status: 400 });

      const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
      const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'apple_kid_1', use: 'sig', alg: 'RS256' };
      const signedToken = jwt.sign(
        { sub: 'apple_sub_1', email: 'apple@test.com' },
        privateKey,
        { algorithm: 'RS256', header: { kid: 'apple_kid_1', alg: 'RS256' } }
      );

      vi.spyOn(axios, 'get').mockResolvedValue({ data: { keys: [jwk] } });
      vi.spyOn(User, 'findOne').mockResolvedValue(null);
      vi.spyOn(User, 'create').mockResolvedValue({
        _id: 'u_apple',
        email: 'apple@test.com',
        role: 'buyer',
        profileCompleted: true,
      });

      const res = await appleLogin({ identityToken: signedToken, fullName: 'Apple User' });
      expect(res.token).toBeDefined();
      expect(res.onboardingCompleted).toBe(true);

      // Unknown kid -> 400
      vi.spyOn(axios, 'get').mockResolvedValue({ data: { keys: [] } });
      await expect(appleLogin({ identityToken: signedToken })).rejects.toMatchObject({ status: 400 });
    });
  });

  // ─── Password Reset, Email Verify, Role Selection & Phone OTP ───────────────

  describe('forgotPassword, resetPassword, verifyEmail, resendVerification & selectRole', () => {
    it('forgotPassword and resetPassword handle valid and invalid states', async () => {
      vi.spyOn(User, 'findOne').mockResolvedValue(null);
      await expect(forgotPassword({ email: 'no@test.com' })).rejects.toMatchObject({ status: 404 });

      const user = { email: 'u@test.com', save: vi.fn().mockResolvedValue(true) };
      vi.spyOn(User, 'findOne').mockResolvedValue(user);
      vi.spyOn(emailUtils, 'sendPasswordResetEmail').mockResolvedValue(true);

      const fp = await forgotPassword({ email: 'u@test.com' });
      expect(fp.message).toBe('Password reset email sent');
      expect(user.resetPasswordToken).toBeDefined();

      vi.spyOn(User, 'findOne').mockResolvedValue(null);
      await expect(resetPassword({ token: 'bad', password: 'new' })).rejects.toMatchObject({
        status: 400,
      });

      vi.spyOn(User, 'findOne').mockResolvedValue(user);
      const rp = await resetPassword({ token: 'valid', password: 'NewPassword123!' });
      expect(rp.message).toBe('Password updated successfully');
      expect(user.resetPasswordToken).toBeUndefined();
    });

    it('verifyEmail & resendVerification handle valid, missing, and already-verified users', async () => {
      vi.spyOn(User, 'findOne').mockResolvedValue(null);
      await expect(verifyEmail({ token: 'bad' })).rejects.toMatchObject({ status: 400 });

      const user = {
        _id: 'u_ver',
        name: 'Ver',
        email: 'ver@test.com',
        role: 'buyer',
        isVerified: false,
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(User, 'findOne').mockResolvedValue(user);
      const ve = await verifyEmail({ token: 'tok' });
      expect(ve.user.isVerified).toBe(true);
      expect(ve.token).toBeDefined();

      vi.spyOn(User, 'findOne').mockResolvedValue(null);
      await expect(resendVerification({ email: 'no@test.com' })).rejects.toMatchObject({
        status: 404,
      });

      vi.spyOn(User, 'findOne').mockResolvedValue({ isVerified: true });
      await expect(resendVerification({ email: 'v@test.com' })).rejects.toMatchObject({
        status: 400,
      });

      const unverified = { email: 'u@test.com', isVerified: false, save: vi.fn().mockResolvedValue(true) };
      vi.spyOn(User, 'findOne').mockResolvedValue(unverified);
      vi.spyOn(emailUtils, 'sendVerificationEmail').mockResolvedValue(true);
      const rs = await resendVerification({ email: 'u@test.com' });
      expect(rs.message).toBe('Verification email resent');
    });

    it('selectRole allows buyer/seller once and blocks invalid or duplicate role selection', async () => {
      await expect(selectRole({ userId: 'u1', role: 'admin' })).rejects.toMatchObject({ status: 400 });

      vi.spyOn(User, 'findById').mockResolvedValue(null);
      await expect(selectRole({ userId: 'u1', role: 'buyer' })).rejects.toMatchObject({ status: 404 });

      vi.spyOn(User, 'findById').mockResolvedValue({ role: 'seller' });
      await expect(selectRole({ userId: 'u1', role: 'buyer' })).rejects.toMatchObject({ status: 400 });

      const user = {
        _id: 'u1',
        name: 'B',
        email: 'b@test.com',
        role: 'none',
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(User, 'findById').mockResolvedValue(user);
      const res = await selectRole({ userId: 'u1', role: 'seller' });
      expect(res.user.role).toBe('seller');
    });

    it('sendPhoneOtp, verifyPhoneOtp, sendPhoneOtpLogin & verifyPhoneOtpLogin handle OTP flows', async () => {
      await expect(sendPhoneOtp({})).rejects.toMatchObject({ status: 400 });
      vi.spyOn(cryptoHelper, 'generateSecureOtp').mockReturnValue('123456');
      vi.spyOn(User, 'findOneAndUpdate').mockResolvedValue({});
      vi.spyOn(smsUtils, 'sendBulkSms').mockResolvedValue({ success: true });

      const sent = await sendPhoneOtp({ phone: '9876543210' });
      expect(sent.message).toContain('OTP sent');

      await expect(verifyPhoneOtp({})).rejects.toMatchObject({ status: 400 });
      vi.spyOn(User, 'findOne').mockResolvedValue(null);
      await expect(verifyPhoneOtp({ phone: '9876543210', code: '123456' })).rejects.toMatchObject({
        status: 404,
      });

      const phoneUser = {
        otp: '123456',
        otpExpire: Date.now() + 30000,
        phoneVerified: false,
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(User, 'findOne').mockResolvedValue(phoneUser);
      await expect(verifyPhoneOtp({ phone: '9876543210', code: '000000' })).rejects.toMatchObject({
        status: 400,
      });
      const verified = await verifyPhoneOtp({ phone: '9876543210', code: '123456' });
      expect(verified.message).toBe('Phone verified successfully');
      expect(phoneUser.phoneVerified).toBe(true);

      await expect(sendPhoneOtpLogin({})).rejects.toMatchObject({ status: 400 });
      vi.spyOn(User, 'findOne').mockResolvedValue(null);
      const createdLoginUser = {
        _id: 'u_phone',
        role: 'buyer',
        save: vi.fn().mockResolvedValue(true),
      };
      vi.spyOn(User, 'create').mockResolvedValue(createdLoginUser);
      const sentLogin = await sendPhoneOtpLogin({ phone: '9876543210' });
      expect(sentLogin.message).toBe('OTP sent via Bulk SMS');

      await expect(verifyPhoneOtpLogin({})).rejects.toMatchObject({ status: 400 });
      vi.spyOn(User, 'findOne').mockResolvedValue(createdLoginUser);
      createdLoginUser.otp = '123456';
      await expect(
        verifyPhoneOtpLogin({ phone: '9876543210', code: '999999' })
      ).rejects.toMatchObject({ status: 400 });

      const loginOk = await verifyPhoneOtpLogin({
        phone: '9876543210',
        code: '123456',
        name: 'Phone Buyer',
      });
      expect(loginOk.token).toBeDefined();
      expect(createdLoginUser.name).toBe('Phone Buyer');
    });
  });
});
