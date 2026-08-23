# Refund & QR Timer Fixes - Implementation Summary

## Executive Summary

Fixed two critical bugs affecting late-payment refunds and QR modal payment experience:

1. **Refunded ₹0.00 false-zero bug** — Orphan payment reconciler issued real refunds but never recorded the amount, causing misleading badge display
2. **QR timer mismatch** — QR expiry was decoupled from actual slot-hold deadline, allowing users to scan & pay 9+ minutes after the slot was released

## Commit
- **Hash:** `c097b80`
- **Branch:** `laksh`
- **Date:** 2026-08-22

---

## Bug #1: Refunded ₹0.00 False-Zero

### The Problem

When a user paid **after** the 3-minute hold/payment window had already expired:

1. Backend auto-cancelled the booking and released the slot (~3:00 mark)
2. User's payment was captured by Razorpay (~3:30 mark, 30 seconds too late)
3. **Webhook** tried to refund but may have missed it (if user closed tab/lost connection)
4. **5-minute orphan reconciler** caught the orphan payment and issued real Razorpay refund
5. ❌ **Badge displayed:** `Refunded ₹0.00` (despite real money being refunded)

**Why the false-zero?**
- `refundOrphan()` called `razorpay.payments.refund()` ✓ (real refund happened)
- But it never wrote `booking.refund.amount` to the database ✗ (field stayed at default 0)
- Frontend badge logic: `paymentStatus === 'refunded'` made the badge appear, but amount was unpopulated
- Result: `Refunded ₹${booking.refund?.amount ?? 0}` rendered as `Refunded ₹0.00`

### The Fix (Part 1: Backend)

**File:** `backend/workers/orphanPaymentWorker.js`

After the successful `razorpay.payments.refund()` call, persist the refund data:

```javascript
booking.refund = {
  ...(booking.refund ? (booking.refund.toObject ? booking.refund.toObject() : booking.refund) : {}),
  amount: remainingPaise / 100,           // ← Record the actual refund amount
  razorpayRefundId: refund?.id || null,   // ← Record Razorpay's refund ID
  status: 'pending',                      // ← Mark as in-flight (2-3 working days)
  refundRequestedAt: new Date(),
  reason: 'orphan_payment_reconciled',
  message: LATE_PAYMENT_REFUND_MESSAGE,
};
await booking.save();
```

Also applied to the "already refunded on Razorpay's side" branch (line ~100-110) to ensure refund data is always recorded.

### The Fix (Part 2: Frontend)

**File:** `frontend/src/components/parking/MyBookings.tsx`

Extended `Refund` type to include `status`:

```typescript
type Refund = {
  percent?: number;
  amount?: number;
  processedAt?: string | null;
  status?: 'pending' | 'processed' | 'failed' | 'not_applicable' | null;  // ← NEW
  razorpayRefundId?: string | null;                                         // ← NEW
  reason?: string | null;                                                   // ← NEW
  message?: string | null;                                                  // ← NEW
};
```

Changed badge logic from fragile OR-condition to status-aware:

```typescript
// OLD: const hasRefund = !!(booking.refund?.amount && booking.refund.amount > 0) || booking.paymentStatus === 'refunded';
// NEW:
const hasRefund = booking.refund?.status === 'pending' || booking.refund?.status === 'processed';
```

Updated badge label to distinguish in-flight vs settled:

```jsx
{booking.refund?.status === 'processed'
  ? `Refunded ₹${(booking.refund.amount ?? 0).toFixed(2)}`
  : `Refund initiated ₹${(booking.refund?.amount ?? 0).toFixed(2)} — 2-3 working days`}
```

### Result

✅ Badge now shows `Refund initiated ₹5.40 — 2-3 working days` instead of `Refunded ₹0.00`
✅ Users understand that Razorpay refund is pending (not instant)
✅ Amount is accurate, not falsely zero

---

## Bug #2: QR Timer Mismatch

### The Problem

QR payment modal had two independent expiry mechanisms with no synchronization:

**Booking's payment window:**
- Created at: `booking.createdAt`
- Expires at: `booking.createdAt + 3 minutes` (PAYMENT_WINDOW_MS)
- Auto-cancelled by cron job: `backend/jobs/bookingReminder.job.js` (every 60 seconds)
- Slot released: ~3:00 minutes after creation

**QR's expiry:**
- Created at: whenever user clicks "Pay via QR"
- Expires at: `now + 10 minutes` (flat, unsynced from booking.createdAt)
- Modal label: hardcoded `"UPI QR Code · Valid for 10 mins"` (never updated)

**Scenario (the bug):**
```
T+0:00  Booking created, payment window starts (3 min)
T+2:50  User opens "Scan & Pay" → QR generated with expiry = T+12:50
T+3:00  Booking auto-cancelled, slot released → booking in 'cancelled' status
T+3:05  User scans QR (still shows "Valid for 10 mins" ← stale label)
T+3:10  QR payment captured by Razorpay
T+3:15  Backend refunds because booking is cancelled
T+12:50 QR finally becomes "invalid" on Razorpay (but only after 10 mins from creation)
```

### The Fix (Part 3: Backend)

**File:** `backend/controllers/payment.controller.js`

**1. Reject QR creation if payment window already expired:**

```javascript
const windowExpiresAt = new Date(booking.createdAt).getTime() + PAYMENT_WINDOW_MS;
if (Date.now() >= windowExpiresAt || booking.status === 'cancelled') {
  return res.status(400).json({
    success: false,
    message: 'Your slot hold has expired. Please book again.'
  });
}
```

**2. Cap QR's `close_by` at the real booking deadline:**

```javascript
const flatCloseBy = Math.floor(Date.now() / 1000) + 10 * 60;  // Razorpay's standard
const windowExpiresAtSeconds = Math.floor(windowExpiresAt / 1000);
const closeBy = Math.min(flatCloseBy, windowExpiresAtSeconds);  // Use the earlier one
```

Effect: QR can never outlive the actual booking hold.

### The Fix (Part 4: Frontend)

**File:** `frontend/src/components/parking/MyBookings.tsx`

**1. Create a new QrExpiryTimer component with live countdown:**

```tsx
const QrExpiryTimer: React.FC<{ expiresAt: number; onExpire: () => void }> = ({ expiresAt, onExpire }) => {
  const [timeLeft, setTimeLeft] = useState(() => {
    return Math.max(0, expiresAt * 1000 - Date.now());
  });

  useEffect(() => {
    const timer = setInterval(() => {
      const ms = Math.max(0, expiresAt * 1000 - Date.now());
      setTimeLeft(ms);
      if (ms <= 0) {
        clearInterval(timer);
        onExpire();  // Auto-close modal
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [expiresAt, timeLeft, onExpire]);

  const s = Math.floor(timeLeft / 1000);
  const m = Math.floor(s / 60);
  const sec = s % 60;

  if (timeLeft <= 0) {
    return (
      <div className="flex items-center gap-1.5 mb-4 rounded-xl bg-red-50 border border-red-100 px-3 py-2">
        <FaTimesCircle className="text-red-500 text-sm shrink-0" />
        <span className="text-[11px] font-semibold text-red-700">QR code expired</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 mb-4 rounded-xl bg-amber-50 border border-amber-100 px-3 py-2">
      <MdTimer className="text-amber-500 text-sm shrink-0" />
      <span className="text-[11px] font-semibold text-amber-700">
        QR expires in {m}:{sec.toString().padStart(2, '0')}
      </span>
    </div>
  );
};
```

**2. Replace hardcoded "Valid for 10 mins":**

```jsx
// OLD: <p className="text-[11px] text-white/70 mt-0.5">UPI QR Code · Valid for 10 mins</p>
// NEW:
<p className="text-[11px] text-white/70 mt-0.5">UPI QR Code</p>
```

**3. Replace static expiry display with live countdown:**

