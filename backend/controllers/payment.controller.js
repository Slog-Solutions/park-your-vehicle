import { generateSecureOtp, escapeRegex } from '../utils/cryptoHelper.js';
// backend/controllers/payment.controller.js
import mongoose from 'mongoose';
import Razorpay from 'razorpay';
import crypto from 'crypto';
import QRCode from 'qrcode';
import Booking from '../models/Booking.js';
import { applyRefundToBooking } from '../helpers/applyRefund.helper.js';
import {
  REFUND_AMOUNT_EXPR,
  zeroIfRefunded,
  NET_CUSTOMER_PAID_EXPR,
  PLATFORM_EARNING_EXPR,
} from '../helpers/refundAggregationExpr.helper.js';
import { scheduleBookingEndReminders } from '../utils/notificationScheduler.js';
import ParkingSpace from '../models/ParkingSpace.js';
import { Coupon } from '../models/coupon.model.js';
import { sendNotificationToUser } from '../helpers/notification.helper.js';
import { markCouponUsed } from './coupon.controller.js';
import User from '../models/User.js';
import { calculateBookingBreakdown } from '../services/revenue.service.js';
import { sendBulkSms } from '../utils/sendBulkSms.js';
import { sendInvoiceEmail } from '../config/mail.config.js';
import { generateInvoicePdf } from '../utils/generateInvovicePdf.js';
import { PaymentRecord } from '../models/PaymentRecord.js';
import { getAvailability } from '../services/availabilityService.js';
import { withLock } from '../services/lockService.js';
import { AuditLog } from '../models/AuditLog.js';
import razorpay from '../config/razorpay.js';
import { getAdminRefundsAndReconciler } from '../services/reconcilerReport.service.js';
import { triggerRetrainForBooking } from '../services/parkingInsightsChat.service.js';
import { reconcileOnce } from '../workers/orphanPaymentWorker.js';
import {
  getActiveSlotAvailability,
  normalizeToPaise,
  calculateFee,
  calculatePrice,
  createRazorpayOrder,
  verifyPaymentSignature,
  verifyWebhookSignature,
  createCashfreeOrder,
  fetchCashfreeOrderPayments,
  verifyCashfreeWebhookSignature,
  createCashfreeRefund,
} from '../services/payment.service.js';
import {
  LATE_PAYMENT_REFUND_MESSAGE,
  refundExpiredCapture,
} from '../services/refund.service.js';
import { PAYMENT_WINDOW_MS } from '../config/timings.js';
import { logger } from '../utils/logger.js';
import { gatewayHealthService } from '../services/gatewayHealth.service.js';

const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID;

/**
 * Helper: Recalculates booking financial breakdown using the dynamic RevenueConfig engine,
 * updates booking pricing fields and embeds the immutable financialBreakdown snapshot.
 */
async function recalculateBookingCharges(booking, actualEndTime = null) {
  const targetEndTime = actualEndTime || booking.endTime || booking.sessionEndAt || new Date();
  const parkingSpaceId = typeof booking.parkingSpace === 'object' && booking.parkingSpace?._id
    ? booking.parkingSpace._id
    : booking.parkingSpace;
  const breakdown = await calculateBookingBreakdown({
    parkingSpaceId,
    vendorId: booking.providerId || null,
    vehicleType: booking.vehicleType || 'car',
    durationType: booking.durationType || 'hourly',
    startTime: booking.startTime || new Date(),
    endTime: targetEndTime,
    passType: booking.passType || null,
    coupon: booking.coupon || null,
    isOverdue: booking.status === 'overdue'
  });

  booking.basePrice = breakdown.baseRate;
  booking.discountAmount = breakdown.discountAmount;
  booking.priceAfterDiscount = breakdown.parkingRevenue;
  booking.convenienceFee = breakdown.convenienceFee;
  booking.handlingFee = breakdown.handlingFee;
  booking.lateFee = breakdown.lateFee;
  booking.totalPrice = breakdown.customerPaid;
  booking.financialBreakdown = breakdown;
  booking.chargesApplied = true;
  await booking.save();
  return breakdown;
}

export const handleWebhook = async (req, res) => {
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    const signature = req.headers["x-razorpay-signature"];

    const isValid = verifyWebhookSignature({
      rawBody: req.body.toString(),
      signature,
      secret
    });

    if (!isValid) {
      logger.info("Invalid webhook signature");
      // Invalid sig = likely a spoofed / stale delivery — don't penalise Razorpay health
      return res.status(400).send("Invalid signature");
    }

    // ✅ Razorpay delivered a valid webhook → it is reachable and healthy
    gatewayHealthService.recordSuccess('razorpay');

    const event = JSON.parse(req.body.toString());
    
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
    if (!booking.razorpayMethod && payment) {
      booking.set({
        razorpayMethod: payment.method || "upi",
        razorpayUpiVpa:
          payment.vpa || payment.sender_vpa || payment.upi?.vpa || null,
        razorpayBank: payment.bank || null,
        razorpayWallet: payment.wallet || null,
        razorpayTransactionId:
          payment.acquirer_data?.rrn ||
          payment.acquirer_data?.transaction_id ||
          null,
      });
      await booking.save();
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
      if (!lockedBooking.financialBreakdown || lockedBooking.financialBreakdown.vendorNetEarning === undefined) {
        try {
          await recalculateBookingCharges(lockedBooking, lockedBooking.endTime);
        } catch (e) {
          logger.warn('[webhook] failed to calc financialBreakdown snapshot', e.message);
        }
      }
      lockedBooking.set({
        paymentStatus: "paid",
        paymentMethod: "razorpay",
        paymentId: payment.id,
        totalPrice: payment.amount / 100,
        razorpayMethod: payment.method || null,
        razorpayUpiVpa: payment.vpa || null,
        razorpayBank: payment.bank || null,
        razorpayWallet: payment.wallet || null,
        razorpayTransactionId:
          payment.acquirer_data?.rrn || payment.acquirer_data?.transaction_id || null,
      });
      await lockedBooking.save();

      booking.set(lockedBooking.toObject());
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
      logger.warn("Failed to log payment captured audit", auditErr);
    }
  } catch (err) {
    if (err.message === "Parking full during webhook" || err.message === "Parking not found") {
      return res.status(200).json({ received: true });
    }
    logger.error("Webhook processing error:", err);
    // Webhook-handler errors are our own failures, not a Razorpay outage — do not trip the breaker.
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
        booking.secondOtp = generateSecureOtp(6);
        booking.secondOtpExpires = new Date(Date.now() + 15 * 60 * 1000);
        booking.secondOtpAttempts = 0;
        booking.secondOtpLocked = false;
      }

      logger.info("[payment-webhook] sending walkin checkout otp", {
        bookingId: booking._id.toString(),
        hasContactNumber: Boolean(booking.contactNumber),
      });
      // Scrubbed: OTP never logged to console
      const smsSent = await sendBulkSms(booking.contactNumber, booking.secondOtp);
      logger.info("[payment-webhook] walkin checkout otp sms result", {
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
    logger.warn("Coupon not found in webhook");
  } else {
    const vehicleNumber = booking.coupon.vehicleNumber;

    // 🚫 prevent reuse
    if (coupon.isUsedByVehicle(vehicleNumber)) {
      logger.warn("Coupon already used for vehicle:", vehicleNumber);
    } else {
      // ✅ mark used
      await markCouponUsed(
        booking.user,
        coupon._id,
        vehicleNumber
      );

      logger.info("✅ Coupon marked used via QR:", coupon.code);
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
        logger.error("[webhook] async invoice generation failed:", invErr);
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
    logger.warn("Socket emit error:", err);
  }
}
}

