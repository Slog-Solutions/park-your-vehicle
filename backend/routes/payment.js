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
import { protect } from '../middleware/auth.js';
import Booking from '../models/Booking.js';
import { scheduleBookingEndReminders } from '../utils/notificationScheduler.js';
import ParkingSpace from '../models/ParkingSpace.js';
import { Coupon } from '../models/coupon.model.js';
import { sendNotificationToUser } from '../cronjob.js';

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

function normalizeToPaise(amount, opts = { isPaise: undefined }) {
  const parsed = Number(amount);
  if (Number.isNaN(parsed) || parsed <= 0) return null;
  if (opts.isPaise === true) return Math.round(parsed);
  return Math.round(parsed * 100);
}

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

    // if (event.event === "payment.captured") {

    //   const payment = event.payload.payment.entity;

    //   const bookingId = payment.notes?.bookingId;

    //   if (!bookingId) return res.status(200).json({ received: true });

    //   const booking = await Booking.findById(bookingId);

    //   if (!booking) return res.status(404).json({});

    //   if (booking.paymentStatus === "paid") {
    //     return res.status(200).json({ received: true });
    //   }

    //   const paidAmount = payment.amount / 100;

    //   booking.paymentStatus = "paid";
    //   booking.paymentMethod = "razorpay";
    //   booking.paymentId = payment.id;
    //   booking.status = "accepted";
    //   booking.totalPrice = paidAmount;

    //   await booking.save();

    //   const populated = await Booking.findById(booking._id)
    //     .populate("parkingSpace")
    //     .populate("user", "name email");

    //   if (global.io) {

    //     global.io.emit("booking-updated", {
    //       booking: populated
    //     });

    //     if (booking.user) {
    //       global.io
    //         .to(booking.user.toString())
    //         .emit("booking-updated", { booking: populated });
    //     }

    //   }

    //   console.log("QR payment success for booking:", bookingId);

    // }

    if (event.event === "payment.captured") {

  const payment = event.payload.payment.entity;

  const bookingId = payment.notes?.bookingId;
  const type = payment.notes?.type || "normal";

  if (!bookingId) return res.status(200).json({ received: true });

  const booking = await Booking.findById(bookingId);

  if (!booking) return res.status(404).json({});

  if (booking.paymentStatus === "paid" && type !== "fine") {
    return res.status(200).json({ received: true });
  }

  const paidAmount = payment.amount / 100;

  booking.paymentStatus = "paid";
  booking.paymentMethod = "razorpay";
  booking.paymentId = payment.id;

  // 🔥 HANDLE TYPES
  if (type === "fine") {
    booking.overdueFinePaid = true;
    booking.status = "active";

    if (!booking.secondOtp) {
      booking.secondOtp = Math.floor(100000 + Math.random() * 900000).toString();
      booking.secondOtpExpires = null;
    }

    console.log("✅ Fine payment success:", bookingId);

  } else if (type === "buyer") {
    booking.status = "accepted";

    console.log("✅ Buyer QR payment success:", bookingId);

  } else {
    // normal QR
    booking.status = "accepted";

    console.log("✅ Normal QR payment success:", bookingId);
  }

  booking.totalPrice = paidAmount;

  await booking.save();

  const populated = await Booking.findById(booking._id)
  .populate("parkingSpace")
  .populate("user", "name email");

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

  } catch (err) {
    console.warn("Socket emit error:", err);
  }
}
}

    res.status(200).json({ received: true });

  } catch (err) {

    console.error("Webhook error:", err);

    res.status(500).send("Webhook error");

  }
});

