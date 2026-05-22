import mongoose from 'mongoose';

// NEW: Separate collection for Kwik BBPS QR orders.
// This does not affect the existing Razorpay / booking payment flow.
const kwikBbpsOrderSchema = new mongoose.Schema(
  {
    orderId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 1,
    },
    amountRupees: {
      type: Number,
      required: true,
      min: 0.01,
    },
    status: {
      type: String,
      enum: ['created', 'qr_generated', 'paid', 'failed', 'expired'],
      default: 'created',
      index: true,
    },
    qrId: {
      type: String,
      default: null,
    },
    qrString: {
      type: String,
      default: null,
    },
    qrImageUrl: {
      type: String,
      default: null,
    },
    providerReferenceId: {
      type: String,
      default: null,
    },
    paymentId: {
      type: String,
      default: null,
    },
    providerName: {
      type: String,
      default: 'kwik_bbps',
    },
    customerMobile: {
      type: String,
      default: null,
    },
    customerName: {
      type: String,
      default: null,
    },
    notes: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    generateQrRequest: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    generateQrResponse: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    paidResponse: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    lastWebhookPayload: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    webhookEvents: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    paidAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model('KwikBbpsOrder', kwikBbpsOrderSchema);
