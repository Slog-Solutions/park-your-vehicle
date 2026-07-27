/**
 * @openapi
 * tags:
 *   - name: Payment
 *     description: Razorpay Payment Flow
 *
 * /api/payment/initiate-payment:
 *   post:
 *     tags: [Payment]
 *     security:
 *       - bearerAuth: []
 *     summary: Create Razorpay order
 *
 * /api/payment/verify-payment:
 *   post:
 *     tags: [Payment]
 *     security:
 *       - bearerAuth: []
 *     summary: Verify payment and update booking
 */


// backend/routes/payment.js


import express from 'express';
import Razorpay from 'razorpay';
import crypto from 'crypto';
import QRCode from 'qrcode';
import { protect, superAdminOnly } from '../middleware/auth.js';
import Booking from '../models/Booking.js';
import { scheduleBookingEndReminders } from '../utils/notificationScheduler.js';
import ParkingSpace from '../models/ParkingSpace.js';
import SystemConfig from '../models/SystemConfig.js';
import { Coupon } from '../models/coupon.model.js';
import { sendNotificationToUser } from '../cronjob.js';
import { markCouponUsed } from '../controllers/coupon.controller.js';
import User from '../models/User.js';
import { StatePricing } from "../models/statePricing.model.js";
import { NumberListInstance } from 'twilio/lib/rest/pricing/v2/voice/number.js';
import { sendBulkSms } from '../utils/sendBulkSms.js';
import { sendInvoiceEmail } from '../config/mail.config.js';
import { generateInvoicePdf } from '../utils/generateInvovicePdf.js';
import { PaymentRecord } from '../models/PaymentRecord.js';
import { getCapacity } from '../services/inventoryService.js';
import { withLock } from '../services/lockService.js';
import { AuditLog } from '../models/AuditLog.js';
import { validate } from '../middleware/validation.js';
import {
  webhookBodySchema,
  createQrSchema,
  initiatePaymentSchema,
  verifyPaymentSchema,
  cashPaymentParamsSchema,
  cashPaymentBodySchema,
  paymentDetailsQuerySchema,
  createBuyerQrSchema,
  createFineQrSchema,
  chargeFeeSchema,
  adminPaymentsQuerySchema,
  adminCaptainsQuerySchema,
  invoiceParamsSchema
} from '../schemas/payment/index.js';

const router = express.Router();

const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID ;
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET ;

// const { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } = process.env;
// if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
//   throw new Error('Razorpay live keys are not set. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to your env.');
// }

const razorpay = new Razorpay({
  key_id: RAZORPAY_KEY_ID,
  key_secret: RAZORPAY_KEY_SECRET,
});

// Customer-facing copy for a payment that captured AFTER the slot was released.
const LATE_PAYMENT_REFUND_MESSAGE =
  "Funds were deducted but your slot was not reserved in time — your payment will be automatically refunded within 2-3 working days.";

// Called from the webhook / verify-payment when a payment is captured for a
// booking that was ALREADY auto-cancelled (its hold/payment window expired and
// the slot was released). We must NOT resurrect the dead booking — the slot may
// now belong to another buyer — so we refund the captured money and tell the
// user. Idempotent: safe to call once per late capture.
async function refundExpiredCapture({ booking, paymentId, amountPaise, record }) {
  let refund = null;
  try {
    refund = await razorpay.payments.refund(paymentId, {
      amount: amountPaise,
      speed: 'optimum',
      notes: { reason: 'slot_expired_before_payment', bookingId: String(booking._id) },
    });
  } catch (e) {
    // Razorpay rejects an over-refund, so a double-fire here safely no-ops.
    console.error('[late-payment refund] razorpay refund failed:', e?.message || e);
  }

  booking.paymentStatus = 'refunded';
  booking.status = 'cancelled';
  booking.paymentId = paymentId;
  booking.refund = {
    ...(booking.refund ? (booking.refund.toObject ? booking.refund.toObject() : booking.refund) : {}),
    amount: amountPaise / 100,
    razorpayRefundId: refund?.id || null,
    status: refund ? 'pending' : 'failed',
    refundRequestedAt: new Date(),
    reason: 'slot_expired_before_payment',
    message: LATE_PAYMENT_REFUND_MESSAGE,
  };
  await booking.save();

  if (record) {
    record.status = 'refund_pending';
    record.razorpayPaymentId = paymentId;
    record.webhookProcessed = true;
    record.verifyProcessed = true;
    await record.save();
  }

  try {
    await AuditLog.create({
      entityType: 'booking',
      entityId: booking._id,
      action: 'late_payment_auto_refund',
      previousState: { status: 'cancelled', paymentStatus: 'pending' },
      newState: { status: 'cancelled', paymentStatus: 'refunded' },
      source: 'webhook',
    });
  } catch (e) { /* audit is best-effort */ }

  try {
    if (global.io) {
      const populated = await Booking.findById(booking._id)
        .populate('parkingSpace')
        .populate('user', 'name email phone');
      global.io.emit('booking-updated', { booking: populated });
      const uid = populated?.user?._id?.toString() || populated?.user?.toString();
      if (uid) global.io.to(`user-${uid}`).emit('booking-updated', { booking: populated });
    }
    await sendNotificationToUser(booking, 'Refund initiated', LATE_PAYMENT_REFUND_MESSAGE);
  } catch (e) {
    console.warn('[late-payment refund] notify failed:', e?.message || e);
  }
}

const getActiveSlotAvailability = async (parkingSpaceId, vehicleType = null) => {
  const parking = await ParkingSpace.findById(parkingSpaceId);
  if (!parking) return null;
  const allowedVehicleTypes = ["twoWheeler", "fourWheeler", "heavyWheeler"];
  const normalizedVehicleType = allowedVehicleTypes.includes(vehicleType) ? vehicleType : null;

  const baseAvailable =
    normalizedVehicleType && parking.availableVehicleSpots?.[normalizedVehicleType] !== undefined
      ? Number(parking.availableVehicleSpots[normalizedVehicleType])
      : Number(parking.availableSpots ?? parking.totalSpots ?? 0);

  const activePayOutCount = await Booking.countDocuments({
    parkingSpace: parking._id,
    ...(normalizedVehicleType ? { vehicleType: normalizedVehicleType } : {}),
    bookingType: "walkin",
    paymentMode: "pay_out",
    status: "active",
  });

  // Calculate walk-in reserved slots
  let reservedSlots = 0;
  const currentTotalSpots = normalizedVehicleType && parking.vehicleSpots?.[normalizedVehicleType] !== undefined
    ? Number(parking.vehicleSpots[normalizedVehicleType])
    : Number(parking.totalSpots ?? 1);

  if (currentTotalSpots > 1) { // Only reserve if there's more than 1 spot total
    let reservePercent = parking.walkInReservePercent;
    let minSlots = 1;
    
    if (reservePercent === null || reservePercent === undefined) {
      const config = await SystemConfig.findOne();
      reservePercent = config ? config.globalWalkInReservePercent : 10;
      minSlots = config ? config.globalWalkInReserveMinSlots : 1;
    }
    
    if (reservePercent > 0) {
      reservedSlots = Math.max(minSlots, Math.round(currentTotalSpots * (reservePercent / 100)));
    }
  }

  const finalAvailable = Math.max(0, baseAvailable - activePayOutCount - reservedSlots);

  return {
    parking,
    availableSpots: finalAvailable,
  };
};

function normalizeToPaise(amount, opts = { isPaise: undefined }) {
  const parsed = Number(amount);
  if (Number.isNaN(parsed) || parsed <= 0) return null;
  if (opts.isPaise === true) return Math.round(parsed);
  return Math.round(parsed * 100);
}