router.post("/create-qr", protect, async (req, res) => {
  try {

    const { bookingId } = req.body;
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

    const amountPaise = Math.round(Number(booking.totalPrice) * 100);

    const closeBy = Math.floor(Date.now() / 1000) + 10 * 60;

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
        type:"normal"
      }

    });

    booking.qrCodeId = qr.id;

    await booking.save();

    res.json({
      success: true,
      qrId: qr.id,
      qrImage: qr.image_url,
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

router.post('/initiate-payment', protect, async (req, res) => {
  try {
    const { bookingId, amount, isPaise, } = req.body;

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

    const shortBooking = String(bookingId).slice(-8);
    const shortTs = Date.now().toString().slice(-6);
    const receipt = `r_${shortBooking}_${shortTs}`;


    const options = {
      amount: amountPaise,
      currency: 'INR',
      receipt,
      payment_capture: 1,
    };

    const order = await razorpay.orders.create(options);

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


router.post('/verify-payment', protect, async (req, res) => {
  try {
    const { bookingId, razorpay_order_id, razorpay_payment_id, razorpay_signature, extend, fine } = req.body;
    const { couponId, discount } = req.body;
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

    // update booking safely (increment)
    const booking = await Booking.findById(bookingId);
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });

    const previousTotal = Number(booking.totalPrice || 0);
    booking.totalPrice = Number((previousTotal + paidRupees).toFixed(2));
    booking.paymentStatus = 'paid';
    booking.paymentMethod='razorpay'
    booking.paymentId = razorpay_payment_id;
    booking.status = 'accepted';

    let generatedOtp = null;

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
  if (coupon.isUsedByUser(req.user._id)) {
    return res.status(400).json({ success: false, message: "Coupon already used" });
  }

  if (!coupon.isValidNow()) {
    return res.status(400).json({ success: false, message: "Coupon expired" });
  }

booking.coupon = {
  code: coupon.code,
  discountAmount: discount,
  couponId: coupon._id
};
}

await booking.save();

if (coupon) {
  await markCouponUsed(req.user._id, coupon._id);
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
    const populated = await Booking.findById(booking._id).populate('parkingSpace').populate('user', 'name email');

    try {
      if (global.io) {
        global.io.emit('booking-updated', { booking: populated });
        if (booking.user) global.io.to(booking.user.toString()).emit('booking-updated', { booking: populated });
      }
    } catch (emitErr) {
      console.warn('[verify-payment] socket emit error', emitErr);
    }

    return res.status(200).json({
      success: true,
      message: 'Payment verified and booking updated',
      booking: populated,
      paidAmount: paidRupees,
      previousTotal,
      newTotal: booking.totalPrice,
      otp: generatedOtp ? { otp: generatedOtp, expiresAt: booking.secondOtpExpires } : null,
    });
  } catch (err) {
    console.error('[verify-payment] error', err);
    return res.status(500).json({ success: false, message: 'Payment verification failed', error: err.message || err });
  }
});


router.post('/cash-payment/:bookingId', protect, async (req, res) => {
  try {

    const { bookingId } = req.params;

    const booking = await Booking.findById(bookingId);

    console.log("Booking payment status:", booking?.paymentStatus);
    console.log("Booking ID:", bookingId);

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

    // mark payment as cash
    booking.paymentStatus = "paid";
    booking.paymentMethod = "cash";
    booking.status = "accepted";
    booking.paymentId = "cash";
    booking.orderId = null;
    booking.cashCollectedBy = req.user._id;

    await booking.save();

    // 🔽 decrease available parking slot
    const parking = await ParkingSpace.findOneAndUpdate(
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

    // 🔽 emit real-time update
    if (global.io) {
      try {
        global.io.emit("parking-updated", {
          parkingId: parking._id.toString(),
          availableSpots: parking.availableSpots
        });
      } catch (socketErr) {
        console.warn("Socket emit error:", socketErr);
      }
    }

    const populated = await Booking.findById(booking._id)
      .populate("parkingSpace")
      .populate("user", "name email")
      .populate("cashCollectedBy", "name email");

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


  router.get('/user-payment-details', protect, async (req, res) => {
  try {
    const providerId = req.user._id;

    // 1. Find seller parking spaces
    const spaces = await ParkingSpace.find({ owner: providerId }).select("_id");

    if (!spaces.length) {
      return res.status(200).json({
        payments: [],
        message: "No parking spaces found"
      });
    }

    // 2. Extract IDs
    const spaceIds = spaces.map(s => s._id);

    // 3. Find paid bookings
    const bookings = await Booking.find({
      parkingSpace: { $in: spaceIds },
      paymentStatus: "paid"
    })
      .populate("user", "name email phone")
      .populate("parkingSpace", "title address")
      .sort({ createdAt: -1 })
      .lean();

    // 4. Format response
    const payments = bookings.map(b => {
      const addr = b?.parkingSpace?.address || {};

      return {
        bookingId: b._id,
        user: b.user,

        parkingSpaceTitle: b?.parkingSpace?.title || null,
        parkingSpaceAddress: [
          addr.street,
          addr.city,
          addr.zipCode,
          addr.state,
          addr.country
        ].filter(Boolean).join(", "),

        // 💰 Payment
        payment: {
          status: b.paymentStatus,
          method: b.paymentMethod,
          amount: b.totalPrice,
          paymentId: b.paymentId,
          orderId: b.orderId || null
        },

        // 📅 Booking
        bookingDetails: {
          startTime: b.startTime,
          endTime: b.endTime,
          status: b.status,
          bookingType: b.bookingType,
        },

        // 🚗 Vehicle
        vehicle: {
          number: b.vehicleNumber,
          type: b.vehicleType,
          model: b.vehicleModel,
        },

        createdAt: b.createdAt
      };
    });

    return res.status(200).json({ payments });

  } catch (error) {
    console.error("user-payment-details error:", error);

    return res.status(500).json({
      message: "Failed to fetch payment details",
      error: error.message
    });
  }
});

// create qr buyer
router.post("/create-buyer-qr", protect, async (req, res) => {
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
        type:"buyer"
      }

    });

    booking.qrCodeId = qr.id;

    await booking.save();

    res.json({
      success: true,
      qrId: qr.id,
      qrImage: qr.image_url,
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


router.post("/create-fine-qr", protect, async (req, res) => {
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

    console.log("📌 Creating Razorpay QR...");

    // ✅ Create QR
    const qr = await razorpay.qrCode.create({
      type: "upi_qr",
      name: `fine_${booking._id.toString().slice(-6)}`,
      usage: "single_use",
      fixed_amount: true,
      payment_amount: amountPaise,
      description:` Overdue fine for booking ${booking._id}`,
      close_by: closeBy,
      notes: {
        bookingId: booking._id.toString(),
        type: "fine"
      }
    });

    console.log("✅ QR created:", qr.id);


    console.log("qr",qr)

    // ✅ Save QR ID
    booking.fineQrId = qr.id;
    await booking.save();

    return res.json({
      success: true,
      qrId: qr.id,
      qrImage: qr.image_url,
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

router.post("/charge-fee", protect, async (req, res) => {
  try {
    const { bookingId, amount } = req.body;

    if (!bookingId || !amount) {
      return res.status(400).json({
        success: false,
        message: "bookingId and amount required",
      });
    }

    const booking = await Booking.findById(bookingId);

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found",
      });
    }

    const baseAmount = Number(amount);

    // ✅ prevent double charge
    if (booking.convenienceFee || booking.handlingFee || booking.lateFee) {
      return res.status(200).json({
        success: true,
        message: "Charge already calculated",
        baseAmount:
          booking.totalPrice -
          (booking.convenienceFee +
            booking.handlingFee +
            booking.lateFee),
        convenienceFee: booking.convenienceFee,
        handlingFee: booking.handlingFee,
        lateFee: booking.lateFee,
        finalAmount: booking.totalPrice,
      });
    }

    // ✅ calculate
    const convenienceFee = 2;
    const handlingFee = Math.round(baseAmount * 0.10);
    const lateFee = booking.status === "overdue" ? 5 : 0;

    const finalAmount =
      baseAmount +
      convenienceFee +
      handlingFee +
      lateFee;

    // ✅ save properly
    booking.convenienceFee = convenienceFee;
    booking.handlingFee = handlingFee;
    booking.lateFee = lateFee;
    booking.totalPrice = finalAmount;

    await booking.save();

    return res.status(200).json({
      success: true,
      message: "Successfully added charges",
      baseAmount,
      convenienceFee,
      handlingFee,
      lateFee,
      finalAmount,
    });

  } catch (err) {
    console.error("charge-fee error:", err);
    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
});


export default router;
