/**
 * routes/recharge.routes.js
 * -------------------------
 * Mobile Prepaid and DTH recharge routes.
 *
 * MOBILE FLOW (in order):
 *  1. POST /api/recharge/mobile/detect-operator  → detect operator from mobile number
 *  2. GET  /api/recharge/mobile/plans            → get plans from DB (opid + circle_code)
 *  3. POST /api/recharge/mobile/initiate         → create Razorpay order
 *  4. POST /api/recharge/mobile/verify-and-pay   → verify payment + trigger KwikAPI
 *
 * DTH FLOW (in order):
 *  1. GET  /api/recharge/dth/operators           → list DTH operators from DB
 *  2. GET  /api/recharge/dth/plans/:opid         → get plans from DB
 *  3. POST /api/recharge/dth/initiate            → create Razorpay order
 *  4. POST /api/recharge/dth/verify-and-pay      → verify payment + trigger KwikAPI
 *
 * SHARED:
 *  GET  /api/recharge/transaction/:order_id      → poll status
 *  GET  /api/recharge/my-transactions            → user history
 */

import express from 'express';
import { protect, optionalAuth, adminOnly } from '../middleware/auth.js';
import { validate } from '../middleware/validation.js';
import {
  detectOperatorBodySchema,
  mobilePlansQuerySchema,
  initiateMobileRechargeBodySchema,
  verifyMobileRechargeBodySchema,
  dthPlansParamsSchema,
  initiateDthRechargeBodySchema,
  verifyDthRechargeBodySchema,
  getRechargeTransactionStatusParamsSchema
} from '../schemas/recharge/index.js';
import {
  mobileDetectOperator,
  getMobilePlans,
  mobileInitiatePayment,
  mobileVerifyAndPay,
  getDthOperators,
  getDthPlans,
  dthInitiatePayment,
  dthVerifyAndPay,
  getRechargeTransactionStatus,
  getMyRechargeTransactions,
  adminSyncRechargeOperators,
  adminSyncMobilePlans,
  adminSyncDthPlans,
} from '../controllers/recharge.controller.js';

const router = express.Router();

// ── Mobile Prepaid ────────────────────────────────────────────────────────────
// Body: { mobile }
router.post('/mobile/detect-operator', optionalAuth, validate({ body: detectOperatorBodySchema }), mobileDetectOperator);

// Query: ?opid=1617&circle_code=4
router.get('/mobile/plans', optionalAuth, validate({ query: mobilePlansQuerySchema }), getMobilePlans);

// Body: { mobile, opid, circle_code, amount, plan_type?, plan_desc?, plan_validity? }
router.post('/mobile/initiate', optionalAuth, validate({ body: initiateMobileRechargeBodySchema }), mobileInitiatePayment);

// Body: { razorpay_order_id, razorpay_payment_id, razorpay_signature, order_id }
router.post('/mobile/verify-and-pay', optionalAuth, validate({ body: verifyMobileRechargeBodySchema }), mobileVerifyAndPay);

// ── DTH (optional auth — no login required) ───────────────────────────────────
router.get('/dth/operators', optionalAuth, getDthOperators);

// Params: :opid
router.get('/dth/plans/:opid', optionalAuth, validate({ params: dthPlansParamsSchema }), getDthPlans);

// Body: { subscriber_id, opid, amount, plan_type?, plan_desc?, plan_validity? }
router.post('/dth/initiate', optionalAuth, validate({ body: initiateDthRechargeBodySchema }), dthInitiatePayment);

// Body: { razorpay_order_id, razorpay_payment_id, razorpay_signature, order_id }
router.post('/dth/verify-and-pay', optionalAuth, validate({ body: verifyDthRechargeBodySchema }), dthVerifyAndPay);

// ── Shared ────────────────────────────────────────────────────────────────────
router.get('/transaction/:order_id', optionalAuth, validate({ params: getRechargeTransactionStatusParamsSchema }), getRechargeTransactionStatus);

// Query: ?service_type=Prepaid&status=SUCCESS&page=1&limit=20
router.get('/my-transactions', protect, getMyRechargeTransactions);

// ── Admin ─────────────────────────────────────────────────────────────────────
router.post('/admin/sync-operators', protect, adminOnly, adminSyncRechargeOperators);
router.post('/admin/sync-mobile-plans', protect, adminOnly, adminSyncMobilePlans);
router.post('/admin/sync-dth-plans', protect, adminOnly, adminSyncDthPlans);

export default router;
