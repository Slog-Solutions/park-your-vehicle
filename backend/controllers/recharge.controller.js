import { timingSafeMatch } from '../utils/cryptoHelper.js';
import { clearCachePattern } from '../middlewares/cache.js';
/**
 * recharge.controller.js
 * ----------------------
 * Handles Mobile Prepaid and DTH recharge.
 *
 * MOBILE FLOW:
 *  1. POST /api/recharge/mobile/detect-operator   → live KwikAPI detect (MNP-aware)
 *  2. GET  /api/recharge/mobile/plans             → from DB (synced weekly)
 *  3. POST /api/recharge/mobile/initiate          → create Razorpay order
 *  4. POST /api/recharge/mobile/verify-and-pay    → verify + trigger KwikAPI recharge
 *  5. GET  /api/recharge/transaction/:order_id    → poll status
 *
 * DTH FLOW:
 *  1. GET  /api/recharge/dth/operators            → from DB (synced weekly)
 *  2. GET  /api/recharge/dth/plans/:opid          → from DB
 *  3. POST /api/recharge/dth/initiate             → create Razorpay order
 *  4. POST /api/recharge/dth/verify-and-pay       → verify + trigger KwikAPI recharge
 *  5. GET  /api/recharge/transaction/:order_id    → poll status
 *
 * ADMIN:
 *  POST /api/recharge/admin/sync-operators
 *  POST /api/recharge/admin/sync-mobile-plans
 *  POST /api/recharge/admin/sync-dth-plans
 */

import crypto from 'crypto';
import razorpay from '../config/razorpay.js';
import RechargeOperator from '../models/RechargeOperator.js';
import RechargePlan from '../models/RechargePlan.js';
import RechargeTransaction from '../models/RechargeTransaction.js';
import { logger } from '../utils/logger.js';
import {
  detectOperator,
  syncMobilePlans,
  syncDthPlans,
  executeRecharge,
  fetchRechargeStatus,
  generateRechargeOrderId,
  syncRechargeOperators,
  syncAllMobilePlansBatch,
  syncAllDthPlansBatch,
} from '../services/recharge.service.js';

// ─── MOBILE: DETECT OPERATOR ──────────────────────────────────────────────────

/**
 * POST /api/recharge/mobile/detect-operator
 * Body: { mobile }
 * Always live — needed because of MNP (number portability).
 * Returns: provider, opid, circle_code, circle_name
 */
export async function mobileDetectOperator(req, res) {
  try {
    const { mobile } = req.body;
    if (!mobile || !/^\d{10}$/.test(mobile)) {
      return res.status(400).json({ success: false, message: 'Valid 10-digit mobile number required' });
    }

    const details = await detectOperator(mobile);

    return res.json({
      success: true,
      mobile,
      provider: details.provider,
      opid: details.opid,
      circle_code: details.circle_code,
      circle_name: details.circle_name,
    });
  } catch (err) {
    logger.error('[Recharge] detectOperator error:', err);
    return res.status(500).json({ success: false, message: err.message || 'Operator detection failed' });
  }
}

// ─── MOBILE: GET PLANS ────────────────────────────────────────────────────────

/**
 * GET /api/recharge/mobile/plans?opid=1617&circle_code=4
 * Serves from DB. If not found → fetches live + saves.
 * Returns plans + opid + circle_code (needed for payment step).
 */
export async function getMobilePlans(req, res) {
  try {
    const { opid, circle_code } = req.query;
    if (!opid || !circle_code) {
      return res.status(400).json({ success: false, message: 'opid and circle_code are required' });
    }

    let planDoc = await RechargePlan.findOne({
      opid: String(opid),
      circle_code: String(circle_code),
      service_type: 'Prepaid',
    }).lean();

    // If not in DB or older than 7 days → fetch live
    const isStale = !planDoc ||
      new Date() - new Date(planDoc.last_synced_at) > 7 * 24 * 60 * 60 * 1000;

    if (isStale) {
      const operator = await RechargeOperator.findOne({ opid: String(opid) }).lean();
      const plans = await syncMobilePlans(
        opid,
        circle_code,
        operator?.operator_name || '',
        ''
      );
      if (!plans) {
        return res.status(404).json({ success: false, message: 'Plans not available for this operator/circle' });
      }
      planDoc = await RechargePlan.findOne({ opid: String(opid), circle_code: String(circle_code) }).lean();
    }

    return res.json({
      success: true,
      opid,
      circle_code,
      operator_name: planDoc.operator_name,
      circle_name: planDoc.circle_name,
      plans: planDoc.plans,
      last_synced_at: planDoc.last_synced_at,
    });
  } catch (err) {
    logger.error('[Recharge] getMobilePlans error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch plans' });
  }
}

