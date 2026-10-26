import mongoose from "mongoose";

const paymentRecordSchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "parkfindersecondBooking",
      required: true,
      index: true,
    },
    razorpayOrderId: {
      type: String,
      required: true,
      unique: true,
    },
    razorpayPaymentId: {
      type: String,
      sparse: true,
      unique: true, // sparse unique since it's only present after capture
    },
    amount: {
      type: Number, // in paise
      required: true,
    },
    currency: {
      type: String,
      default: "INR",
    },
    type: {
      type: String,
      enum: ["booking", "extension", "fine"],
      default: "booking",
    },
    status: {
      type: String,
      enum: ["created", "authorized", "captured", "failed", "refunded", "refund_pending"],
      default: "created",
    },
    idempotencyKey: {
      type: String, // e.g., "bookingId_amount_type" to prevent duplicate orders
      unique: true,
      sparse: true,
    },
    webhookProcessed: {
      type: Boolean,
      default: false,
    },
    verifyProcessed: {
      type: Boolean,
      default: false,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  { timestamps: true }
);

export const PaymentRecord = mongoose.models.PaymentRecord || mongoose.model("PaymentRecord", paymentRecordSchema);
