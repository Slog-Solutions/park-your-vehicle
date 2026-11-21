import mongoose from "mongoose";

const paymentRecordSchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "parkfindersecondBooking",
      required: true,
      index: true,
    },
    gateway: {
      type: String,
      enum: ["razorpay", "cashfree"],
      default: "razorpay",
    },
    razorpayOrderId: {
      type: String,
      default: undefined,
    },
    cashfreeOrderId: {
      type: String,
      default: undefined,
    },
    razorpayPaymentId: {
      type: String,
      default: undefined,
    },
    cashfreePaymentId: {
      type: String,
      default: undefined,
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

paymentRecordSchema.index(
  { razorpayOrderId: 1 },
  { unique: true, partialFilterExpression: { razorpayOrderId: { $type: "string" } }, background: true }
);
paymentRecordSchema.index(
  { cashfreeOrderId: 1 },
  { unique: true, partialFilterExpression: { cashfreeOrderId: { $type: "string" } }, background: true }
);
paymentRecordSchema.index(
  { razorpayPaymentId: 1 },
  { unique: true, partialFilterExpression: { razorpayPaymentId: { $type: "string" } }, background: true }
);
paymentRecordSchema.index(
  { cashfreePaymentId: 1 },
  { unique: true, partialFilterExpression: { cashfreePaymentId: { $type: "string" } }, background: true }
);

export const PaymentRecord = mongoose.models.PaymentRecord || mongoose.model("PaymentRecord", paymentRecordSchema);
