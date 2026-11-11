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
import { protect, optionalAuth, adminOnly } from '../middlewares/auth.js';
import { cacheMiddleware } from '../middlewares/cache.js';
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

// ── Category & Biller (public/optional auth — cached for 1 hour) ───────────────
router.get('/categories', optionalAuth, cacheMiddleware(3600, { prefix: 'bbps:categories' }), getCategories);
router.get('/billers/:service', optionalAuth, cacheMiddleware(3600, { prefix: 'bbps:billers' }), getBillersByService);
router.get('/biller/:opid', optionalAuth, cacheMiddleware(3600, { prefix: 'bbps:biller' }), getBillerById);

// ── Bill Fetch (optional auth) ────────────────────────────────────────────────
router.post('/bill-fetch', optionalAuth, billFetch);

// ── Razorpay Checkout Flow (optional auth — no login required) ────────────────
router.post('/initiate-payment', optionalAuth, initiatePayment);
router.post('/verify-and-pay', optionalAuth, verifyAndPay);

// ── QR Code Flow (optional auth — no login required) ──────────────────────────
router.post('/create-qr', optionalAuth, createBbpsQR);

// ── Status & History ──────────────────────────────────────────────────────────
router.get('/transaction/:order_id', optionalAuth, getTransactionStatus);
router.get('/my-transactions', protect, getMyTransactions);

// ── Admin ─────────────────────────────────────────────────────────────────────
router.post('/admin/sync-categories', protect, adminOnly, adminSyncCategories);
router.post('/admin/sync-billers', protect, adminOnly, adminSyncBillers);
router.post('/admin/sync-details', protect, adminOnly, adminSyncBillerDetails);

export default router;
