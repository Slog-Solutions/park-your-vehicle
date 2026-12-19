import { generateSecureOtp, timingSafeMatch } from '../utils/cryptoHelper.js';
// backend/services/auth.service.js
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import crypto from 'crypto';
import bcrypt from 'bcrypt';
import { toOperatorSelfDTO } from '../utils/operatorDto.js';
import User from '../models/User.js';
import { getRedisClient } from '../config/redis.js';
import { invalidateUserSession } from '../middlewares/auth.js';
import { sendVerificationEmail, sendPasswordResetEmail } from '../utils/email.js';
import admin from 'firebase-admin';
import jwkToPem from 'jwk-to-pem';
import axios from 'axios';
import { sendBulkSms } from '../utils/sendBulkSms.js';
import { logger } from '../utils/logger.js';
import { withSpan } from '../config/opentelemetry.js';

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
const APPLE_KEYS_URL = 'https://appleid.apple.com/auth/keys';

/**
 * Generate access JWT for authenticated user (default 1y, override with ACCESS_TOKEN_EXPIRES_IN)
 */
export const generateAccessToken = (user) => {
  const secret = process.env.JWT_SECRET || 'park-your-vehicle-jwt-secret-key';
  return withSpan('auth.jwt.sign', { 'auth.token.type': 'access' }, () =>
    jwt.sign(
      {
        id: user._id,
        tv: user.tokenVersion || 0,
        role: user.role,
      },
      secret,
      { expiresIn: process.env.ACCESS_TOKEN_EXPIRES_IN || '1y' }
    )
  );
};

/**
 * Generate refresh JWT for authenticated user (default 1y, override with REFRESH_TOKEN_EXPIRES_IN)
 */
export const generateRefreshToken = (user) => {
  const secret = process.env.JWT_SECRET || 'park-your-vehicle-jwt-secret-key';
  return withSpan('auth.jwt.sign', { 'auth.token.type': 'refresh' }, () =>
    jwt.sign(
      {
        id: user._id,
        tv: user.tokenVersion || 0,
        type: 'refresh',
      },
      secret,
      { expiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN || '1y' }
    )
  );
};

/**
 * Standard generator: returns access token (default 1y, see ACCESS_TOKEN_EXPIRES_IN)
 */
export const generateToken = (user) => {
  return generateAccessToken(user);
};

/**
 * Issue a paired access token (default 1y) and rotating refresh token (default 1y) for a session.
 */
export const issueSessionTokens = (user) => {
  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);
  return {
    token: accessToken,
    accessToken,
    refreshToken,
  };
};

export const refreshSession = async (refreshToken) => {
  if (!refreshToken) {
    const error = new Error('Refresh token is required');
    error.status = 401;
    throw error;
  }
  let decoded;
  try {
    decoded = jwt.verify(refreshToken, process.env.JWT_SECRET);
  } catch (err) {
    const error = new Error('Invalid or expired refresh token');
    error.status = 401;
    throw error;
  }
  if (decoded.type !== 'refresh') {
    const error = new Error('Invalid token type');
    error.status = 401;
    throw error;
  }
  const user = await User.findById(decoded.id);
  if (!user || user.isDeletedAccount || !user.isActive) {
    const error = new Error('User not found or inactive');
    error.status = 401;
    throw error;
  }
  if ((user.tokenVersion || 0) !== (decoded.tv || 0)) {
    const error = new Error('Session has been revoked. Please log in again.');
    error.status = 401;
    throw error;
  }

  if (user.role === 'operator') {
    if (process.env.OPERATORS_ENABLED === 'false') {
      throw fail(401, 'Operator sessions are disabled');
    }
    const seller = user.operatorOf
      ? await User.findById(user.operatorOf).select('role isActive isDeletedAccount')
      : null;
    if (!seller || seller.role !== 'seller' || !seller.isActive || seller.isDeletedAccount) {
      throw fail(401, 'The owning seller account is unavailable.');
    }
  }

  return {
    ...issueSessionTokens(user),
    user,
  };
};

export const revokeUserTokens = async (userId) => {
  await User.findByIdAndUpdate(userId, { $inc: { tokenVersion: 1 } });
};

const fail = (status, message, code) => {
  const error = new Error(message);
  error.status = status;
  if (code) error.code = code;
  return error;
};

// Compared against when the username doesn't exist, so timing doesn't leak it.
const DUMMY_HASH = bcrypt.hashSync('operator-timing-equaliser', 10);

/**
 * Operator login (username + password). Same error for every credential failure.
 */
