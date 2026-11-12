import { timingSafeMatch } from '../utils/cryptoHelper.js';
import { clearCachePattern } from '../middlewares/cache.js';
/**
 * bbps.controller.js
 * ------------------
 * BBPS Bill Payment — Razorpay + QR Payment flow.
 *
 * TWO PAYMENT METHODS:
 *
 * A) RAZORPAY CHECKOUT (card/UPI/netbanking):
 *   1. POST /bbps/bill-fetch          → optional, get due amount
 *   2. POST /bbps/initiate-payment    → create Razorpay order
 *   3. POST /bbps/verify-and-pay      → verify sig + trigger KwikAPI
 *
 * B) QR CODE (UPI QR scan):
 *   1. POST /bbps/bill-fetch          → optional, get due amount
 *   2. POST /bbps/create-qr           → create Razorpay UPI QR
 *   3. Webhook auto-triggers KwikAPI  → /api/bbps/webhook (Razorpay calls this)
 *   4. GET  /bbps/transaction/:id     → poll / socket event fires on completion
 */

import crypto from 'crypto';
import { webhookBodySchema } from '../schemas/payment/index.js';
import razorpay from '../config/razorpay.js';
import BbpsCategory from '../models/BbpsCategory.js';
import BbpsBiller from '../models/BbpsBiller.js';
import BbpsTransaction from '../models/BbpsTransaction.js';
import {
  syncServiceCategories,
  syncBillerList,
  syncBillerDetails,
  fetchAndCacheBillerDetails,
  fetchBill,
  payBill,
  fetchTransactionStatus,
  generateOrderId,
  ALLOWED_SERVICES,
} from '../services/bbps.service.js';
import { logger } from '../utils/logger.js';
import {
  billCacheKey,
  getOrFetchBill,
  bustBillCache,
  wasBillerDetailsFetchedRecently,
  markBillerDetailsFetched,
} from '../services/bbpsCache.service.js';


// ─── CATEGORY ─────────────────────────────────────────────────────────────────

export async function getCategories(req, res) {
  try {
    const categories = await BbpsCategory.find({ is_active: true })
      .select('service_name total_operators last_synced_at')
      .sort({ service_name: 1 })
      .lean();
    return res.json({ success: true, total: categories.length, categories });
  } catch (err) {
    logger.error('[BBPS] getCategories error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch categories' });
  }
}

// ─── BILLERS ──────────────────────────────────────────────────────────────────

export async function getBillersByService(req, res) {
  try {
    const { service } = req.params;
    const matched = ALLOWED_SERVICES.find((s) => s.toLowerCase() === service.toLowerCase());
    if (!matched) {
      return res.status(400).json({ success: false, message: `Service '${service}' is not supported` });
    }
    const billers = await BbpsBiller.find({ service_type: matched, is_active: true })
      .select('opid operator_name service_type bill_fetch_supported amount_minimum amount_maximum parameters description')
      .sort({ operator_name: 1 })
      .lean();
    return res.json({ success: true, service: matched, total: billers.length, billers });
  } catch (err) {
    logger.error('[BBPS] getBillersByService error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch billers' });
  }
}

export async function getBillerById(req, res) {
  try {
    let biller = await BbpsBiller.findOne({ opid: req.params.opid, is_active: true }).lean();
    if (!biller) return res.status(404).json({ success: false, message: 'Biller not found' });

    // On-demand sync: details not fetched yet or parameters empty
    // Fetch live from KwikAPI + cache in DB
    // Next user hitting same opid gets from DB instantly
    // Empty parameters can be genuine (biller has none) — Redis marker stops us
    // re-fetching those from KwikAPI on every request
    const needsFetch = !biller.details_fetched ||
      (!biller.parameters?.length && !(await wasBillerDetailsFetchedRecently(req.params.opid)));

    if (needsFetch) {
      logger.info(`[BBPS] On-demand fetch for opid ${req.params.opid}`);
      const updated = await fetchAndCacheBillerDetails(req.params.opid);
      if (updated) {
        biller = updated;
        await markBillerDetailsFetched(req.params.opid);
      }
    }

    return res.json({ success: true, biller });
  } catch (err) {
    logger.error('[BBPS] getBillerById error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch biller' });
  }
}

// ─── BILL FETCH ───────────────────────────────────────────────────────────────

