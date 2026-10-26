// backend/models/RevenueConfig.js
// ────────────────────────────────────────────────────────────────────
// Centralized Revenue & Settlement Configuration Model
//
// This collection implements a 4-tier override hierarchy:
//   Tier 1  parking_override  (specific ParkingSpace)
//   Tier 2  vendor_override   (specific Seller / Vendor)
//   Tier 3  vendor_type       (government | private | home)
//   Tier 4  global            (platform-wide fallback)
//
// The Revenue Engine (revenue.service.js) resolves rules by querying
// tiers 1→4 and merging the first non-null value found for each field.
// No business rules are stored in application code. Every value here
// is editable from the Super Admin panel at runtime.
// ────────────────────────────────────────────────────────────────────
import mongoose from 'mongoose';

// ── Reusable sub-schemas ──────────────────────────────────────────

const feeRuleSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['percentage', 'fixed', 'hybrid'],
    default: 'percentage',
  },
  value: { type: Number, default: 0, min: 0 },
  minAmount: { type: Number, default: 0 },
  maxAmount: { type: Number, default: null },
  isCustomerPaid: { type: Boolean, default: true },
}, { _id: false });

const cancellationTierSchema = new mongoose.Schema({
  hoursBeforeStart: { type: Number, required: true },
  refundPercent: { type: Number, required: true, min: 0, max: 100 },
  platformRetainFee: { type: Number, default: 0 },
}, { _id: false });

// ── Main schema ───────────────────────────────────────────────────

const revenueConfigSchema = new mongoose.Schema({
  // ── Scope identifier ────────────────────────────────────────────
  scope: {
    type: String,
    enum: ['global', 'vendor_type', 'vendor', 'vendor_override', 'parking_space', 'parking_override'],
    required: true,
    index: true,
  },
  vendorType: {
    type: String,
    enum: ['government', 'private', 'home', null],
    default: null,
    index: true,
  },
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ParkFinderSecondUser',
    default: null,
    index: true,
  },
  parkingSpaceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ParkfindersecondParkingSpace',
    default: null,
    index: true,
  },

  // ── 1. Commission Rules (deducted from seller parking revenue) ──
  commissionRule: {
    type: {
      type: String,
      enum: ['percentage', 'fixed', 'hybrid'],
      default: 'percentage',
    },
    value: { type: Number, default: 0 },
    minAmount: { type: Number, default: 0 },
    maxAmount: { type: Number, default: null },
  },

  // ── 2. Customer Fees (100% platform revenue) ───────────────────
  convenienceFeeRule: {
    type: feeRuleSchema,
    default: () => ({ type: 'fixed', value: 0 }),
  },
  bookingFeeRule: {
    type: feeRuleSchema,
    default: () => ({ type: 'fixed', value: 0 }),
  },
  handlingFeeRule: {
    type: feeRuleSchema,
    default: () => ({ type: 'fixed', value: 0 }),
  },

  // ── 3. Gateway Fee Rule ─────────────────────────────────────────
  gatewayFeeRule: {
    type: {
      type: String,
      enum: ['percentage', 'fixed', 'actual'],
      default: 'percentage',
    },
    value: { type: Number, default: 0 },
    passedToCustomer: { type: Boolean, default: false },
  },

  // ── 4. Tax (GST) Rules ──────────────────────────────────────────
  gstRule: {
    percent: { type: Number, default: 0 },
    appliesTo: {
      parkingRevenue: { type: Boolean, default: false },
      platformFees: { type: Boolean, default: true },
      commission: { type: Boolean, default: true },
    },
    gstin: { type: String, default: null },
  },

  // ── 5. Cancellation, Late Exit & No-Show Rules ──────────────────
  cancellationRules: {
    enabled: { type: Boolean, default: true },
    tiers: [cancellationTierSchema],
    noShowRefundPercent: { type: Number, default: 0 },

    // Which components of what the customer paid are refundable.
    // The tier refundPercent is applied only to the sum of the
    // components enabled here — NOT to the full totalPrice.
    refundableComponents: {
      parkingRevenue: { type: Boolean, default: true },
      convenienceFee: { type: Boolean, default: false },
      handlingFee: { type: Boolean, default: false },
      bookingFee: { type: Boolean, default: false },
      gstOnParkingRevenue: { type: Boolean, default: true },
      gstOnPlatformFees: { type: Boolean, default: false },
    },
    // What the vendor/platform earn on a refunded booking:
    //   'zero'         → commission & vendor earning both become 0
    //   'proportional' → scaled down by the un-refunded fraction
    vendorEarningOnRefund: {
      type: String,
      enum: ['zero', 'proportional'],
      default: 'zero',
    },
  },
  lateExitRule: {
    graceMinutes: { type: Number, default: 0 },
    feeType: {
      type: String,
      enum: ['hourly_multiplier', 'fixed_fine'],
      default: 'hourly_multiplier',
    },
    multiplier: { type: Number, default: 1 },
    fixedFine: { type: Number, default: 0 },
    autoCompleteAfterHours: { type: Number, default: 24 },
  },

  // ── 6. Withdrawal & Settlement Rules ────────────────────────────
  withdrawalRule: {
    // Hours a completed+paid booking must sit before Payout Settlement
    // (payoutSettlement.service.js) will claim it — 0 means settleable
    // immediately. Actually enforced there via resolveHoldHours(); every
    // other field below this one is still display-only, unread by any
    // backend settlement logic.
    holdPeriodHours: { type: Number, default: 0, min: 0 },
    settlementCycle: {
      type: String,
      enum: ['instant', 'daily', 'weekly', 'monthly', 'on_demand'],
      default: 'weekly',
    },
    minWithdrawalAmount: { type: Number, default: 500 },
    maxWithdrawalAmount: { type: Number, default: 200000 },
    requireAdminApproval: { type: Boolean, default: true },
    autoApprovalLimit: { type: Number, default: 5000 },
    processingFee: {
      type: {
        type: String,
        enum: ['fixed', 'percentage'],
        default: 'fixed',
      },
      value: { type: Number, default: 0 },
    },
    dailyWithdrawalLimit: { type: Number, default: 100000 },
    monthlyWithdrawalLimit: { type: Number, default: 1000000 },
    minWalletReserveAmount: { type: Number, default: 0 },
  },

  // ── Metadata & Audit ────────────────────────────────────────────
  isActive: { type: Boolean, default: true },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ParkFinderSecondUser',
  },
}, { timestamps: true });

// Compound unique index prevents duplicate scope+target combinations
revenueConfigSchema.index(
  { scope: 1, vendorType: 1, vendorId: 1, parkingSpaceId: 1 },
  { unique: true },
);

export default mongoose.models.RevenueConfig ||
  mongoose.model('RevenueConfig', revenueConfigSchema);