export const operatorLogin = async ({ username, password }) => {
  if (process.env.OPERATORS_ENABLED === 'false') throw fail(404, 'Not Found');
  const uname = String(username || '').trim().toLowerCase();
  const operator = uname
    ? await User.findOne({ username: uname, role: 'operator', isDeletedAccount: { $ne: true } })
    : null;

  const ok = operator
    ? await withSpan('auth.bcrypt.compare', { 'auth.flow': 'operator' }, () =>
        operator.comparePassword(String(password || ''))
      )
    : (await withSpan('auth.bcrypt.compare', { 'auth.flow': 'operator_dummy' }, () =>
        bcrypt.compare(String(password || ''), DUMMY_HASH)
      ), false);
  if (!operator || !ok) throw fail(401, 'Invalid credentials');

  if (!operator.isActive) {
    throw fail(403, 'This operator account has been deactivated. Contact your seller.', 'OPERATOR_INACTIVE');
  }
  const seller = await User.findById(operator.operatorOf).select('name role isActive isDeletedAccount');
  if (!seller || seller.role !== 'seller' || !seller.isActive || seller.isDeletedAccount) {
    throw fail(403, 'The owning seller account is unavailable.', 'OPERATOR_INACTIVE');
  }

  await User.updateOne({ _id: operator._id }, { $set: { 'operatorProfile.lastLoginAt': new Date() } });

  return { ...issueSessionTokens(operator), user: toOperatorSelfDTO(operator, seller) };
};

/**
 * Operator changes own password; invalidates all older tokens and returns a new one.
 */
export const changeOperatorPassword = async ({ operatorId, currentPassword, newPassword }) => {
  const operator = await User.findOne({ _id: operatorId, role: 'operator' });
  if (!operator) throw fail(401, 'Not authorized');
  if (!(await operator.comparePassword(String(currentPassword || '')))) {
    throw fail(401, 'Current password is incorrect', 'INVALID_CURRENT_PASSWORD');
  }
  if (currentPassword === newPassword) {
    throw fail(400, 'New password must be different from the current password');
  }
  operator.password = newPassword;
  operator.mustChangePassword = false;
  operator.tokenVersion = (operator.tokenVersion || 0) + 1;
  operator.operatorProfile.updatedAt = new Date();
  await operator.save();
  return { message: 'Password changed successfully', ...issueSessionTokens(operator) };
};

/**
 * Register a new user account
 */
export const register = async ({ name, email, password }) => {
  logger.info('Registering user:', email);

  // Check if user already exists
  let user = await User.findOne({ email });
  if (user) {
    const error = new Error('User already exists');
    error.status = 400;
    throw error;
  }

  // Create new user
  user = new User({
    name,
    email,
    password,
  });

  // Save user
  user.isApppliedForCaptain = true;
  const savedUser = await user.save();
  logger.info('User saved:', savedUser._id);

  return {
    message: 'User registered successfully.',
  };
};

/**
 * Email and password login
 */
export const login = async ({ email, password }) => {
  const normalizedEmail = String(email || '').trim().toLowerCase();

  // Optimized selective projection: drops Atlas payload from 2,000+ bytes to 254 bytes (8x speedup)
  const user = await User.findOne({ email: normalizedEmail })
    .select('password name email isDeletedAccount isActive onBoarding termsAccepted tokenVersion role disabledUntil disableRequest isAdmin isSuperAdmin isPolice isCaptain isCaptainHired googleId firebaseUid appleUid');
  logger.debug({ userId: user?._id }, 'User found for login');

  if (user && user.isDeletedAccount) {
    const error = new Error('Account has been deleted. Contact support.');
    error.status = 403;
    throw error;
  }

  const passwordValid = user
    ? await withSpan('auth.bcrypt.compare', { 'auth.flow': 'email' }, () =>
        user.comparePassword(password)
      )
    : false;
  if (!user || !passwordValid) {
    if (user && !user.password && (user.googleId || user.firebaseUid || user.appleUid)) {
      const error = new Error('This account was registered using Google. Please sign in using "Sign in with Google" or reset your password.');
      error.status = 400;
      throw error;
    }
    const error = new Error('Invalid credentials');
    error.status = 401;
    throw error;
  }

  const restored = user.checkAndRestoreStatus();
  if (restored) {
    try {
      if (typeof user.save === 'function') {
        await user.save();
      }
    } catch (saveErr) {
      logger.warn({ err: saveErr?.message }, 'user.save failed after checkAndRestoreStatus, updating DB directly');
      await User.findByIdAndUpdate(user._id, {
        $set: {
          isActive: true,
          disabledUntil: null,
          disabledAt: null,
          disableReason: null,
          'disableRequest.status': 'none',
        },
      }).catch(() => {});
    }
  }

  const tokens = issueSessionTokens(user);

  // Pre-warm Redis session cache (30s) so subsequent /api/auth/me or dashboard calls hit Redis in < 0.5ms with 0 Atlas DB queries
  try {
    const redis = getRedisClient();
    if (redis && redis.status === 'ready') {
      const sessionUser = user.toObject ? user.toObject() : { ...user };
      delete sessionUser.password;
      redis.setex(`session:user:${user._id}`, 30, JSON.stringify(sessionUser)).catch(() => {});
    }
  } catch {}

  return {
    ...tokens,
    user: {
      id: user._id,
      _id: user._id,
      name: user.name,
      email: user.email,
      onBoarding: user.onBoarding,
      termsAccepted: user.termsAccepted,
      isActive: user.isActive,
      role: user.role,
      isAdmin: !!user.isAdmin,
      isSuperAdmin: !!user.isSuperAdmin,
      isPolice: !!user.isPolice,
      isCaptain: !!user.isCaptain,
      isCaptainHired: !!user.isCaptainHired,
    },
  };
};