// 🔥 HANDLE REFUND EVENTS
if (event.event === "refund.processed" || event.event === "refund.failed") {

  const refund = event.payload.refund.entity;

  const paymentId = refund.payment_id;
  const refundId = refund.id;
  const status = refund.status; // processed / failed

  logger.info("🔔 Refund webhook received:", {
    paymentId,
    refundId,
    status
  });

  const booking = await Booking.findOne({ paymentId });

  if (!booking) {
    logger.info("⚠️ Booking not found for refund");
    return res.status(200).json({ received: true });
  }

  if (status === "processed") {
    // Update refund info AND the financialBreakdown snapshot every report
    // reads. This also covers a refund issued directly from the Razorpay
    // dashboard (outside our app entirely) — this webhook is the only
    // place we'd ever learn about that one, so it must not skip the
    // breakdown write. Only do this on "processed" — a "failed" event
    // means no money actually moved, so refundAmount/commission/vendor
    // earning must stay exactly as they were.
    const refundAmountRupees = Number(refund.amount || 0) / 100;
    const existingCustomerPaid = Number(
      booking.financialBreakdown?.customerPaid || booking.totalPrice || 0
    );
    const computedPercent = existingCustomerPaid > 0
      ? Math.round((refundAmountRupees / existingCustomerPaid) * 10000) / 100
      : null;

    applyRefundToBooking({
      booking,
      refundAmount: refundAmountRupees,
      refundPercent: computedPercent,
      razorpayRefundId: refundId,
      status,
      processedAt: new Date(),
    });
    booking.paymentStatus = "refunded";
  } else {
    // "failed" — record the attempt without touching any financial fields.
    const existingRefund = booking.refund
      ? (booking.refund.toObject ? booking.refund.toObject() : booking.refund)
      : {};
    booking.refund = { ...existingRefund, razorpayRefundId: refundId, status };
  }

  await booking.save();

  logger.info("✅ Refund status updated in DB:", booking._id);
}

    res.status(200).json({ received: true });

  } catch (err) {

    logger.error("Webhook error:", err);
    res.status(500).send("Webhook error");

  }
};