const calculateFee = (fee) => {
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

const calculatePrice = ({
  parking,
  vehicleType,
  durationType,
  startTime,
  endTime,
  passType
}) => {
  const pricing = parking.pricing || {};
  const hours = Math.max(
    1,
    Math.ceil((new Date(endTime) - new Date(startTime)) / (1000 * 60 * 60))
  );
  const days = Math.ceil(hours / 24);

  if (durationType === "hourly") {
    const slabs = pricing?.hourly?.[vehicleType]?.slabs;
    if (slabs && slabs.length > 0) {
      let total = 0;
      for (const slab of slabs) {
        if (hours > slab.fromHour) {
          const applicable = Math.min(hours, slab.toHour) - slab.fromHour;
          total += slab.type === "fixed" ? slab.price : applicable * slab.price;
        }
      }
      if (total > 0) return total;
    }
  }

  if (durationType === "day") {
    const price = pricing?.day?.[vehicleType];
    if (price) return price * days;
  }

  if (durationType === "pass") {
    const price = pricing?.pass?.[passType]?.[vehicleType];
    if (price) return price;
  }

  return hours * (parking.pricePerHour || parking.priceParking || 0);
};

router.post("/webhook", async (req, res) => {
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    const signature = req.headers["x-razorpay-signature"];
    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(req.body.toString())
      .digest("hex");

    if (signature !== expectedSignature) {
      console.log("Invalid webhook signature");
      return res.status(400).send("Invalid signature");
    }

    const event = JSON.parse(req.body.toString());

    // (b) only then parse/validate the payload shape with Zod.
    const validationResult = webhookBodySchema.safeParse(event);
    if (!validationResult.success) {
      console.log("Invalid webhook payload structure");
      return res.status(400).json({ success: false, error: "Invalid webhook payload structure" });
    }
    
    // qr_code.credited fires for UPI QR payments (no Razorpay order involved).
    // Its notes live on the QR CODE entity, not the payment entity — Razorpay
    // does not copy them onto payment.notes — so without this branch a QR
    // payment.captured event (if it fires at all) carries no bookingId and is
    // silently dropped below, taking the customer's money with the booking
    // never confirmed.
    if (event.event === "payment.captured" || event.event === "qr_code.credited") {

  const payment = event.payload.payment?.entity;
  if (!payment) return res.status(200).json({ received: true });

  const bookingId = payment.notes?.bookingId || event.payload.qr_code?.entity?.notes?.bookingId;
  const type = payment.notes?.type || event.payload.qr_code?.entity?.notes?.type || "normal";

  if (!bookingId) return res.status(200).json({ received: true });

  // QR payments have no Razorpay order — only look up a PaymentRecord when
  // there's an order id to key off of.
  const record = payment.order_id
    ? await PaymentRecord.findOne({ razorpayOrderId: payment.order_id })
    : null;
  if (record && record.webhookProcessed) {
    return res.status(200).json({ received: true });
  }

  const booking = await Booking.findById(bookingId);

  if (!booking) return res.status(200).json({ received: true });

  if (booking.paymentStatus === "paid" && type !== "fine") {
    if (record) {
      record.webhookProcessed = true;
      await record.save();
    }
    return res.status(200).json({ received: true });
  }

  // Pay-after-expiry guard: the booking's window already elapsed and the cron
  // released the slot (status 'cancelled'), or it was already refunded. Do NOT
  // resurrect it — refund the captured money and notify. ('fine' is paid on an
  // active/overdue booking, never this path.)
  if (type !== "fine" && (booking.status === "cancelled" || booking.paymentStatus === "refunded")) {
    if (booking.paymentStatus !== "refunded") {
      await refundExpiredCapture({ booking, paymentId: payment.id, amountPaise: payment.amount, record });
    } else if (record && !record.webhookProcessed) {
      record.webhookProcessed = true;
      record.status = 'refund_pending';
      await record.save();
    }
    return res.status(200).json({ received: true });
  }

  const lockKey = `lock:parking:${booking.parkingSpace}:${booking.vehicleType || 'all'}`;
  let lateCaptureRefund = false;

  try {
    await withLock(lockKey, 10000, async () => {
      const lockedBooking = await Booking.findById(bookingId);
      if (lockedBooking.paymentStatus === 'paid' && type !== 'fine') return;

      // Race guard: the cron may have cancelled this booking while we waited for
      // the lock. If so, don't mark paid here — flag for refund after the lock.
      if (type !== 'fine' && (lockedBooking.status === 'cancelled' || lockedBooking.paymentStatus === 'refunded')) {
        lateCaptureRefund = lockedBooking.paymentStatus !== 'refunded';
        Object.assign(booking, lockedBooking.toObject());
        booking.isNew = false;
        return;
      }

      // Payment already captured by Razorpay — ALWAYS confirm the booking.
      // Capacity is enforced earlier (reservation hold + pre-order check), so we
      // never drop a captured payment here (that would be money taken with no
      // confirmed booking).
      lockedBooking.paymentStatus = "paid";
      lockedBooking.paymentMethod = "razorpay";
      lockedBooking.paymentId = payment.id;
      lockedBooking.totalPrice = payment.amount / 100;

      Object.assign(booking, lockedBooking.toObject());
      booking.isNew = false;
    });

    if (lateCaptureRefund) {
      await refundExpiredCapture({ booking, paymentId: payment.id, amountPaise: payment.amount, record });
      return res.status(200).json({ received: true });
    }
    
    try {
      await AuditLog.create({
        entityType: 'booking',
        entityId: booking._id,
        action: 'payment_captured',
        previousState: { paymentStatus: 'pending' },
        newState: { paymentStatus: 'paid' },
        source: 'webhook'
      });
    } catch (auditErr) {
      console.warn("Failed to log payment captured audit", auditErr);
    }
  } catch (err) {
    if (err.message === "Parking full during webhook" || err.message === "Parking not found") {
      return res.status(200).json({ received: true });
    }
    console.error("Webhook processing error:", err);
    return res.status(500).send("Webhook error");
  }

  if (record) {
    record.webhookProcessed = true;
    record.status = 'captured';
    await record.save();
  }

// 🔥 HANDLE DIFFERENT TYPES SAFELY
if (type === "fine") {
  booking.overdueFinePaid = true;

  // ✅ Only update if currently overdue
  if (booking.status === "overdue") {
    booking.status = "active";
  }

} else if (type === "buyer") {
  // buyer QR flow
  if (!["active", "overdue"].includes(booking.status)) {
    booking.status = "accepted";
  }

} else {

  if (booking.bookingType === "walkin") {
    if (booking.paymentMode === "pay_out") {
      booking.status = "completed";
      booking.completedAt = new Date();
      booking.sessionEndAt = new Date();
      booking.endTime = booking.sessionEndAt;
      booking.startedAt = booking.startedAt || new Date();
    } else {
      booking.status = "active";
      booking.startedAt = new Date();

      if (!booking.secondOtp) {
        booking.secondOtp = Math.floor(100000 + Math.random() * 900000).toString();
      }

      console.log("[payment-webhook] sending walkin checkout otp", {
        bookingId: booking._id.toString(),
        hasContactNumber: Boolean(booking.contactNumber),
      });
      const smsSent = await sendBulkSms(booking.contactNumber, booking.secondOtp);
      console.log("[payment-webhook] walkin checkout otp sms result", {
        bookingId: booking._id.toString(),
        sent: Boolean(smsSent),
      });
    }

  } else {

    if (!["active", "overdue"].includes(booking.status)) {
      booking.status = "accepted";
    }

  }

}

  // ✅ COUPON HANDLING (IMPORTANT)
if (booking.coupon?.couponId) {
  const coupon = await Coupon.findById(booking.coupon.couponId);

  if (!coupon) {
    console.warn("Coupon not found in webhook");
  } else {
    const vehicleNumber = booking.coupon.vehicleNumber;

    // 🚫 prevent reuse
    if (coupon.isUsedByVehicle(vehicleNumber)) {
      console.warn("Coupon already used for vehicle:", vehicleNumber);
    } else {
      // ✅ mark used
      await markCouponUsed(
        booking.user,
        coupon._id,
        vehicleNumber
      );

      console.log("✅ Coupon marked used via QR:", coupon.code);
    }
  }
}


  await booking.save();

  const populated = await Booking.findById(booking._id)
  .populate("parkingSpace")
  .populate("user", "name email phone");

  if (!booking.invoiceGenerated) {
    booking.invoiceNumber = `INV-${Date.now().toString().slice(-5)}-${String(booking._id).slice(-3).toUpperCase()}`;
    await booking.save();

    setImmediate(async () => {
      try {
        const freshBooking = await Booking.findById(booking._id)
          .populate("parkingSpace")
          .populate("user","name email phone");
        
        const invoiceUrl = await generateInvoicePdf(freshBooking.toObject());
        
        freshBooking.invoiceUrl = invoiceUrl;
        freshBooking.invoiceGenerated = true;
        await freshBooking.save();

        await sendInvoiceEmail({
          email: freshBooking?.user?.email,
          name: freshBooking?.user?.name,
          booking: freshBooking,
          invoiceUrl
        });
      } catch (invErr) {
        console.error("[webhook] async invoice generation failed:", invErr);
      }
    });
  }

if (global.io) {
  try {
    global.io.emit("booking-updated", {
      booking: populated
    });

    if (booking.user) {
      global.io
        .to(booking.user.toString())
        .emit("booking-updated", { booking: populated });
    }

    const isPayOutWalkInWebhook = booking.bookingType === "walkin" && booking.paymentMode === "pay_out";
    if (isPayOutWalkInWebhook) {
      const slotInfo = await getActiveSlotAvailability(booking.parkingSpace, booking.vehicleType);
      if (slotInfo) {
        global.io.emit("parking-updated", {
          parkingId: slotInfo.parking._id.toString(),
          availableSpots: slotInfo.availableSpots,
        });
      }
    }

  } catch (err) {
    console.warn("Socket emit error:", err);
  }
}
}

// 🔥 HANDLE REFUND EVENTS
if (event.event === "refund.processed" || event.event === "refund.failed") {

  const refund = event.payload.refund.entity;

  const paymentId = refund.payment_id;
  const refundId = refund.id;
  const status = refund.status; // processed / failed

  console.log("🔔 Refund webhook received:", {
    paymentId,
    refundId,
    status
  });

  const booking = await Booking.findOne({ paymentId });

  if (!booking) {
    console.log("⚠️ Booking not found for refund");
    return res.status(200).json({ received: true });
  }

  // ✅ update refund info
  booking.refund = {
    ...booking.refund,
    razorpayRefundId: refundId,
    status: status,
    processedAt: new Date(),
  };

  // ✅ update payment status ONLY if processed
  if (status === "processed") {
    booking.paymentStatus = "refunded";
  }

  await booking.save();

  console.log("✅ Refund status updated in DB:", booking._id);
}

    res.status(200).json({ received: true });

  } catch (err) {

    console.error("Webhook error:", err);

    res.status(500).send("Webhook error");

  }
});