```jsx
// OLD: (static, no countdown)
{qrModalData.data.expiresAt && (
  <div className="flex items-center gap-1.5 mb-4 rounded-xl bg-amber-50 border border-amber-100 px-3 py-2">
    <MdTimer className="text-amber-500 text-sm shrink-0" />
    <span className="text-[11px] font-semibold text-amber-700">
      QR expires at {new Date(qrModalData.data.expiresAt * 1000).toLocaleTimeString(...)}
    </span>
  </div>
)}

// NEW: (live countdown with auto-close)
{qrModalData.data.expiresAt && (
  <QrExpiryTimer
    expiresAt={qrModalData.data.expiresAt}
    onExpire={() => closeQrModal()}
  />
)}
```

### Result

✅ QR creation is rejected if payment window has expired → prevents "pay after slot released" scenario
✅ QR expiry is capped at booking's real deadline → QR can never outlive the hold
✅ Frontend shows live countdown → users see accurate time remaining
✅ Modal auto-closes on expiry → no stale QR codes sitting in open modals

---

## Files Modified

| File | Changes |
|------|---------|
| `backend/workers/orphanPaymentWorker.js` | Added LATE_PAYMENT_REFUND_MESSAGE import; persist refund.amount, razorpayRefundId, and status in both refund branches (lines ~100-130) |
| `frontend/src/components/parking/MyBookings.tsx` | Extended Refund type (line 33-40); updated hasRefund condition (line 1283); updated badge label (line 1549-1553); added QrExpiryTimer component (line 147-188); replaced hardcoded QR text (line 1926); replaced static expiry display (line 1965-1972) |
| `backend/controllers/payment.controller.js` | Added PAYMENT_WINDOW_MS import (line 36); added expiry check before QR creation (line 448-453); capped closeBy at window deadline (line 464-467) |

---

## Testing

See [REFUND_QR_TIMER_FIX_TESTING.md](./REFUND_QR_TIMER_FIX_TESTING.md) for step-by-step test procedures.

**Quick summary:**
1. **Test 1:** Pay after 3-min expiry via orphan reconciler → verify amount shows (not ₹0.00)
2. **Test 2:** Try QR after expiry → verify rejection with "slot expired" message
3. **Test 3:** Open QR before expiry → verify live countdown syncs with booking timer and auto-closes
4. **Test 4:** Normal cancellation → verify "Refunded ₹X.XX" shows (no regression)
5. **Test 5:** Run race test → verify normal QR flows still work (no interference)

---

## Impact

### Before
- Users see misleading "Refunded ₹0.00" despite real refund being issued
- Users can scan QR codes 10+ minutes after slot is gone, leading to confusion and refund delays
- QR modal shows static "Valid for 10 mins" label regardless of actual time remaining

### After
- Users see "Refund initiated ₹5.40 — 2-3 working days" (accurate, honest, clear timeline)
- Users cannot even generate QR once hold expires, preventing pay-after-expiry scenarios
- QR modal shows live countdown that matches booking timer, auto-closes on expiry

---

## Related Issues Not Addressed

**Note:** `backend/services/partner.service.js` → `cancelPartnerBooking()` has a similar refund recording gap (B2B partner cancellations), but that's a separate code path not tested here. If needed, it can be fixed in a follow-up commit using the same pattern as Part 1.

---

## Deployment Notes

- ✅ **No schema changes** — all fields already exist in Booking.refund schema
- ✅ **No database migrations** — backward compatible with existing records
- ✅ **No breaking API changes** — refund.amount is additive, only fixes the zero
- ✅ **No config changes** — uses existing PAYMENT_WINDOW_MS constant
- 🔄 **Frontend compiled** — ensure `npm run build` succeeds before deploying

---

## Rollback

If needed:
```bash
git revert c097b80
```

However, these are real bug fixes, so rollback should only be temporary.

---

## Additional Notes

- The 5-minute orphan reconciler is a **safety net for real issues** (webhook failures, closed tabs), not a bypass for normal payment flow. The real priority is the webhook + verifyPayment path, which is already correct.
- The QR changes ensure the **frontend never misleads the user** about remaining time.
- All changes respect existing code patterns: `PaymentPendingTimer` → `QrExpiryTimer`, `refundExpiredCapture()` → `refundOrphan()` (now consistent).
