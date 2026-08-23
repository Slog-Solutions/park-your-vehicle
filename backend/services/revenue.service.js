// backend/services/revenue.service.js
// ────────────────────────────────────────────────────────────────────
// Centralized Revenue Engine — 100% Dynamic, Zero Hardcoded Rules
//
// This service is the single source of truth for every financial
// calculation in the platform. It contains NO hardcoded percentages,
// amounts, timeframes, or vendor-type logic. Every business rule is
// resolved dynamically from the RevenueConfig collection via the
// 4-tier override hierarchy:
//
//   Tier 1  parking_override   (specific ParkingSpace)
//   Tier 2  vendor_override    (specific Vendor / Seller)
//   Tier 3  vendor_type        (government | private | home)
//   Tier 4  global             (platform-wide fallback)
//
// Public API:
//   resolveRevenueConfig()         → merged config for a target
//   calculateBookingBreakdown()    → immutable financial snapshot
//   calculateCancellationBreakdown() → refund/retention split
//   calculateLateExitBreakdown()   → overdue fine calculation
//   calculatePassBreakdown()       → pass pricing snapshot
//   calculateSellerSettlement()    → payout summary for a seller
//   applyFeeRule()                 → generic fee computation
//   applyCommissionRule()          → commission computation
// ────────────────────────────────────────────────────────────────────
import RevenueConfig from '../models/RevenueConfig.js';
import ParkingSpace from '../models/ParkingSpace.js';
import Booking from '../models/Booking.js';
import { calculatePrice } from '../helpers/pricing.helper.js';
import { logger } from '../utils/logger.js';

// ── Helpers ──────────────────────────────────────────────────────

/** Round to 2 decimal places for currency precision. */
export const roundMoney = (v) => Number((Number(v) || 0).toFixed(2));

// Simple in-memory TTL cache for resolved configs (60s default).
// Prevents hot-path DB queries during burst checkout traffic.
const _configCache = new Map();
const CACHE_TTL_MS = 60_000;

function _cacheKey(parkingSpaceId, vendorId, vendorType) {
  return `${parkingSpaceId || '_'}:${vendorId || '_'}:${vendorType || '_'}`;
}

/**
 * Invalidate the config cache. Called when Super Admin updates a rule.
 */
export function invalidateRevenueConfigCache() {
  _configCache.clear();
}

// ── 4-Tier Rule Resolution ──────────────────────────────────────

/**
 * Top-level rule field keys that participate in the override hierarchy.
 * When merging, we start from the global (lowest priority) and let
 * higher-tier documents override ONLY the rule groups they explicitly
 * define. A higher-tier document "explicitly defines" a rule group
 * if the document was saved with that field set to a non-default value.
 */
const RULE_FIELDS = [
  'commissionRule',
  'convenienceFeeRule',
  'bookingFeeRule',
  'handlingFeeRule',
  'gatewayFeeRule',
  'gstRule',
  'cancellationRules',
  'lateExitRule',
  'withdrawalRule',
];

/**
 * Check if a rule field was "explicitly set" in a RevenueConfig document.
 * When a vendor_type doc only stores commissionRule, the Mongoose schema
 * will still fill in defaults for all other fields. We detect explicit
 * setting by checking if the document's _doc (raw object from `.lean()`)
 * actually contains the key at the top level — lean documents from
 * MongoDB only contain fields that were actually saved to the database.
 *
 * For the seed data, vendor_type docs only save commissionRule + metadata,
 * so MongoDB only stores those fields. Other fields won't exist in the
 * raw document from `.lean()`.
 */
function _hasExplicitField(doc, field) {
  if (!doc) return false;
  return Object.prototype.hasOwnProperty.call(doc, field);
}

/**
 * Merge revenue configs bottom-up: start with global defaults, then
 * overlay vendor_type overrides, then vendor overrides, then parking
 * overrides. Only rule groups explicitly present in higher-tier
 * documents replace lower-tier values.
 *
 * @param  {...Object|null} tiers  Ordered lowest→highest priority
 * @returns {Object}               Merged config
 */
