// backend/controllers/payment.controller.js
// Payment initiation, verification, and signature helpers

import crypto from 'crypto';
import Razorpay from 'razorpay';
import logger from '../utils/logger.js';

const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID;
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;

export const razorpay = new Razorpay({
  key_id: RAZORPAY_KEY_ID || 'dummy_id',
  key_secret: RAZORPAY_KEY_SECRET || 'dummy_secret',
});

/**
 * Verify Razorpay payment signature
 */
export const verifyRazorpaySignature = ({ orderId, paymentId, signature }) => {
  if (!orderId || !paymentId || !signature) return false;
  try {
    const generatedSignature = crypto
      .createHmac('sha256', RAZORPAY_KEY_SECRET || '')
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
    return generatedSignature === signature;
  } catch (error) {
    logger.error('Razorpay signature verification error', error);
    return false;
  }
};

/**
 * Verify Razorpay webhook signature
 */
export const verifyWebhookSignature = ({ body, signature, webhookSecret }) => {
  if (!body || !signature || !webhookSecret) return false;
  try {
    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(body)
      .digest('hex');
    return expectedSignature === signature;
  } catch (error) {
    logger.error('Webhook signature verification error', error);
    return false;
  }
};
