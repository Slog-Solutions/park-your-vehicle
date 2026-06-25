import mongoose from 'mongoose';

/**
 * RechargeOperator
 * ----------------
 * Stores cached operator/biller data for both Prepaid Mobile and DTH.
 * Mobile: fetched from operator_codes.php (service=Prepaid) + stored with circle support
 * DTH:    fetched from operator_codes.php (service=DTH)
 * Refreshed weekly via cron — users never hit KwikAPI directly for this data.
 */
const rechargeOperatorSchema = new mongoose.Schema(
  {
    opid: { type: String, required: true, unique: true, index: true },
    operator_name: { type: String, required: true },
    service_type: {
      type: String,
      enum: ['Prepaid', 'DTH'],
      required: true,
      index: true,
    },
    status: { type: String, default: '1' },
    biller_status: { type: String, default: 'on' },
    bill_fetch: { type: String, default: 'NO' },
    bbps_enabled: { type: String, default: 'NO' },
    amount_minimum: { type: String, default: '10' },
    amount_maximum: { type: String, default: '10000' },
    support_validation: { type: String, default: null },
    description: { type: String, default: null },
    is_active: { type: Boolean, default: true },
    last_synced_at: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model('RechargeOperator', rechargeOperatorSchema);