function _mergeConfigs(...tiers) {
  const merged = {};
  for (const tier of tiers) {
    if (!tier) continue;
    for (const field of RULE_FIELDS) {
      if (_hasExplicitField(tier, field)) {
        merged[field] = tier[field];
      } else if (!Object.prototype.hasOwnProperty.call(merged, field) && tier[field] !== undefined) {
        // First tier to provide this field becomes the base
        merged[field] = tier[field];
      }
    }
    // Copy metadata fields from the highest-priority tier that has them
    if (tier.scope)    merged.scope = tier.scope;
    if (tier.isActive !== undefined) merged.isActive = tier.isActive;
  }
  return merged;
}

/**
 * Resolve the active revenue configuration for a given target by
 * traversing the 4-tier hierarchy. Returns a single merged config
 * object where higher-tier overrides take priority.
 *
 * @param {Object} params
 * @param {string|null} params.parkingSpaceId  ObjectId of the ParkingSpace
 * @param {string|null} params.vendorId        ObjectId of the Seller / Vendor
 * @param {string|null} params.vendorType      'government' | 'private' | 'home'
 * @returns {Object} Merged revenue configuration
 */
export async function resolveRevenueConfig({ parkingSpaceId = null, vendorId = null, vendorType = null } = {}) {
  const key = _cacheKey(parkingSpaceId, vendorId, vendorType);
  const cached = _configCache.get(key);
  if (cached && (Date.now() - cached.ts < CACHE_TTL_MS)) {
    return cached.config;
  }

  // Fetch all applicable tiers in parallel
  const queries = [
    // Tier 4 (lowest priority) — Global
    RevenueConfig.findOne({ scope: 'global', isActive: true }).lean(),
  ];
  // Tier 3 — Vendor Type Default
  if (vendorType) {
    queries.push(
      RevenueConfig.findOne({ scope: 'vendor_type', vendorType, isActive: true }).lean()
    );
  } else {
    queries.push(Promise.resolve(null));
  }
  // Tier 2 — Vendor Override
  if (vendorId) {
    queries.push(
      RevenueConfig.findOne({ scope: { $in: ['vendor', 'vendor_override'] }, vendorId, isActive: true }).lean()
    );
  } else {
    queries.push(Promise.resolve(null));
  }
  // Tier 1 (highest priority) — Parking Override
  if (parkingSpaceId) {
    queries.push(
      RevenueConfig.findOne({ scope: { $in: ['parking_space', 'parking_override'] }, parkingSpaceId, isActive: true }).lean()
    );
  } else {
    queries.push(Promise.resolve(null));
  }

  const [globalCfg, vendorTypeCfg, vendorCfg, parkingCfg] = await Promise.all(queries);

  // Merge bottom-up: global → vendor_type → vendor_override → parking_override
  // _mergeConfigs processes tiers left-to-right, each overriding fields from prior
  const merged = _mergeConfigs(globalCfg, vendorTypeCfg, vendorCfg, parkingCfg);

  _configCache.set(key, { config: merged, ts: Date.now() });
  return merged;
}

// ── Generic Fee & Commission Calculators ────────────────────────

/**
 * Apply a fee rule to a base amount.
 *
 * @param {Object} rule       { type: 'percentage'|'fixed'|'hybrid', value, minAmount, maxAmount }
 * @param {number} baseAmount The base amount the fee is calculated against
 * @returns {number}          The computed fee amount
 */
export function applyFeeRule(rule, baseAmount = 0) {
  if (!rule || !rule.type) return 0;
  let fee = 0;
  switch (rule.type) {
    case 'fixed':
      fee = Number(rule.value || 0);
      break;
    case 'percentage':
      fee = (Number(baseAmount) * Number(rule.value || 0)) / 100;
      break;
    case 'hybrid': {
      // Hybrid: percentage + min/max bounds
      const pctFee = (Number(baseAmount) * Number(rule.value || 0)) / 100;
      const min = Number(rule.minAmount || 0);
      const max = rule.maxAmount != null ? Number(rule.maxAmount) : Infinity;
      fee = Math.min(max, Math.max(min, pctFee));
      break;
    }
    default:
      fee = 0;
  }
  return roundMoney(fee);
}

/**
 * Apply a commission rule to parking revenue.
 * Identical logic to applyFeeRule but kept as a named export for clarity.
 */