// ─── MOBILE: INITIATE PAYMENT ─────────────────────────────────────────────────

/**
 * POST /api/recharge/mobile/initiate
 * Body: { mobile, opid, circle_code, amount, plan_type?, plan_desc?, plan_validity? }
 * Creates Razorpay order. Returns razorpay_order_id for frontend checkout.
 */
export async function mobileInitiatePayment(req, res) {
  try {
    const { mobile, opid, circle_code, amount, plan_type, plan_desc, plan_validity } = req.body;

    if (!mobile || !opid || !circle_code || !amount) {
      return res.status(400).json({ success: false, message: 'mobile, opid, circle_code and amount are required' });
    }
    if (!/^\d{10}$/.test(mobile)) {
      return res.status(400).json({ success: false, message: 'Valid 10-digit mobile number required' });
    }
    if (isNaN(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid amount' });
    }

    const operator = await RechargeOperator.findOne({ opid: String(opid), service_type: 'Prepaid' }).lean();
    if (!operator) {
      return res.status(404).json({ success: false, message: 'Operator not found' });
    }

    const order_id = generateRechargeOrderId();
    const amountPaise = Math.round(Number(amount) * 100);

    const razorpayOrder = await razorpay.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt: order_id,
      notes: {
        type: 'mobile_recharge',
        recharge_order_id: order_id,
        mobile,
        opid,
        circle_code,
        amount: String(amount),
      },
    });

    await RechargeTransaction.create({
      user: req.user?._id || null,
      order_id,
      service_type: 'Prepaid',
      opid,
      operator_name: operator.operator_name,
      number: mobile,
      amount: Number(amount),
      circle_code,
      plan_type: plan_type || null,
      plan_desc: plan_desc || null,
      plan_validity: plan_validity || null,
      razorpay_order_id: razorpayOrder.id,
      gateway_status: 'PENDING_PAYMENT',
      status: 'INITIATED',
    });

    return res.json({
      success: true,
      message: 'Razorpay order created',
      razorpay_order_id: razorpayOrder.id,
      razorpay_key_id: process.env.RAZORPAY_KEY_ID,
      order_id,
      amount: Number(amount),
      amount_paise: amountPaise,
      mobile,
      operator_name: operator.operator_name,
    });
  } catch (err) {
    logger.error('[Recharge] mobileInitiatePayment error:', err);
    return res.status(500).json({ success: false, message: 'Failed to initiate payment', error: err.message });
  }
}

// ─── MOBILE: VERIFY + RECHARGE ────────────────────────────────────────────────

/**
 * POST /api/recharge/mobile/verify-and-pay
 * Body: { razorpay_order_id, razorpay_payment_id, razorpay_signature, order_id }
 * 1. Verify Razorpay signature
 * 2. Call KwikAPI recharge.php
 * 3. Update RechargeTransaction
 */