router.post("/create-qr", protect, validate({ body: createQrSchema }), async (req, res) => {
  try {

    const { bookingId, endTime } = req.body;
    console.log("booking id : ",bookingId)

    const booking = await Booking.findById(bookingId);

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found"
      });
    }

    if (booking.paymentStatus === "paid") {
      return res.status(400).json({
        success: false,
        message: "Booking already paid"
      });
    }

    const actualEndTime = endTime
      ? new Date(endTime)
      : booking.bookingType === 'walkin' && booking.paymentMode === 'pay_out'
        ? new Date()
        : null;

    if (actualEndTime && (isNaN(actualEndTime) || actualEndTime.getTime() <= new Date(booking.startTime).getTime())) {
      return res.status(400).json({
        success: false,
        message: "endTime must be after startTime"
      });
    }

    // If caller provided endTime, or this is pay_out checkout, recalc booking.totalPrice for this temporary QR
    if (actualEndTime) {
      try {
        const parking = await ParkingSpace.findById(booking.parkingSpace);
        if (!parking) throw new Error('Parking space not found');
        const state = (parking.address?.state || '').toLowerCase().trim();
        const config = await StatePricing.findOne({ state });
        const baseAmount = calculatePrice({
          parking,
          vehicleType: booking.vehicleType,
          durationType: booking.durationType || 'hourly',
          startTime: booking.startTime,
          endTime: actualEndTime,
          passType: booking.passType,
        });
        const discountPercent = Number(parking.discount || 0);
        const discountAmount = Math.round((baseAmount * discountPercent) / 100);
        const priceAfterDiscount = baseAmount - discountAmount;
        let finalAmount = priceAfterDiscount;

        if (config) {
          const convenience = calculateFee(config.convenienceFee);
          const handling = calculateFee(config.handlingFee);
          const late = booking.status === 'overdue' ? calculateFee(config.lateFee) : { originalAmount:0, discountType:'flat', discountValue:0, discountAmount:0, finalAmount:0 };
          const gstPercent = config.gstPercent || 0;
          const gstAmount = (priceAfterDiscount * gstPercent) / 100;
          finalAmount = priceAfterDiscount + convenience.finalAmount + handling.finalAmount + late.finalAmount + Number(gstAmount.toFixed(2));

          booking.convenienceFee = convenience.finalAmount;
          booking.handlingFee = handling.finalAmount;
          booking.lateFee = late.finalAmount;
        }

        booking.basePrice = baseAmount;
        booking.discountPercent = discountPercent;
        booking.discountAmount = discountAmount;
        booking.priceAfterDiscount = priceAfterDiscount;
        booking.totalPrice = Number(finalAmount.toFixed(2));
        booking.chargesApplied = true;
        await booking.save();
      } catch (err) {
        console.warn('create-qr: failed to recalc with endTime', err);
      }
    }

    const amountPaise = Math.round(Number(booking.totalPrice) * 100);

    const closeBy = Math.floor(Date.now() / 1000) + 10 * 60;

    let qrId;
    let qrImage;
    let paymentUrl = null;
    try {
      const qr = await razorpay.qrCode.create({
        type: "upi_qr",
        name: `booking_${booking._id.toString().slice(-6)}`,
        usage: "single_use",
        fixed_amount: true,
        payment_amount: amountPaise,
        description: `Parking booking ${booking._id}`,
        close_by: closeBy,
        notes: {
          bookingId: booking._id.toString(),
          type: "normal"
        }
      });
      qrId = qr.id;
      qrImage = qr.image_url;
      paymentUrl = qr.image_url;
    } catch (razorpayErr) {
      console.warn("Razorpay UPI QR Code API failed/not-enabled, trying Razorpay Payment Link fallback:", razorpayErr.message);
      try {
        const paymentLink = await razorpay.paymentLink.create({
          amount: amountPaise,
          currency: "INR",
          accept_partial: false,
          description: `Parking booking ${booking._id}`,
          customer: {
            name: booking.customerName || "Customer",
            contact: booking.contactNumber || "+919999999999",
            email: "customer@example.com"
          },
          notify: {
            sms: false,
            email: false
          },
          reminder_enable: false,
          notes: {
            bookingId: booking._id.toString(),
            type: "normal"
          },
          callback_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/payment-success`,
          callback_method: "get"
        });
        qrId = paymentLink.id;
        qrImage = await QRCode.toDataURL(paymentLink.short_url);
        paymentUrl = paymentLink.short_url;
        console.log("Successfully generated QR Code from Razorpay Payment Link:", paymentLink.short_url);
      } catch (linkErr) {
        console.error("Razorpay Payment Link creation also failed (likely invalid credentials):", linkErr.message);
        const upiUrl = `upi://pay?pa=slogsolutions@okaxis&pn=SLOG%2520SOLUTIONS&am=${booking.totalPrice}&cu=INR&tn=ParkingBooking_${booking._id.toString().slice(-6)}`;
        qrId = `local_${booking._id.toString().slice(-6)}`;
        qrImage = await QRCode.toDataURL(upiUrl);
        paymentUrl = upiUrl;
      }
    }

    booking.qrCodeId = qrId;
    await booking.save();

    res.json({
      success: true,
      qrId: qrId,
      qrImage: qrImage,
      paymentUrl: paymentUrl,
      amount: booking.totalPrice,
      expiresAt: closeBy
    });

  } catch (err) {

    console.error("QR creation error", err);

    res.status(500).json({
      success: false,
      message: "QR creation failed",
      error:err
    });

  }
});

