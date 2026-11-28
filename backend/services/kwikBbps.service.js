import Razorpay from 'razorpay';
import crypto from 'crypto';
import { logger } from '../utils/logger.js';

const RAZORPAY_KEY_ID =
  process.env.RAZORPAY_KEY_ID;

const RAZORPAY_KEY_SECRET =
  process.env.RAZORPAY_KEY_SECRET;

const KWIK_BBPS_WEBHOOK_SECRET =
  process.env.KWIK_BBPS_WEBHOOK_SECRET ||
  process.env.RAZORPAY_WEBHOOK_SECRET ||
  '';

const razorpay = new Razorpay({
  key_id: RAZORPAY_KEY_ID,
  key_secret: RAZORPAY_KEY_SECRET,
});

/**
 * Generate REAL payable QR using Razorpay
 * User scans → pays → amount comes to your bank
 */
export async function generateKwikBbpsQr(
  payload
) {
  try {
    const {
      orderId,
      amountPaise,
      amount,
    } = payload;

    const finalAmountPaise = Number(
      amountPaise || amount
    );

    if (
      !finalAmountPaise ||
      finalAmountPaise <= 0
    ) {
      return {
        ok: false,
        status: 400,
        data: {
          message: 'Invalid amount',
        },
      };
    }

    // 🔥 QR expires in 10 min
    const closeBy =
      Math.floor(Date.now() / 1000) +
      10 * 60;

    // 🔥 Create real Razorpay QR
    const qr = await razorpay.qrCode.create({
      type: 'upi_qr',

      usage: 'single_use',

      fixed_amount: true,

      payment_amount: finalAmountPaise,

      description: `Recharge ${orderId}`,

      close_by: closeBy,

      notes: {
        orderId,
        type: 'kwik_bbps_recharge',
      },
    });

    return {
      ok: true,
      status: 200,
      data: {
        qrId: qr.id,

        qrString:
          qr.payment_uri ||
          qr.image_url ||
          null,

        qrImageUrl:
          qr.image_url || null,

        providerReferenceId:
          qr.id,

        expiresAt: closeBy,
      },
    };
  } catch (error) {
    logger.error(
      '[generateKwikBbpsQr] error',
      error
    );

    return {
      ok: false,
      status:
        error?.statusCode || 500,
      data: {
        message:
          error?.error?.description ||
          error.message,
      },
    };
  }
}

/**
 * Verify webhook signature
 */
export function verifyKwikBbpsWebhookSignature(
  rawBody,
  signature
) {
  // skip if not configured
  if (!KWIK_BBPS_WEBHOOK_SECRET)
    return true;

  if (!signature) return false;

  const expected = crypto
    .createHmac(
      'sha256',
      KWIK_BBPS_WEBHOOK_SECRET
    )
    .update(rawBody)
    .digest('hex');

  return expected === signature;
}

/**
 * Normalize payment status
 */
export function extractKwikOrderStatus(
  payload = {}
) {
  const eventName = String(
    payload.event || ''
  ).toLowerCase();

  if (eventName === 'payment.captured') {
    return 'paid';
  }

  if (eventName === 'payment.failed') {
    return 'failed';
  }

  const normalized = String(
    payload.status ||
    payload.paymentStatus ||
    payload.txnStatus ||
    payload.transactionStatus ||
    payload.event ||
    ''
  ).toLowerCase();

  // SUCCESS
  if (
    [
      'paid',
      'success',
      'successful',
      'captured',
      'completed',
      'payment.captured',
    ].includes(normalized)
  ) {
    return 'paid';
  }

  // FAILED
  if (
    [
      'failed',
      'failure',
      'declined',
      'rejected',
      'payment.failed',
    ].includes(normalized)
  ) {
    return 'failed';
  }

  // EXPIRED
  if (
    [
      'expired',
      'timeout',
      'cancelled',
    ].includes(normalized)
  ) {
    return 'expired';
  }

  return 'qr_generated';
}