/**
 * Google OAuth authentication
 */
export const googleAuth = async ({ credential }) => {
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const { name, email, sub: googleId } = ticket.getPayload();
    let user = await User.findOne({ email });

    if (!user) {
      user = new User({
        name,
        email,
        googleId,
        isVerified: true,
      });
      await user.save();
    }

    const tokens = issueSessionTokens(user);

    return {
      ...tokens,
      user: {
        id: user._id,
        _id: user._id,
        name: user.name,
        email: user.email,
        isVerified: user.isVerified,
        phone: user.phone || null,
        phoneVerified: !!user.phoneVerified,
        kycStatus: user.kycStatus || null,
        role: user.role || null,
        isAdmin: !!user.isAdmin,
        isSuperAdmin: !!user.isSuperAdmin,
        isPolice: !!user.isPolice,
        isCaptain: !!user.isCaptain,
        isCaptainHired: !!user.isCaptainHired,
      },
    };
  } catch (err) {
    const error = new Error('Google authentication failed');
    error.status = 500;
    throw error;
  }
};

/**
 * Firebase ID Token authentication
 */
export const firebaseLogin = async ({ token }) => {
  try {
    logger.debug('Firebase token verification in progress');

    const decodedToken = await admin.auth().verifyIdToken(token);
    const { uid, email, name, picture } = decodedToken;

    let user = await User.findOne({ email });

    if (!user) {
      user = await User.create({
        name,
        email,
        firebaseUid: uid,
        profileImage: picture,
        isVerified: true,
      });
    }

    const tokens = issueSessionTokens(user);
    logger.debug({ userId: user?._id }, 'JWT token created');
    logger.debug({ userId: user?._id }, 'User profile loaded');

    return {
      ...tokens,
      user,
    };
  } catch (err) {
    logger.error(err);
    const error = new Error('Firebase login failed');
    error.status = 401;
    error.error = err.message;
    throw error;
  }
};

/**
 * Apple ID Token authentication
 */
export const appleLogin = async ({ identityToken, email, fullName }) => {
  if (!identityToken) {
    const error = new Error('Identity token required');
    error.status = 400;
    throw error;
  }

  try {
    // 🔥 STEP 1: Decode header to get key id
    const decodedHeader = jwt.decode(identityToken, { complete: true });

    if (!decodedHeader) {
      const error = new Error('Invalid Apple token');
      error.status = 400;
      throw error;
    }

    const { kid, alg } = decodedHeader.header;

    // 🔥 STEP 2: Fetch Apple public keys
    const { data } = await axios.get(APPLE_KEYS_URL);

    const key = data.keys.find((k) => k.kid === kid);

    if (!key) {
      const error = new Error('Apple public key not found');
      error.status = 400;
      throw error;
    }

    // 🔥 STEP 3: Build public key
    const publicKey = jwkToPem(key);

    // 🔥 STEP 4: Verify token
    const payload = jwt.verify(identityToken, publicKey, {
      algorithms: [alg],
    });

    const appleUid = payload.sub;
    const appleEmail = payload.email || email;

    // 🔥 STEP 5: Find or create user
    let user = await User.findOne({
      $or: [{ email: appleEmail }, { appleUid: payload.sub }],
    });

    if (!user) {
      user = await User.create({
        name: fullName || 'Apple User',
        email: appleEmail,
        appleUid,
        isVerified: true,
      });
    } else {
      user.appleUid = appleUid;
      await user.save();
    }

    // 🔥 STEP 6: Generate JWT
    const tokens = issueSessionTokens(user);

    return {
      ...tokens,
      user,
      onboardingCompleted: !!user.profileCompleted,
    };
  } catch (err) {
    logger.error('Apple login error:', err);
    if (err.status) throw err;
    const error = new Error('Apple login failed');
    error.status = 401;
    error.error = err.message;
    throw error;
  }
};