export async function billFetch(req, res) {
  try {
    const { opid, consumer_number, mobile, ...optParams } = req.body;

    if (!opid || !consumer_number) {
      return res.status(400).json({ success: false, message: 'opid and consumer_number are required' });
    }

    const biller = await BbpsBiller.findOne({ opid, is_active: true }).lean();
    if (!biller) return res.status(404).json({ success: false, message: 'Biller not found in DB' });

    if (!biller.bill_fetch_supported) {
      return res.status(400).json({
        success: false,
        message: 'This biller does not support automatic bill fetch. Please enter amount manually.',
        bill_fetch_supported: false,
      });
    }

    // Serve from Redis when we already have this bill; KwikAPI is only hit on a cache miss
    const cacheKey = billCacheKey({ opid, number: consumer_number, ...optParams });
    const { result, cached } = await getOrFetchBill(cacheKey, () => {
      const order_id = generateOrderId();
      // Clean and validate customer mobile number (required by KwikAPI validation)
      let cleanMobile = mobile || req.user?.phone || '9876543210';
      cleanMobile = String(cleanMobile).replace(/\D/g, '');
      if (cleanMobile.length > 10) cleanMobile = cleanMobile.slice(-10);
      if (cleanMobile.length < 10) cleanMobile = '9876543210';

      return fetchBill({
        opid,
        number: consumer_number,
        order_id,
        amount: 1,
        mobile: cleanMobile,
        ...optParams,
      });
    });
    logger.info(`[BBPS] bill-fetch cache ${cached ? 'HIT' : 'MISS'} for opid ${opid}`);

    if (result?.status !== 'SUCCESS') {
      return res.status(400).json({
        success: false,
        message: result?.message || 'Bill fetch failed',
        provider_response: result,
      });
    }

    return res.json({
      success: true,
      bill_fetch_supported: true,
      data: {
        due_amount: result.due_amount,
        due_date: result.due_date,
        customer_name: result.customer_name,
        bill_number: result.bill_number,
        bill_date: result.bill_date,
        bill_period: result.bill_period,
        ref_id: result.ref_id,
        provider: result.provider,
        service: result.service,
        additional: result.Additional,
      },
      ref_id: result.ref_id,
    });
  } catch (err) {
    logger.error('[BBPS] billFetch error:', err);
    return res.status(500).json({ success: false, message: 'Bill fetch failed', error: err.message });
  }
}

// ─── METHOD A: RAZORPAY CHECKOUT ──────────────────────────────────────────────