export function applyCommissionRule(rule, parkingRevenue) {
  return applyFeeRule(rule, parkingRevenue);
}

// ── Booking Financial Breakdown ─────────────────────────────────

/**
 * Calculate a complete, immutable financial snapshot for a booking.
 * This is used by create-order, verify-payment, and quotation endpoints.
 *
 * @param {Object} params
 * @param {string} params.parkingSpaceId
 * @param {string} params.vendorId
 * @param {string} params.vehicleType     e.g. 'car', 'bike', 'truck'
 * @param {string} params.durationType    'hourly' | 'day' | 'pass'
 * @param {Date}   params.startTime
 * @param {Date}   params.endTime
 * @param {string} [params.passType]      'weekly' | 'monthly'
 * @param {Object} [params.coupon]        { discountAmount, sponsoredBy }
 * @param {boolean} [params.isOverdue]    Whether the booking is overdue (for lateFee calc)
 * @returns {Object} financialBreakdown
 */
export async function calculateBookingBreakdown({
  parkingSpaceId,
  vendorId,
  vehicleType,
  durationType,
  startTime,
  endTime,
  passType = null,
  coupon = null,
  isOverdue = false,
  customBaseRate = null,
  vendorType: paramVendorType = null,
}) {
  // 1. Load parking space for base rate calculation (if parkingSpaceId provided)
  let parking = null;
  if (parkingSpaceId) {
    parking = await ParkingSpace.findById(parkingSpaceId).lean();
  }
  if (!parking && customBaseRate == null) {
    throw new Error('Parking space not found and customBaseRate not provided');
  }

  const vendorType = paramVendorType || parking?.parkingType || null;

  // 2. Resolve dynamic revenue configuration (4-tier merge)
  const config = await resolveRevenueConfig({ parkingSpaceId, vendorId, vendorType });

  // 3. Calculate base parking rate using existing pricing helper or override
  let baseRate = 0;
  if (customBaseRate != null && !Number.isNaN(Number(customBaseRate))) {
    baseRate = Number(customBaseRate);
  } else {
    baseRate = calculatePrice({
      parking,
      vehicleType,
      durationType,
      startTime,
      endTime,
      passType,
    });
  }

  // 4. Apply seller discount
  const discountPercent = Number(parking?.discount || 0);
  const discountAmount = roundMoney((baseRate * discountPercent) / 100);
  const parkingRevenue = roundMoney(Math.max(0, baseRate - discountAmount));

  // 5. Apply coupon
  const couponDiscount = roundMoney(Number(coupon?.discountAmount || 0));
  const couponSponsoredBy = coupon?.sponsoredBy || 'none';

  // 6. Platform Commission (deducted from seller's parking revenue)
  const platformCommission = applyCommissionRule(config.commissionRule, parkingRevenue);

  // 7. Vendor net earning
  const vendorNetEarning = roundMoney(parkingRevenue - platformCommission);

  // 8. Customer fees (100% platform revenue)
  const convenienceFee = applyFeeRule(config.convenienceFeeRule, parkingRevenue);
  const handlingFee = applyFeeRule(config.handlingFeeRule, parkingRevenue);
  const bookingFee = applyFeeRule(config.bookingFeeRule, parkingRevenue);
  const lateFee = isOverdue ? applyFeeRule(config.lateExitRule ? {
    type: config.lateExitRule.feeType === 'fixed_fine' ? 'fixed' : 'percentage',
    value: config.lateExitRule.feeType === 'fixed_fine'
      ? (config.lateExitRule.fixedFine || 0)
      : (config.lateExitRule.multiplier || 1) * 100, // multiplier as percentage for simplicity
  } : null, parkingRevenue) : 0;

  // 9. GST
  const gstPercent = Number(config.gstRule?.percent || 0);
  const gstAppliesTo = config.gstRule?.appliesTo || {};
  let gstOnPlatformFees = 0;
  let gstOnParkingRevenue = 0;
  let gstOnCommission = 0;
  if (gstPercent > 0) {
    if (gstAppliesTo.platformFees) {
      gstOnPlatformFees = roundMoney(((convenienceFee + handlingFee + bookingFee) * gstPercent) / 100);
    }
    if (gstAppliesTo.parkingRevenue) {
      gstOnParkingRevenue = roundMoney((parkingRevenue * gstPercent) / 100);
    }
    if (gstAppliesTo.commission) {
      gstOnCommission = roundMoney((platformCommission * gstPercent) / 100);
    }
  }

  // 10. Gateway fee estimate
  const gatewayFeeRule = config.gatewayFeeRule || {};
  const subtotalBeforeGateway = roundMoney(
    parkingRevenue + convenienceFee + handlingFee + bookingFee + lateFee +
    gstOnPlatformFees + gstOnParkingRevenue + gstOnCommission - couponDiscount
  );
  let gatewayFee = 0;
  if (gatewayFeeRule.type === 'percentage') {
    gatewayFee = roundMoney((subtotalBeforeGateway * (gatewayFeeRule.value || 0)) / 100);
  } else if (gatewayFeeRule.type === 'fixed') {
    gatewayFee = roundMoney(gatewayFeeRule.value || 0);
  }

  // 11. Customer total
  let customerPaid = subtotalBeforeGateway;
  if (gatewayFeeRule.passedToCustomer) {
    customerPaid = roundMoney(customerPaid + gatewayFee);
  }
  customerPaid = roundMoney(Math.max(0, customerPaid));

  // 12. Platform totals
  const platformGrossRevenue = roundMoney(
    platformCommission + convenienceFee + handlingFee + bookingFee + lateFee
  );
  const referralCost = 0; // Future: B2B partner referral deduction
  const platformNetProfit = roundMoney(platformGrossRevenue - gatewayFee - referralCost);

  return {
    baseRate: roundMoney(baseRate),
    discountAmount,
    couponDiscount,
    couponSponsoredBy,
    parkingRevenue,
    convenienceFee,
    handlingFee,
    bookingFee,
    lateFee,
    gatewayFee,
    referralCost,
    gstOnPlatformFees,
    gstOnParkingRevenue,
    gstOnCommission,
    customerPaid,
    platformCommission,
    vendorNetEarning,
    platformGrossRevenue,
    platformNetProfit,
    // Refund fields default to 0 on creation; filled during cancellation
    refundAmount: 0,
    refundPercent: 0,
    cancellationFeeRetained: 0,
    refundReason: null,
  };
}