router.post('/initiate-payment', protect, validate({ body: initiatePaymentSchema }), async (req, res) => {
  try {
    const { bookingId, amount, isPaise, extend, fine } = req.body;

    if (!bookingId) return res.status(400).json({ success: false, message: 'bookingId required' });
    if (amount === undefined || amount === null || amount === '') {
      return res.status(400).json({ success: false, message: 'amount required' });
    }

    const amountPaise = normalizeToPaise(amount, { isPaise });
    if (!amountPaise || !Number.isInteger(amountPaise) || amountPaise <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid amount (could not normalize to paise)' });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });

    // Check idempotency (prevent duplicate active orders)
    const type = fine ? 'fine' : (extend ? 'extension' : 'booking');
    const idempotencyKey = `${bookingId}_${amountPaise}_${type}`;
    const existingRecord = await PaymentRecord.findOne({ idempotencyKey, status: 'created' });
    
    if (existingRecord) {
      return res.status(200).json({
        success: true,
        orderId: existingRecord.razorpayOrderId,
        amount: existingRecord.amount / 100,
        currency: existingRecord.currency,
        receipt: `existing_${bookingId}`,
        bookingId,
      });
    }

    const shortBooking = String(bookingId).slice(-8);
    const shortTs = Date.now().toString().slice(-6);
    const receipt = `r_${shortBooking}_${shortTs}`;

    const options = {
      amount: amountPaise,
      currency: 'INR',
      receipt,
      payment_capture: 1,
      // notes are echoed back on the payment entity in the webhook payload.
      // Without bookingId here the payment.captured webhook cannot resolve the
      // booking and the server can never confirm a card/UPI/netbanking payment.
      notes: {
        bookingId: String(bookingId),
        type,
      },
    };

    const parking = await ParkingSpace.findById(booking.parkingSpace);

    if (!parking) {
      return res.status(404).json({
        success: false,
        message: "Parking not found"
      });
    }

    const capacity = getCapacity(parking, booking.vehicleType);

    // 🔥 TIME-BASED CHECK
    // Count paid AND pending-payment bookings (mirrors holdSlot's capacity
    // gate) so this pre-check doesn't miss slots already claimed by another
    // buyer's in-flight payment. Excludes this booking's own id since it is
    // itself pending at this point. This is an early, friendly rejection only
    // — once a payment is actually captured it is always honored (see
    // verify-payment / webhook), so this check never causes a paid customer
    // to be denied a confirmed booking.
    const overlappingCount = await Booking.countDocuments({
      _id: { $ne: booking._id },
      parkingSpace: booking.parkingSpace,
      startTime: { $lt: booking.endTime },
      endTime: { $gt: booking.startTime },
      status: { $in: ["accepted", "active", "overdue"] },
      paymentStatus: { $in: ["paid", "pending"] },
    });

    if (overlappingCount >= capacity) {
      return res.status(400).json({
        success: false,
        message: "No slots available"
      });
    }

    const order = await razorpay.orders.create(options);

    await PaymentRecord.create({
      bookingId,
      razorpayOrderId: order.id,
      amount: amountPaise,
      currency: 'INR',
      type,
      idempotencyKey
    });

    return res.status(200).json({
      success: true,
      orderId: order.id,
      amount: order.amount/100,
      currency: order.currency,
      receipt: order.receipt,
      bookingId,
    });
  } catch (err) {
    console.error('[initiate-payment] error', err);
    return res.status(500).json({ success: false, message: 'Failed to create order', error: err.message || err });
  }
});


router.post('/verify-payment', protect, validate({ body: verifyPaymentSchema }), async (req, res) => {
  try {
    const { bookingId, razorpay_order_id, razorpay_payment_id, razorpay_signature, extend, fine, endTime } = req.body;
    const { couponId, discount, vehicleNumber } = req.body;
    console.log("vehicle number : ", vehicleNumber)
    if (!bookingId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false, message: 'Missing required verification fields' });
    }

    // verify signature
    const generatedSignature = crypto
      .createHmac('sha256', RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (generatedSignature !== razorpay_signature) {
      console.warn('[verify-payment] signature mismatch', { generatedSignature, razorpay_signature });
      return res.status(400).json({ success: false, message: 'Invalid payment signature' });
    }

    // try to fetch payment to get captured amount
    let paidPaise = null;
    try {
      const payment = await razorpay.payments.fetch(razorpay_payment_id);
      paidPaise = Number(payment.amount); // paise
    } catch (errFetch) {
      console.warn('[verify-payment] payment fetch failed', errFetch);
      try {
        const order = await razorpay.orders.fetch(razorpay_order_id);
        paidPaise = Number(order.amount);
      } catch (errOrder) {
        console.error('[verify-payment] order fetch fallback failed', errOrder);
      }
    }

    if (!paidPaise || isNaN(paidPaise) || paidPaise <= 0) {
      return res.status(400).json({ success: false, message: 'Unable to determine paid amount from Razorpay' });
    }

    const paidRupees = Number((paidPaise / 100.0).toFixed(2));

    const booking = await Booking.findById(bookingId);
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });

    // Idempotency check via PaymentRecord
    const record = await PaymentRecord.findOne({ razorpayOrderId: razorpay_order_id });
    if (record && record.verifyProcessed) {
      return res.status(200).json({
        success: true,
        message: 'Payment already verified',
        booking,
      });
    }

    const isPayOutWalkIn = booking.bookingType === "walkin" && booking.paymentMode === "pay_out";
    const actualEndTime = isPayOutWalkIn ? (endTime ? new Date(endTime) : new Date()) : null;

    if (actualEndTime && (isNaN(actualEndTime) || actualEndTime.getTime() <= new Date(booking.startTime).getTime())) {
      return res.status(400).json({ success: false, message: 'endTime must be after startTime' });
    }

    // Pay-after-expiry guard (same as the webhook): an INITIAL booking payment
    // that captured after the slot was released must be refunded, not
    // resurrected. Fine/extension payments run on an already-active booking and
    // are unaffected.
    const isInitialPayment =
      !(fine === true || fine === 'true' || fine === 1) &&
      !(extend === true || extend === 'true' || extend === 1);
    if (isInitialPayment && (booking.status === 'cancelled' || booking.paymentStatus === 'refunded')) {
      if (booking.paymentStatus !== 'refunded') {
        await refundExpiredCapture({ booking, paymentId: razorpay_payment_id, amountPaise: paidPaise, record });
      }
      return res.status(200).json({
        success: false,
        refunded: true,
        message: LATE_PAYMENT_REFUND_MESSAGE,
        booking,
      });
    }

    const lockKey = `lock:parking:${booking.parkingSpace}:${booking.vehicleType || 'all'}`;
    let lateCaptureRefund = false;

    await withLock(lockKey, 10000, async () => {
      // Re-fetch booking inside lock to ensure we have latest state
      const lockedBooking = await Booking.findById(bookingId);
      if (lockedBooking.paymentStatus === 'paid') return; // Already processed by another concurrent request

      // Race guard: cron may have cancelled the booking while we waited for the
      // lock. If so, don't mark paid — flag for refund after the lock.
      if (isInitialPayment && (lockedBooking.status === 'cancelled' || lockedBooking.paymentStatus === 'refunded')) {
        lateCaptureRefund = lockedBooking.paymentStatus !== 'refunded';
        Object.assign(booking, lockedBooking.toObject());
        booking.isNew = false;
        return;
      }

      // Payment is already captured by Razorpay — ALWAYS honor it. Capacity is
      // enforced earlier (reservation hold at booking + pre-order check in
      // initiate-payment); rejecting a captured payment here would take the
      // customer's money without giving them a confirmed booking.
      lockedBooking.totalPrice = paidRupees;
      lockedBooking.paymentStatus = 'paid';
      lockedBooking.paymentMethod = 'razorpay';
      lockedBooking.paymentId = razorpay_payment_id;

      // Ensure modifications apply to main booking object for rest of the route
      Object.assign(booking, lockedBooking.toObject());
      booking.isNew = false;
    });

    if (lateCaptureRefund) {
      await refundExpiredCapture({ booking, paymentId: razorpay_payment_id, amountPaise: paidPaise, record });
      return res.status(200).json({
        success: false,
        refunded: true,
        message: LATE_PAYMENT_REFUND_MESSAGE,
        booking,
      });
    }

    if (record) {
      record.verifyProcessed = true;
      record.status = 'captured';
      await record.save();
    }

    let generatedOtp = null;
    if (booking.bookingType === "walkin") {
      if (booking.paymentMode === "pay_out") {
        booking.status = "completed";
        booking.completedAt = new Date();
        booking.endTime = actualEndTime;
        booking.sessionEndAt = actualEndTime;
        booking.startedAt = booking.startedAt || booking.startTime;
      } else {
        // Start session immediately on successful payment for walk-in
        booking.status = "active";
        booking.startedAt = new Date();
        if (!booking.secondOtp) {
          booking.secondOtp = Math.floor(100000 + Math.random() * 900000).toString();
        }
        console.log("[verify-payment] sending walkin checkout otp", {
          bookingId: booking._id.toString(),
          hasContactNumber: Boolean(booking.contactNumber),
        });
        const smsSent = await sendBulkSms(booking.contactNumber, booking.secondOtp);
        console.log("[verify-payment] walkin checkout otp sms result", {
          bookingId: booking._id.toString(),
          sent: Boolean(smsSent),
        });
      }
      // Do not generate/send checkout OTP for provider-collected walk-in payments
    } else {
      booking.status = "accepted";
    }

   

    // If this payment is an extension (extend === true), extend endTime by 1 hour
    if (extend === true || extend === 'true' || extend === 1) {
      const currentEndTs = booking.endTime ? new Date(booking.endTime).getTime() : Date.now();
      const baseTs = isNaN(currentEndTs) ? Date.now() : currentEndTs;
      booking.endTime = new Date(baseTs + 60 * 60 * 1000);
      // Keep session active/state as-is; server will emit booking-updated
    }

    // If this payment is a fine (user paid because booking was overdue)
    if (fine === true || fine === 'true' || fine === 1) {
      // DO NOT change endTime or set status to active here.
      // We only generate secondOtp (checkout OTP) and keep booking.status as-is (likely 'overdue').


  booking.overdueFinePaid = true;
  booking.status = 'active';

      // booking.overdueFinePaid = true;
if (!booking.secondOtp) {
  generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
  booking.secondOtp = generatedOtp;
  booking.secondOtpExpires = null;
} else {
  generatedOtp = booking.secondOtp;
}
      // booking.secondOtpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes expiry
      // booking.secondOtpExpires = null;
      // booking.status = "active"
    }

    let coupon = null;

if (couponId) {
  coupon = await Coupon.findById(couponId);

  if (!coupon) {
    return res.status(400).json({ success: false, message: "Invalid coupon" });
  }

  // security validation
 if (coupon.isUsedByVehicle(booking.vehicleNumber)) {
    return res.status(400).json({ success: false, message: "Coupon already used" });
  }

  if (!coupon.isValidNow()) {
    return res.status(400).json({ success: false, message: "Coupon expired" });
  }

booking.coupon = {
  code: coupon.code,
  discountAmount: discount,
  couponId: coupon._id,
  vehicleNumber:booking.vehicleNumber
  
};
}

await booking.save();

// create populated BEFORE email use
const populated = await Booking.findById(booking._id)
 .populate("parkingSpace")
 .populate("user","name email phone");

if (!booking.invoiceGenerated) {
 booking.invoiceNumber = `INV-${Date.now().toString().slice(-5)}-${String(booking._id).slice(-3).toUpperCase()}`;
 await booking.save();
 await populated.populate("parkingSpace");
 await populated.populate("user","name email phone");

 // Async invoice generation
 setImmediate(async () => {
   try {
     const freshBooking = await Booking.findById(booking._id)
      .populate("parkingSpace")
      .populate("user","name email phone");
     
     const invoiceUrl = await generateInvoicePdf(freshBooking.toObject());
     
     freshBooking.invoiceUrl = invoiceUrl;
     freshBooking.invoiceGenerated = true;
     await freshBooking.save();

     await sendInvoiceEmail({
       email: freshBooking?.user?.email,
       name: freshBooking?.user?.name,
       booking: freshBooking,
       invoiceUrl
     });
   } catch (invErr) {
     console.error("[verify-payment] async invoice generation failed:", invErr);
   }
 });
}

if (coupon) {
  await markCouponUsed(
  req.user._id,
  coupon._id,
  booking.vehicleNumber
);
}

    //send notification after paid
if (booking.paymentStatus === 'paid') {
  scheduleBookingEndReminders(booking);
}
await sendNotificationToUser(
  booking,
  "Payment Successful",
  "Your slot is confirmed. You can check-in at scheduled time."
);

    // Load populated booking for return and emit via socket
    try {
      if (global.io) {
        global.io.emit('booking-updated', { booking: populated });
        if (booking.user) global.io.to(booking.user.toString()).emit('booking-updated', { booking: populated });
        if (isPayOutWalkIn) {
          const slotInfo = await getActiveSlotAvailability(booking.parkingSpace, booking.vehicleType);
          if (slotInfo) {
            global.io.emit("parking-updated", {
              parkingId: slotInfo.parking._id.toString(),
              availableSpots: slotInfo.availableSpots,
            });
          }
        }
      }
    } catch (emitErr) {
      console.warn('[verify-payment] socket emit error', emitErr);
    }

    return res.status(200).json({
      success: true,
      message: 'Payment verified and booking updated',
      booking: populated,
      paidAmount: paidRupees,
      
      newTotal: booking.totalPrice,
      otp: generatedOtp ? { otp: generatedOtp, expiresAt: booking.secondOtpExpires } : null,
    });
  } catch (err) {
    console.error('[verify-payment] error', err);
    return res.status(500).json({ success: false, message: 'Payment verification failed', error: err.message || err });
  }
});



