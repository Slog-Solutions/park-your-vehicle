// backend/controllers/auth.js
import { validationResult } from 'express-validator';
import * as authService from '../services/auth.service.js';
import * as userService from '../services/user.service.js';
import { toOperatorSelfDTO } from '../utils/operatorDto.js';
import { logger } from '../utils/logger.js';

const DEFAULT_REFRESH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const parseDurationMs = (raw, fallbackMs = DEFAULT_REFRESH_COOKIE_MAX_AGE_MS) => {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw * 1000;
  if (typeof raw !== 'string') return fallbackMs;
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed) * 1000;
  const match = /^(\d+(?:\.\d+)?)\s*(ms|s|m|h|d|w)$/i.exec(trimmed);
  if (!match) return fallbackMs;
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = { ms: 1, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 };
  return Math.round(value * multipliers[unit]);
};

export const setRefreshTokenCookie = (res, refreshToken) => {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    maxAge: parseDurationMs(process.env.REFRESH_TOKEN_EXPIRES_IN, DEFAULT_REFRESH_COOKIE_MAX_AGE_MS),
    path: '/api/auth',
  });
};

const sendSessionResponse = (res, result) => {
  if (result?.refreshToken) {
    setRefreshTokenCookie(res, result.refreshToken);
  }
  return res.json(result);
};

// ==========================================
// AUTHENTICATION & OTP HANDLERS (authService)
// ==========================================

export const register = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    logger.info('Validation errors:', errors.array());
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { name, email, password } = req.body;
    const result = await authService.register({ name, email, password });
    return res.status(201).json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    logger.error('Registration error:', error);
    res.status(500).json({ message: 'Server error. Please try again later.' });
  }
};

export const sendPhoneOtp = async (req, res) => {
  try {
    const { phone } = req.body;
    const result = await authService.sendPhoneOtp({ phone });
    return res.json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    logger.error('OTP send error:', error);
    res.status(500).json({ message: 'Failed to send OTP' });
  }
};

export const verifyPhoneOtp = async (req, res) => {
  try {
    const { phone, code } = req.body;
    const result = await authService.verifyPhoneOtp({ phone, code });
    return res.json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    logger.error('Verify OTP error:', error);
    res.status(500).json({ message: 'OTP verification failed' });
  }
};

export const setOnlineStatus = async (req, res) => {
  try {
    const { online } = req.body;
    const result = await userService.setOnlineStatus({
      user: req.user,
      online,
    });
    return res.json(result);
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ message: err.message });
    }
    logger.error('setOnlineStatus error', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

export const verifyEmail = async (req, res) => {
  try {
    const { token } = req.params;
    const result = await authService.verifyEmail({ token });
    sendSessionResponse(res, result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    res.status(500).json({ message: 'Email verification failed' });
  }
};

export const resendVerification = async (req, res) => {
  try {
    const { email } = req.body;
    const result = await authService.resendVerification({ email });
    res.json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    res.status(500).json({ message: 'Could not send verification email' });
  }
};

export const login = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { email, password } = req.body;
    const result = await authService.login({ email, password });
    sendSessionResponse(res, result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    logger.error({ err: error, stack: error?.stack }, 'Login server error');
    res.status(500).json({ message: error?.message || 'Server error', error: error?.message });
  }
};

export const forgotPassword = async (req, res) => {
  try {
    const result = await authService.forgotPassword({
      email: req.body.email,
    });
    res.json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    logger.error(error);
    res.status(500).json({ message: 'Could not send password reset email' });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const result = await authService.resetPassword({
      token: req.params.token,
      password: req.body.password,
    });
    res.json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    res.status(500).json({ message: 'Could not reset password' });
  }
};

export const googleAuth = async (req, res) => {
  try {
    const { credential } = req.body;
    const result = await authService.googleAuth({ credential });
    sendSessionResponse(res, result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    res.status(500).json({ message: 'Google authentication failed' });
  }
};

export const firebaseLogin = async (req, res) => {
  try {
    const { token } = req.body;
    const result = await authService.firebaseLogin({ token });
    sendSessionResponse(res, result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        message: error.message,
        error: error.error || error.message,
      });
    }
    logger.error(error);
    res
      .status(401)
      .json({ message: 'Firebase login failed', error: error.message });
  }
};

export const sendPhoneOtpLogin = async (req, res) => {
  try {
    const { phone } = req.body;
    const result = await authService.sendPhoneOtpLogin({ phone });
    res.json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    logger.error('OTP Send Login Error:', error);
    res.status(500).json({ message: 'Failed to send OTP' });
  }
};

export const verifyPhoneOtpLogin = async (req, res) => {
  try {
    const { phone, code, name } = req.body;
    const result = await authService.verifyPhoneOtpLogin({ phone, code, name });
    sendSessionResponse(res, result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    logger.error('Verify OTP Login Error:', error);
    res.status(500).json({ message: 'OTP verification failed' });
  }
};

export const appleLogin = async (req, res) => {
  try {
    const { identityToken, email, fullName } = req.body;
    const result = await authService.appleLogin({
      identityToken,
      email,
      fullName,
    });
    sendSessionResponse(res, result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        success: error.success ?? false,
        message: error.message,
        error: error.error || error.message,
      });
    }
    logger.error('Apple Login Error:', error);
    res.status(400).json({
      success: false,
      message: 'Apple authentication failed',
      error: error.message,
    });
  }
};

