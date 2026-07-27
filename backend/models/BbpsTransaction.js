import mongoose from 'mongoose';

// Stores each BBPS bill payment transaction.
// Flow: Razorpay order created → user pays → verified → KwikAPI bill payment triggered
const bbpsTransactionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
      default: null,
      index: true,
    },
    // Our unique order ID sent to KwikAPI (1-20 digit string)
    order_id: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    opid: { type: String, required: true },
    operator_name: { type: String, default: null },
    service_type: { type: String, required: true },
    consumer_number: { type: String, required: true },
    mobile: { type: String, default: null },
    amount: { type: Number, required: true },
    charged_amount: { type: Number, default: null },

    // Optional params (opt1-opt10)
    opt1: { type: String, default: null },
    opt2: { type: String, default: null },
    opt3: { type: String, default: null },
    opt4: { type: String, default: null },
    opt5: { type: String, default: null },
    opt6: { type: String, default: null },
    opt7: { type: String, default: null },
    opt8: { type: String, default: null },
    opt9: { type: String, default: null },
    opt10: { type: String, default: null },

    // ── Razorpay Gateway Fields ─────────────────────────────────────────────
    // Step 1: razorpay order created → user pays on frontend
    razorpay_order_id: { type: String, default: null, index: true },
    // Step 2: frontend sends these after payment for server-side verification
    razorpay_payment_id: { type: String, default: null },
    razorpay_signature: { type: String, default: null },
    // Gateway payment status — did user actually pay us?
    gateway_status: {
      type: String,
      enum: ['PENDING_PAYMENT', 'PAYMENT_SUCCESS', 'PAYMENT_FAILED'],
      default: 'PENDING_PAYMENT',
    },
    // ────────────────────────────────────────────────────────────────────────

    // Bill fetch response (if bill_fetch_supported)
    bill_fetch_response: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    // Payment response from KwikAPI (after Razorpay verified)
    payment_response: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    // KwikAPI provider reference
    opr_id: { type: String, default: null },
    approval_no: { type: String, default: null },
    refrence_id: { type: String, default: null },

    // Overall transaction status (KwikAPI bill payment status)
    status: {
      type: String,
      enum: ['INITIATED', 'SUCCESS', 'FAILURE', 'PENDING', 'REFUNDED'],
      default: 'INITIATED',
      index: true,
    },

    failure_reason: { type: String, default: null },

    // For PENDING status polling
    last_polled_at: { type: Date, default: null },
    poll_count: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export default mongoose.model('BbpsTransaction', bbpsTransactionSchema);