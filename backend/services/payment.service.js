// backend/services/payment.service.js
import crypto from 'crypto';
import razorpay from '../config/razorpay.js';
import cashfree from '../config/cashfree.js';
import { getAvailability } from './availabilityService.js';
import { logger } from '../utils/logger.js';
import { LATE_PAYMENT_REFUND_MESSAGE, refundExpiredCapture, processCashfreeRefund } from './refund.service.js';
import { timingSafeMatch } from '../utils/cryptoHelper.js';

// Re-export refund helpers from refund.service.js for 100% backward compatibility
export { LATE_PAYMENT_REFUND_MESSAGE, refundExpiredCapture } from './refund.service.js';

/**
 * Checks active slot availability for a parking space.
 */
export const getActiveSlotAvailability = async (parkingSpaceId, vehicleType = null) => {
  const avail = await getAvailability(parkingSpaceId, { vehicleType });
  if (!avail) return null;
  return { parking: avail.parking, availableSpots: avail.availableForWalkIn };
};

/**
 * Normalizes currency amount to paise.
 */
export function normalizeToPaise(amount, opts = { isPaise: undefined }) {
  const parsed = Number(amount);
  if (Number.isNaN(parsed) || parsed <= 0) return null;
  if (opts.isPaise === true) return Math.round(parsed);
  return Math.round(parsed * 100);
}

/**
 * Calculates discount and final fee amount for a given fee object.
 */
export const calculateFee = (fee) => {
  if (!fee) {
    return {
      originalAmount: 0,
      discountType: "flat",
      discountValue: 0,
      discountAmount: 0,
      finalAmount: 0,
    };
  }

  const originalAmount = fee.amount;
  let discountAmount = 0;

  if (fee.discountType === "percentage") {
    discountAmount = (originalAmount * fee.discountValue) / 100;
  } else {
    discountAmount = fee.discountValue;
  }

  const finalAmount = Math.max(0, originalAmount - discountAmount);

  return {
    originalAmount: Number(originalAmount.toFixed(2)),
    discountType: fee.discountType,
    discountValue: fee.discountValue,
    discountAmount: Number(discountAmount.toFixed(2)),
    finalAmount: Number(finalAmount.toFixed(2)),
  };
};

/**
 * Calculates total parking price based on slabs, duration, and pass type.
 */
export { calculatePrice } from '../helpers/pricing.helper.js';
import { calculatePrice } from '../helpers/pricing.helper.js';

/**
 * Creates a Razorpay order.
 */
export const createRazorpayOrder = async ({ amount, currency = 'INR', receipt, notes = {} }) => {
  return await razorpay.orders.create({
    amount,
    currency,
    receipt,
    notes,
  });
};

/**
 * Verifies Razorpay HMAC SHA256 payment signature using constant-time comparison (Issue 1).
 */
export const verifyPaymentSignature = ({ orderId, paymentId, signature, keySecret }) => {
  const secret = keySecret || process.env.RAZORPAY_KEY_SECRET;
  if (!orderId || !paymentId || !signature || !secret) return false;
  const generatedSignature = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return timingSafeMatch(generatedSignature, signature);
};

/**
 * Verifies Razorpay HMAC SHA256 webhook signature using constant-time comparison (Issue 1).
 */
export const verifyWebhookSignature = ({ rawBody, signature, secret }) => {
  if (!rawBody || !signature || !secret) return false;
  const generatedSignature = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');
  return timingSafeMatch(generatedSignature, signature);
};

/**
 * Creates a Cashfree order.
 */
export const createCashfreeOrder = async ({
  orderId,
  amountRupees,
  currency = 'INR',
  customer,
  returnUrl,
  notifyUrl,
  notes = {},
}) => {
  const sanitizedCustomerId =
    String(customer?.id || customer?._id || `cust_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '') ||
    `cust_${Date.now()}`;
  const digitsOnlyPhone = String(customer?.phone || '').replace(/\D/g, '');
  const normalizedPhone =
    digitsOnlyPhone.length >= 10 ? digitsOnlyPhone.slice(-10) : '9999999999';

  const orderMeta = {};
  if (returnUrl && typeof returnUrl === 'string') {
    orderMeta.return_url = returnUrl;
  }
  // Cashfree requires notify_url to be HTTPS (non-HTTPS localhost URLs fail validation).
  if (notifyUrl && typeof notifyUrl === 'string' && /^https:\/\//i.test(notifyUrl)) {
    orderMeta.notify_url = notifyUrl;
  }

  const request = {
    order_id: orderId,
    order_amount: Number(Number(amountRupees).toFixed(2)),
    order_currency: currency,
    customer_details: {
      customer_id: sanitizedCustomerId,
      customer_email: customer?.email || 'customer@example.com',
      customer_phone: normalizedPhone,
      customer_name: customer?.name || 'Valued Customer',
    },
    ...(Object.keys(orderMeta).length > 0 ? { order_meta: orderMeta } : {}),
    order_note: notes?.note || `Parking booking ${notes?.bookingId || orderId}`,
    order_tags: notes,
  };

  const response = await cashfree.PGCreateOrder(request);
  return response?.data || response;
};

/**
 * Fetches payments for a Cashfree order to verify payment status.
 */
export const fetchCashfreeOrderPayments = async (orderId) => {
  const response = await cashfree.PGOrderFetchPayments(orderId);
  return response?.data || response;
};

/**
 * Verifies Cashfree webhook signature using constant-time comparison or SDK.
 */
export const verifyCashfreeWebhookSignature = ({ signature, rawBody, timestamp }) => {
  if (!signature || !rawBody || !timestamp) return false;
  try {
    // Replay protection: reject deliveries whose timestamp is older/newer than 5 minutes.
    const tsMs = Number(timestamp);
    if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > 5 * 60 * 1000) {
      logger.warn('[Cashfree] Webhook timestamp outside tolerance window');
      return false;
    }
    const secret = process.env.CASHFREE_SECRET_KEY || process.env.CASHFREE_CLIENT_SECRET || '';
    if (!secret) return false;
    const payload = timestamp + rawBody;
    const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64');
    return timingSafeMatch(expected, signature);
  } catch (err) {
    logger.warn('[Cashfree] Webhook signature verification failed:', err.message);
    return false;
  }
};

/**
 * Creates a Cashfree refund.
 */
export const createCashfreeRefund = async ({ orderId, refundAmount, refundId, refundNote = 'Cancellation' }) => {
  return processCashfreeRefund({ orderId, refundAmount, refundId, refundNote });
};

export default {
  LATE_PAYMENT_REFUND_MESSAGE,
  getActiveSlotAvailability,
  normalizeToPaise,
  calculateFee,
  calculatePrice,
  refundExpiredCapture,
  createRazorpayOrder,
  verifyPaymentSignature,
  verifyWebhookSignature,
  createCashfreeOrder,
  fetchCashfreeOrderPayments,
  verifyCashfreeWebhookSignature,
  createCashfreeRefund,
};
