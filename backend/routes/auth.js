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
import { validate } from '../middleware/validation.js';
import {
  registerSchema,
  loginSchema,
  googleAuthSchema,
  firebaseLoginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  resendVerificationSchema,
  setOnlineStatusSchema,
  updateProfileSchema,
  sendPhoneOtpSchema,
  verifyPhoneOtpSchema,
  onboardingSchema,
  selectRoleSchema,
  saveDeviceSchema
} from '../schemas/auth/index.js';
import { acceptTerms, appleLogin, deleteAccount, getMyOnboarding, onBoarding, requestOnboardingUpdate, sendPhoneOtpLogin, updateProfile, verifyPhoneOtpLogin } from '../controllers/auth.js';
import { sendPhoneOtp, verifyPhoneOtp } from '../controllers/auth.js';
import {
  register,
  login,
  googleAuth,
  getMe,
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendVerification,
  setOnlineStatus,
  firebaseLogin,
  selectRole
} from '../controllers/auth.js';
import { protect } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import { saveDeviceToken } from '../services/NotificationService.js';
import OneSignalService from '../services/OneSignalService.js';

const router = express.Router();

router.post('/register', validate({ body: registerSchema }), register);
router.post('/login', validate({ body: loginSchema }), login);
router.post('/google', validate({ body: googleAuthSchema }), googleAuth);
router.post('/firebase-login', validate({ body: firebaseLoginSchema }), firebaseLogin);
router.get('/me', protect, getMe);
router.post('/forgot-password', validate({ body: forgotPasswordSchema }), forgotPassword);
router.post('/reset-password/:token', validate({ body: resetPasswordSchema.shape.body, params: resetPasswordSchema.shape.params }), resetPassword);
router.get('/verify-email/:token', validate({ params: verifyEmailSchema.shape.params }), verifyEmail);
router.post('/resend-verification', validate({ body: resendVerificationSchema }), resendVerification);
router.patch('/online', protect, validate({ body: setOnlineStatusSchema }), setOnlineStatus);
router.patch('/me', protect, validate({ body: updateProfileSchema }), updateProfile);
router.post('/send-phone-otp', protect, validate({ body: sendPhoneOtpSchema }), sendPhoneOtp);
router.post('/verify-phone-otp', protect, validate({ body: verifyPhoneOtpSchema }), verifyPhoneOtp);
router.post('/send-otp-login', validate({ body: sendPhoneOtpSchema }), sendPhoneOtpLogin);
router.post('/verify-phone-otp-login', validate({ body: verifyPhoneOtpSchema }), verifyPhoneOtpLogin);

router.post(
  "/onboarding",
  protect,
  upload.fields([{ name: "aadharFront", maxCount: 1 },{ name: "aadharBack", maxCount: 1 },{ name: "picture", maxCount: 1 }]),
  validate({ body: onboardingSchema }),
  onBoarding
);
router.get('/get-onboarding', protect, getMyOnboarding);
router.post("/onboarding/request-update", protect, validate({ body: onboardingSchema }), requestOnboardingUpdate);
router.post("/accepet-term", protect, acceptTerms);
router.post("/apple-login", appleLogin);
router.delete("/delete-account", protect, deleteAccount);
router.post('/select-role', protect, validate({ body: selectRoleSchema }), selectRole);

// ✅ Save device info (FCM + OneSignal)
router.post("/save-device", protect, validate({ body: saveDeviceSchema }), saveDeviceToken);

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
    console.error(err);
    return res.status(500).json({ error: err.message });
  }
});

export default router;