router.post('/cash-payment/:bookingId', protect, validate({ params: cashPaymentParamsSchema, body: cashPaymentBodySchema }), async (req, res) => {
  try {

    const { bookingId } = req.params;
    const { endTime } = req.body || {};

    const booking = await Booking.findById(bookingId);

    console.log("Booking payment status:", booking?.paymentStatus);
    console.log("Booking ID:", bookingId);

    let actualEndTime = endTime ? new Date(endTime) : null;
    if (booking?.bookingType === 'walkin' && booking?.paymentMode === 'pay_out' && !actualEndTime) {
      actualEndTime = new Date();
    }

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found"
      });
    }

    // prevent double payment
    if (booking.paymentStatus === "paid") {
      return res.status(400).json({
        success: false,
        message: "Booking already paid"
      });
    }

    const skipDecrement = booking.bookingType === 'walkin' && booking.paymentMode === 'pay_out';

    const targetParking = await ParkingSpace.findById(booking.parkingSpace);

    if (actualEndTime && (isNaN(actualEndTime) || actualEndTime.getTime() <= new Date(booking.startTime).getTime())) {
      return res.status(400).json({
        success: false,
        message: "endTime must be after startTime"
      });
    }

    // If endTime provided or this is a pay_out walk-in, recalc charges before marking paid
    if (actualEndTime) {
      try {
        if (!targetParking) throw new Error('Parking space not found');
        const baseAmount = calculatePrice({
          parking: targetParking,
          vehicleType: booking.vehicleType,
          durationType: booking.durationType || 'hourly',
          startTime: booking.startTime,
          endTime: actualEndTime,
          passType: booking.passType,
        });
        const discountPercent = Number(targetParking.discount || 0);
        const discountAmount = Math.round((baseAmount * discountPercent) / 100);
        const priceAfterDiscount = baseAmount - discountAmount;
        const state = targetParking.address?.state?.toLowerCase().trim();
        const config = await StatePricing.findOne({ state });
        let finalAmount = priceAfterDiscount;

        if (config) {
          const convenience = calculateFee(config.convenienceFee);
          const handling = calculateFee(config.handlingFee);
          const late = booking.status === 'overdue' ? calculateFee(config.lateFee) : { originalAmount:0, discountType:'flat', discountValue:0, discountAmount:0, finalAmount:0 };
          const gstPercent = config.gstPercent || 0;
          const gstAmount = (priceAfterDiscount * gstPercent) / 100;
          finalAmount = priceAfterDiscount + convenience.finalAmount + handling.finalAmount + late.finalAmount + Number(gstAmount.toFixed(2));

          booking.convenienceFee = convenience.finalAmount;
          booking.handlingFee = handling.finalAmount;
          booking.lateFee = late.finalAmount;
        }

        booking.basePrice = baseAmount;
        booking.discountPercent = discountPercent;
        booking.discountAmount = discountAmount;
        booking.priceAfterDiscount = priceAfterDiscount;
        booking.totalPrice = Number(finalAmount.toFixed(2));
        booking.chargesApplied = true;
      } catch (err) {
        console.warn('cash-payment: failed to recalc with endTime', err);
      }
    }

    if (actualEndTime) {
      booking.endTime = actualEndTime;
      booking.sessionEndAt = actualEndTime;
    }

    // mark payment as cash
    booking.paymentStatus = "paid";
    booking.paymentMethod = "cash";

    if (booking.bookingType === "walkin") {
      if (booking.paymentMode === 'pay_out') {
        booking.status = "completed";
        booking.completedAt = new Date();
      } else {
        booking.status = "active";
        if (!booking.secondOtp) {
          booking.secondOtp = Math.floor(100000 + Math.random() * 900000).toString();
        }
        console.log("[cash-payment] sending walkin checkout otp", {
          bookingId: booking._id.toString(),
          hasContactNumber: Boolean(booking.contactNumber),
        });
        const smsSent = await sendBulkSms(booking.contactNumber, booking.secondOtp);
        console.log("[cash-payment] walkin checkout otp sms result", {
          bookingId: booking._id.toString(),
          sent: Boolean(smsSent),
        });
      }
      booking.startedAt = booking.startedAt || new Date();
    } else {
      booking.status = "accepted";
    }
    booking.paymentId = "cash";
    booking.orderId = null;
    booking.cashCollectedBy = req.user._id;

    await booking.save();

    let populated = await Booking.findById(booking._id)
      .populate("parkingSpace")
      .populate("user", "name email")
      .populate("cashCollectedBy", "name email");

    if (skipDecrement) {
      const slotInfo = await getActiveSlotAvailability(booking.parkingSpace, booking.vehicleType);
      if (!slotInfo?.parking) {
        return res.status(404).json({
          success: false,
          message: "Parking space not found"
        });
      }
      const { parking, availableSpots } = slotInfo;

      if (global.io) {
        try {
          global.io.emit("parking-updated", {
            parkingId: parking._id.toString(),
            availableSpots,
          });
        } catch (socketErr) {
          console.warn("Socket emit error:", socketErr);
        }
      }

      const shouldGenerateInvoice = !booking.invoiceGenerated;

      if (shouldGenerateInvoice) {
        setImmediate(async () => {
          try {
            const invoiceBooking = await Booking.findById(booking._id)
              .populate("parkingSpace")
              .populate("user", "name email");

            if (!invoiceBooking || invoiceBooking.invoiceGenerated) return;

            invoiceBooking.invoiceNumber = `INV-${Date.now()}-${String(invoiceBooking._id).slice(-5)}`;
            await invoiceBooking.save();

            const invoiceUrl = await generateInvoicePdf(invoiceBooking);
            invoiceBooking.invoiceUrl = invoiceUrl;
            invoiceBooking.invoiceGenerated = true;
            await invoiceBooking.save();

            await sendInvoiceEmail({
              email: invoiceBooking.user?.email,
              name: invoiceBooking.user?.name,
              booking: invoiceBooking,
              invoiceUrl,
            });
          } catch (invoiceErr) {
            console.warn("cash-payment: background invoice failed", invoiceErr);
          }
        });
      }

      return res.status(200).json({
        success: true,
        message: "Cash payment recorded successfully",
        booking: populated,
        availableSpots,
        invoicePending: shouldGenerateInvoice
      });
    }

    if (!booking.invoiceGenerated) {
      booking.invoiceNumber = `INV-${Date.now()}-${String(booking._id).slice(-5)}`;

      // generate pdf here
      const invoiceUrl = await generateInvoicePdf(booking);

      booking.invoiceUrl = invoiceUrl;
      booking.invoiceGenerated = true;

      await booking.save();

      populated = await Booking.findById(booking._id)
        .populate("parkingSpace")
        .populate("user", "name email")
        .populate("cashCollectedBy", "name email");

      await sendInvoiceEmail({
        email: populated.user.email,
        name: populated.user.name,
        booking,
        invoiceUrl,
      });
    }

    let parking;

    if (!skipDecrement) {
      parking = await ParkingSpace.findOneAndUpdate(
        {
          _id: booking.parkingSpace,
          availableSpots: { $gt: 0 }
        },
        {
          $inc: { availableSpots: -1 }
        },
        { new: true }
      );

      if (!parking) {
        return res.status(400).json({
          success: false,
          message: "Parking full"
        });
      }
    } else {
      parking = await ParkingSpace.findById(booking.parkingSpace);
      if (!parking) {
        return res.status(404).json({
          success: false,
          message: "Parking space not found"
        });
      }
    }

    if (!skipDecrement && global.io) {
      try {
        global.io.emit("parking-updated", {
          parkingId: parking._id.toString(),
          availableSpots: parking.availableSpots
        });
      } catch (socketErr) {
        console.warn("Socket emit error:", socketErr);
      }
    }



    return res.status(200).json({
      success: true,
      message: "Cash payment recorded successfully",
      booking: populated,
      availableSpots: parking.availableSpots
    });

  } catch (err) {

    console.error("cash-payment error:", err);

    return res.status(500).json({
      success: false,
      message: "Cash payment failed",
      error: err.message
    });

  }
});