// ── Cancellation & Refund Breakdown ─────────────────────────────

/**
 * Calculate the refund and cancellation fee breakdown for a booking.
 *
 * @param {Object} params
 * @param {Object} params.booking          The Booking document
 * @param {string} params.cancelledByRole  'buyer' | 'seller' | 'admin' | 'system'
 * @param {Date}   [params.cancellationTime]
 * @param {string} [params.cancelReason]   Optional reason string (e.g. 'no_show')
 * @returns {Object} { refundPercent, refundAmount, cancellationFeeRetained, platformRetainFee }
 */
export async function calculateCancellationBreakdown({
  booking,
  cancelledByRole = 'buyer',
  cancellationTime = new Date(),
  cancelReason = null,
}) {
  const vendorType = null; // Resolved from parking below
  let parkingSpaceId = booking.parkingSpace;
  if (typeof parkingSpaceId === 'object' && parkingSpaceId._id) {
    parkingSpaceId = parkingSpaceId._id;
  }

  // Load parking to resolve vendorType
  const parking = await ParkingSpace.findById(parkingSpaceId).lean();
  const resolvedVendorType = parking?.parkingType || null;

  const config = await resolveRevenueConfig({
    parkingSpaceId,
    vendorId: booking.providerId,
    vendorType: resolvedVendorType,
  });

  const cancellationRules = config.cancellationRules || {};

  // If cancellation is not enabled, no refund
  if (!cancellationRules.enabled) {
    return {
      refundPercent: 0,
      refundAmount: 0,
      cancellationFeeRetained: Number(booking.totalPrice || 0),
      platformRetainFee: 0,
    };
  }

  // Calculate hours until booking start
  let hoursUntilStart = Infinity;
  if (booking.startTime) {
    const startTs = new Date(booking.startTime).getTime();
    if (!isNaN(startTs)) {
      hoursUntilStart = (startTs - cancellationTime.getTime()) / (1000 * 60 * 60);
    }
  }

  let refundPercent = 0;
  let platformRetainFee = 0;

  if (cancelReason === 'no_show') {
    refundPercent = cancellationRules.noShowRefundPercent || 0;
  } else {
    // Resolve applicable refund tier (tiers sorted ascending by hoursBeforeStart)
    const tiers = (cancellationRules.tiers || [])
      .sort((a, b) => a.hoursBeforeStart - b.hoursBeforeStart);

    for (const tier of tiers) {
      if (hoursUntilStart <= tier.hoursBeforeStart) {
        refundPercent = tier.refundPercent;
        platformRetainFee = tier.platformRetainFee || 0;
        break;
      }
    }
    // If hours exceed all tiers, use the last (most generous) tier
    if (tiers.length > 0 && hoursUntilStart > tiers[tiers.length - 1].hoursBeforeStart) {
      const lastTier = tiers[tiers.length - 1];
      refundPercent = lastTier.refundPercent;
      platformRetainFee = lastTier.platformRetainFee || 0;
    }
  }

  // Get the paid amount
  const paidAmount = Number(booking.totalPrice || 0);
  let refundAmount = roundMoney((paidAmount * refundPercent) / 100);
  refundAmount = roundMoney(Math.max(0, refundAmount - platformRetainFee));

  const cancellationFeeRetained = roundMoney(paidAmount - refundAmount);

  return {
    refundPercent,
    refundAmount,
    cancellationFeeRetained,
    platformRetainFee,
  };
}