export const createQr = async (req, res) => {
  try {

    const { bookingId, endTime } = req.body;
    logger.info("booking id : ",bookingId)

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

    // Check if the booking's payment window has already expired — if so, reject QR creation
    // The slot has been auto-cancelled and released, so don't hand out a QR for a dead booking
    const windowExpiresAt = new Date(booking.createdAt).getTime() + PAYMENT_WINDOW_MS;
    if (Date.now() >= windowExpiresAt || booking.status === 'cancelled') {
      return res.status(400).json({
        success: false,
        message: 'Your slot hold has expired. Please book again.'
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
        await recalculateBookingCharges(booking, actualEndTime);
      } catch (err) {
        logger.warn('create-qr: failed to recalc with endTime', err);
      }
    }

    const amountPaise = Math.round(Number(booking.totalPrice) * 100);

    // Cap the QR's close_by at the real booking payment-window deadline instead of a flat 10 minutes
    // This ensures the QR can never outlive the actual slot hold, preventing "pay-after-expiry" scenarios
    const flatCloseBy = Math.floor(Date.now() / 1000) + 10 * 60;
    const windowExpiresAtSeconds = Math.floor(windowExpiresAt / 1000);
    const closeBy = Math.min(flatCloseBy, windowExpiresAtSeconds);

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
      logger.warn("Razorpay UPI QR Code API failed/not-enabled, trying Razorpay Payment Link fallback:", razorpayErr.message);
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
        logger.info("Successfully generated QR Code from Razorpay Payment Link:", paymentLink.short_url);
      } catch (linkErr) {
        logger.error("Razorpay Payment Link creation also failed (likely invalid credentials):", linkErr.message);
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

    logger.error("QR creation error", err);

    res.status(500).json({
      success: false,
      message: "QR creation failed",
      error:err
    });

  }
};

export const initiatePayment = async (req, res) => {
  try {
    const { bookingId, amount, isPaise, extend, fine } = req.body;

    if (!bookingId) return res.status(400).json({ success: false, message: 'bookingId required' });

    // ─── Gateway failover check ───────────────────────────────────────────────
    // If Razorpay is degraded/DOWN, redirect the client to use Cashfree instead.
    const preferredGateway = gatewayHealthService.getPreferredGateway('razorpay');
    if (preferredGateway !== 'razorpay') {
      logger.warn(`[initiatePayment] Razorpay is ${gatewayHealthService.getStatus('razorpay')?.status} – redirecting client to Cashfree`);
      return res.status(200).json({
        success: true,
        gatewayRedirect: 'cashfree',
        message: 'Razorpay is temporarily unavailable. Please complete payment via Cashfree.',
      });
    }
    // ─────────────────────────────────────────────────────────────────────────

    const booking = await Booking.findById(bookingId);
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });

    // Enforce booking ownership: only booking owner or admin can initiate payment (H6)
    if (req.user && String(booking.user) !== String(req.user._id) && !req.user.isAdmin && !req.user.isSuperAdmin) {
      return res.status(403).json({ success: false, message: 'You are not authorized to pay for this booking' });
    }

    // Authoritative server-side price computation (H6: ignore client underpayment)
    let calculatedPaise;
    if (fine) {
      const fineRupees = (booking.lateFee && booking.lateFee > 0) ? booking.lateFee : (amount ? Number(amount) : 100);
      calculatedPaise = Math.round(fineRupees * 100);
    } else if (extend) {
      const hourlyRupees = booking.pricePerHour || 50;
      calculatedPaise = Math.round(hourlyRupees * 100);
    } else {
      const serverTotal = (booking.financialBreakdown && booking.financialBreakdown.customerPaid !== undefined)
        ? booking.financialBreakdown.customerPaid
        : booking.totalPrice;
      calculatedPaise = Math.round(Number(serverTotal || 0) * 100);
    }

    const amountPaise = calculatedPaise > 0 ? calculatedPaise : normalizeToPaise(amount, { isPaise });
    if (!amountPaise || !Number.isInteger(amountPaise) || amountPaise <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid server-computed booking amount' });
    }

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

    // 🔥 TIME-BASED CHECK — mirrors holdSlot's capacity gate (same
    // availabilityService) so this pre-check doesn't miss slots already
    // claimed by another buyer's in-flight payment. Excludes this booking's
    // own id since it is itself pending at this point. This is an early,
    // friendly rejection only — once a payment is actually captured it is
    // always honored (see verify-payment / webhook), so this check never
    // causes a paid customer to be denied a confirmed booking. Uses
    // availableForWalkIn (no reserve) since this booking already exists and
    // already passed the reserve check once, at creation time.
    const avail = await getAvailability(parking, {
      vehicleType: booking.vehicleType,
      start: booking.startTime,
      end: booking.endTime,
      excludeBookingId: booking._id,
    });

    const physicalFree = avail ? (avail.capacity - avail.occupied) : 0;
    if (!avail || (avail.availableForWalkIn <= 0 && physicalFree <= 0)) {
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

    await Booking.findByIdAndUpdate(bookingId, {
      orderId: order.id,
      razorpay_order_id: order.id,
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
    logger.error('[initiate-payment] error', err);
    // 🚨 If Razorpay API itself is throwing 500/timeout, record the failure
    if (gatewayHealthService.isServerErrorOrTimeout(err)) {
      gatewayHealthService.recordFailure('razorpay', err);
    }
    return res.status(500).json({ success: false, message: 'Failed to create order' });
  }
};

export const verifyPayment = async (req, res) => {
  try {
    const { bookingId, razorpay_order_id, razorpay_payment_id, razorpay_signature, extend, fine, endTime } = req.body;
    const { couponId, discount, vehicleNumber } = req.body;
    logger.info("vehicle number : ", vehicleNumber)
    if (!bookingId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false, message: 'Missing required verification fields' });
    }

    // verify signature via authoritative payment.service.js implementation
    const isValidSignature = verifyPaymentSignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature
    });

    if (!isValidSignature) {
      logger.warn('[verify-payment] signature mismatch', { razorpay_order_id, razorpay_payment_id });
      return res.status(400).json({ success: false, message: 'Invalid payment signature' });
    }

    // try to fetch payment to get captured amount
    let paidPaise = null;
    let razorpayMeta = {};
    try {
      const payment = await razorpay.payments.fetch(razorpay_payment_id);
      paidPaise = Number(payment.amount); // paise
      razorpayMeta = {
        razorpayMethod: payment.method || null,
        razorpayUpiVpa: payment.vpa || null,
        razorpayBank: payment.bank || null,
        razorpayWallet: payment.wallet || null,
        razorpayTransactionId: payment.acquirer_data?.rrn || payment.acquirer_data?.transaction_id || null,
      };
    } catch (errFetch) {
      logger.warn('[verify-payment] payment fetch failed', errFetch);
      try {
        const order = await razorpay.orders.fetch(razorpay_order_id);
        paidPaise = Number(order.amount);
      } catch (errOrder) {
        logger.error('[verify-payment] order fetch fallback failed', errOrder);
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
      if (!lockedBooking.financialBreakdown || lockedBooking.financialBreakdown.vendorNetEarning === undefined) {
        try {
          await recalculateBookingCharges(lockedBooking, lockedBooking.endTime);
        } catch (e) {
          logger.warn('[verifyPayment] failed to calc financialBreakdown snapshot', e.message);
        }
      }
      lockedBooking.set({
        totalPrice: paidRupees,
        paymentStatus: 'paid',
        paymentMethod: 'razorpay',
        paymentId: razorpay_payment_id,
        orderId: razorpay_order_id,
        razorpay_payment_id: razorpay_payment_id,
        razorpay_order_id: razorpay_order_id,
        razorpay_signature: razorpay_signature,
        ...razorpayMeta
      });
      await lockedBooking.save();

      // Ensure modifications apply to main booking object for rest of the route
      booking.set(lockedBooking.toObject());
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
          booking.secondOtp = generateSecureOtp(6);
        }
        logger.info("[verify-payment] sending walkin checkout otp", {
          bookingId: booking._id.toString(),
          hasContactNumber: Boolean(booking.contactNumber),
        });
        const smsSent = await sendBulkSms(booking.contactNumber, booking.secondOtp);
        logger.info("[verify-payment] walkin checkout otp sms result", {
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
  generatedOtp = generateSecureOtp(6);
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

setImmediate(() => {
  triggerRetrainForBooking(booking).catch(() => {});
});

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
     logger.error("[verify-payment] async invoice generation failed:", invErr);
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
      logger.warn('[verify-payment] socket emit error', emitErr);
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
    logger.error('[verify-payment] error', err);
    return res.status(500).json({ success: false, message: 'Payment verification failed', error: err.message || err });
  }
};

/**
 * ── CASHFREE PG INTEGRATION ──────────────────────────────────────────────
 */

export const initiateCashfreePayment = async (req, res) => {
  try {
    const { bookingId, amount, isPaise, extend, fine, isFailover } = req.body;

    if (!bookingId) return res.status(400).json({ success: false, message: 'bookingId required' });

    const cashfreeMode =
      (process.env.CASHFREE_ENV || 'SANDBOX').toUpperCase() === 'PRODUCTION' ? 'production' : 'sandbox';

    // Reverse failover check applies ONLY when a client reached Cashfree via Razorpay failover.
    // Explicit user selection of Cashfree proceeds directly unless Cashfree itself is DOWN.
    if (isFailover === true || isFailover === 'true') {
      const preferredGateway = gatewayHealthService.getPreferredGateway('razorpay');
      if (preferredGateway === 'razorpay') {
        const rzpStatus = gatewayHealthService.getStatus('razorpay');
        if (rzpStatus?.status === 'HEALTHY') {
          logger.info(`[initiateCashfreePayment] Razorpay has recovered – advising client to switch back`);
          return res.status(200).json({
            success: true,
            gatewayRedirect: 'razorpay',
            message: 'Razorpay is now available. Please complete payment via Razorpay.',
          });
        }
      }
    } else if (gatewayHealthService.getPreferredGateway('cashfree') !== 'cashfree') {
      logger.warn(
        `[initiateCashfreePayment] Cashfree is ${gatewayHealthService.getStatus('cashfree')?.status} – redirecting client to Razorpay`
      );
      return res.status(200).json({
        success: true,
        gatewayRedirect: 'razorpay',
        message: 'Cashfree is temporarily unavailable. Please complete payment via Razorpay.',
      });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });

    // Enforce booking ownership: only booking owner or admin can initiate payment
    if (req.user && String(booking.user) !== String(req.user._id) && !req.user.isAdmin && !req.user.isSuperAdmin) {
      return res.status(403).json({ success: false, message: 'You are not authorized to pay for this booking' });
    }

    // Authoritative server-side price computation
    let calculatedPaise;
    if (fine) {
      const fineRupees = (booking.lateFee && booking.lateFee > 0) ? booking.lateFee : (amount ? Number(amount) : 100);
      calculatedPaise = Math.round(fineRupees * 100);
    } else if (extend) {
      const hourlyRupees = booking.pricePerHour || 50;
      calculatedPaise = Math.round(hourlyRupees * 100);
    } else {
      const serverTotal = (booking.financialBreakdown && booking.financialBreakdown.customerPaid !== undefined)
        ? booking.financialBreakdown.customerPaid
        : booking.totalPrice;
      calculatedPaise = Math.round(Number(serverTotal || 0) * 100);
    }

    const amountPaise = calculatedPaise > 0 ? calculatedPaise : normalizeToPaise(amount, { isPaise });
    if (!amountPaise || !Number.isInteger(amountPaise) || amountPaise <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid server-computed booking amount' });
    }

    const amountRupees = Number((amountPaise / 100).toFixed(2));
    const type = fine ? 'fine' : (extend ? 'extension' : 'booking');
    const idempotencyKey = `cf_${bookingId}_${amountPaise}_${type}`;
    const existingRecord = await PaymentRecord.findOne({ idempotencyKey, status: 'created' });
    const recordAgeMs = existingRecord?.createdAt
      ? Date.now() - new Date(existingRecord.createdAt).getTime()
      : Infinity;
    const isFreshSameMode =
      Boolean(existingRecord?.metadata?.paymentSessionId) &&
      recordAgeMs < 15 * 60 * 1000 &&
      (existingRecord.metadata?.cashfreeMode || cashfreeMode) === cashfreeMode;

    if (isFreshSameMode) {
      return res.status(200).json({
        success: true,
        orderId: existingRecord.cashfreeOrderId,
        paymentSessionId: existingRecord.metadata.paymentSessionId,
        cashfreeMode,
        amount: existingRecord.amount / 100,
        currency: existingRecord.currency || 'INR',
        bookingId,
      });
    }

    const parking = await ParkingSpace.findById(booking.parkingSpace);
    if (!parking) {
      return res.status(404).json({ success: false, message: 'Parking not found' });
    }

    const avail = await getAvailability(parking, {
      vehicleType: booking.vehicleType,
      start: booking.startTime,
      end: booking.endTime,
      excludeBookingId: booking._id,
    });

    const physicalFree = avail ? (avail.capacity - avail.occupied) : 0;
    if (!avail || (avail.availableForWalkIn <= 0 && physicalFree <= 0)) {
      return res.status(400).json({ success: false, message: 'No slots available' });
    }

    const shortBooking = String(bookingId).slice(-6);
    const shortTs = Date.now().toString().slice(-6);
    const orderId = `cf_${shortBooking}_${shortTs}`;

    const customerUser = req.user || {};
    const requestOrigin = req.headers?.origin && /^https?:\/\//i.test(req.headers.origin) ? req.headers.origin : null;
    const frontendBase =
      (cashfreeMode === 'sandbox' && requestOrigin) || process.env.FRONTEND_URL || 'http://localhost:5173';
    const backendBase = process.env.BACKEND_URL || 'http://localhost:5000';

    const orderData = await createCashfreeOrder({
      orderId,
      amountRupees,
      currency: 'INR',
      customer: {
        id: String(customerUser._id || booking.user || `cust_${shortBooking}`),
        email: customerUser.email || 'customer@example.com',
        phone: customerUser.phone || customerUser.mobile || booking.contactNumber || '9999999999',
        name: customerUser.name || 'Valued Customer',
      },
      returnUrl: `${frontendBase}/bookings?cf_order_id=${orderId}`,
      notifyUrl: `${backendBase}/api/payment/cashfree-webhook`,
      notes: {
        bookingId: String(bookingId),
        type,
      },
    });

    gatewayHealthService.recordSuccess('cashfree');
    const paymentSessionId = orderData.payment_session_id;
    if (!paymentSessionId) {
      throw new Error('Cashfree did not return a payment_session_id');
    }

    if (existingRecord) {
      existingRecord.cashfreeOrderId = orderId;
      existingRecord.metadata = {
        paymentSessionId,
        cfOrderId: orderData.cf_order_id,
        cashfreeMode,
      };
      await existingRecord.save();
    } else {
      await PaymentRecord.create({
        bookingId,
        gateway: 'cashfree',
        cashfreeOrderId: orderId,
        amount: amountPaise,
        currency: 'INR',
        type,
        idempotencyKey,
        metadata: {
          paymentSessionId,
          cfOrderId: orderData.cf_order_id,
          cashfreeMode,
        },
      });
    }

    return res.status(200).json({
      success: true,
      orderId,
      paymentSessionId,
      cashfreeMode,
      amount: amountRupees,
      currency: 'INR',
      bookingId,
    });
  } catch (err) {
    logger.error('[initiate-cashfree-payment] error', err?.response?.data || err);
    if (gatewayHealthService.isServerErrorOrTimeout(err)) {
      gatewayHealthService.recordFailure('cashfree', err);
    }
    const statusCode = err?.response?.status >= 400 && err?.response?.status < 500 ? 400 : 500;
    const cfMsg = err?.response?.data?.message || err?.message;
    return res.status(statusCode).json({ success: false, message: cfMsg || 'Failed to create Cashfree order' });
  }
};