export async function initiatePayment(req, res) {
  try {
    const {
      opid, consumer_number, amount, mobile, refrence_id,
      opt1, opt2, opt3, opt4, opt5, opt6, opt7, opt8, opt9, opt10,
    } = req.body;

    if (!opid || !consumer_number || !amount) {
      return res.status(400).json({ success: false, message: 'opid, consumer_number and amount are required' });
    }
    if (isNaN(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid amount' });
    }

    const biller = await BbpsBiller.findOne({ opid, is_active: true }).lean();
    if (!biller) return res.status(404).json({ success: false, message: 'Biller not found' });

    if (biller.biller_status !== 'on' || biller.status !== '1') {
      return res.status(400).json({ success: false, message: `${biller.operator_name} is currently unavailable` });
    }

    const minAmt = Number(biller.amount_minimum || 1);
    const maxAmt = Number(biller.amount_maximum || 100000);
    if (Number(amount) < minAmt || Number(amount) > maxAmt) {
      return res.status(400).json({
        success: false,
        message: `Amount must be between ₹${minAmt} and ₹${maxAmt} for ${biller.operator_name}`,
      });
    }

    const order_id = generateOrderId();

    // Clean and validate customer mobile number (required by KwikAPI checkout)
    let cleanMobile = mobile || req.user?.phone || '9876543210';
    cleanMobile = String(cleanMobile).replace(/\D/g, '');
    if (cleanMobile.length > 10) cleanMobile = cleanMobile.slice(-10);
    if (cleanMobile.length < 10) cleanMobile = '9876543210';

    const razorpayOrder = await razorpay.orders.create({
      amount: Math.round(Number(amount) * 100),
      currency: 'INR',
      receipt: order_id,
      notes: {
        opid,
        consumer_number,
        service_type: biller.service_type,
        operator_name: biller.operator_name,
        bbps_order_id: order_id,
        payment_method: 'checkout',
      },
    });

    await BbpsTransaction.create({
      user: req.user?._id || null,
      order_id,
      opid,
      operator_name: biller.operator_name,
      service_type: biller.service_type,
      consumer_number,
      mobile: cleanMobile,
      amount: Number(amount),
      refrence_id: refrence_id || '0',
      opt1: opt1||null, opt2: opt2||null, opt3: opt3||null,
      opt4: opt4||null, opt5: opt5||null, opt6: opt6||null,
      opt7: opt7||null, opt8: opt8||null, opt9: opt9||null,
      opt10: opt10||null,
      razorpay_order_id: razorpayOrder.id,
      payment_method: 'checkout',
      gateway_status: 'PENDING_PAYMENT',
      status: 'INITIATED',
    });

    return res.json({
      success: true,
      payment_method: 'checkout',
      message: 'Razorpay order created. Complete payment on frontend.',
      razorpay_order_id: razorpayOrder.id,
      razorpay_key_id: process.env.RAZORPAY_KEY_ID,
      amount: Number(amount),
      amount_paise: Math.round(Number(amount) * 100),
      currency: 'INR',
      order_id,
      operator_name: biller.operator_name,
      service_type: biller.service_type,
    });
  } catch (err) {
    logger.error('[BBPS] initiatePayment error:', err.message, err.stack);
    return res.status(500).json({ success: false, message: 'Failed to create payment order', error: err.message });
  }
}

export async function verifyAndPay(req, res) {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({
        success: false,
        message: 'razorpay_order_id, razorpay_payment_id and razorpay_signature are required',
      });
    }

    // Look up by razorpay_order_id — the frontend only has this after checkout
    const txn = await BbpsTransaction.findOne({ razorpay_order_id });
    if (!txn) {
      return res.status(404).json({ success: false, message: 'Transaction not found for this Razorpay order' });
    }

    const order_id = txn.order_id;

    if (txn.gateway_status === 'PAYMENT_SUCCESS') {
      return res.status(400).json({
        success: false,
        message: 'Payment already processed',
        status: txn.status,
        order_id,
      });
    }

    // Verify Razorpay signature
    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      await BbpsTransaction.findOneAndUpdate({ order_id }, {
        gateway_status: 'PAYMENT_FAILED',
        status: 'FAILURE',
        failure_reason: 'Razorpay signature verification failed',
        razorpay_payment_id,
        razorpay_signature,
      });
      return res.status(400).json({ success: false, message: 'Payment verification failed. Invalid signature.' });
    }

    await BbpsTransaction.findOneAndUpdate({ order_id }, {
      gateway_status: 'PAYMENT_SUCCESS',
      razorpay_payment_id,
      razorpay_signature,
    });

    // Trigger KwikAPI bill payment
    const result = await _triggerKwikPayment(txn);

    return res.json({
      ...result,
      transaction_id: order_id,
      order_id,
      razorpay_payment_id,
      operator_name: txn.operator_name,
      service_type: txn.service_type,
      consumer_number: txn.consumer_number,
      amount: txn.amount,
    });
  } catch (err) {
    logger.error('[BBPS] verifyAndPay error:', err);
    return res.status(500).json({ success: false, message: 'Payment processing failed', error: err.message });
  }
}


// ─── METHOD B: QR CODE PAYMENT ────────────────────────────────────────────────