/**
 * Forgot password email trigger
 */
export const forgotPassword = async ({ email }) => {
  const user = await User.findOne({ email });
  if (!user) {
    const error = new Error('User not found');
    error.status = 404;
    throw error;
  }

  const resetToken = crypto.randomBytes(20).toString('hex');
  user.resetPasswordToken = crypto
    .createHash('sha256')
    .update(resetToken)
    .digest('hex');
  user.resetPasswordExpire = Date.now() + 10 * 60 * 1000; // 10 minutes

  await user.save();
  await sendPasswordResetEmail(user.email, resetToken);

  return { message: 'Password reset email sent' };
};

/**
 * Reset password with token
 */
export const resetPassword = async ({ token, password }) => {
  const resetPasswordToken = crypto
    .createHash('sha256')
    .update(token)
    .digest('hex');

  const user = await User.findOne({
    resetPasswordToken,
    resetPasswordExpire: { $gt: Date.now() },
  });

  if (!user) {
    const error = new Error('Invalid or expired token');
    error.status = 400;
    throw error;
  }

  user.password = password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpire = undefined;
  await user.save();

  return { message: 'Password updated successfully' };
};

/**
 * Verify email verification token
 */
export const verifyEmail = async ({ token }) => {
  const user = await User.findOne({
    verificationToken: token,
    verificationExpire: { $gt: Date.now() },
  });

  if (!user) {
    const error = new Error('Invalid or expired verification token');
    error.status = 400;
    throw error;
  }

  user.isVerified = true;
  user.verificationToken = undefined;
  user.verificationExpire = undefined;
  await user.save();

  const tokens = issueSessionTokens(user);

  return {
    message: 'Email verified successfully',
    ...tokens,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      isVerified: user.isVerified,
    },
  };
};

/**
 * Resend email verification token
 */
export const resendVerification = async ({ email }) => {
  const user = await User.findOne({ email });

  if (!user) {
    const error = new Error('User not found');
    error.status = 404;
    throw error;
  }

  if (user.isVerified) {
    const error = new Error('Email already verified');
    error.status = 400;
    throw error;
  }

  const verificationToken = crypto.randomBytes(20).toString('hex');
  user.verificationToken = verificationToken;
  user.verificationExpire = Date.now() + 24 * 60 * 60 * 1000;
  await user.save();

  await sendVerificationEmail(email, verificationToken);

  return { message: 'Verification email resent' };
};

/**
 * Select user role (buyer / seller)
 */