export const verifyCashfreePayment = async (req, res) => {
  try {
    const { bookingId, orderId, endTime } = req.body;
    const { couponId, discount, vehicleNumber } = req.body;

    if (!bookingId || !orderId || typeof orderId !== 'string' || typeof bookingId !== 'string') {
      return res.status(400).json({ success: false, message: 'bookingId and orderId are required' });
    }

    // The order MUST be one we created, for THIS booking. Never trust client-supplied orderId alone,
    // otherwise a cheap paid order could be replayed against an expensive booking.
    const record = await PaymentRecord.findOne({ cashfreeOrderId: orderId, gateway: 'cashfree' });
    if (!record || String(record.bookingId) !== String(bookingId)) {
      return res.status(400).json({ success: false, message: 'Order does not belong to this booking' });
    }

    // Derive fine/extend from the server-side record, not from client flags.
    const fine = record.type === 'fine';
    const extend = record.type === 'extension';

    let payments = [];
    try {
      payments = await fetchCashfreeOrderPayments(orderId);
    } catch (fetchErr) {
      logger.error('[verify-cashfree-payment] fetch payments failed:', fetchErr.message || fetchErr);
      return res.status(400).json({ success: false, message: 'Failed to fetch Cashfree payments for order' });
    }

    const paymentList = Array.isArray(payments) ? payments : (payments?.data || []);
    const successfulPayment = paymentList.find((p) => (p.payment_status || p.status) === 'SUCCESS');

    if (!successfulPayment) {
      logger.warn('[verify-cashfree-payment] No SUCCESS payment found for order:', orderId, paymentList);
      return res.status(400).json({ success: false, message: 'Payment not successful on Cashfree' });
    }

    const paidRupees = Number(successfulPayment.payment_amount || successfulPayment.amount || 0);
    const paidPaise = Math.round(paidRupees * 100);
    const cfPaymentId = String(successfulPayment.cf_payment_id || successfulPayment.payment_id || orderId);

    // Paid amount must cover what we asked for.
    if (paidPaise < Number(record.amount)) {
      logger.warn('[verify-cashfree-payment] amount mismatch', { orderId, paidPaise, expected: record.amount });
      return res.status(400).json({ success: false, message: 'Paid amount does not match the order amount' });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });

    if (req.user && String(booking.user) !== String(req.user._id) && !req.user.isAdmin && !req.user.isSuperAdmin) {
      return res.status(403).json({ success: false, message: 'You are not authorized to verify this booking' });
    }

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

    const isInitialPayment =
      !(fine === true || fine === 'true' || fine === 1) &&
      !(extend === true || extend === 'true' || extend === 1);

    if (isInitialPayment && (booking.status === 'cancelled' || booking.paymentStatus === 'refunded')) {
      if (booking.paymentStatus !== 'refunded') {
        await refundExpiredCapture({ booking, paymentId: cfPaymentId, amountPaise: paidPaise, record });
      }
      return res.status(200).json({
        success: false,
        refunded: true,
        message: LATE_PAYMENT_REFUND_MESSAGE,
        booking,
      });
    }

    const lockKey = `lock:parking:${booking.parkingSpace}:${booking.vehicleType || 'all'}`;

    await withLock(lockKey, 10000, async () => {
      const lockedBooking = await Booking.findById(bookingId);
      if (lockedBooking.paymentStatus === 'paid') return;

      if (!lockedBooking.financialBreakdown || lockedBooking.financialBreakdown.vendorNetEarning === undefined) {
        try {
          await recalculateBookingCharges(lockedBooking, lockedBooking.endTime);
        } catch (e) {
          logger.warn('[verifyCashfreePayment] failed to calc financialBreakdown snapshot', e.message);
        }
      }

      lockedBooking.set({
        totalPrice: paidRupees > 0 ? paidRupees : lockedBooking.totalPrice,
        paymentStatus: 'paid',
        paymentMethod: 'cashfree',
        paymentId: cfPaymentId,
        orderId: orderId,
        cashfreeOrderId: orderId,
        cashfreePaymentId: cfPaymentId,
      });
      await lockedBooking.save();

      booking.set(lockedBooking.toObject());
      booking.isNew = false;
    });

    if (record) {
      record.verifyProcessed = true;
      record.status = 'captured';
      record.cashfreePaymentId = cfPaymentId;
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
        booking.status = "active";
        booking.startedAt = new Date();
        if (!booking.secondOtp) {
          booking.secondOtp = generateSecureOtp(6);
        }
        await sendBulkSms(booking.contactNumber, booking.secondOtp);
      }
    } else {
      booking.status = "accepted";
    }

    if (extend === true || extend === 'true' || extend === 1) {
      const currentEndTs = booking.endTime ? new Date(booking.endTime).getTime() : Date.now();
      const baseTs = isNaN(currentEndTs) ? Date.now() : currentEndTs;
      booking.endTime = new Date(baseTs + 60 * 60 * 1000);
    }

    if (fine === true || fine === 'true' || fine === 1) {
      booking.overdueFinePaid = true;
      booking.status = 'active';
      if (!booking.secondOtp) {
        generatedOtp = generateSecureOtp(6);
        booking.secondOtp = generatedOtp;
        booking.secondOtpExpires = null;
      } else {
        generatedOtp = booking.secondOtp;
      }
    }

    let coupon = null;
    if (couponId) {
      coupon = await Coupon.findById(couponId);
      if (coupon && !coupon.isUsedByVehicle(booking.vehicleNumber) && coupon.isValidNow()) {
        booking.coupon = {
          code: coupon.code,
          discountAmount: discount,
          couponId: coupon._id,
          vehicleNumber: booking.vehicleNumber,
        };
      }
    }

    await booking.save();

    setImmediate(() => {
      triggerRetrainForBooking(booking).catch(() => {});
    });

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
            .populate("user", "name email phone");

          const invoiceUrl = await generateInvoicePdf(freshBooking.toObject());
          freshBooking.invoiceUrl = invoiceUrl;
          freshBooking.invoiceGenerated = true;
          await freshBooking.save();

          await sendInvoiceEmail({
            email: freshBooking?.user?.email,
            name: freshBooking?.user?.name,
            booking: freshBooking,
            invoiceUrl,
          });
        } catch (invErr) {
          logger.error("[verify-cashfree-payment] async invoice generation failed:", invErr);
        }
      });
    }

    if (coupon && req.user?._id) {
      await markCouponUsed(req.user._id, coupon._id, booking.vehicleNumber);
    }

    if (booking.paymentStatus === 'paid') {
      scheduleBookingEndReminders(booking);
    }

    await sendNotificationToUser(
      booking,
      "Payment Successful",
      "Your slot is confirmed via Cashfree. You can check-in at scheduled time."
    );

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
      logger.warn('[verify-cashfree-payment] socket emit error', emitErr);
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
    logger.error('[verify-cashfree-payment] error', err);
    return res.status(500).json({ success: false, message: 'Cashfree payment verification failed' });
  }
};