export async function createQr(req, res) {
  try {
    const {
      opid, consumer_number, amount, mobile, refrence_id,
      opt1, opt2, opt3, opt4, opt5, opt6, opt7, opt8, opt9, opt10,
    } = req.body;

    if (!opid || !consumer_number || !amount) {
      return res.status(400).json({ success: false, message: 'opid, consumer_number and amount are required' });
    }
    if (isNaN(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid amount' });
    }

    const biller = await BbpsBiller.findOne({ opid, is_active: true }).lean();
    if (!biller) return res.status(404).json({ success: false, message: 'Biller not found' });

    if (biller.biller_status !== 'on' || biller.status !== '1') {
      return res.status(400).json({ success: false, message: `${biller.operator_name} is currently unavailable` });
    }

    const minAmt = Number(biller.amount_minimum || 1);
    const maxAmt = Number(biller.amount_maximum || 100000);
    if (Number(amount) < minAmt || Number(amount) > maxAmt) {
      return res.status(400).json({
        success: false,
        message: `Amount must be between ₹${minAmt} and ₹${maxAmt} for ${biller.operator_name}`,
      });
    }

    const order_id = generateOrderId();

    // QR expires in 10 minutes
    const closeBy = Math.floor(Date.now() / 1000) + 10 * 60;

    // Create Razorpay UPI QR
    const qr = await razorpay.qrCode.create({
      type: 'upi_qr',
      name: `BBPS_${biller.service_type}_${order_id}`,
      usage: 'single_use',
      fixed_amount: true,
      payment_amount: Math.round(Number(amount) * 100), // paise
      description: `${biller.operator_name} - ${consumer_number}`,
      close_by: closeBy,
      notes: {
        bbps_order_id: order_id,
        opid,
        consumer_number,
        service_type: biller.service_type,
        operator_name: biller.operator_name,
        payment_method: 'qr',
      },
    });

    // Save transaction with QR details
    await BbpsTransaction.create({
      user: req.user?._id || null,
      order_id,
      opid,
      operator_name: biller.operator_name,
      service_type: biller.service_type,
      consumer_number,
      mobile: mobile || null,
      amount: Number(amount),
      refrence_id: refrence_id || '0',
      opt1: opt1||null, opt2: opt2||null, opt3: opt3||null,
      opt4: opt4||null, opt5: opt5||null, opt6: opt6||null,
      opt7: opt7||null, opt8: opt8||null, opt9: opt9||null,
      opt10: opt10||null,
      razorpay_qr_id: qr.id,
      payment_method: 'qr',
      gateway_status: 'PENDING_PAYMENT',
      status: 'INITIATED',
    });

    return res.json({
      success: true,
      payment_method: 'qr',
      message: 'QR code created. User scans and pays. Auto-processes on payment.',
      order_id,
      qr_id: qr.id,
      qr_image: qr.image_url,        // show this image on frontend
      amount: Number(amount),
      amount_paise: Math.round(Number(amount) * 100),
      expires_at: new Date(closeBy * 1000).toISOString(),
      operator_name: biller.operator_name,
      service_type: biller.service_type,
    });
  } catch (err) {
    logger.error('[BBPS] createQr error:', err.message, err.stack);
    return res.status(500).json({ success: false, message: 'QR creation failed', error: err.message });
  }
}

/**
 * BBPS QR Webhook — Razorpay calls this when user scans QR and pays.
 * Verifies signature → triggers KwikAPI bill payment automatically.
 * Raw body required — already set in index.js:
 *   app.use("/api/bbps/webhook", express.raw({ type: "application/json" }));
 */
export async function bbpsWebhook(req, res) {
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    const signature = req.headers['x-razorpay-signature'];

    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(req.body.toString())
      .digest('hex');

    if (!timingSafeMatch(signature, expectedSignature)) {
      logger.warn('[BBPS Webhook] Invalid signature');
      return res.status(400).send('Invalid signature');
    }

    const event = JSON.parse(req.body.toString());

    // (b) only then parse/validate the payload shape with Zod.
    const validationResult = webhookBodySchema.safeParse(event);
    if (!validationResult.success) {
      logger.warn('[BBPS Webhook] Invalid webhook payload structure');
      return res.status(400).json({ success: false, error: 'Invalid webhook payload structure' });
    }

    logger.info('[BBPS Webhook] Event received:', event.event);

    // Only handle payment.captured for QR payments
    if (event.event !== 'payment.captured') {
      return res.status(200).json({ received: true });
    }

    const payment = event.payload.payment.entity;
    const notes = payment.notes || {};

    // Only process BBPS QR payments (has bbps_order_id in notes)
    const bbps_order_id = notes.bbps_order_id;
    const payment_method = notes.payment_method;

    if (!bbps_order_id || payment_method !== 'qr') {
      // Not a BBPS QR payment — ignore
      return res.status(200).json({ received: true });
    }

    const txn = await BbpsTransaction.findOne({ order_id: bbps_order_id });
    if (!txn) {
      logger.warn('[BBPS Webhook] Transaction not found:', bbps_order_id);
      return res.status(200).json({ received: true });
    }

    // Prevent duplicate processing
    if (txn.gateway_status === 'PAYMENT_SUCCESS') {
      logger.info('[BBPS Webhook] Already processed:', bbps_order_id);
      return res.status(200).json({ received: true });
    }

    // Update gateway status
    await BbpsTransaction.findOneAndUpdate(
      { order_id: bbps_order_id },
      {
        gateway_status: 'PAYMENT_SUCCESS',
        razorpay_payment_id: payment.id,
      }
    );

    logger.info('[BBPS Webhook] QR payment captured for order:', bbps_order_id);

    // Trigger KwikAPI bill payment
    await _triggerKwikPayment(txn);

    return res.status(200).json({ received: true });
  } catch (err) {
    logger.error('[BBPS Webhook] Error:', err);
    return res.status(200).json({ received: true }); // always 200 to Razorpay
  }
}

