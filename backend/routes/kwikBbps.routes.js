import express from 'express';
import KwikBbpsOrder from '../models/KwikBbpsOrder.js';
import {
  extractKwikOrderStatus,
  generateKwikBbpsQr,
  verifyKwikBbpsWebhookSignature,
} from '../services/kwikBbps.service.js';
import { validate } from '../middlewares/validation.js';
import { generateKwikQrSchema, getKwikOrderSchema } from '../schemas/kwikBbps/index.js';
import { webhookBodySchema } from '../schemas/payment/index.js';

const router = express.Router();

function emitKwikBbpsUpdate(order) {
  if (!global.io || !order) return;

  const payload = {
    orderId: order.orderId,
    amountPaise: order.amountPaise,
    amountRupees: order.amountRupees,
    status: order.status,
    qrId: order.qrId,
    qrString: order.qrString,
    qrImageUrl: order.qrImageUrl,
    providerReferenceId: order.providerReferenceId,
    paidAt: order.paidAt,
  };

  // NEW: Dedicated socket event/room for Kwik BBPS flow only.
  global.io.to(`kwik-bbps-order:${order.orderId}`).emit('kwik-bbps:payment-updated', payload);
  global.io.emit('kwik-bbps:payment-updated', payload);
}

function normalizeGenerateQrResponse(data = {}) {
  return {
    qrId: data.qrId || data.qr_id || data.id || null,
    qrString: data.qrString || data.qr_string || data.qrData || data.qr_data || data.upiQrString || null,
    qrImageUrl: data.qrImageUrl || data.qr_image_url || data.qrImage || data.imageUrl || data.qrUrl || null,
    providerReferenceId:
      data.providerReferenceId || data.provider_reference_id || data.referenceId || data.reference_id || null,
  };
}

function extractWebhookAmountPaise(payload = {}) {
  const paymentEntity = payload?.payload?.payment?.entity || {};
  const rawAmount =
    paymentEntity.amount ??
    payload.amountPaise ??
    payload.amount_paise ??
    payload.amount ??
    payload.paidAmountPaise ??
    payload.paid_amount_paise ??
    payload.paidAmount;

  const parsedAmount = Number(rawAmount);
  return Number.isInteger(parsedAmount) && parsedAmount > 0 ? parsedAmount : null;
}

// NEW: Generate QR for Kwik BBPS without touching existing payment routes.
router.post('/generate-qr', validate({ body: generateKwikQrSchema }), async (req, res) => {
  try {
    const { orderId, amountPaise, amount, customerMobile, customerName, notes = {} } = req.body || {};

    if (!orderId || !String(orderId).trim()) {
      return res.status(400).json({ success: false, message: 'orderId is required' });
    }

    // NEW: app can send either amountPaise or plain amount, both treated as paise.
    const parsedAmountPaise = Number(amountPaise ?? amount);
    if (!Number.isInteger(parsedAmountPaise) || parsedAmountPaise <= 0) {
      return res.status(400).json({
        success: false,
        message: 'amount or amountPaise must be a positive integer in paise',
      });
    }

    const existingOrder = await KwikBbpsOrder.findOne({ orderId: String(orderId).trim() });
    if (existingOrder?.status === 'paid') {
      return res.status(200).json({
        success: true,
        message: 'Order already marked paid',
        order: existingOrder,
      });
    }

    const providerPayload = {
      orderId: String(orderId).trim(),
      amountPaise: parsedAmountPaise,
      customerMobile: customerMobile || undefined,
      customerName: customerName || undefined,
      notes,
    };

    const providerResult = await generateKwikBbpsQr(providerPayload);
    if (!providerResult.ok) {
      return res.status(providerResult.status || 500).json({
        success: false,
        message: providerResult.data?.message || 'Failed to generate Kwik BBPS QR',
        providerResponse: providerResult.data,
      });
    }

    const normalized = normalizeGenerateQrResponse(providerResult.data || {});
    const order = await KwikBbpsOrder.findOneAndUpdate(
      { orderId: String(orderId).trim() },
      {
        $set: {
          amountPaise: parsedAmountPaise,
          amountRupees: Number((parsedAmountPaise / 100).toFixed(2)),
          status: 'qr_generated',
          qrId: normalized.qrId,
          qrString: normalized.qrString,
          qrImageUrl: normalized.qrImageUrl,
          providerReferenceId: normalized.providerReferenceId,
          customerMobile: customerMobile || null,
          customerName: customerName || null,
          notes,
          generateQrRequest: providerPayload,
          generateQrResponse: providerResult.data,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    emitKwikBbpsUpdate(order);

    return res.status(200).json({
      success: true,
      message: 'Recharge QR generated successfully',
      order,
    });
  } catch (error) {
    console.error('[kwik-bbps/generate-qr] error', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to generate recharge QR',
      error: error.message,
    });
  }
});

// NEW: Query status for app polling fallback.
router.get('/order/:orderId', validate({ params: getKwikOrderSchema }), async (req, res) => {
  try {
    const order = await KwikBbpsOrder.findOne({ orderId: req.params.orderId });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Kwik BBPS order not found' });
    }

    return res.status(200).json({ success: true, order });
  } catch (error) {
    console.error('[kwik-bbps/get-order] error', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch Kwik BBPS order',
      error: error.message,
    });
  }
});