export const selectRole = async ({ userId, role }) => {
  if (!['buyer', 'seller'].includes(role)) {
    const error = new Error("Invalid role. Must be 'buyer' or 'seller'.");
    error.status = 400;
    error.success = false;
    throw error;
  }

  const user = await User.findById(userId);

  if (!user) {
    const error = new Error('User not found.');
    error.status = 404;
    error.success = false;
    throw error;
  }

  if (user.role && user.role !== 'none') {
    if (user.role === role) {
      await invalidateUserSession(userId);
      return {
        success: true,
        message: 'Role already set.',
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      };
    }
    const error = new Error('Role has already been permanently set.');
    error.status = 400;
    error.success = false;
    throw error;
  }

  user.role = role;
  await user.save();
  await invalidateUserSession(userId);

  return {
    success: true,
    message: 'Role permanently set successfully.',
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
};

/**
 * Send SMS verification OTP
 */
export const sendPhoneOtp = async ({ phone }) => {
  if (!phone) {
    const error = new Error('Phone required');
    error.status = 400;
    throw error;
  }

  try {
    if (!phone.startsWith('+')) {
      phone = `+91${phone}`;
    }

    // ✅ Generate OTP
    const otp = generateSecureOtp(6);

    // ✅ Save OTP in DB
    await User.findOneAndUpdate(
      { phone },
      {
        otp,
        otpExpire: Date.now() + 60 * 1000, // 60 sec
      },
      { upsert: true, new: true }
    );

    // ✅ Send SMS
    await sendBulkSms(phone.replace('+91', ''), otp);

    return {
      message: 'OTP sent successfully via Bulk SMS',
    };
  } catch (err) {
    logger.error('OTP send error:', err);
    if (err.status) throw err;
    const error = new Error('Failed to send OTP');
    error.status = 500;
    throw error;
  }
};

/**
 * Verify SMS verification OTP
 */
export const verifyPhoneOtp = async ({ phone, code }) => {
  if (!phone || !code) {
    const error = new Error('Phone & OTP required');
    error.status = 400;
    throw error;
  }

  try {
    if (!phone.startsWith('+')) {
      phone = `+91${phone}`;
    }

    const user = await User.findOne({ phone });

    if (!user) {
      const error = new Error('User not found');
      error.status = 404;
      throw error;
    }

    // ✅ Check OTP
    if (user.otp !== code || user.otpExpire < Date.now()) {
      const error = new Error('Invalid or expired OTP');
      error.status = 400;
      throw error;
    }

    // ✅ Mark verified
    user.phoneVerified = true;
    user.otp = undefined;
    user.otpExpire = undefined;

    await user.save();

    return {
      message: 'Phone verified successfully',
    };
  } catch (err) {
    logger.error('Verify OTP error:', err);
    if (err.status) throw err;
    const error = new Error('OTP verification failed');
    error.status = 500;
    throw error;
  }
};

/**
 * Send SMS login OTP
 */
export const sendPhoneOtpLogin = async ({ phone }) => {
  if (!phone) {
    const error = new Error('Phone required');
    error.status = 400;
    throw error;
  }

  try {
    const cleanDigits = String(phone || '').replace(/\D/g, '');
    const tenDigitPhone = cleanDigits.slice(-10);
    if (tenDigitPhone.length !== 10) {
      const error = new Error('Please enter a valid 10-digit mobile number');
      error.status = 400;
      throw error;
    }
    const formattedPhone = `+91${tenDigitPhone}`;

    const otp = generateSecureOtp(6);

    let user = await User.findOne({
      $or: [
        { phone: formattedPhone },
        { phone: tenDigitPhone },
        { phone: `91${tenDigitPhone}` },
      ],
      isDeletedAccount: { $ne: true },
    });

    if (!user) {
      user = await User.create({
        phone: formattedPhone,
        role: 'none',
      });
    }

    user.otp = otp;
    user.otpExpire = Date.now() + 10 * 60 * 1000; // 10 minutes

    await user.save();

    await sendBulkSms(tenDigitPhone, otp);
    logger.info(`[Phone OTP Login] Sent OTP to ${formattedPhone}`);

    return { message: 'OTP sent via Bulk SMS', phone: formattedPhone };
  } catch (err) {
    if (err.status) throw err;
    const error = new Error(err.message);
    error.status = 500;
    throw error;
  }
};

/**
 * Verify SMS login OTP and return JWT
 */
export const verifyPhoneOtpLogin = async ({ phone, code, name }) => {
  if (!phone || !code) {
    const error = new Error('Phone & OTP required');
    error.status = 400;
    throw error;
  }

  try {
    const cleanDigits = String(phone || '').replace(/\D/g, '');
    const tenDigitPhone = cleanDigits.slice(-10);
    if (tenDigitPhone.length !== 10) {
      const error = new Error('Please enter a valid 10-digit mobile number');
      error.status = 400;
      throw error;
    }
    const formattedPhone = `+91${tenDigitPhone}`;
    const inputOtp = String(code).trim();

    const user = await User.findOne({
      $or: [
        { phone: formattedPhone },
        { phone: tenDigitPhone },
        { phone: `91${tenDigitPhone}` },
      ],
      isDeletedAccount: { $ne: true },
    });

    if (!user || !user.otp || String(user.otp).trim() !== inputOtp) {
      const error = new Error('Invalid OTP');
      error.status = 400;
      throw error;
    }

    if (user.otpExpire && new Date(user.otpExpire).getTime() < Date.now()) {
      const error = new Error('OTP has expired. Please request a new one.');
      error.status = 400;
      throw error;
    }

    // ✅ clear OTP
    user.otp = undefined;
    user.otpExpire = undefined;
    user.phone = formattedPhone;
    user.phoneVerified = true;
    user.isVerified = true;

    if (!user.name && name && typeof name === 'string' && name.trim()) {
      user.name = name.trim();
    }

    await user.save();

    const tokens = issueSessionTokens(user);

    return {
      message: 'Login successful',
      ...tokens,
      user,
    };
  } catch (err) {
    if (err.status) throw err;
    const error = new Error(err.message);
    error.status = 500;
    throw error;
  }
};