export async function mobileVerifyAndPay(req, res) {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, order_id } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !order_id) {
      return res.status(400).json({ success: false, message: 'All Razorpay fields + order_id required' });
    }

    const txn = await RechargeTransaction.findOne({ order_id, razorpay_order_id });
    if (!txn) return res.status(404).json({ success: false, message: 'Transaction not found' });

    if (txn.gateway_status === 'PAYMENT_SUCCESS') {
      return res.status(400).json({ success: false, message: 'Already processed', status: txn.status, order_id });
    }

    // Verify signature
    const expectedSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (expectedSig !== razorpay_signature) {
      await RechargeTransaction.findOneAndUpdate(
        { order_id },
        { gateway_status: 'PAYMENT_FAILED', status: 'FAILURE', failure_reason: 'Invalid Razorpay signature', razorpay_payment_id }
      );
      return res.status(400).json({ success: false, message: 'Payment verification failed' });
    }

    await RechargeTransaction.findOneAndUpdate(
      { order_id },
      { gateway_status: 'PAYMENT_SUCCESS', razorpay_payment_id, razorpay_signature }
    );

    // Call KwikAPI recharge
    let providerResponse;
    try {
      providerResponse = await executeRecharge({
        number: txn.number,
        amount: txn.amount,
        opid: txn.opid,
        order_id: txn.order_id,
        state_code: txn.circle_code,
      });
    } catch (apiErr) {
      await RechargeTransaction.findOneAndUpdate(
        { order_id },
        { status: 'PENDING', failure_reason: `KwikAPI error: ${apiErr.message}` }
      );
      return res.status(202).json({
        success: true,
        status: 'PENDING',
        message: 'Payment received. Recharge is being processed.',
        order_id,
      });
    }

    const kwikStatus = String(providerResponse?.status || '').toUpperCase();
    const finalStatus = kwikStatus === 'SUCCESS' ? 'SUCCESS' : kwikStatus === 'FAILURE' || kwikStatus === 'FAILED' ? 'FAILURE' : 'PENDING';

    await RechargeTransaction.findOneAndUpdate(
      { order_id },
      {
        status: finalStatus,
        provider_response: providerResponse,
        opr_id: providerResponse?.opr_id || null,
        charged_amount: providerResponse?.charged_amount ? Number(providerResponse.charged_amount) : txn.amount,
        operator_name: providerResponse?.provider || txn.operator_name,
        failure_reason: finalStatus === 'FAILURE' ? (providerResponse?.message || 'Recharge failed') : null,
      }
    );

    return res.json({
      success: finalStatus !== 'FAILURE',
      status: finalStatus,
      message: providerResponse?.message || 'Recharge processed',
      order_id,
      opr_id: providerResponse?.opr_id,
      amount: txn.amount,
      charged_amount: providerResponse?.charged_amount,
      provider: providerResponse?.provider || txn.operator_name,
    });
  } catch (err) {
    logger.error('[Recharge] mobileVerifyAndPay error:', err);
    return res.status(500).json({ success: false, message: 'Payment processing failed', error: err.message });
  }
}

// ─── DTH: GET OPERATORS ───────────────────────────────────────────────────────

/**
 * GET /api/recharge/dth/operators
 * Returns DTH operators from DB.
 */
export async function getDthOperators(req, res) {
  try {
    const operators = await RechargeOperator.find({ service_type: 'DTH', is_active: true })
      .select('opid operator_name amount_minimum amount_maximum biller_status')
      .sort({ operator_name: 1 })
      .lean();

    return res.json({ success: true, total: operators.length, operators });
  } catch (err) {
    logger.error('[Recharge] getDthOperators error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch DTH operators' });
  }
}

// ─── DTH: GET PLANS ───────────────────────────────────────────────────────────

/**
 * GET /api/recharge/dth/plans/:opid
 * Returns DTH plans from DB. If not found → fetches live + saves.
 * Returns plans + opid (needed for payment step).
 */
export async function getDthPlans(req, res) {
  try {
    const { opid } = req.params;

    let planDoc = await RechargePlan.findOne({
      opid: String(opid),
      service_type: 'DTH',
    }).lean();

    const isStale = !planDoc ||
      new Date() - new Date(planDoc.last_synced_at) > 7 * 24 * 60 * 60 * 1000;

    if (isStale) {
      const operator = await RechargeOperator.findOne({ opid: String(opid) }).lean();
      const plans = await syncDthPlans(opid, operator?.operator_name || '');
      if (!plans) {
        return res.status(404).json({ success: false, message: 'Plans not available for this DTH operator' });
      }
      planDoc = await RechargePlan.findOne({ opid: String(opid), service_type: 'DTH' }).lean();
    }

    return res.json({
      success: true,
      opid,
      operator_name: planDoc.operator_name,
      plans: planDoc.plans,
      last_synced_at: planDoc.last_synced_at,
    });
  } catch (err) {
    logger.error('[Recharge] getDthPlans error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch DTH plans' });
  }
}

// ─── DTH: INITIATE PAYMENT ────────────────────────────────────────────────────

/**
 * POST /api/recharge/dth/initiate
 * Body: { subscriber_id, opid, amount, plan_type?, plan_desc?, plan_validity? }
 */
