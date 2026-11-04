// backend/services/payment.service.js
import crypto from 'crypto';
import razorpay from '../config/razorpay.js';
import { getAvailability } from './availabilityService.js';
import { logger } from '../utils/logger.js';
import { LATE_PAYMENT_REFUND_MESSAGE, refundExpiredCapture } from './refund.service.js';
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
};
