/**
 * routes/bbps.routes.js
 * ---------------------
 * BBPS Bill Payment routes — Razorpay (card/UPI checkout) + QR Code payment.
 *
 * RAZORPAY CHECKOUT FLOW:
 *   1. POST /api/bbps/bill-fetch          → optional, fetch due amount
 *   2. POST /api/bbps/initiate-payment    → create Razorpay order
 *   3. POST /api/bbps/verify-and-pay      → verify + trigger KwikAPI
 *
 * QR CODE FLOW:
 *   1. POST /api/bbps/bill-fetch          → optional, fetch due amount
 *   2. POST /api/bbps/create-qr          → get QR image, user scans & pays
 *   3. Razorpay webhook fires automatically → KwikAPI payment triggered
 *   4. GET  /api/bbps/transaction/:id    → poll status
 */

import express from 'express';
import { protect, optionalAuth, adminOnly } from '../middleware/auth.js';
import { validate } from '../middleware/validation.js';
import {
  billersParamsSchema,
  billerDetailParamsSchema,
  billFetchBodySchema,
  initiateBbpsPaymentBodySchema,
  verifyBbpsPaymentBodySchema,
  createBbpsQrBodySchema,
  getTransactionStatusParamsSchema
} from '../schemas/bbps/index.js';
import {
  getCategories,
  getBillersByService,
  getBillerById,
  billFetch,
  initiatePayment,
  verifyAndPay,
  createBbpsQR,
  bbpsWebhook,
  getTransactionStatus,
  getMyTransactions,
  adminSyncCategories,
  adminSyncBillers,
  adminSyncBillerDetails,
} from '../controllers/bbps.controller.js';

const router = express.Router();

// ── Webhook (NO auth — called by Razorpay server) ────────────────────────────
// raw body parser must be set in index.js BEFORE this route
// app.use('/api/bbps/webhook', express.raw({ type: 'application/json' }));
router.post('/webhook', bbpsWebhook);

// ── Category & Biller (public/optional auth) ─────────────────────────────────
router.get('/categories', optionalAuth, getCategories);
router.get('/billers/:service', optionalAuth, validate({ params: billersParamsSchema }), getBillersByService);
router.get('/biller/:opid', optionalAuth, validate({ params: billerDetailParamsSchema }), getBillerById);

// ── Bill Fetch (optional auth) ────────────────────────────────────────────────
router.post('/bill-fetch', optionalAuth, validate({ body: billFetchBodySchema }), billFetch);

// ── Razorpay Checkout Flow (optional auth — no login required) ────────────────
router.post('/initiate-payment', optionalAuth, validate({ body: initiateBbpsPaymentBodySchema }), initiatePayment);
router.post('/verify-and-pay', optionalAuth, validate({ body: verifyBbpsPaymentBodySchema }), verifyAndPay);

// ── QR Code Flow (optional auth — no login required) ──────────────────────────
router.post('/create-qr', optionalAuth, validate({ body: createBbpsQrBodySchema }), createBbpsQR);

// ── Status & History ──────────────────────────────────────────────────────────
router.get('/transaction/:order_id', optionalAuth, validate({ params: getTransactionStatusParamsSchema }), getTransactionStatus);
router.get('/my-transactions', protect, getMyTransactions);

// ── Admin ─────────────────────────────────────────────────────────────────────
router.post('/admin/sync-categories', protect, adminOnly, adminSyncCategories);
router.post('/admin/sync-billers', protect, adminOnly, adminSyncBillers);
router.post('/admin/sync-details', protect, adminOnly, adminSyncBillerDetails);

export default router;
