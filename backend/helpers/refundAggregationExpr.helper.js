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
// Check if booking was actually paid (money was ever collected).
// Bookings with paymentStatus 'pending', 'failed', 'unpaid' never had any money paid.
export const IS_PAID_OR_REFUNDED_EXPR = {
  $in: ['$paymentStatus', ['paid', 'refunded']],
};

// Customer paid: if paid/refunded, the recorded customerPaid (or fallback totalPrice).
// If unpaid (pending, failed, unpaid, etc.), exactly 0!
export const ACTUAL_CUSTOMER_PAID_EXPR = {
  $cond: [
    IS_PAID_OR_REFUNDED_EXPR,
    { $ifNull: ['$financialBreakdown.customerPaid', '$totalPrice'] },
    0,
  ],
};

// Returns the field value only if the booking was actually paid; 0 otherwise.
export const paidOnlyField = (fieldPath, fallback = 0) => ({
  $cond: [
    IS_PAID_OR_REFUNDED_EXPR,
    { $ifNull: [fieldPath, fallback] },
    0,
  ],
});

// The resolved refund amount for a booking. financialBreakdown.refundAmount
// defaults to 0 (not null) in the schema, so a plain `$ifNull` fallback to
// `refund.amount` can never fire — 0 is a stored *value*, not a "missing
// field" signal to $ifNull. This checks `$gt 0` explicitly instead.
// Also ensures that if a booking was never paid/refunded, refund amount is 0.
export const REFUND_AMOUNT_EXPR = {
  $cond: [
    IS_PAID_OR_REFUNDED_EXPR,
    {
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
    },
    0,
  ],
};

// True when a booking has any resolved refund amount.
export const IS_REFUNDED_EXPR = { $gt: [REFUND_AMOUNT_EXPR, 0] };

// Zero out a financialBreakdown field when the booking is unpaid OR refunded — used
// for platformCommission and vendorNetEarning, which must read as ₹0 on
// any unpaid or refunded booking regardless of what the stored snapshot says.
// For vendorNetEarning, if missing or 0 on legacy/unmigrated bookings, safely fall back
// to parkingRevenue minus platformCommission or 90% of totalPrice.
export const zeroIfRefunded = (fieldPath) => {
  const valueExpr = fieldPath === '$financialBreakdown.vendorNetEarning'
    ? {
        $cond: [
          { $gt: [{ $ifNull: ['$financialBreakdown.vendorNetEarning', 0] }, 0] },
          '$financialBreakdown.vendorNetEarning',
          {
            $cond: [
              { $gt: [{ $ifNull: ['$financialBreakdown.parkingRevenue', 0] }, 0] },
              { $subtract: ['$financialBreakdown.parkingRevenue', { $ifNull: ['$financialBreakdown.platformCommission', 0] }] },
              {
                $multiply: [
                  { $ifNull: ['$financialBreakdown.customerPaid', { $ifNull: ['$totalPrice', 0] }] },
                  0.9
                ]
              }
            ]
          }
        ]
      }
    : { $ifNull: [fieldPath, 0] };

  return {
    $cond: [
      {
        $or: [
          { $not: IS_PAID_OR_REFUNDED_EXPR },
          IS_REFUNDED_EXPR,
        ],
      },
      0,
      valueExpr,
    ],
  };
};

// customerPaid net of whatever was refunded. If unpaid, exactly 0.
export const NET_CUSTOMER_PAID_EXPR = {
  $cond: [
    IS_PAID_OR_REFUNDED_EXPR,
    {
      $subtract: [
        ACTUAL_CUSTOMER_PAID_EXPR,
        REFUND_AMOUNT_EXPR,
      ],
    },
    0,
  ],
};

// What the PLATFORM actually nets on a booking — "our earning". Derived
// rather than read from a stored field, so it's automatically correct for
// every booking (old and new):
//   netCustomerPaid − vendorNetEarning(zeroed if refunded or unpaid)
// On unpaid bookings, this collapses to 0.
export const PLATFORM_EARNING_EXPR = {
  $cond: [
    IS_PAID_OR_REFUNDED_EXPR,
    { $subtract: [NET_CUSTOMER_PAID_EXPR, zeroIfRefunded('$financialBreakdown.vendorNetEarning')] },
    0,
  ],
};

// ── Payout Settlement expressions ──────────────────────────────────
// Mirrors UNSETTLED_FILTER in services/payoutSettlement.service.js, but as
// an AGGREGATION EXPRESSION (for use inside $cond/$group), not a query
// filter — the two forms can't be shared directly. Keep them in sync:
// "not yet claimed or settled" means status is neither 'processing' nor
// 'settled', which is also true when the field is missing entirely (every
// booking that predates the settlement field — see UNSETTLED_FILTER's own
// comment for why an equality check against 'unsettled' is wrong).
export const IS_UNSETTLED_EXPR = {
  $not: { $in: ['$settlement.status', ['processing', 'settled']] },
};

// A booking counts toward a vendor's outstanding payout balance only if it
// actually reached a payable state (completed + paid) AND hasn't been
// claimed/settled yet. Used to distinguish "all-time revenue" columns
// (which show a vendor's total business regardless of payout status) from
// "what's actually still owed" — conflating the two is what made the
// Seller & Vendor Reports table look like everything shown there was
// payable, when most of it may already be settled.
export const IS_PAYABLE_AND_UNSETTLED_EXPR = {
  $and: [
    { $eq: ['$status', 'completed'] },
    { $eq: ['$paymentStatus', 'paid'] },
    IS_UNSETTLED_EXPR,
  ],
};

// The vendor's actual outstanding balance for one booking — 0 unless it's
// both payable and unsettled, in which case it's the same refund-aware
// vendorNetEarning every other report reads.
export const UNSETTLED_BALANCE_EXPR = {
  $cond: [IS_PAYABLE_AND_UNSETTLED_EXPR, zeroIfRefunded('$financialBreakdown.vendorNetEarning'), 0],
};