// ── Late Exit Breakdown ─────────────────────────────────────────

/**
 * Calculate the overdue / late-exit fine for a booking.
 *
 * @param {Object} params
 * @param {Object} params.booking       The Booking document
 * @param {Date}   params.actualEndTime When the customer actually exited
 * @returns {Object} { fineTotalAmount, graceMinutes, feeType, overdueMinutes }
 */
export async function calculateLateExitBreakdown({ booking, actualEndTime }) {
  let parkingSpaceId = booking.parkingSpace;
  if (typeof parkingSpaceId === 'object' && parkingSpaceId._id) {
    parkingSpaceId = parkingSpaceId._id;
  }
  const parking = await ParkingSpace.findById(parkingSpaceId).lean();
  const vendorType = parking?.parkingType || null;

  const config = await resolveRevenueConfig({
    parkingSpaceId,
    vendorId: booking.providerId,
    vendorType,
  });

  const lateRule = config.lateExitRule || {};
  const graceMinutes = Number(lateRule.graceMinutes || 0);
  const feeType = lateRule.feeType || 'hourly_multiplier';

  const scheduledEnd = new Date(booking.endTime || booking.sessionEndAt);
  const overdueMs = actualEndTime.getTime() - scheduledEnd.getTime();
  const overdueMinutes = Math.max(0, overdueMs / (1000 * 60));

  // Within grace period → no fine
  if (overdueMinutes <= graceMinutes) {
    return {
      fineTotalAmount: 0,
      graceMinutes,
      feeType,
      overdueMinutes: roundMoney(overdueMinutes),
    };
  }

  const billableMinutes = overdueMinutes - graceMinutes;
  let fineTotalAmount = 0;

  if (feeType === 'fixed_fine') {
    fineTotalAmount = Number(lateRule.fixedFine || 0);
  } else {
    // hourly_multiplier: charge (overdue hours × hourly rate × multiplier)
    const hourlyRate = Number(booking.pricePerHour || 0);
    const multiplier = Number(lateRule.multiplier || 1);
    const overdueHours = Math.ceil(billableMinutes / 60);
    fineTotalAmount = roundMoney(overdueHours * hourlyRate * multiplier);
  }

  return {
    fineTotalAmount: roundMoney(fineTotalAmount),
    graceMinutes,
    feeType,
    overdueMinutes: roundMoney(overdueMinutes),
  };
}

// ── Pass Purchase Breakdown ─────────────────────────────────────

/**
 * Calculate a financial snapshot for a pass purchase.
 *
 * @param {Object} params
 * @param {string} params.parkingSpaceId
 * @param {string} params.vendorId
 * @param {string} params.passType     'weekly' | 'monthly'
 * @param {string} params.vehicleType
 * @returns {Object} financialBreakdown (same shape as calculateBookingBreakdown)
 */