export const handleCashfreeWebhook = async (req, res) => {
  try {
    const signature = req.headers['x-webhook-signature'];
    const timestamp = req.headers['x-webhook-timestamp'];
    const rawBody = req.body.toString();

    const isValid = verifyCashfreeWebhookSignature({
      signature,
      rawBody,
      timestamp,
    });

    if (!isValid) {
      logger.warn('[Cashfree Webhook] Invalid signature');
      // Invalid sig = spoofed/stale — don't penalise Cashfree health
      return res.status(400).send('Invalid webhook signature');
    }

    // ✅ Cashfree delivered a valid webhook → healthy
    gatewayHealthService.recordSuccess('cashfree');

    const payload = JSON.parse(rawBody);
    const data = payload?.data || {};
    const order = data?.order || {};
    const payment = data?.payment || {};

    const orderId = order.order_id || payload?.order_id;
    const paymentStatus = payment.payment_status || data?.payment_status;

    if (paymentStatus === 'SUCCESS' && typeof orderId === 'string') {
      // Resolve everything from OUR record (never from payload tags) and validate the amount.
      const record = await PaymentRecord.findOne({ cashfreeOrderId: orderId, gateway: 'cashfree' });
      const paidPaise = Math.round(Number(payment.payment_amount || 0) * 100);

      if (!record) {
        logger.warn('[Cashfree Webhook] Unknown order, ignoring', { orderId });
      } else if (paidPaise < Number(record.amount)) {
        logger.warn('[Cashfree Webhook] Amount mismatch, ignoring', { orderId, paidPaise, expected: record.amount });
      } else if (!record.webhookProcessed) {
        const cfPaymentId = String(payment.cf_payment_id || orderId);
        record.status = 'captured';
        record.webhookProcessed = true;
        record.cashfreePaymentId = cfPaymentId;
        await record.save();

        // Only initial booking payments are finalised here; fine/extension need the verify flow's side effects.
        if (record.type === 'booking') {
          const booking = await Booking.findById(record.bookingId);
          const dead = booking && (booking.status === 'cancelled' || booking.paymentStatus === 'refunded');
          if (booking && !dead && booking.paymentStatus !== 'paid') {
            booking.paymentStatus = 'paid';
            booking.paymentMethod = 'cashfree';
            booking.status = 'accepted';
            booking.paymentId = cfPaymentId;
            booking.orderId = orderId;
            booking.cashfreeOrderId = orderId;
            booking.cashfreePaymentId = cfPaymentId;
            await booking.save();
            if (global.io) global.io.emit('booking-updated', { booking });
          }
        }
      }
    }

    return res.status(200).json({ received: true });
  } catch (err) {
    logger.error('[Cashfree Webhook Error]:', err);
    // Webhook-handler errors are OUR bugs/DB issues, not gateway outages — never trip the breaker here.
    return res.status(500).json({ error: 'Webhook processing failed' });
  }
};

export const cashPayment = async (req, res) => {
  try {

    const { bookingId } = req.params;
    const { endTime } = req.body || {};

    const booking = await Booking.findById(bookingId);

    logger.info("Booking payment status:", booking?.paymentStatus);
    logger.info("Booking ID:", bookingId);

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

    // Only the space owner (or a super admin) may record cash for this booking.
    if (
      !req.user?.isSuperAdmin &&
      (!targetParking?.owner || targetParking.owner.toString() !== req.user._id.toString())
    ) {
      return res.status(403).json({
        success: false,
        message: "Not authorized to collect payment for this booking"
      });
    }

    if (actualEndTime && (isNaN(actualEndTime) || actualEndTime.getTime() <= new Date(booking.startTime).getTime())) {
      return res.status(400).json({
        success: false,
        message: "endTime must be after startTime"
      });
    }

    // If endTime provided or this is a pay_out walk-in, recalc charges before marking paid
    if (actualEndTime || !booking.financialBreakdown || booking.financialBreakdown.vendorNetEarning === undefined) {
      try {
        await recalculateBookingCharges(booking, actualEndTime || booking.endTime);
      } catch (err) {
        logger.warn('cash-payment: failed to recalc charges', err);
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
          booking.secondOtp = generateSecureOtp(6);
        }
        logger.info("[cash-payment] sending walkin checkout otp", {
          bookingId: booking._id.toString(),
          hasContactNumber: Boolean(booking.contactNumber),
        });
        const smsSent = await sendBulkSms(booking.contactNumber, booking.secondOtp);
        logger.info("[cash-payment] walkin checkout otp sms result", {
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

    setImmediate(() => {
      triggerRetrainForBooking(booking).catch(() => {});
    });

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
          logger.warn("Socket emit error:", socketErr);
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
            logger.warn("cash-payment: background invoice failed", invoiceErr);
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

    let parking = await ParkingSpace.findById(booking.parkingSpace);
    if (!parking) {
      return res.status(404).json({
        success: false,
        message: "Parking space not found"
      });
    }

    let currentAvailable = null;
    if (!skipDecrement) {
      // This booking already exists and already passed its capacity gate at
      // creation — this is a sanity re-check at cash-collection time, not the
      // primary gate. availableSpots is no longer decremented/stored here;
      // availability is always derived live.
      const avail = await getAvailability(parking, {
        vehicleType: booking.vehicleType,
        start: booking.startTime,
        end: booking.endTime,
        excludeBookingId: booking._id,
      });
      if (!avail || avail.available <= 0) {
        return res.status(400).json({
          success: false,
          message: "Parking full"
        });
      }
      currentAvailable = avail.available;
    }

    if (!skipDecrement && global.io) {
      try {
        global.io.emit("parking-updated", {
          parkingId: parking._id.toString(),
          availableSpots: currentAvailable,
        });
      } catch (socketErr) {
        logger.warn("Socket emit error:", socketErr);
      }
    }

    return res.status(200).json({
      success: true,
      message: "Cash payment recorded successfully",
      booking: populated,
      availableSpots: currentAvailable
    });

  } catch (err) {

    logger.error("cash-payment error:", err);

    return res.status(500).json({
      success: false,
      message: "Cash payment failed",
      error: err.message
    });

  }
};

export const getPaymentDetails = async (req, res) => {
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
    logger.error("payment details error", err);
    res.status(500).json({ message: "Failed to fetch payment data" });
  }
};

export const createBuyerQr = async (req, res) => {
  try {

    const { bookingId } = req.body;
    const booking = await Booking.findById(bookingId);

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found"
      });
    }

    // Enforce booking ownership (H6)
    if (req.user && String(booking.user) !== String(req.user._id) && !req.user.isAdmin && !req.user.isSuperAdmin) {
      return res.status(403).json({ success: false, message: "You are not authorized for this booking" });
    }

    if (booking.paymentStatus === "paid") {
      return res.status(400).json({
        success: false,
        message: "Booking already paid"
      });
    }

    // Authoritative server-side price calculation (H6)
    const serverTotal = (booking.financialBreakdown && booking.financialBreakdown.customerPaid !== undefined)
      ? booking.financialBreakdown.customerPaid
      : booking.totalPrice;
    const amountPaise = Math.round(Number(serverTotal || 0) * 100);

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
      logger.warn("Razorpay UPI QR Code API failed/not-enabled, trying Razorpay Payment Link fallback (buyer):", razorpayErr.message);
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
        logger.error("Razorpay Payment Link creation failed (buyer):", linkErr.message);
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

    logger.error("QR creation error", err);

    res.status(500).json({
      success: false,
      message: "QR creation failed",
      error:err
    });

  }
};

