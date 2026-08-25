// backend/helpers/refundAggregationExpr.helper.js
// ────────────────────────────────────────────────────────────────────
// Shared MongoDB aggregation expressions for reading a booking's
// refund-aware financial numbers, correctly, from anywhere the codebase
// reports on bookings.
//
// This was originally three near-duplicate implementations: the Seller &
// Vendor Reports aggregations (payout.service.js), the superadmin Payment
// Operations / Transaction Ledger endpoint (payment.controller.js), and
// the audit-timeline drawer on the payment detail page — each reading
// refund amount / commission / vendor earning slightly differently, which
// is exactly how the same booking ended up showing a "Refunded" badge on
// one screen with full un-zeroed commission and a "-" refund amount right
// next to it, while another screen showed it correctly. Extracted here so
// every surface reads the same numbers, the same way, permanently.
//
// Every refund-WRITING path should go through applyRefund.helper.js
// (../helpers/applyRefund.helper.js) instead of setting these fields by
// hand — this module is the read side of that same contract.
// ────────────────────────────────────────────────────────────────────

// The resolved refund amount for a booking. financialBreakdown.refundAmount
// defaults to 0 (not null) in the schema, so a plain `$ifNull` fallback to
// `refund.amount` can never fire — 0 is a stored *value*, not a "missing
// field" signal to $ifNull. This checks `$gt 0` explicitly instead, so a
// booking refunded only via a path that never wrote financialBreakdown
// (any refund issued before applyRefundToBooking existed) still reports
// correctly.
//
// Third tier: every refund-writing path now goes through
// applyRefundToBooking(), which unconditionally sets financialBreakdown.
// refundAmount — so if BOTH amount fields are still empty, the refund
// happened through an OLDER code path that only ever flipped
// `paymentStatus` to 'refunded' without recording how much (confirmed
// live: a booking with paymentStatus: 'refunded' showing Commission/
// Vendor Earning NOT zeroed and Refund '-' everywhere). paymentStatus is
// the one field that path DID manage to set correctly, so when it says
// 'refunded' and nothing else is recorded, treat the full customerPaid as
// refunded — the only defensible inference, and the safe direction for a
// vendor payout (never overstates what's owed to them).
export const REFUND_AMOUNT_EXPR = {
  $cond: [
    { $gt: [{ $ifNull: ['$financialBreakdown.refundAmount', 0] }, 0] },
    '$financialBreakdown.refundAmount',
    {
      $cond: [
        { $gt: [{ $ifNull: ['$refund.amount', 0] }, 0] },
        '$refund.amount',
        {
          $cond: [
            { $eq: ['$paymentStatus', 'refunded'] },
            { $ifNull: ['$financialBreakdown.customerPaid', '$totalPrice'] },
            0,
          ],
        },
      ],
    },
  ],
};

// True when a booking has any resolved refund amount.
export const IS_REFUNDED_EXPR = { $gt: [REFUND_AMOUNT_EXPR, 0] };

// Zero out a financialBreakdown field when the booking is refunded — used
// for platformCommission and vendorNetEarning, which must read as ₹0 on
// any refunded booking regardless of what the stored snapshot says.
export const zeroIfRefunded = (fieldPath) => ({
  $cond: [IS_REFUNDED_EXPR, 0, { $ifNull: [fieldPath, 0] }],
});

// customerPaid net of whatever was refunded.
export const NET_CUSTOMER_PAID_EXPR = {
  $subtract: [
    { $ifNull: ['$financialBreakdown.customerPaid', '$totalPrice'] },
    REFUND_AMOUNT_EXPR,
  ],
};

// What the PLATFORM actually nets on a booking — "our earning". Derived
// rather than read from a stored field, so it's automatically correct for
// every booking (old and new) without depending on financialBreakdown's
// platformGrossRevenue having been computed/stored consistently:
//   netCustomerPaid − vendorNetEarning(zeroed if refunded)
// On a normal (non-refunded) booking this equals commission + convenience
// fee + handling fee + GST — everything that isn't the vendor's cut of the
// parking price. On a refunded booking, vendorNetEarning is already 0
// (zeroIfRefunded above), so this collapses to netCustomerPaid itself —
// i.e. whatever was retained after the refund is entirely platform's,
// matching the 'zero' vendorEarningOnRefund policy.
export const PLATFORM_EARNING_EXPR = {
  $subtract: [NET_CUSTOMER_PAID_EXPR, zeroIfRefunded('$financialBreakdown.vendorNetEarning')],
};