export const selectRole = async (req, res) => {
  try {
    const { role } = req.body;
    const result = await authService.selectRole({
      userId: req.user._id,
      role,
    });
    return res.json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        success: error.success ?? false,
        message: error.message,
        error: error.error || error.message,
      });
    }
    logger.error('Select role error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to set role',
      error: error.message,
    });
  }
};

// ==========================================
// USER PROFILE & ONBOARDING HANDLERS (userService)
// ==========================================

export const operatorLogin = async (req, res) => {
  try {
    const { username, password } = req.body || {};
    const result = await authService.operatorLogin({ username, password });
    res.set('Cache-Control', 'no-store');
    return sendSessionResponse(res, result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message, ...(error.code && { code: error.code }) });
    }
    logger.error('Operator login error');
    return res.status(500).json({ message: 'Server error' });
  }
};

export const changeOperatorPassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    const result = await authService.changeOperatorPassword({
      operatorId: req.operator?._id,
      currentPassword,
      newPassword,
    });
    res.set('Cache-Control', 'no-store');
    return sendSessionResponse(res, result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message, ...(error.code && { code: error.code }) });
    }
    logger.error('Operator change-password error');
    return res.status(500).json({ message: 'Server error' });
  }
};

export const getMe = async (req, res) => {
  try {
    if (req.operator) {
      // Operators never receive the seller's document.
      return res.json({ user: toOperatorSelfDTO(req.operator, req.operatorSeller) });
    }
    // High-performance: req.user is already fetched and verified in the protect middleware
    if (req.user) {
      if (req.user.disabledUntil && new Date() > new Date(req.user.disabledUntil)) {
        User.findByIdAndUpdate(req.user._id, {
          isActive: true,
          disabledUntil: null,
          disabledAt: null,
          disableReason: null,
        }).catch(() => {});
        req.user.isActive = true;
      }
      return res.json(req.user);
    }
    const user = await userService.getMe({ userId: req.user?._id });
    res.json(user);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    res.status(500).json({ message: 'Server error' });
  }
};

export const updateProfile = async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id;
    const out = await userService.updateProfile({ userId, body: req.body });
    res.json(out);
  } catch (error) {
    if (error.status) {
      const payload = { message: error.message };
      if (error.success !== undefined) payload.success = error.success;
      return res.status(error.status).json(payload);
    }
    logger.error('updateProfile error:', error);
    res.status(500).json({ message: 'Could not update profile' });
  }
};

export const updatePhoneNumber = async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id;
    const { phone } = req.body;
    const result = await userService.updatePhoneNumber({ userId, phone });
    res.json(result);
  } catch (error) {
    if (error.status) {
      const payload = { message: error.message };
      if (error.success !== undefined) payload.success = error.success;
      return res.status(error.status).json(payload);
    }
    console.error('updatePhoneNumber error:', error);
    res.status(500).json({ success: false, message: 'Could not update phone number' });
  }
};

export const onBoarding = async (req, res) => {
  try {
    const userId = req.user._id;
    const result = await userService.onBoarding({
      userId,
      files: req.files,
      body: req.body,
    });
    return res.status(201).json(result);
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({
        success: err.success !== undefined ? err.success : false,
        message: err.message,
      });
    }
    logger.error('Onboarding Error:', err);
    return res.status(500).json({
      success: false,
      message: err.message || 'Server error',
    });
  }
};

export const acceptTerms = async (req, res) => {
  try {
    const userId = req.user._id;
    const result = await userService.acceptTerms({ userId });
    return res.json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    logger.error('acceptTerms error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const getMyOnboarding = async (req, res) => {
  try {
    const userId = req.user._id;
    const result = await userService.getMyOnboarding({ userId });
    return res.json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        success: error.success !== undefined ? error.success : false,
        message: error.message,
      });
    }
    res.status(500).json({ message: error.message });
  }
};

export const requestOnboardingUpdate = async (req, res) => {
  try {
    const userId = req.user._id;
    const result = await userService.requestOnboardingUpdate({
      userId,
      body: req.body,
    });
    return res.json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        success: error.success !== undefined ? error.success : false,
        message: error.message,
      });
    }
    res.status(500).json({ message: error.message });
  }
};

export const approveUpdateRequest = async (req, res) => {
  try {
    const { profileId } = req.params;
    const result = await userService.approveUpdateRequest({ profileId });
    res.json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    res.status(500).json({ message: error.message });
  }
};

export const deleteAccount = async (req, res) => {
  try {
    const userId = req.user._id;
    const result = await userService.deleteAccount({ userId });
    return res.json(result);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        success: error.success !== undefined ? error.success : false,
        message: error.message,
      });
    }
    logger.error('Delete account error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete account',
      error: error.message,
    });
  }
};


export const refreshTokenHandler = async (req, res) => {
  try {
    const incomingToken = req.cookies?.refreshToken || req.body?.refreshToken;
    const result = await authService.refreshSession(incomingToken);
    setRefreshTokenCookie(res, result.refreshToken);
    return res.status(200).json({
      success: true,
      token: result.accessToken,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });
  } catch (error) {
    return res.status(error.status || 401).json({ success: false, message: error.message });
  }
};

export const logout = async (req, res) => {
  try {
    if (req.user?._id) {
      await authService.revokeUserTokens(req.user._id);
    }
    res.clearCookie('refreshToken', { path: '/api/auth' });
    res.clearCookie('accessToken');
    return res.status(200).json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