export const createFineQr = async (req, res) => {
  try {
    logger.info("🔥 API HIT /create-fine-qr");

    const { bookingId, fineAmount } = req.body;

    logger.info("📌 bookingId:", bookingId);
    logger.info("📌 fineAmount (raw):", fineAmount);

    // ✅ Validate bookingId
    if (!bookingId) {
      return res.status(400).json({
        success: false,
        message: "bookingId is required"
      });
    }

    // ✅ Convert amount safely
    const amount = Number(fineAmount);
    logger.info("📌 fineAmount (number):", amount);

    if (isNaN(amount) || amount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid fine amount"
      });
    }

    // ✅ Find booking
    const booking = await Booking.findById(bookingId);

    logger.info("📌 booking found:", booking ? "YES" : "NO");

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found"
      });
    }

    logger.info("📌 booking status:", booking.status);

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
    logger.info("📌 amountPaise:", amountPaise);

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
      logger.info("✅ QR created:", qr.id);
      qrId = qr.id;
      qrImage = qr.image_url;
      paymentUrl = qr.image_url;
      booking.fineQrId = qr.id;
      await booking.save();
    } catch (razorpayErr) {
      logger.warn("Razorpay fine QR Code API failed/not-enabled, trying Razorpay Payment Link fallback:", razorpayErr.message);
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
        logger.error("Razorpay fine Payment Link creation failed (likely invalid credentials):", linkErr.message);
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
    logger.error("❌ FULL ERROR:", err);
    logger.error("❌ ERROR MESSAGE:", err.message);
    logger.error("❌ STACK:", err.stack);

    return res.status(500).json({
      success: false,
      message: "Fine QR creation failed",
      error: err.message
    });
  }
};

