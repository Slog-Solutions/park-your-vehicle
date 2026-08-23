// backend/helpers/refundPolicy.helper.js

/**
 * Determines if a cancelled booking is eligible for a refund based on its cancelReason.
 * @param {Object} booking - The booking document.
 * @returns {boolean} True if the booking is eligible for a refund, false otherwise.
 */
export function isRefundEligible(booking) {
  // If payment is not captured, no refund is needed.
  if (booking.paymentStatus !== 'paid') {
    return false;
  }

  const cancelReason = booking.cancelReason;

  // If there's no reason specified, default to true for backward compatibility
  // with older bookings before the cancelReason field was introduced.
  if (!cancelReason) {
    return true;
  }

  // The following reasons represent scenarios where the platform/seller keeps the captured payment.
  const NON_REFUNDABLE_REASONS = [
    'no_show',          // User didn't check in
    'no_checkout',      // User checked in but never checked out (auto-completed overdue)
    'payment_expired',  // Unpaid booking (though we checked paymentStatus above, adding for completeness)
  ];

  if (NON_REFUNDABLE_REASONS.includes(cancelReason)) {
    return false;
  }

  // Other reasons are generally eligible for refunds (either partial via tiers or full).
  // e.g. 'user_cancellation', 'seller_cancellation', 'admin_cancellation', 'slot_expired_before_payment', 'system'
  return true;
}