// ─── SHARED: TRIGGER KWIKAPI PAYMENT ─────────────────────────────────────────
// Used by both verifyAndPay (checkout) and bbpsWebhook (QR)

async function _triggerKwikPayment(txn) {
  let providerResponse;

  try {
    providerResponse = await payBill({
      opid: txn.opid,
      number: txn.consumer_number,
      order_id: txn.order_id,
      amount: txn.amount,
      mobile: txn.mobile,
      refrence_id: txn.refrence_id || '0',
      opt1: txn.opt1, opt2: txn.opt2, opt3: txn.opt3,
      opt4: txn.opt4, opt5: txn.opt5, opt6: txn.opt6,
      opt7: txn.opt7, opt8: txn.opt8, opt9: txn.opt9,
      opt10: txn.opt10,
    });
  } catch (apiErr) {
    await BbpsTransaction.findOneAndUpdate(
      { order_id: txn.order_id },
      { status: 'PENDING', failure_reason: `KwikAPI error: ${apiErr.message}` }
    );

    // Payment may have gone through — don't serve the pre-payment bill from cache
    await _bustBillCacheForTxn(txn);

    // Emit socket event for PENDING
    _emitSocket(txn.order_id, { status: 'PENDING', order_id: txn.order_id });

    return {
      success: true,
      status: 'PENDING',
      message: 'Payment received. Bill payment is being processed.',
      order_id: txn.order_id,
    };
  }

  // Parse KwikAPI response (confirmed from Postman)
  const kwikStatus = String(providerResponse?.status || '').toUpperCase();
  let finalStatus = 'PENDING';
  if (kwikStatus === 'SUCCESS') finalStatus = 'SUCCESS';
  else if (kwikStatus === 'FAILURE' || kwikStatus === 'FAILED') finalStatus = 'FAILURE';

  await BbpsTransaction.findOneAndUpdate(
    { order_id: txn.order_id },
    {
      status: finalStatus,
      payment_response: providerResponse,
      opr_id: providerResponse?.opr_id || null,
      approval_no: providerResponse?.approval_no || null,
      charged_amount: providerResponse?.charged_amount ? Number(providerResponse.charged_amount) : txn.amount,
      operator_name: providerResponse?.provider || txn.operator_name,
      failure_reason: finalStatus === 'FAILURE' ? (providerResponse?.message || 'Bill payment failed') : null,
    }
  );

  // Bill was (or may have been) paid — next bill fetch must show the new due amount
  if (finalStatus !== 'FAILURE') await _bustBillCacheForTxn(txn);

  // Emit socket event so frontend knows instantly
  _emitSocket(txn.order_id, {
    status: finalStatus,
    order_id: txn.order_id,
    opr_id: providerResponse?.opr_id,
    approval_no: providerResponse?.approval_no,
    amount: txn.amount,
    operator_name: providerResponse?.provider || txn.operator_name,
  });

  return {
    success: finalStatus !== 'FAILURE',
    status: finalStatus,
    message: providerResponse?.message || (finalStatus === 'SUCCESS' ? 'Bill payment successful' : 'Bill payment failed'),
    order_id: txn.order_id,
    opr_id: providerResponse?.opr_id,
    approval_no: providerResponse?.approval_no,
    amount: txn.amount,
    charged_amount: providerResponse?.charged_amount,
    provider: providerResponse?.provider || txn.operator_name,
  };
}

