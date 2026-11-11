import mongoose from 'mongoose';

const reconcilerEventSchema = new mongoose.Schema(
  {
    runId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ReconcilerRun',
      default: null,
      index: true,
    },
    trigger: {
      type: String,
      enum: ['cron', 'manual'],
      default: 'cron',
    },
    flow: {
      type: String,
      enum: ['order', 'qr', 'fine_qr'],
      required: true,
    },
    outcome: {
      type: String,
      enum: ['refunded', 'rescued', 'skipped', 'failed'],
      required: true,
      index: true,
    },
    reasonCode: {
      type: String,
      required: true,
      index: true,
    },
    reason: {
      type: String,
      required: true,
    },
    dedupeKey: {
      type: String,
      default: null,
      index: true,
    },
    occurrences: {
      type: Number,
      default: 1,
    },
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'parkfindersecondBooking',
      default: null,
      index: true,
    },
    paymentRecordId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentRecord',
      default: null,
    },
    parkingSpaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ParkfindersecondParkingSpace',
      default: null,
    },
    parkingSpaceTitle: {
      type: String,
      default: null,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ParkFinderSecondUser',
      default: null,
    },
    customerName: {
      type: String,
      default: null,
    },
    customerEmail: {
      type: String,
      default: null,
    },
    customerPhone: {
      type: String,
      default: null,
    },
    upiVpa: {
      type: String,
      default: null,
    },
    razorpayOrderId: {
      type: String,
      default: null,
    },
    razorpayPaymentId: {
      type: String,
      default: null,
    },
    razorpayQrId: {
      type: String,
      default: null,
    },
    razorpayRefundId: {
      type: String,
      default: null,
    },
    amount: {
      type: Number,
      default: 0,
    },
    refundStatus: {
      type: String,
      default: null,
    },
    occurredAt: {
      type: Date,
      default: Date.now,
    },
    lastOccurredAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

reconcilerEventSchema.index({ outcome: 1, lastOccurredAt: -1 });
reconcilerEventSchema.index({ lastOccurredAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const ReconcilerEvent =
  mongoose.models.ReconcilerEvent || mongoose.model('ReconcilerEvent', reconcilerEventSchema);