// NEW: Separate Razorpay webhook for recharge QR flow.
// Existing booking payment webhook remains untouched.
router.post('/webhook', async (req, res) => {
  try {
    const signature = req.headers['x-razorpay-signature'] || req.headers['x-signature'] || req.headers['x-webhook-signature'];
    const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body || {});
    const isValidSignature = verifyKwikBbpsWebhookSignature(rawBody, signature);
    if (!isValidSignature) {
      return res.status(400).json({ success: false, message: 'Invalid recharge webhook signature' });
    }

    const payload = Buffer.isBuffer(req.body) ? JSON.parse(rawBody || '{}') : req.body || {};

    // (b) only then parse/validate the payload shape with Zod.
    const validationResult = webhookBodySchema.safeParse(payload);
    if (!validationResult.success) {
      return res.status(400).json({ success: false, message: 'Invalid recharge webhook payload structure' });
    }

    const paymentEntity = payload?.payload?.payment?.entity || {};
    const paymentNotes = paymentEntity.notes || {};

    const orderId = String(
      paymentNotes.orderId ||
        payload.orderId ||
        payload.order_id ||
        payload.merchantOrderId ||
        ''
    ).trim();
    if (!orderId) {
      return res.status(200).json({ success: true, message: 'Webhook ignored: orderId missing' });
    }

    const order = await KwikBbpsOrder.findOne({ orderId });
    if (!order) {
      return res.status(200).json({ success: true, message: 'Webhook ignored: order not found' });
    }

    const nextStatus = extractKwikOrderStatus(payload);
    const webhookAmountPaise = extractWebhookAmountPaise(payload);
    const paidAt =
      nextStatus === 'paid'
        ? new Date(
            paymentEntity.created_at
              ? Number(paymentEntity.created_at) * 1000
              : payload.paidAt || payload.paymentTime || payload.completedAt || Date.now()
          )
        : order.paidAt;

    order.status = nextStatus;
    // NEW: save paid/reported amount from webhook when provider sends it.
    if (webhookAmountPaise) {
      order.amountPaise = webhookAmountPaise;
      order.amountRupees = Number((webhookAmountPaise / 100).toFixed(2));
    }
    order.paymentId = paymentEntity.id || order.paymentId;
    order.providerReferenceId = paymentEntity.id || order.providerReferenceId || order.qrId;
    order.lastWebhookPayload = payload;
    order.webhookEvents.push({
      receivedAt: new Date(),
      payload,
    });

    // NEW: save exact paid response for future reconciliation/debugging.
    if (nextStatus === 'paid') {
      order.paidAt = paidAt;
      order.paidResponse = payload;
    }

    await order.save();
    emitKwikBbpsUpdate(order);

    return res.status(200).json({ success: true, message: 'Recharge webhook processed' });
  } catch (error) {
    console.error('[kwik-bbps/webhook] error', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to process recharge webhook',
      error: error.message,
    });
  }
});

export default router;