// Invalidate the cached bill for the consumer this transaction paid
function _bustBillCacheForTxn(txn) {
  return bustBillCache({
    opid: txn.opid,
    number: txn.consumer_number,
    opt1: txn.opt1, opt2: txn.opt2, opt3: txn.opt3,
    opt4: txn.opt4, opt5: txn.opt5, opt6: txn.opt6,
    opt7: txn.opt7, opt8: txn.opt8, opt9: txn.opt9,
    opt10: txn.opt10,
  });
}

// Emit socket event to frontend room
function _emitSocket(order_id, data) {
  try {
    const io = global.io;
    if (io) {
      io.to(`bbps-order:${order_id}`).emit('bbps-payment-update', data);
      logger.info('[BBPS Socket] Emitted bbps-payment-update for:', order_id);
    }
  } catch (e) {
    logger.error('[BBPS Socket] Emit error:', e.message);
  }
}

// ─── TRANSACTION STATUS ───────────────────────────────────────────────────────

export async function getTransactionStatus(req, res) {
  try {
    const { order_id } = req.params;
    const txn = await BbpsTransaction.findOne({ order_id }).lean();
    if (!txn) return res.status(404).json({ success: false, message: 'Transaction not found' });

    if (txn.status === 'PENDING' && txn.gateway_status === 'PAYMENT_SUCCESS') {
      try {
        const liveStatus = await fetchTransactionStatus(order_id);
        const kwikStatus = String(liveStatus?.status || liveStatus?.response?.status || '').toUpperCase();
        let newStatus = 'PENDING';
        if (kwikStatus === 'SUCCESS') newStatus = 'SUCCESS';
        else if (kwikStatus === 'FAILURE' || kwikStatus === 'FAILED') newStatus = 'FAILURE';

        if (newStatus !== 'PENDING') {
          await BbpsTransaction.findOneAndUpdate(
            { order_id },
            { status: newStatus, payment_response: liveStatus, last_polled_at: new Date(), $inc: { poll_count: 1 } }
          );
          _emitSocket(order_id, { status: newStatus, order_id });
          return res.json({ success: true, status: newStatus, live: true });
        }
        await BbpsTransaction.findOneAndUpdate({ order_id }, { last_polled_at: new Date(), $inc: { poll_count: 1 } });
      } catch (pollErr) {
        logger.error('[BBPS] poll error:', pollErr.message);
      }
    }

    return res.json({
      success: true,
      status: txn.status,
      gateway_status: txn.gateway_status,
      payment_method: txn.payment_method,
      order_id: txn.order_id,
      amount: txn.amount,
      operator_name: txn.operator_name,
      service_type: txn.service_type,
      consumer_number: txn.consumer_number,
      opr_id: txn.opr_id,
      approval_no: txn.approval_no,
      createdAt: txn.createdAt,
    });
  } catch (err) {
    logger.error('[BBPS] getTransactionStatus error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch status' });
  }
}

// ─── MY TRANSACTIONS ──────────────────────────────────────────────────────────

export async function getMyTransactions(req, res) {
  try {
    if (!req.user || !req.user._id) {
      return res.status(401).json({ success: false, message: 'Not authorized, user not found' });
    }

    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(50, parseInt(req.query.limit) || 20);
    const skip = (page - 1) * limit;

    const filter = { user: req.user._id };
    if (req.query.service_type) filter.service_type = req.query.service_type;
    if (req.query.status) filter.status = req.query.status;
    if (req.query.payment_method) filter.payment_method = req.query.payment_method;

    const [txns, total] = await Promise.all([
      BbpsTransaction.find(filter)
        .select('-payment_response -bill_fetch_response -razorpay_signature')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      BbpsTransaction.countDocuments(filter),
    ]);

    return res.json({ success: true, total, page, pages: Math.ceil(total / limit), transactions: txns });
  } catch (err) {
    logger.error('[BBPS] getMyTransactions error:', err.message, err.stack);
    return res.status(500).json({ success: false, message: 'Failed to fetch transactions' });
  }
}

// ─── ADMIN SYNCS ──────────────────────────────────────────────────────────────