export async function calculatePassBreakdown({
  parkingSpaceId,
  vendorId,
  passType,
  vehicleType,
}) {
  return calculateBookingBreakdown({
    parkingSpaceId,
    vendorId,
    vehicleType,
    durationType: 'pass',
    startTime: new Date(),
    endTime: new Date(), // Pass pricing doesn't use time range
    passType,
  });
}

// ── Seller Settlement Summary ───────────────────────────────────

/**
 * Calculate the settlement summary for a seller over a period.
 * Reads from financialBreakdown on bookings where available,
 * or falls back to legacy calculation for old bookings.
 *
 * @param {Object} params
 * @param {string} params.sellerId
 * @param {Date}   params.periodStart
 * @param {Date}   params.periodEnd
 * @returns {Object} Settlement summary
 */
export async function calculateSellerSettlement({
  sellerId,
  periodStart,
  periodEnd,
}) {
  const bookings = await Booking.find({
    providerId: sellerId,
    status: 'completed',
    paymentStatus: 'paid',
    createdAt: { $gte: periodStart, $lte: periodEnd },
  }).lean();

  let totalParkingRevenue = 0;
  let totalCommission = 0;
  let totalVendorNetEarning = 0;
  let totalCustomerPaid = 0;
  let totalConvenienceFee = 0;
  let totalPlatformGrossRevenue = 0;
  let totalGatewayFee = 0;

  for (const b of bookings) {
    const fb = b.financialBreakdown;
    if (fb && fb.vendorNetEarning !== undefined) {
      // New-format booking with financialBreakdown
      totalParkingRevenue += Number(fb.parkingRevenue || 0);
      totalCommission += Number(fb.platformCommission || 0);
      totalVendorNetEarning += Number(fb.vendorNetEarning || 0);
      totalCustomerPaid += Number(fb.customerPaid || 0);
      totalConvenienceFee += Number(fb.convenienceFee || 0);
      totalPlatformGrossRevenue += Number(fb.platformGrossRevenue || 0);
      totalGatewayFee += Number(fb.gatewayFee || 0);
    } else {
      // Legacy booking fallback: totalPrice includes everything
      const gross = Number(b.totalPrice || 0);
      // Legacy bookings used totalPrice as seller gross; commission was
      // applied externally in payout.service.js. We replicate the old
      // default behavior for backward compatibility (read config).
      const parking = await ParkingSpace.findById(b.parkingSpace).lean();
      const vendorType = parking?.parkingType || null;
      const config = await resolveRevenueConfig({
        parkingSpaceId: b.parkingSpace,
        vendorId: sellerId,
        vendorType,
      });
      const commission = b.paymentMethod === 'cash' ? 0 : applyCommissionRule(config.commissionRule, gross);
      totalParkingRevenue += gross;
      totalCommission += commission;
      totalVendorNetEarning += roundMoney(gross - commission);
      totalCustomerPaid += gross;
    }
  }

  // Resolve withdrawal rules from global config
  const withdrawalConfig = await resolveRevenueConfig({
    vendorId: sellerId,
  });
  const withdrawalRule = withdrawalConfig.withdrawalRule || {};

  return {
    bookingCount: bookings.length,
    totalParkingRevenue: roundMoney(totalParkingRevenue),
    totalCommission: roundMoney(totalCommission),
    totalVendorNetEarning: roundMoney(totalVendorNetEarning),
    totalCustomerPaid: roundMoney(totalCustomerPaid),
    totalConvenienceFee: roundMoney(totalConvenienceFee),
    totalPlatformGrossRevenue: roundMoney(totalPlatformGrossRevenue),
    totalGatewayFee: roundMoney(totalGatewayFee),
    withdrawalRule,
  };
}

export default {
  resolveRevenueConfig,
  invalidateRevenueConfigCache,
  applyFeeRule,
  applyCommissionRule,
  calculateBookingBreakdown,
  calculateCancellationBreakdown,
  calculateLateExitBreakdown,
  calculatePassBreakdown,
  calculateSellerSettlement,
  roundMoney,
};
