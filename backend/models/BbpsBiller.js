import mongoose from 'mongoose';

// Stores KwikAPI biller list per category (refreshed weekly via cron)
const bbpsBillerSchema = new mongoose.Schema(
  {
    opid: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    operator_name: {
      type: String,
      required: true,
      trim: true,
    },
    service_type: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    // From biller-details API
    bill_fetch: {
      type: String,   // "YES" | "NO"
      default: 'NO',
    },
    bill_fetch_supported: {
      type: Boolean,
      default: false,
    },
    bbps_enabled: {
      type: String,
      default: 'NO',
    },
    status: {
      type: String,
      default: '1',
    },
    biller_status: {
      type: String,
      default: 'on',
    },
    amount_minimum: {
      type: String,
      default: '1',
    },
    amount_maximum: {
      type: String,
      default: '100000',
    },
    // The input parameters needed (opt1 label = "Vehicle Registration Number" etc.)
    support_validation: {
      type: String,
      default: null,   // "NOT_SUPPORTED" | "MANDATORY" | null
    },
    message: {
      type: String,
      default: null,
    },
    description: {
      type: String,
      default: null,
    },
    parameters: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    payment_modes: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    payment_channels: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    raw_details: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    is_active: {
      type: Boolean,
      default: true,
    },
    details_fetched: {
      type: Boolean,
      default: false,
    },
    last_synced_at: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

export default mongoose.model('BbpsBiller', bbpsBillerSchema);
