import mongoose from 'mongoose';

/**
 * RechargePlan
 * ------------
 * Caches recharge plans from KwikAPI for both Mobile (Prepaid) and DTH.
 *
 * Mobile: key = opid + circle_code (state_code)
 * DTH:    key = opid only (no circle)
 *
 * Plans refreshed weekly via cron — never fetched live per user request.
 */
const rechargePlanSchema = new mongoose.Schema(
  {
    opid: { type: String, required: true, index: true },
    operator_name: { type: String, default: null },
    service_type: {
      type: String,
      enum: ['Prepaid', 'DTH'],
      required: true,
      index: true,
    },
    // For mobile only — null for DTH
    circle_code: { type: String, default: null, index: true },
    circle_name: { type: String, default: null },

    // Full plans object as returned by KwikAPI
    // Mobile: { DATA: [...], STV: [...], FULLTT: [...], TOPUP: [...], PlanVoucher: [...] }
    // DTH:    { Combo: [...] }  — array of language objects with Details[]
    plans: { type: mongoose.Schema.Types.Mixed, default: {} },

    last_synced_at: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// Unique compound index: one doc per operator+circle combo
rechargePlanSchema.index({ opid: 1, circle_code: 1 }, { unique: true });

export default mongoose.model('RechargePlan', rechargePlanSchema);