router.get("/details", protect, validate({ query: paymentDetailsQuerySchema }), async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      status,
      method,
      startDate,
      endDate,
      type = "daily",
      includeStats = "true",
      includeAnalytics = "true",
    } = req.query;

    const skip = (page - 1) * limit;

    let filter = {};

    // ✅ Role-based restriction
    if (req.user.role === "captain") {
      const spaces = await ParkingSpace.find({ owner: req.user._id }).select("_id");
      filter.parkingSpace = { $in: spaces.map(s => s._id) };
    }

    // ✅ Filters
    if (status) filter.paymentStatus = status;
    if (method) filter.paymentMethod = method;

    if (startDate && endDate) {
      filter.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate),
      };
    }

    // 🔥 Parallel execution (VERY IMPORTANT)
    const promises = {};

    // ✅ Payments List
    promises.payments = Booking.find(filter)
      .populate("user", "name email")
      .populate("parkingSpace", "title")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean();

    promises.total = Booking.countDocuments(filter);

    // ✅ Stats
    if (includeStats === "true") {
      const now = new Date();

      const startOfDay = new Date(now.setHours(0, 0, 0, 0));
      const startOfWeek = new Date();
      startOfWeek.setDate(startOfWeek.getDate() - 7);
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

      promises.stats = Booking.aggregate([
        { $match: { ...filter, paymentStatus: "paid" } },
        {
          $facet: {
            today: [
              { $match: { createdAt: { $gte: startOfDay } } },
              { $group: { _id: null, total: { $sum: "$totalPrice" } } }
            ],
            week: [
              { $match: { createdAt: { $gte: startOfWeek } } },
              { $group: { _id: null, total: { $sum: "$totalPrice" } } }
            ],
            month: [
              { $match: { createdAt: { $gte: startOfMonth } } },
              { $group: { _id: null, total: { $sum: "$totalPrice" } } }
            ],
            total: [
              { $group: { _id: null, total: { $sum: "$totalPrice" } } }
            ]
          }
        }
      ]);
    }

    // ✅ Analytics
    if (includeAnalytics === "true") {
      let groupId;

      if (type === "daily") {
        groupId = {
          day: { $dayOfMonth: "$createdAt" },
          month: { $month: "$createdAt" },
          year: { $year: "$createdAt" }
        };
      } else if (type === "weekly") {
        groupId = {
          week: { $week: "$createdAt" },
          year: { $year: "$createdAt" }
        };
      } else {
        groupId = {
          month: { $month: "$createdAt" },
          year: { $year: "$createdAt" }
        };
      }

      promises.analytics = Booking.aggregate([
        { $match: { ...filter, paymentStatus: "paid" } },
        {
          $group: {
            _id: groupId,
            totalAmount: { $sum: "$totalPrice" },
            totalTransactions: { $sum: 1 }
          }
        },
        { $sort: { "_id.year": -1 } }
      ]);
    }

    // 🔥 Execute all
    const results = await Promise.all(Object.values(promises));

    // Map results properly
    let i = 0;

    const payments = results[i++];
    const total = results[i++];

    let stats = null;
    let analytics = null;

    if (includeStats === "true") {
      const s = results[i++][0];
      stats = {
        today: s.today[0]?.total || 0,
        week: s.week[0]?.total || 0,
        month: s.month[0]?.total || 0,
        total: s.total[0]?.total || 0
      };
    }

    if (includeAnalytics === "true") {
      analytics = results[i++];
    }

    return res.json({
      success: true,
      page: Number(page),
      totalPages: Math.ceil(total / limit),
      totalRecords: total,

      payments,
      stats,
      analytics
    });

  } catch (err) {
    console.error("payment details error", err);
    res.status(500).json({ message: "Failed to fetch payment data" });
  }
});

// create qr buyer
router.post("/create-buyer-qr", protect, validate({ body: createBuyerQrSchema }), async (req, res) => {
  try {

    const { bookingId, totalAmout } = req.body;
    console.log("booking id : ",bookingId)

    const booking = await Booking.findById(bookingId);

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found"
      });
    }

    if (booking.paymentStatus === "paid") {
      return res.status(400).json({
        success: false,
        message: "Booking already paid"
      });
    }

    const amountPaise = totalAmout

    const closeBy = Math.floor(Date.now() / 1000) + 10 * 60;

    let qrId;
    let qrImage;
    let paymentUrl = null;
    try {
      const qr = await razorpay.qrCode.create({
        type: "upi_qr",
        name: `booking_${booking._id.toString().slice(-6)}`,
        usage: "single_use",
        fixed_amount: true,
        payment_amount: amountPaise,
        description: `Parking booking ${booking._id}`,
        close_by: closeBy,
        notes: {
          bookingId: booking._id.toString(),
          type: "buyer"
        }
      });
      qrId = qr.id;
      qrImage = qr.image_url;
      paymentUrl = qr.image_url;
    } catch (razorpayErr) {
      console.warn("Razorpay UPI QR Code API failed/not-enabled, trying Razorpay Payment Link fallback (buyer):", razorpayErr.message);
      try {
        const paymentLink = await razorpay.paymentLink.create({
          amount: amountPaise,
          currency: "INR",
          accept_partial: false,
          description: `Parking booking ${booking._id}`,
          customer: {
            name: booking.customerName || "Customer",
            contact: booking.contactNumber || "+919999999999",
            email: "customer@example.com"
          },
          notify: {
            sms: false,
            email: false
          },
          reminder_enable: false,
          notes: {
            bookingId: booking._id.toString(),
            type: "buyer"
          },
          callback_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/payment-success`,
          callback_method: "get"
        });
        qrId = paymentLink.id;
        qrImage = await QRCode.toDataURL(paymentLink.short_url);
        paymentUrl = paymentLink.short_url;
      } catch (linkErr) {
        console.error("Razorpay Payment Link creation failed (buyer):", linkErr.message);
        const upiUrl = `upi://pay?pa=slogsolutions@okaxis&pn=SLOG%2520SOLUTIONS&am=${(amountPaise / 100).toFixed(2)}&cu=INR&tn=ParkingBooking_${booking._id.toString().slice(-6)}`;
        qrId = `local_${booking._id.toString().slice(-6)}`;
        qrImage = await QRCode.toDataURL(upiUrl);
        paymentUrl = upiUrl;
      }
    }

    booking.qrCodeId = qrId;
    await booking.save();

    res.json({
      success: true,
      qrId: qrId,
      qrImage: qrImage,
      paymentUrl: paymentUrl,
      amount: amountPaise,
      expiresAt: closeBy
    });

  } catch (err) {

    console.error("QR creation error", err);

    res.status(500).json({
      success: false,
      message: "QR creation failed",
      error:err
    });

  }
});