export async function dthInitiatePayment(req, res) {
  try {
    const { subscriber_id, opid, amount, plan_type, plan_desc, plan_validity } = req.body;

    if (!subscriber_id || !opid || !amount) {
      return res.status(400).json({ success: false, message: 'subscriber_id, opid and amount are required' });
    }
    if (isNaN(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid amount' });
    }

    const operator = await RechargeOperator.findOne({ opid: String(opid), service_type: 'DTH' }).lean();
    if (!operator) {
      return res.status(404).json({ success: false, message: 'DTH operator not found' });
    }

    const order_id = generateRechargeOrderId();
    const amountPaise = Math.round(Number(amount) * 100);

    const razorpayOrder = await razorpay.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt: order_id,
      notes: {
        type: 'dth_recharge',
        recharge_order_id: order_id,
        subscriber_id,
        opid,
        amount: String(amount),
      },
    });

    await RechargeTransaction.create({
      user: req.user?._id || null,
      order_id,
      service_type: 'DTH',
      opid,
      operator_name: operator.operator_name,
      number: subscriber_id,
      amount: Number(amount),
      plan_type: plan_type || null,
      plan_desc: plan_desc || null,
      plan_validity: plan_validity || null,
      razorpay_order_id: razorpayOrder.id,
      gateway_status: 'PENDING_PAYMENT',
      status: 'INITIATED',
    });

    return res.json({
      success: true,
      message: 'Razorpay order created',
      razorpay_order_id: razorpayOrder.id,
      razorpay_key_id: process.env.RAZORPAY_KEY_ID,
      order_id,
      amount: Number(amount),
      amount_paise: amountPaise,
      subscriber_id,
      operator_name: operator.operator_name,
    });
  } catch (err) {
    logger.error('[Recharge] dthInitiatePayment error:', err);
    return res.status(500).json({ success: false, message: 'Failed to initiate DTH payment', error: err.message });
  }
}

// ─── DTH: VERIFY + RECHARGE ───────────────────────────────────────────────────

/**
 * POST /api/recharge/dth/verify-and-pay
 * Body: { razorpay_order_id, razorpay_payment_id, razorpay_signature, order_id }
 */
export async function dthVerifyAndPay(req, res) {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, order_id } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !order_id) {
      return res.status(400).json({ success: false, message: 'All Razorpay fields + order_id required' });
    }

    const txn = await RechargeTransaction.findOne({ order_id, razorpay_order_id });
    if (!txn) return res.status(404).json({ success: false, message: 'Transaction not found' });

    if (txn.gateway_status === 'PAYMENT_SUCCESS') {
      return res.status(400).json({ success: false, message: 'Already processed', status: txn.status });
    }

    // Verify signature
    const expectedSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (expectedSig !== razorpay_signature) {
      await RechargeTransaction.findOneAndUpdate(
        { order_id },
        { gateway_status: 'PAYMENT_FAILED', status: 'FAILURE', failure_reason: 'Invalid signature', razorpay_payment_id }
      );
      return res.status(400).json({ success: false, message: 'Payment verification failed' });
    }

    await RechargeTransaction.findOneAndUpdate(
      { order_id },
      { gateway_status: 'PAYMENT_SUCCESS', razorpay_payment_id, razorpay_signature }
    );

    // DTH recharge — no state_code needed
    let providerResponse;
    try {
      providerResponse = await executeRecharge({
        number: txn.number,
        amount: txn.amount,
        opid: txn.opid,
        order_id: txn.order_id,
      });
    } catch (apiErr) {
      await RechargeTransaction.findOneAndUpdate(
        { order_id },
        { status: 'PENDING', failure_reason: `KwikAPI error: ${apiErr.message}` }
      );
      return res.status(202).json({
        success: true,
        status: 'PENDING',
        message: 'Payment received. DTH recharge is being processed.',
        order_id,
      });
    }

    const kwikStatus = String(providerResponse?.status || '').toUpperCase();
    const finalStatus = kwikStatus === 'SUCCESS' ? 'SUCCESS' : kwikStatus === 'FAILURE' || kwikStatus === 'FAILED' ? 'FAILURE' : 'PENDING';

    await RechargeTransaction.findOneAndUpdate(
      { order_id },
      {
        status: finalStatus,
        provider_response: providerResponse,
        opr_id: providerResponse?.opr_id || null,
        charged_amount: providerResponse?.charged_amount ? Number(providerResponse.charged_amount) : txn.amount,
        operator_name: providerResponse?.provider || txn.operator_name,
        failure_reason: finalStatus === 'FAILURE' ? (providerResponse?.message || 'DTH recharge failed') : null,
      }
    );

    return res.json({
      success: finalStatus !== 'FAILURE',
      status: finalStatus,
      message: providerResponse?.message || 'DTH recharge processed',
      order_id,
      opr_id: providerResponse?.opr_id,
      amount: txn.amount,
      charged_amount: providerResponse?.charged_amount,
      provider: providerResponse?.provider || txn.operator_name,
    });
  } catch (err) {
    logger.error('[Recharge] dthVerifyAndPay error:', err);
    return res.status(500).json({ success: false, message: 'Payment processing failed', error: err.message });
  }
}

