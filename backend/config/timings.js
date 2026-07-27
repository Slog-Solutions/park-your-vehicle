// Central place for the reservation/payment window durations so the hold TTL,
// the pending-payment auto-cancel, and the frontend countdowns can never drift
// apart. Changed from 90s -> 180s (3 minutes) per product decision:
//   - HOLD_WINDOW:    pick vehicle -> "Confirm & Book" (reservation held_soft)
//   - PAYMENT_WINDOW: booking created (unpaid) -> payment captured
// The two are sequential, so a buyer gets up to ~6 minutes total before the
// slot is auto-released.
export const HOLD_WINDOW_MS = 180 * 1000;    // reservation hold after holdSlot
export const PAYMENT_WINDOW_MS = 180 * 1000; // unpaid-booking auto-cancel window

// Seconds form for anything that needs it (frontend mirrors these numbers).
export const HOLD_WINDOW_SEC = HOLD_WINDOW_MS / 1000;
export const PAYMENT_WINDOW_SEC = PAYMENT_WINDOW_MS / 1000;