router.post("/create-fine-qr", protect, validate({ body: createFineQrSchema }), async (req, res) => {
  try {
    console.log("🔥 API HIT /create-fine-qr");

    const { bookingId, fineAmount } = req.body;

    console.log("📌 bookingId:", bookingId);
    console.log("📌 fineAmount (raw):", fineAmount);

    // ✅ Validate bookingId
    if (!bookingId) {
      return res.status(400).json({
        success: false,
        message: "bookingId is required"
      });
    }

    // ✅ Convert amount safely
    const amount = Number(fineAmount);
    console.log("📌 fineAmount (number):", amount);

    if (isNaN(amount) || amount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid fine amount"
      });
    }

    // ✅ Find booking
    const booking = await Booking.findById(bookingId);

    console.log("📌 booking found:", booking ? "YES" : "NO");

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found"
      });
    }

    console.log("📌 booking status:", booking.status);

    // ✅ Check overdue
    if (booking.status !== "overdue") {
      return res.status(400).json({
        success: false,
        message: "Fine QR is only allowed for overdue bookings"
      });
    }

    // ✅ Prevent duplicate QR
    if (booking.fineQrId) {
      return res.status(400).json({
        success: false,
        message: "Fine QR already generated"
      });
    }

    // ✅ Convert to paise
    const amountPaise = Math.round(amount * 100);
    console.log("📌 amountPaise:", amountPaise);

    const closeBy = Math.floor(Date.now() / 1000) + 10 * 60;

    // ✅ Create QR
    let qrId;
    let qrImage;
    let paymentUrl = null;
    try {
      const qr = await razorpay.qrCode.create({
        type: "upi_qr",
        name: `fine_${booking._id.toString().slice(-6)}`,
        usage: "single_use",
        fixed_amount: true,
        payment_amount: amountPaise,
        description: ` Overdue fine for booking ${booking._id}`,
        close_by: closeBy,
        notes: {
          bookingId: booking._id.toString(),
          type: "fine"
        }
      });
      console.log("✅ QR created:", qr.id);
      qrId = qr.id;
      qrImage = qr.image_url;
      paymentUrl = qr.image_url;
      booking.fineQrId = qr.id;
      await booking.save();
    } catch (razorpayErr) {
      console.warn("Razorpay fine QR Code API failed/not-enabled, trying Razorpay Payment Link fallback:", razorpayErr.message);
      try {
        const paymentLink = await razorpay.paymentLink.create({
          amount: amountPaise,
          currency: "INR",
          accept_partial: false,
          description: `Overdue fine for booking ${booking._id}`,
          customer: {
            name: booking.customerName || "Customer",
            contact: booking.contactNumber || "+919999999999",
            email: "customer@example.com"
          },
          notify: {
            sms: false,
            email: false
          },
          reminder_enable: false,
          notes: {
            bookingId: booking._id.toString(),
            type: "fine"
          },
          callback_url: `${process.env.FRONTEND_URL || 'http://localhost:5173'}/payment-success`,
          callback_method: "get"
        });
        qrId = paymentLink.id;
        qrImage = await QRCode.toDataURL(paymentLink.short_url);
        paymentUrl = paymentLink.short_url;
        booking.fineQrId = qrId;
        await booking.save();
      } catch (linkErr) {
        console.error("Razorpay fine Payment Link creation failed (likely invalid credentials):", linkErr.message);
        const upiUrl = `upi://pay?pa=slogsolutions@okaxis&pn=SLOG%2520SOLUTIONS&am=${amount}&cu=INR&tn=ParkingFine_${booking._id.toString().slice(-6)}`;
        qrId = `local_fine_${booking._id.toString().slice(-6)}`;
        qrImage = await QRCode.toDataURL(upiUrl);
        paymentUrl = upiUrl;
        booking.fineQrId = qrId;
        await booking.save();
      }
    }

    return res.json({
      success: true,
      qrId: qrId,
      qrImage: qrImage,
      paymentUrl: paymentUrl,
      amount: amount,
      expiresAt: closeBy
    });

  } catch (err) {
    console.error("❌ FULL ERROR:", err);
    console.error("❌ ERROR MESSAGE:", err.message);
    console.error("❌ STACK:", err.stack);

    return res.status(500).json({
      success: false,
      message: "Fine QR creation failed",
      error: err.message
    });
  }
});

router.post("/charge-fee", protect, validate({ body: chargeFeeSchema }), async (req, res) => {
  try {
    const { bookingId, parkingSpaceId, endTime } = req.body;

    if (!bookingId || !parkingSpaceId) {
      return res.status(400).json({
        success: false,
        message: "bookingId, amount, parkingSpaceId required",
      });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found",
      });
    }

    const parking = await ParkingSpace.findById(parkingSpaceId);
    if (!parking) {
      return res.status(404).json({
        success: false,
        message: "Parking not found",
      });
    }

    const state = parking.address?.state?.toLowerCase().trim();

    let baseAmount = Number(booking.priceAfterDiscount || booking.basePrice);

    // If caller provided an explicit endTime (used for provider-collected pay-out),
    // recalculate baseAmount using booking.startTime -> endTime and pricing rules.
    if (endTime) {
      try {
        const durationType = booking.durationType || 'hourly';
        const passType = booking.passType || undefined;
        baseAmount = calculatePrice({
          parking,
          vehicleType: booking.vehicleType,
          durationType,
          startTime: booking.startTime,
          endTime,
          passType,
        });
      } catch (err) {
        console.warn('charge-fee: failed to recalc with endTime', err);
      }
    }

if (booking.chargesApplied) {
  let config = await StatePricing.findOne({ state });
  if (!config) {
    config = await StatePricing.findOne();
  }
  if (!config) {
    config = {
      convenienceFee: { amount: 0, discountType: "flat", discountValue: 0 },
      handlingFee: { amount: 0, discountType: "flat", discountValue: 0 },
      lateFee: { amount: 0, discountType: "flat", discountValue: 0 },
      gstPercent: 0
    };
  }

  const baseAmount = Number(booking.priceAfterDiscount || booking.basePrice)

  // 🔁 rebuild breakdown (NO price change)
  const convenience = calculateFee(config.convenienceFee);
  const handling = calculateFee(config.handlingFee);

  const late =
    booking.status === "overdue"
      ? calculateFee(config.lateFee)
      : {
          originalAmount: 0,
          discountType: "flat",
          discountValue: 0,
          discountAmount: 0,
          finalAmount: 0,
        };

  const totalFees =
    booking.convenienceFee +
    booking.handlingFee +
    booking.lateFee;

  const gstPercent = booking.bookingType === 'walkin' ? 0 : (config.gstPercent || 0);

  // 🔥 IMPORTANT: GST derived from stored values (NOT recalculated)
  const gstAmount = booking.bookingType === 'walkin' ? 0 : (
    booking.totalPrice -
    baseAmount -
    totalFees
  );

  return res.status(200).json({
    success: true,
    message: "Charges already calculated",

    data: {
      baseAmount: Number(baseAmount.toFixed(2)),

      fees: {
        convenienceFee: {
          ...convenience,
          finalAmount: booking.convenienceFee
        },
        handlingFee: {
          ...handling,
          finalAmount: booking.handlingFee
        },
        lateFee: {
          ...late,
          finalAmount: booking.lateFee
        },
      },

      summary: {
        totalFees: Number(totalFees.toFixed(2)),
        gstPercent,
        gstAmount: Number(gstAmount.toFixed(2)),
        finalAmount: Number(booking.totalPrice.toFixed(2)),
      },
    },
  });
}


    // ✅ get state pricing
    let config = await StatePricing.findOne({ state });

    if (!config) {
      config = await StatePricing.findOne();
    }
    if (!config) {
      config = {
        convenienceFee: { amount: 0, discountType: "flat", discountValue: 0 },
        handlingFee: { amount: 0, discountType: "flat", discountValue: 0 },
        lateFee: { amount: 0, discountType: "flat", discountValue: 0 },
        gstPercent: 0
      };
    }

    // ✅ calculate each fee
    const convenience = calculateFee(config.convenienceFee);
    const handling = calculateFee(config.handlingFee);

    const late =
      booking.status === "overdue"
        ? calculateFee(config.lateFee)
        : {
            originalAmount: 0,
            discountType: "flat",
            discountValue: 0,
            discountAmount: 0,
            finalAmount: 0,
          };

    const totalFees =
      convenience.finalAmount +
      handling.finalAmount +
      late.finalAmount;

    // ✅ GST on BASE (as you asked)
    const gstPercent = booking.bookingType === 'walkin' ? 0 : (config.gstPercent || 0);
    const gstAmount = (baseAmount * gstPercent) / 100;

    const finalAmount =
      baseAmount +
      totalFees +
      Number(gstAmount.toFixed(2));

    // ✅ SAVE (same as your old logic style)
    booking.convenienceFee = convenience.finalAmount;
    booking.handlingFee = handling.finalAmount;
    booking.lateFee = late.finalAmount;
    booking.totalPrice = Number(finalAmount.toFixed(2));
booking.chargesApplied = true;
    await booking.save();

    // ✅ RESPONSE (detailed)
    return res.status(200).json({
      success: true,
      message: "Charges calculated successfully",

      data: {
        baseAmount: Number(baseAmount.toFixed(2)),

        fees: {
          convenienceFee: convenience,
          handlingFee: handling,
          lateFee: late,
        },

        summary: {
          totalFees: Number(totalFees.toFixed(2)),
          gstPercent,
          gstAmount: Number(gstAmount.toFixed(2)),
          finalAmount: Number(finalAmount.toFixed(2)),
        },
      },
    });
  } catch (err) {
    console.error("charge-fee error:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
});

