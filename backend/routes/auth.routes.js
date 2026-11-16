/**
 * @openapi
 * tags:
 *   - name: Auth
 *     description: User authentication and account management
 *
 * /api/auth/register:
 *   post:
 *     tags: [Auth]
 *     summary: Register a new user account
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/AuthRegisterRequest'
 *     responses:
 *       201:
 *         description: User registered successfully
 *       400:
 *         description: Validation error
 *
 * /api/auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Login and get JWT token
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/AuthLoginRequest'
 *     responses:
 *       200:
 *         description: Login success, returns JWT token
 *
 * /api/auth/me:
 *   get:
 *     tags: [Auth]
 *     summary: Get authenticated user profile
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Authenticated user object
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/User'
 */


import express from 'express';
import { body } from 'express-validator';
 // use your auth middleware
import { acceptTerms, appleLogin, deleteAccount, getMyOnboarding, onBoarding, requestOnboardingUpdate, sendPhoneOtpLogin, updateProfile, updatePhoneNumber, verifyPhoneOtpLogin } from '../controllers/auth.controller.js';
import { sendPhoneOtp, verifyPhoneOtp } from '../controllers/auth.controller.js';
import {
  register,
  refreshTokenHandler,
  logout,
  login,
  googleAuth,
  getMe,
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendVerification,
  setOnlineStatus,
  firebaseLogin,
  selectRole,
  operatorLogin,
  changeOperatorPassword
} from '../controllers/auth.controller.js';
import { protect } from '../middlewares/auth.js';
import { upload } from '../middlewares/upload.js';
import { saveDeviceToken } from '../services/NotificationService.js';
import OneSignalService from '../services/OneSignalService.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

router.post(
  '/register',
  [
    body('name').notEmpty().withMessage('Name is required'),
    body('email').isEmail().withMessage('Please include a valid email'),
    body('password')
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters'),
  ],
  register
);

router.post(
  '/login',
  [
    body('email').isEmail().withMessage('Please include a valid email'),
    body('password').exists().withMessage('Password is required'),
  ],
  login
);

// Operator (seller-managed staff) auth — username + password only
router.post('/operator/login', operatorLogin);
router.post('/operator/change-password', protect, changeOperatorPassword);

router.post('/google', googleAuth);
router.post('/firebase-login',firebaseLogin)
router.get('/me', protect, getMe);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password/:token', resetPassword);
router.get('/verify-email/:token', verifyEmail);
router.post('/resend-verification', resendVerification);
router.patch('/online', protect, setOnlineStatus);
router.patch('/me', protect, updateProfile);
router.patch('/phone', protect, updatePhoneNumber);
router.put('/phone', protect, updatePhoneNumber);
router.post('/send-phone-otp',protect,  sendPhoneOtp);
router.post('/verify-phone-otp', protect, verifyPhoneOtp);
// Phone OTP login routes (supports multiple common aliases)
router.post('/send-otp-login', sendPhoneOtpLogin);
router.post('/send-phone-otp-login', sendPhoneOtpLogin);
router.post('/verify-phone-otp-login', verifyPhoneOtpLogin);
router.post('/verify-otp-login', verifyPhoneOtpLogin);

router.post("/onboarding",protect,upload.fields([{ name: "aadharFront", maxCount: 1 },{ name: "aadharBack", maxCount: 1 },{ name: "picture", maxCount: 1 }]),onBoarding);
router.get('/get-onboarding',protect,getMyOnboarding)
router.post("/onboarding/request-update", protect, requestOnboardingUpdate);
router.post("/accepet-term",protect,acceptTerms)
router.post("/apple-login", appleLogin);
router.delete("/delete-account", protect, deleteAccount);
router.post('/select-role', protect, selectRole);


// ✅ Save device info (FCM + OneSignal)
router.post("/save-device", protect, saveDeviceToken);

router.get("/test-onesignal", async (req, res) => {
  try {
    const playerId = "a6b580e3-575b-4228-932e-5494efeb4a63";

    const result = await OneSignalService.sendToUsers(
      [playerId],
      "Local Test 🚀",
      "Notification from backend working!"
    );

    return res.json({
      success: true,
      result
    });

  } catch (err) {
    logger.error(err);
    return res.status(500).json({ error: err.message });
  }
});

router.post('/refresh-token', refreshTokenHandler);
router.post('/logout', protect, logout);

export default router;