export async function adminSyncCategories(req, res) {
  try {
    const result = await syncServiceCategories();
    await clearCachePattern('bbps:categories*');
    return res.json({ success: true, message: 'Categories synced', ...result });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function adminSyncBillers(req, res) {
  try {
    const result = await syncBillerList();
    await clearCachePattern('bbps:billers*');
    return res.json({ success: true, message: 'Billers synced', ...result });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function adminSyncBillerDetails(req, res) {
  try {
    const batchSize = parseInt(req.query.batch) || 15;
    const result = await syncBillerDetails(batchSize);
    await clearCachePattern('bbps:biller*');
    return res.json({ success: true, message: 'Biller details synced', ...result });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

// ─── QR CODE PAYMENT ──────────────────────────────────────────────────────────

/**
 * POST /api/bbps/create-qr
 * Creates a Razorpay UPI QR for BBPS bill payment.
 * Body: { opid, consumer_number, amount, mobile, refrence_id?, opt1?...opt10? }
 */
export async function createBbpsQR(req, res) {
  try {
    const {
      opid, consumer_number, amount, mobile, refrence_id,
      opt1, opt2, opt3, opt4, opt5, opt6, opt7, opt8, opt9, opt10,
    } = req.body;

    if (!opid || !consumer_number || !amount) {
      return res.status(400).json({ success: false, message: 'opid, consumer_number and amount are required' });
    }
    if (isNaN(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid amount' });
    }

    const biller = await BbpsBiller.findOne({ opid, is_active: true }).lean();
    if (!biller) return res.status(404).json({ success: false, message: 'Biller not found' });

    if (biller.biller_status !== 'on' || biller.status !== '1') {
      return res.status(400).json({ success: false, message: `${biller.operator_name} is currently unavailable` });
    }

    const minAmt = Number(biller.amount_minimum || 1);
    const maxAmt = Number(biller.amount_maximum || 100000);
    if (Number(amount) < minAmt || Number(amount) > maxAmt) {
      return res.status(400).json({
        success: false,
        message: `Amount must be between ₹${minAmt} and ₹${maxAmt} for ${biller.operator_name}`,
      });
    }

    const order_id = generateOrderId();
    const amountPaise = Math.round(Number(amount) * 100);
    const closeBy = Math.floor(Date.now() / 1000) + 10 * 60; // 10 min expiry

    const qr = await razorpay.qrCode.create({
      type: 'upi_qr',
      name: `bbps_${order_id}`,
      usage: 'single_use',
      fixed_amount: true,
      payment_amount: amountPaise,
      description: `${biller.operator_name} - ${consumer_number}`,
      close_by: closeBy,
      notes: {
        type: 'bbps',          // webhook uses this to identify BBPS payments
        bbps_order_id: order_id,
        payment_method: 'qr',
        opid,
        consumer_number,
        mobile: mobile || '',
        refrence_id: refrence_id || '0',
        opt1: opt1 || '', opt2: opt2 || '', opt3: opt3 || '',
        opt4: opt4 || '', opt5: opt5 || '', opt6: opt6 || '',
        opt7: opt7 || '', opt8: opt8 || '', opt9: opt9 || '',
        opt10: opt10 || '',
      },
    });

    await BbpsTransaction.create({
      user: req.user?._id || null,
      order_id,
      opid,
      operator_name: biller.operator_name,
      service_type: biller.service_type,
      consumer_number,
      mobile: mobile || null,
      amount: Number(amount),
      refrence_id: refrence_id || null,
      opt1: opt1 || null, opt2: opt2 || null, opt3: opt3 || null,
      opt4: opt4 || null, opt5: opt5 || null, opt6: opt6 || null,
      opt7: opt7 || null, opt8: opt8 || null, opt9: opt9 || null,
      opt10: opt10 || null,
      razorpay_order_id: qr.id,
      gateway_status: 'PENDING_PAYMENT',
      status: 'INITIATED',
    });

    return res.json({
      success: true,
      message: 'QR created. User can scan and pay.',
      qr_id: qr.id,
      qr_image: qr.image_url,
      amount: Number(amount),
      amount_paise: amountPaise,
      order_id,
      operator_name: biller.operator_name,
      service_type: biller.service_type,
      expires_at: closeBy,
      expires_in_minutes: 10,
    });
  } catch (err) {
    logger.error('[BBPS] createBbpsQR error:', err.message, err.stack);
    return res.status(500).json({ success: false, message: 'QR creation failed', error: err.message });
  }
}