router.get("/admin/payments", protect, superAdminOnly, validate({ query: adminPaymentsQuerySchema }), async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      status,
      method,
      userId,
      captainId,
      vehicleNumber,
      startDate,
      endDate,
      type = "daily"
    } = req.query;

    const skip = (page - 1) * limit;

    let filter = {};

    // ✅ Basic filters
    if (status) filter.paymentStatus = status;
    if (method) filter.paymentMethod = method;
    if (userId) filter.user = userId;
    if (vehicleNumber) filter.vehicleNumber = vehicleNumber;

    // ✅ Date filter
    if (startDate && endDate) {
      filter.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    // ✅ Captain filter (OPTIMIZED)
    let captainSpaceIds = [];

    if (captainId) {
      captainSpaceIds = await ParkingSpace.find({ owner: captainId }).distinct("_id");
      filter.parkingSpace = { $in: captainSpaceIds };
    }

    // 🔥 PARALLEL EXECUTION
    const [
      payments,
      total,
      stats,
      analytics,
      captainSummary,
      captainGraph
    ] = await Promise.all([

      // 1️⃣ Payments list
      Booking.find(filter)
        .populate("user", "name email phone")
        .populate({
          path: "parkingSpace",
          select: "title owner",
          populate: { path: "owner", select: "name email" }
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit))
        .lean(),

      // 2️⃣ Total count
      Booking.countDocuments(filter),

      // 3️⃣ Stats
      Booking.aggregate([
        { $match: { ...filter, paymentStatus: "paid" } },
        {
          $facet: {
            today: [
              {
                $match: {
                  createdAt: {
                    $gte: new Date(new Date().setHours(0, 0, 0, 0))
                  }
                }
              },
              { $group: { _id: null, total: { $sum: "$totalPrice" } } }
            ],
            week: [
              {
                $match: {
                  createdAt: {
                    $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
                  }
                }
              },
              { $group: { _id: null, total: { $sum: "$totalPrice" } } }
            ],
            month: [
              {
                $match: {
                  createdAt: {
                    $gte: new Date(
                      new Date().getFullYear(),
                      new Date().getMonth(),
                      1
                    )
                  }
                }
              },
              { $group: { _id: null, total: { $sum: "$totalPrice" } } }
            ],
            total: [
              { $group: { _id: null, total: { $sum: "$totalPrice" } } }
            ]
          }
        }
      ]),

      // 4️⃣ Global analytics
      Booking.aggregate([
        { $match: { ...filter, paymentStatus: "paid" } },
        {
          $group: {
            _id:
              type === "daily"
                ? {
                    day: { $dayOfMonth: "$createdAt" },
                    month: { $month: "$createdAt" },
                    year: { $year: "$createdAt" }
                  }
                : type === "weekly"
                ? {
                    week: { $week: "$createdAt" },
                    year: { $year: "$createdAt" }
                  }
                : {
                    month: { $month: "$createdAt" },
                    year: { $year: "$createdAt" }
                  },

            totalAmount: { $sum: "$totalPrice" },
            totalTransactions: { $sum: 1 }
          }
        },
        { $sort: { "_id.year": -1 } }
      ]),

      // 5️⃣ Captain Summary
      captainId
        ? Booking.aggregate([
            {
              $match: {
                parkingSpace: { $in: captainSpaceIds }
              }
            },
            {
              $group: {
                _id: null,
                totalPaid: {
                  $sum: {
                    $cond: [
                      { $eq: ["$paymentStatus", "paid"] },
                      "$totalPrice",
                      0
                    ]
                  }
                },
                totalPending: {
                  $sum: {
                    $cond: [
                      { $ne: ["$paymentStatus", "paid"] },
                      "$totalPrice",
                      0
                    ]
                  }
                },
                totalTransactions: { $sum: 1 }
              }
            }
          ])
        : Promise.resolve([]),

      // 6️⃣ Captain Graph
      captainId? Booking.aggregate([
            {
              $match: {
                paymentStatus: "paid",
                parkingSpace: { $in: captainSpaceIds }
              }
            },
            {
              $group: {
                _id:
                  type === "daily"
                    ? {
                        day: { $dayOfMonth: "$createdAt" },
                        month: { $month: "$createdAt" },
                        year: { $year: "$createdAt" }
                      }
                    : {
                        month: { $month: "$createdAt" },
                        year: { $year: "$createdAt" }
                      },
                total: { $sum: "$totalPrice" }
              }
            },
            { 
  $sort: { 
    "_id.year": 1,
    "_id.month": 1,
    "_id.day": 1
  } 
}
          ])
        : Promise.resolve([])
    ]);

    // ✅ Format stats
    const s = stats[0] || {};

    const formattedStats = {
      today: s.today?.[0]?.total || 0,
      week: s.week?.[0]?.total || 0,
      month: s.month?.[0]?.total || 0,
      total: s.total?.[0]?.total || 0
    };

    // ✅ Captain data format
    const captainData = captainSummary[0] || {
      totalPaid: 0,
      totalPending: 0,
      totalTransactions: 0
    };

    return res.json({
      success: true,

      pagination: {
        page: Number(page),
        totalPages: Math.ceil(total / limit),
        totalRecords: total
      },

      stats: formattedStats,
      analytics,

      // 🔥 NEW
      captainSummary: captainData,
      captainGraph,

      payments
    });

  } catch (err) {
    console.error("Admin payment error:", err);
    res.status(500).json({
      success: false,
      message: "Failed to fetch admin payments"
    });
  }
});

router.get("/admin/captains", protect, superAdminOnly, validate({ query: adminCaptainsQuerySchema }), async (req, res) => {
  try {
    const captains = await User.find({ isCaptain: true })
      .select("_id name email phone")
      .sort({ createdAt: -1 })
      .lean();

    // 🔥 attach parking spaces
    const data = await Promise.all(
      captains.map(async (c) => {
        const parkings = await ParkingSpace.find({ owner: c._id })
          .select("_id title address availableSpots")
          .lean();

        return {
          ...c,
          totalParkings: parkings.length,
          parkings
        };
      })
    );

    return res.json({
      success: true,
      total: data.length,
      captains: data
    });

  } catch (err) {
    console.error("Captain fetch error:", err);
    res.status(500).json({
      success: false,
      message: "Failed to fetch captains"
    });
  }
});


router.get(
"/invoice/:bookingId",
protect,
validate({ params: invoiceParamsSchema }),
async(req,res)=>{
try{

const { bookingId } = req.params;

const booking = await Booking.findById(bookingId)
.populate("user","name email")
.populate("parkingSpace");

if(!booking){
 return res.status(404).json({
  success:false,
  message:"Booking not found"
 });
}

if(booking.paymentStatus!=="paid"){
 return res.status(400).json({
  success:false,
  message:"Invoice available only for paid bookings"
 });
}

/*
 if invoice missing generate again
*/
if(!booking.invoiceUrl){

 if(!booking.invoiceNumber){
   booking.invoiceNumber=
   `INV-${Date.now()}-${String(
      booking._id
   ).slice(-5)}`;
 }

 const invoiceUrl=
 await generateInvoicePdf(booking);

 booking.invoiceUrl=invoiceUrl;
 booking.invoiceGenerated=true;

 await booking.save();
}

return res.json({
 success:true,
 invoiceNumber:booking.invoiceNumber,
 invoiceUrl:booking.invoiceUrl,
 bookingId:booking._id
});

}catch(err){

console.error("invoice fetch error",err);

return res.status(500).json({
 success:false,
 message:"Failed to fetch invoice"
});

}
}
);
export default router;
