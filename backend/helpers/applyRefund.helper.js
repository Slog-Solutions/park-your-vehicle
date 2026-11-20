// backend/helpers/applyRefund.helper.js
// ────────────────────────────────────────────────────────────────────
// Single source of truth for writing refund data onto a Booking.
//
// Before this helper, seven different code paths each hand-rolled their
// own subset of these writes — most wrote only `booking.refund` and left
// `financialBreakdown` (the thing every report/aggregation actually reads)
// untouched, so refunded bookings kept showing their full original
// commission and vendor earning everywhere. See the "Refund Correctness"
// plan for the full defect list. Every refund/cancellation write path
// should call this instead of writing `booking.refund` /
// `booking.financialBreakdown` directly.
// ────────────────────────────────────────────────────────────────────

/**
 * Apply a refund's financial consequences onto a booking document
 * in-memory (caller is responsible for `await booking.save()`).
 *
 * @param {Object} params
 * @param {Object} params.booking            The Booking document (mongoose doc, not yet saved)
 * @param {number} params.refundAmount       Rupees actually refunded (0 is valid — e.g. a no-show)
 * @param {number} [params.refundPercent]    % of the refundable base that was refunded
 * @param {string} [params.reason]           Internal reason code, e.g. 'user_cancellation', 'slot_expired_before_payment'
 * @param {string} [params.message]          Customer-facing explanation
 * @param {string} [params.razorpayRefundId] Razorpay refund id, if a real gateway refund was issued
 * @param {string} [params.status]           'pending' | 'processed' | 'failed' | 'not_applicable'
 * @param {ObjectId|string} [params.refundedBy]  Actor who processed the refund (admin/seller/system)
 * @param {Object} [params.cancelBreakdown]  The full return value of calculateCancellationBreakdown(),
 *                                            when available — carries cancellationFeeRetained and the
 *                                            postRefund commission/vendorEarning split. When omitted,
 *                                            this helper falls back to the 'zero' policy using
 *                                            refundAmount alone (used by paths that don't run the
 *                                            revenue engine, e.g. a manual 100% auto-refund).
 * @returns {Object} The booking document (same reference, mutated).
 */
export function applyRefundToBooking({
  booking,
  refundAmount,
  refundPercent = null,
  reason = null,
  message = null,
  razorpayRefundId = null,
  status = null,
  refundedBy = null,
  gatewayError = null,
  // Explicit control over the timestamp: pass a Date when the refund has
  // actually completed at the gateway, or leave undefined to preserve
  // whatever was already stored (do NOT default this to "now" — a
  // 'pending' refund has not processed yet).
  processedAt = undefined,
  // Same undefined-means-preserve treatment as processedAt, for the paths
  // that want to timestamp "when was this specific refund requested"
  // distinctly from processedAt ("when did the gateway confirm it").
  refundRequestedAt = undefined,
  cancelBreakdown = null,
}) {
  const amount = Number(refundAmount || 0);

  // ── 1. Merge into booking.refund (never wholesale-replace — that
  //       clobbers a prior razorpayRefundId/status left by an earlier
  //       webhook event on the same booking). ──
  const existingRefund = booking.refund
    ? (booking.refund.toObject ? booking.refund.toObject() : booking.refund)
    : {};

  booking.refund = {
    ...existingRefund,
    amount,
    // Always set percent — several auto-refund paths previously left this
    // at the schema default of 0, which is what made the audit timeline's
    // `record.refund?.percent || 100` fallback misreport 100% for every
    // percent-less refund.
    percent: refundPercent != null ? Number(refundPercent) : (amount > 0 ? existingRefund.percent || 0 : 0),
    ...(razorpayRefundId != null ? { razorpayRefundId } : {}),
    ...(status != null ? { status } : {}),
    ...(reason != null ? { reason } : {}),
    ...(message != null ? { message } : {}),
    ...(refundedBy != null ? { refundedBy } : {}),
    ...(gatewayError != null ? { gatewayError } : {}),
    ...(refundRequestedAt !== undefined ? { refundRequestedAt } : {}),
    processedAt: processedAt !== undefined ? processedAt : (existingRefund.processedAt ?? null),
  };

  // ── 2. Lazily create financialBreakdown when missing, so legacy
  //       bookings (created before this field existed) stop silently
  //       skipping the write. Uses the model's own legacy-fallback
  //       method rather than duplicating its math here. ──
  if (!booking.financialBreakdown) {
    if (typeof booking.getFinancialBreakdown === 'function') {
      const fallback = booking.getFinancialBreakdown();
      // getFinancialBreakdown() returns a plain object derived from
      // totalPrice; assign it so the subdocument actually exists on save.
      booking.financialBreakdown = { ...fallback };
    } else {
      booking.financialBreakdown = {};
    }
  }

  const fb = booking.financialBreakdown;
  const customerPaid = Number(fb.customerPaid || booking.totalPrice || 0);
  const cancellationFeeRetained = cancelBreakdown
    ? Number(cancelBreakdown.cancellationFeeRetained || 0)
    : Math.max(0, Number((customerPaid - amount).toFixed(2)));

  // ── 3. Write the refund snapshot fields every report reads. ──
  fb.refundAmount = amount;
  fb.refundPercent = refundPercent != null ? Number(refundPercent) : (fb.refundPercent || 0);
  fb.cancellationFeeRetained = cancellationFeeRetained;
  fb.refundReason = reason || fb.refundReason || null;

  // ── 4. Apply the post-refund commission/vendor-earning split. ──
  if (amount > 0) {
    const postRefund = cancelBreakdown?.postRefund || {
      // No engine breakdown supplied (e.g. a manual 100% auto-refund path)
      // — default to the 'zero' policy: nothing is attributable to the
      // vendor once the customer has been refunded.
      platformCommission: 0,
      vendorNetEarning: 0,
      parkingRevenue: 0,
      platformGrossRevenue: cancellationFeeRetained,
      platformNetProfit: cancellationFeeRetained,
    };
    fb.platformCommission = Number(postRefund.platformCommission || 0);
    fb.vendorNetEarning = Number(postRefund.vendorNetEarning || 0);
    fb.parkingRevenue = Number(postRefund.parkingRevenue || 0);
    fb.platformGrossRevenue = Number(postRefund.platformGrossRevenue || 0);
    fb.platformNetProfit = Number(postRefund.platformNetProfit || 0);
  }

  return booking;
}

export default { applyRefundToBooking };
