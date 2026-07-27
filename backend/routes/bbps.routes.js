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
import { protect, adminOnly } from '../middleware/auth.js';
import { validate } from '../middleware/validation.js';
import {
  billersQuerySchema,
  billerDetailQuerySchema,
  billFetchSchema,
  initiateBbpsPaymentSchema,
  verifyBbpsPaymentSchema,
  createBbpsQrSchema,
  getTransactionStatusSchema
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

// All routes below require authentication
// router.use(protect);

// ── Category & Biller (read from DB) ─────────────────────────────────────────
router.get('/categories', getCategories);
router.get('/billers/:service', validate({ params: billersQuerySchema }), getBillersByService);
router.get('/biller/:opid', validate({ params: billerDetailQuerySchema }), getBillerById);

// ── Bill Fetch (optional) ─────────────────────────────────────────────────────
router.post('/bill-fetch', validate({ body: billFetchSchema }), billFetch);

// ── Razorpay Checkout Flow ────────────────────────────────────────────────────
router.post('/initiate-payment', validate({ body: initiateBbpsPaymentSchema }), initiatePayment);
router.post('/verify-and-pay', validate({ body: verifyBbpsPaymentSchema }), verifyAndPay);

// ── QR Code Flow ──────────────────────────────────────────────────────────────
router.post('/create-qr', validate({ body: createBbpsQrSchema }), createBbpsQR);

// ── Status & History ──────────────────────────────────────────────────────────
router.get('/transaction/:order_id', validate({ params: getTransactionStatusSchema }), getTransactionStatus);
router.get('/my-transactions', getMyTransactions);

// ── Admin ─────────────────────────────────────────────────────────────────────
router.post('/admin/sync-categories', adminOnly, adminSyncCategories);
router.post('/admin/sync-billers', adminOnly, adminSyncBillers);
router.post('/admin/sync-details', adminOnly, adminSyncBillerDetails);

export default router;