import mongoose from 'mongoose';

/**
 * RechargeTransaction
 * -------------------
 * Stores every mobile/DTH recharge payment attempt.
 * Flow: Razorpay order → user pays → verify → KwikAPI recharge.php called
 */
const rechargeTransactionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
      default: null,
      index: true,
    },
    // Our unique order_id (max 14 alphanumeric — KwikAPI limit)
    order_id: { type: String, required: true, unique: true, index: true },

    service_type: { type: String, enum: ['Prepaid', 'DTH'], required: true },
    opid: { type: String, required: true },
    operator_name: { type: String, default: null },

    // Mobile number or DTH subscriber ID
    number: { type: String, required: true },
    amount: { type: Number, required: true },
    charged_amount: { type: Number, default: null },

    // Mobile only
    circle_code: { type: String, default: null },
    circle_name: { type: String, default: null },

    // Plan info (optional — what plan user selected)
    plan_type: { type: String, default: null },   // e.g. "STV", "DATA", "Combo"
    plan_desc: { type: String, default: null },
    plan_validity: { type: String, default: null },

    // ── Razorpay Gateway ─────────────────────────────────────────────────────
    razorpay_order_id: { type: String, default: null, index: true },
    razorpay_payment_id: { type: String, default: null },
    razorpay_signature: { type: String, default: null },
    gateway_status: {
      type: String,
      enum: ['PENDING_PAYMENT', 'PAYMENT_SUCCESS', 'PAYMENT_FAILED'],
      default: 'PENDING_PAYMENT',
    },

    // ── KwikAPI Response ─────────────────────────────────────────────────────
    opr_id: { type: String, default: null },
    provider_response: { type: mongoose.Schema.Types.Mixed, default: null },

    status: {
      type: String,
      enum: ['INITIATED', 'SUCCESS', 'FAILURE', 'PENDING', 'REFUNDED'],
      default: 'INITIATED',
      index: true,
    },
    failure_reason: { type: String, default: null },

    // Polling
    last_polled_at: { type: Date, default: null },
    poll_count: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.model('RechargeTransaction', rechargeTransactionSchema);