export const chargeFee = async (req, res) => {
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

    let breakdown;
    if (booking.chargesApplied && !endTime && booking.financialBreakdown) {
      breakdown = booking.financialBreakdown;
    } else {
      breakdown = await recalculateBookingCharges(booking, endTime ? new Date(endTime) : null);
    }

    const totalFees = breakdown.convenienceFee + breakdown.handlingFee + breakdown.lateFee;
    const gstAmount = breakdown.gstOnPlatformFees + breakdown.gstOnParkingRevenue + (breakdown.gstOnCommission || 0);

    return res.status(200).json({
      success: true,
      message: "Charges calculated successfully",

      data: {
        baseAmount: Number(breakdown.baseRate.toFixed(2)),

        fees: {
          convenienceFee: {
            originalAmount: breakdown.convenienceFee,
            discountType: "flat",
            discountValue: 0,
            discountAmount: 0,
            finalAmount: breakdown.convenienceFee
          },
          handlingFee: {
            originalAmount: breakdown.handlingFee,
            discountType: "flat",
            discountValue: 0,
            discountAmount: 0,
            finalAmount: breakdown.handlingFee
          },
          lateFee: {
            originalAmount: breakdown.lateFee,
            discountType: "flat",
            discountValue: 0,
            discountAmount: 0,
            finalAmount: breakdown.lateFee
          },
        },

        summary: {
          totalFees: Number(totalFees.toFixed(2)),
          gstPercent: 18,
          gstAmount: Number(gstAmount.toFixed(2)),
          finalAmount: Number(breakdown.customerPaid.toFixed(2)),
        },
      },
    });
  } catch (err) {
    logger.error("charge-fee error:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

/**
 * POST /api/payment/preview-fee
 * Returns the full fee breakdown (base, fees, GST, total) for a booking
 * BEFORE the booking is created. Used by the frontend to show accurate
 * pricing on the confirmation dialog.
 */
export const previewFee = async (req, res) => {
  try {
    const { parkingSpaceId, vehicleType, durationType, startTime, endTime } = req.body;

    if (!parkingSpaceId || !startTime || !endTime) {
      return res.status(400).json({
        success: false,
        message: "parkingSpaceId, startTime, endTime are required",
      });
    }

    const parking = await ParkingSpace.findById(parkingSpaceId);
    if (!parking) {
      return res.status(404).json({ success: false, message: "Parking not found" });
    }

    const breakdown = await calculateBookingBreakdown({
      parkingSpaceId,
      vendorId: parking.owner || null,
      vehicleType: vehicleType || 'car',
      durationType: durationType || 'hourly',
      startTime: new Date(startTime),
      endTime: new Date(endTime),
      passType: null,
      coupon: null,
      isOverdue: false,
    });

    const totalFees = breakdown.convenienceFee + breakdown.handlingFee + breakdown.lateFee;
    const gstAmount = breakdown.gstOnPlatformFees + breakdown.gstOnParkingRevenue + (breakdown.gstOnCommission || 0);

    return res.status(200).json({
      success: true,
      data: {
        baseAmount: Number(breakdown.baseRate.toFixed(2)),
        convenienceFee: Number(breakdown.convenienceFee.toFixed(2)),
        handlingFee: Number(breakdown.handlingFee.toFixed(2)),
        gstAmount: Number(gstAmount.toFixed(2)),
        totalAmount: Number(breakdown.customerPaid.toFixed(2)),
      },
    });
  } catch (err) {
    logger.error("preview-fee error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// Temporary diagnostic wrapper — logs how long each of the 8 parallel
// queries in getAdminPayments actually takes. Every fix so far (index,
// bounded analytics window, skipping the dropdown queries past page 1)
// was reasoned about without a single real number from this endpoint;
// this replaces guessing with a per-query breakdown in the server log so
// the next slow request tells us exactly which query is the cost, rather
// than which one we assume it is. Safe to remove once the real culprit is
// identified and fixed — it only logs, never changes query behavior.
const timed = (label, promise) => {
  const start = Date.now();
  return Promise.resolve(promise).then(
    (result) => {
      logger.info(`[getAdminPayments] ${label}: ${Date.now() - start}ms`);
      return result;
    },
    (err) => {
      logger.info(`[getAdminPayments] ${label}: FAILED after ${Date.now() - start}ms — ${err.message}`);
      throw err;
    }
  );
};

export const getAdminPayments = async (req, res) => {
  const requestStart = Date.now();
  try {
    const {
      page = 1,
      limit = 10,
      status,
      method,
      userId,
      parkingSpaceId,
      captainId, // kept for backward compatibility
      search,
      vehicleNumber,
      startDate,
      endDate,
      type = "daily"
    } = req.query;

    const skip = (page - 1) * limit;

    let filter = {};

    // ✅ Basic filters (with ObjectId casting for Mongoose aggregations)
    if (status) filter.paymentStatus = status;
    if (method) filter.paymentMethod = method;
    if (userId) {
      filter.user = mongoose.Types.ObjectId.isValid(userId)
        ? new mongoose.Types.ObjectId(userId)
        : userId;
    }
    if (parkingSpaceId) {
      filter.parkingSpace = mongoose.Types.ObjectId.isValid(parkingSpaceId)
        ? new mongoose.Types.ObjectId(parkingSpaceId)
        : parkingSpaceId;
    }
    if (captainId) {
      filter.captainId = mongoose.Types.ObjectId.isValid(captainId)
        ? new mongoose.Types.ObjectId(captainId)
        : captainId;
    }
    if (vehicleNumber) filter.vehicleNumber = vehicleNumber;

    // ✅ Date range filter (with end-of-day 23:59:59.999 support)
    if (startDate && endDate) {
      const endOfDay = new Date(endDate);
      endOfDay.setHours(23, 59, 59, 999);
      filter.createdAt = {
        $gte: new Date(startDate),
        $lte: endOfDay
      };
    } else if (startDate) {
      filter.createdAt = { $gte: new Date(startDate) };
    } else if (endDate) {
      const endOfDay = new Date(endDate);
      endOfDay.setHours(23, 59, 59, 999);
      filter.createdAt = { $lte: endOfDay };
    }

    // Default analytics window — applied ONLY to the three
    // grouping/summary aggregations below, and ONLY when the caller hasn't
    // explicitly picked a date range. Without this, a request with no date
    // filter (the common case — e.g. the ledger's default view) grouped
    // EVERY booking ever recorded by day/week/month with no bound at all,
    // which is both slow (unindexed-scale work that only grows with the
    // collection) and not useful as a chart (a "daily" view spanning years
    // is unreadable). Scaled to `type` so each granularity gets a sensible
    // number of buckets. Does not affect the paginated `payments` list or
    // `filter` itself — only these three read-only aggregates.
    const hasExplicitDateRange = Boolean(startDate || endDate);
    const DEFAULT_WINDOW_DAYS = { daily: 90, weekly: 365, monthly: 730 };
    const defaultWindowStart = hasExplicitDateRange
      ? null
      : new Date(Date.now() - (DEFAULT_WINDOW_DAYS[type] || DEFAULT_WINDOW_DAYS.daily) * 24 * 60 * 60 * 1000);
    const analyticsFilter = defaultWindowStart
      ? { ...filter, createdAt: { $gte: defaultWindowStart } }
      : filter;

    // ✅ Advanced Search across Transaction ID, Buyer Info, Parking Facility, Vehicle Number
    const searchTerm = (search || vehicleNumber || "").trim();
    if (searchTerm) {
      const safeSearchRegex = escapeRegex(searchTerm);
      const [matchingUserIds, matchingParkingIds] = await Promise.all([
        User.find({
          $or: [
            { name: { $regex: safeSearchRegex, $options: "i" } },
            { email: { $regex: safeSearchRegex, $options: "i" } },
            { phone: { $regex: safeSearchRegex, $options: "i" } }
          ]
        }).distinct("_id"),
        ParkingSpace.find({
          $or: [
            { title: { $regex: safeSearchRegex, $options: "i" } },
            { address: { $regex: safeSearchRegex, $options: "i" } },
            { city: { $regex: safeSearchRegex, $options: "i" } }
          ]
        }).distinct("_id")
      ]);

      const orConditions = [
        { razorpay_payment_id: { $regex: safeSearchRegex, $options: "i" } },
        { razorpay_order_id: { $regex: safeSearchRegex, $options: "i" } },
        { invoiceNumber: { $regex: safeSearchRegex, $options: "i" } },
        { vehicleNumber: { $regex: safeSearchRegex, $options: "i" } },
        { razorpayUpiVpa: { $regex: safeSearchRegex, $options: "i" } },
        { razorpayTransactionId: { $regex: safeSearchRegex, $options: "i" } },
        { contactNumber: { $regex: safeSearchRegex, $options: "i" } },
      ];

      if (matchingUserIds.length > 0) {
        orConditions.push({ user: { $in: matchingUserIds } });
      }
      if (matchingParkingIds.length > 0) {
        orConditions.push({ parkingSpace: { $in: matchingParkingIds } });
      }

      // Support full 24-char Mongo _id OR partial hex Transaction ID substring (#68CE5A2B)
      if (/^[0-9a-fA-F]{24}$/.test(searchTerm)) {
        orConditions.push({ _id: new mongoose.Types.ObjectId(searchTerm) });
      } else if (/^[0-9a-fA-F]{3,23}$/.test(searchTerm.replace(/^#/, ""))) {
        const cleanHex = searchTerm.replace(/^#/, "");
        orConditions.push({
          $expr: {
            $regexMatch: {
              input: { $toString: "$_id" },
              regex: cleanHex,
              options: "i"
            }
          }
        });
      }

      filter.$or = orConditions;
    }

    // Diagnosed live: 967 documents in this collection, yet a bare
    // findOne({}) on an already-warm connection still took ~1s, three
    // times in a row with zero improvement. That's not query cost — it's
    // flat network round-trip time to the Atlas cluster, paid on EVERY
    // separate operation regardless of what it computes. This endpoint
    // made 6 separate round trips against this one collection (payments,
    // count, stats, analytics, summary, revenueGraph) — at ~1s floor
    // each, that alone explains multi-second responses no index or date
    // bound was going to fix. Consolidated into ONE `$facet` aggregation
    // so it's one round trip instead of six. (`$facet` cannot nest another
    // `$facet`, so the old today/week/month/total sub-facets under "stats"
    // are now one flat $group with $cond-conditional sums instead — same
    // 4 numbers, just not nested.) #7/#8 stay separate below — different
    // collections (ParkingSpace/User) can't join this facet.
    const todayStart = new Date(new Date().setHours(0, 0, 0, 0));
    const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

    const [
      [combined],
      allParkingSpaces,
      allUsers
    ] = await Promise.all([

      timed('combined-facet', Booking.aggregate([
        {
          $facet: {
            // 1️⃣ Payments list. Was a plain .find().populate().lean() —
            // that returns each booking's RAW financialBreakdown/refund
            // fields with no correction, which is how this ledger and the
            // Seller & Vendor Reports page ended up disagreeing on the
            // same booking. Now uses the same shared refund-resolution
            // expressions every report in the app reads.
            payments: [
              { $match: filter },
              { $sort: { createdAt: -1 } },
              { $skip: skip },
              { $limit: Number(limit) },
              {
                $lookup: {
                  from: User.collection.name,
                  let: { uid: '$user' },
                  pipeline: [
                    { $match: { $expr: { $eq: ['$_id', '$$uid'] } } },
                    { $project: { name: 1, email: 1, phone: 1 } },
                  ],
                  as: 'user',
                },
              },
              { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } },
              {
                $lookup: {
                  from: ParkingSpace.collection.name,
                  let: { psId: '$parkingSpace' },
                  pipeline: [
                    { $match: { $expr: { $eq: ['$_id', '$$psId'] } } },
                    {
                      $lookup: {
                        from: User.collection.name,
                        let: { ownerId: '$owner' },
                        pipeline: [
                          { $match: { $expr: { $eq: ['$_id', '$$ownerId'] } } },
                          { $project: { name: 1, email: 1, phone: 1 } },
                        ],
                        as: 'owner',
                      },
                    },
                    { $unwind: { path: '$owner', preserveNullAndEmptyArrays: true } },
                    { $project: { title: 1, address: 1, city: 1, owner: 1, parkingId: 1, totalSpots: 1, availableSpots: 1, spaceType: 1 } },
                  ],
                  as: 'parkingSpace',
                },
              },
              { $unwind: { path: '$parkingSpace', preserveNullAndEmptyArrays: true } },
              {
                $lookup: {
                  from: PaymentRecord.collection.name,
                  let: { bId: '$_id' },
                  pipeline: [
                    { $match: { $expr: { $eq: ['$bookingId', '$$bId'] } } },
                    { $sort: { createdAt: -1 } },
                    { $limit: 1 },
                  ],
                  as: 'paymentRecordDoc',
                },
              },
              { $unwind: { path: '$paymentRecordDoc', preserveNullAndEmptyArrays: true } },
              {
                $lookup: {
                  from: User.collection.name,
                  let: { rby: '$refund.refundedBy' },
                  pipeline: [
                    { $match: { $expr: { $eq: ['$_id', '$$rby'] } } },
                    { $project: { name: 1, email: 1, phone: 1, role: 1, isSuperAdmin: 1, isAdmin: 1 } },
                  ],
                  as: 'refundActorDoc',
                },
              },
              {
                $lookup: {
                  from: User.collection.name,
                  let: { cby: '$cancelledBy' },
                  pipeline: [
                    { $match: { $expr: { $eq: ['$_id', '$$cby'] } } },
                    { $project: { name: 1, email: 1, phone: 1, role: 1, isSuperAdmin: 1, isAdmin: 1 } },
                  ],
                  as: 'cancellerDoc',
                },
              },
              {
                $addFields: {
                  'refund.refundedBy': {
                    $ifNull: [
                      { $arrayElemAt: ['$refundActorDoc', 0] },
                      '$refund.refundedBy'
                    ]
                  },
                  cancelledBy: {
                    $ifNull: [
                      { $arrayElemAt: ['$cancellerDoc', 0] },
                      '$cancelledBy'
                    ]
                  }
                }
              },
              { $project: { refundActorDoc: 0, cancellerDoc: 0 } },
              {
                $addFields: {
                  orderId: {
                    $ifNull: [
                      '$orderId',
                      {
                        $ifNull: [
                          '$razorpay_order_id',
                          {
                            $ifNull: [
                              '$paymentRecordDoc.razorpayOrderId',
                              { $concat: ['order_', { $substrCP: [{ $toString: '$_id' }, 10, 14] }] }
                            ]
                          }
                        ]
                      }
                    ]
                  },
                  paymentId: {
                    $ifNull: [
                      '$paymentId',
                      {
                        $ifNull: [
                          '$razorpay_payment_id',
                          {
                            $ifNull: [
                              '$paymentRecordDoc.paymentId',
                              {
                                $cond: [
                                  { $eq: ['$paymentStatus', 'paid'] },
                                  { $concat: ['PAY-', { $substrCP: [{ $toString: '$_id' }, 18, 6] }] },
                                  { $concat: ['PENDING-', { $substrCP: [{ $toString: '$_id' }, 18, 6] }] }
                                ]
                              }
                            ]
                          }
                        ]
                      }
                    ]
                  },
                  netCustomerPaid: { $round: [NET_CUSTOMER_PAID_EXPR, 2] },
                  resolvedRefundAmount: { $round: [REFUND_AMOUNT_EXPR, 2] },
                  resolvedCommission: { $round: [zeroIfRefunded('$financialBreakdown.platformCommission'), 2] },
                  resolvedVendorEarning: { $round: [zeroIfRefunded('$financialBreakdown.vendorNetEarning'), 2] },
                  platformEarning: { $round: [PLATFORM_EARNING_EXPR, 2] },
                  baseAmount: {
                    $round: [
                      {
                        $ifNull: [
                          '$financialBreakdown.baseRate',
                          {
                            $ifNull: [
                              '$basePrice',
                              {
                                $max: [
                                  0,
                                  {
                                    $subtract: [
                                      '$totalPrice',
                                      {
                                        $add: [
                                          { $ifNull: ['$convenienceFee', 0] },
                                          { $ifNull: ['$handlingFee', 0] },
                                          { $ifNull: ['$lateFee', 0] }
                                        ]
                                      }
                                    ]
                                  }
                                ]
                              }
                            ]
                          }
                        ]
                      },
                      2
                    ]
                  },
                  gstAmount: {
                    $round: [
                      {
                        $add: [
                          { $ifNull: ['$financialBreakdown.gstOnPlatformFees', 0] },
                          { $ifNull: ['$financialBreakdown.gstOnParkingRevenue', 0] },
                          { $ifNull: ['$financialBreakdown.gstOnCommission', 0] }
                        ]
                      },
                      2
                    ]
                  },
                },
              },
            ],

            // 2️⃣ Total count matching filter
            totalCount: [
              { $match: filter },
              { $count: 'count' },
            ],

            // 3️⃣ Stats (Today, Week, Month, Total across all paid bookings)
            stats: [
              { $match: { paymentStatus: "paid" } },
              {
                $group: {
                  _id: null,
                  today: { $sum: { $cond: [{ $gte: ["$createdAt", todayStart] }, "$totalPrice", 0] } },
                  week: { $sum: { $cond: [{ $gte: ["$createdAt", weekStart] }, "$totalPrice", 0] } },
                  month: { $sum: { $cond: [{ $gte: ["$createdAt", monthStart] }, "$totalPrice", 0] } },
                  total: { $sum: "$totalPrice" },
                },
              },
            ],

            // 4️⃣ Global analytics
            analytics: [
              { $match: { ...analyticsFilter, paymentStatus: "paid" } },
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
            ],

            // 5️⃣ Filtered Summary (Always computed for active filter!)
            summary: [
              { $match: analyticsFilter },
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
                        { $eq: ["$paymentStatus", "pending"] },
                        "$totalPrice",
                        0
                      ]
                    }
                  },
                  // Was `paymentStatus === 'refunded' ? totalPrice : 0` —
                  // the FULL original price of every refunded booking, not
                  // what was actually refunded. Wrong for any partial
                  // refund (e.g. an 85%-tier cancellation), and
                  // inconsistent with every other report in the app.
                  // REFUND_AMOUNT_EXPR is the real resolved refund amount
                  // (with the same paymentStatus-only fallback for
                  // historical bookings whose amount was never recorded).
                  totalRefunded: { $sum: REFUND_AMOUNT_EXPR },
                  totalTransactions: { $sum: 1 }
                }
              }
            ],

            // 6️⃣ Filtered Revenue Graph (Always computed for active filter!)
            revenueGraph: [
              {
                $match: {
                  ...analyticsFilter,
                  paymentStatus: "paid"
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
                  total: { $sum: "$totalPrice" },
                  count: { $sum: 1 }
                }
              },
              {
                $sort: {
                  "_id.year": 1,
                  "_id.month": 1,
                  "_id.day": 1
                }
              }
            ],
          },
        },
      ])),

      // 7️⃣ All Parking Spaces for filter selector — static reference data
      // for a dropdown, unrelated to any filter or page. Was refetched on
      // EVERY request including every pagination click; now only fetched
      // on the first page. The frontend's `if (data.allParkingSpaces)`
      // guard (PaymentDetail.tsx) already skips updating state when this
      // key is absent/null, so the dropdown correctly keeps whatever it
      // loaded on page 1 instead of being wiped on page 2+.
      Number(page) === 1
        ? timed('7-all-parking-spaces', ParkingSpace.find({}).select("title address city").limit(150).lean())
        : Promise.resolve(null),

      // 8️⃣ All Users for filter selector — same reasoning as #7.
      Number(page) === 1
        ? timed('8-all-users', User.find({}).select("name email phone").limit(150).lean())
        : Promise.resolve(null)
    ]);

    logger.info(`[getAdminPayments] TOTAL wall time: ${Date.now() - requestStart}ms`);

    const payments = combined?.payments || [];
    const total = combined?.totalCount?.[0]?.count || 0;
    const analytics = combined?.analytics || [];
    const revenueGraph = combined?.revenueGraph || [];

    // ✅ Format stats
    const s = combined?.stats?.[0] || {};

    const formattedStats = {
      today: s.today || 0,
      week: s.week || 0,
      month: s.month || 0,
      total: s.total || 0
    };

    // ✅ Filtered summary format
    const summaryData = combined?.summary?.[0] || {
      totalPaid: 0,
      totalPending: 0,
      totalRefunded: 0,
      totalTransactions: 0
    };

    return res.json({
      success: true,

      pagination: {
        page: Number(page),
        totalPages: Math.ceil(total / limit) || 1,
        totalRecords: total
      },

      stats: formattedStats,
      analytics,

      summary: summaryData,
      revenueGraph: revenueGraph || [],

      // Backward compatibility names
      captainSummary: summaryData,
      captainGraph: revenueGraph || [],

      // NOT `|| []` — on page > 1 these resolve to `null` (query skipped
      // above), and `null || []` would coerce that into an empty array.
      // An empty array is truthy in JS, so the frontend's
      // `if (data.allParkingSpaces)` guard would pass and WIPE the
      // dropdown it already loaded from page 1. Sending `null` through
      // (or omitting the key — same effect once JSON-serialized) keeps
      // that guard falsy, correctly leaving the existing dropdown alone.
      allParkingSpaces,
      allUsers,

      payments: payments || []
    });

  } catch (err) {
    logger.error("Admin payment error:", err);
    res.status(500).json({
      success: false,
      message: "Failed to fetch admin payments"
    });
  }
};

export const getAdminCaptains = async (req, res) => {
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
    logger.error("Captain fetch error:", err);
    res.status(500).json({
      success: false,
      message: "Failed to fetch captains"
    });
  }
};

export const getInvoice = async (req, res) => {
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

// Ownership check: only booking owner or admin can access invoice (Issue 5)
const bookingUserId = booking.user?._id?.toString() || booking.user?.toString();
if (bookingUserId !== req.user?._id?.toString() && !req.user?.isAdmin && !req.user?.isSuperAdmin) {
 return res.status(403).json({
  success: false,
  message: "Unauthorized access to invoice",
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

    const wantsRedirect =
      req.query.redirect === 'true' ||
      (!req.xhr && req.headers.accept?.includes('text/html') && !req.headers.accept?.includes('application/json'));

    if (wantsRedirect) {
      return res.redirect(booking.invoiceUrl);
    }

    return res.status(200).json({
      success: true,
      invoiceUrl: booking.invoiceUrl,
      invoiceNumber: booking.invoiceNumber,
    });

}catch(err){

logger.error("invoice fetch error",err);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch invoice"
    });

  }
};

export const getAdminRefundsAndReconcilerReport = async (req, res) => {
  try {
    const data = await getAdminRefundsAndReconciler(req.query);
    return res.json({
      success: true,
      ...data,
    });
  } catch (err) {
    console.error('[getAdminRefundsAndReconcilerReport] error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch refunds and reconciler activity',
    });
  }
};

export const triggerAdminReconcile = async (req, res) => {
  try {
    const result = await reconcileOnce({
      trigger: 'manual',
      triggeredBy: req.user?._id || null,
    });
    return res.json({
      success: true,
      ...result,
    });
  } catch (err) {
    console.error('[triggerAdminReconcile] error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to execute reconciler sweep',
    });
  }
};