// ─── SHARED: TRANSACTION STATUS ───────────────────────────────────────────────

/**
 * GET /api/recharge/transaction/:order_id
 * Polls KwikAPI if status is PENDING.
 */
export async function getRechargeTransactionStatus(req, res) {
  try {
    const { order_id } = req.params;
    const txn = await RechargeTransaction.findOne({ order_id }).lean();
    if (!txn) return res.status(404).json({ success: false, message: 'Transaction not found' });

    if (txn.status === 'PENDING' && txn.gateway_status === 'PAYMENT_SUCCESS') {
      try {
        const liveStatus = await fetchRechargeStatus(order_id);
        const kwikStatus = String(liveStatus?.response?.status || liveStatus?.status || '').toUpperCase();
        const newStatus = kwikStatus === 'SUCCESS' ? 'SUCCESS' : kwikStatus === 'FAILURE' || kwikStatus === 'FAILED' ? 'FAILURE' : 'PENDING';

        if (newStatus !== 'PENDING') {
          await RechargeTransaction.findOneAndUpdate(
            { order_id },
            { status: newStatus, provider_response: liveStatus, last_polled_at: new Date(), $inc: { poll_count: 1 } }
          );
          return res.json({ success: true, status: newStatus, live: true });
        }

        await RechargeTransaction.findOneAndUpdate(
          { order_id },
          { last_polled_at: new Date(), $inc: { poll_count: 1 } }
        );
      } catch (pollErr) {
        logger.error('[Recharge] poll error:', pollErr.message);
      }
    }

    return res.json({
      success: true,
      status: txn.status,
      gateway_status: txn.gateway_status,
      service_type: txn.service_type,
      order_id: txn.order_id,
      number: txn.number,
      amount: txn.amount,
      operator_name: txn.operator_name,
      opr_id: txn.opr_id,
      createdAt: txn.createdAt,
    });
  } catch (err) {
    logger.error('[Recharge] getStatus error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch status' });
  }
}

/**
 * GET /api/recharge/my-transactions
 * User's recharge history.
 */
export async function getMyRechargeTransactions(req, res) {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(50, parseInt(req.query.limit) || 20);
    const skip = (page - 1) * limit;

    const filter = { user: req.user._id };
    if (req.query.service_type) filter.service_type = req.query.service_type;
    if (req.query.status) filter.status = req.query.status;

    const [txns, total] = await Promise.all([
      RechargeTransaction.find(filter)
        .select('-provider_response -razorpay_signature')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      RechargeTransaction.countDocuments(filter),
    ]);

    return res.json({ success: true, total, page, pages: Math.ceil(total / limit), transactions: txns });
  } catch (err) {
    logger.error('[Recharge] getMyTransactions error:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch transactions' });
  }
}

// ─── ADMIN ────────────────────────────────────────────────────────────────────

export async function adminSyncRechargeOperators(req, res) {
  try {
    const result = await syncRechargeOperators();
    await clearCachePattern('recharge:dth:operators*');
    return res.json({ success: true, message: 'Operators synced', ...result });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function adminSyncMobilePlans(req, res) {
  try {
    const batchSize = parseInt(req.query.batch) || 10;
    const result = await syncAllMobilePlansBatch(batchSize);
    await clearCachePattern('recharge:mobile:plans*');
    return res.json({ success: true, message: 'Mobile plans synced', ...result });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}

export async function adminSyncDthPlans(req, res) {
  try {
    const batchSize = parseInt(req.query.batch) || 15;
    const result = await syncAllDthPlansBatch(batchSize);
    await clearCachePattern('recharge:dth:plans*');
    return res.json({ success: true, message: 'DTH plans synced', ...result });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
}
