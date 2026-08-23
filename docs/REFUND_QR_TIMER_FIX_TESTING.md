# Testing Guide: Refund Display & QR Timer Fixes

## Overview

This document provides step-by-step testing procedures to verify the three critical fixes:

1. **Refund amount persistence** — orphan reconciler now records refund amounts
2. **Status-aware refund badge** — frontend correctly distinguishes real vs false refunds
3. **QR timer sync** — QR expiry is capped at real slot-hold deadline with live countdown

**Commit:** `c097b80` (refund display bug + QR timer sync)

---

## Prerequisites

### Backend Requirements
- Node.js 20.20.0+
- MongoDB running and seeded with test data
- Razorpay credentials configured in `.env`
- Backend server running on port 5000

### Frontend Requirements
- React dev server running on port 5173 or via `npm run dev`
- All API calls point to the backend

### Test Data
- At least one parking space in the database
- Razorpay test keys configured (use test mode, NOT production)

---

## Test 1: Pay-After-Expiry via Orphan Reconciler

**Objective:** Verify that late payments caught by the 5-minute orphan reconciler now show the correct refund amount instead of ₹0.00.

**Duration:** ~10 minutes (including wait for reconciler)

### Steps

1. **Create a booking:**
   - Go to "My Bookings" → "New Booking"
   - Select a parking space
   - Confirm booking
   - Note the **booking.createdAt** time and **bookingId**

2. **Wait for payment window to expire (3 minutes):**
   - The booking's "Payment pending — expires in X:XX" countdown should reach 0:00
   - Backend auto-cancel job runs every 60 seconds, so booking will be cancelled within ~3:00 to ~4:00

3. **Attempt payment AFTER expiry:**
   - Once 3 minutes have passed, open "Pay via UPI" or "Choose Payment Method"
   - Complete the payment (use test Razorpay card/UPI)
   - **Close the browser tab** immediately after payment is confirmed by Razorpay
     - This is critical: closing the tab prevents both `verifyPayment()` and the webhook from running
     - Only the orphan reconciler (5-min cron) will process this payment

4. **Wait for orphan reconciler (5 minutes):**
   - The orphan payment worker runs every 5 minutes
   - Check server logs for: `[Reconciler] ↩ Refunded orphan payment`
   - Or check the booking directly in MongoDB: `db.parkfindersecondBooking.findById(bookingId)`

5. **Verify the fix:**
   - Refresh the page
   - Navigate back to "My Bookings"
   - Find the booking you just tested
   - **Expected result:** Badge shows `Refund initiated ₹5.40 — 2-3 working days` (or whatever amount was refunded)
   - **Before fix:** Would show `Refunded ₹0.00`
   - In MongoDB, verify:
     - `booking.refund.amount` = actual refund amount (e.g., 540 paise = 5.40)
     - `booking.refund.razorpayRefundId` = populated with Razorpay refund ID
     - `booking.refund.status` = `'pending'` or `'processed'`
     - `booking.refund.reason` = `'orphan_payment_reconciled'`

### Logs to Look For

```
[Reconciler] ↩ Refunded orphan payment pay_XXXXXX (booking cancelled/gone): rfnd_XXXXXX
```

### MongoDB Verification Query

```javascript
db.parkfindersecondBooking.findOne({ _id: ObjectId("...") }, {
  "refund": 1,
  "paymentStatus": 1,
  "status": 1,
  "createdAt": 1
})
```

**Expected output:**
```json
{
  "_id": ObjectId("..."),
  "status": "cancelled",
  "paymentStatus": "refunded",
  "createdAt": ISODate("2024-08-22T..."),
  "refund": {
    "percent": 100,
    "amount": 5.4,
    "razorpayRefundId": "rfnd_ABC123XYZ",
    "status": "pending",
    "refundRequestedAt": ISODate("2024-08-22T..."),
    "reason": "orphan_payment_reconciled",
    "message": "Funds were deducted but your slot was not reserved in time — your payment will be automatically refunded within 2-3 working days."
  }
}
```

---

## Test 2: QR Rejection After Window Expiry

**Objective:** Verify that the "Scan & Pay" modal is rejected once the 3-minute payment window has expired.

**Duration:** ~4 minutes

### Steps

1. **Create a booking:**
   - Go to "My Bookings" → "New Booking"
   - Select a parking space
   - Confirm booking
   - Note the booking ID

2. **Wait for payment window to expire (3 minutes):**
   - Watch the "Payment pending — expires in X:XX" countdown
   - Wait until it reaches 0:00

3. **Attempt to open "Scan & Pay" modal:**
   - Click the "Scan & Pay" button after the countdown expires
   - Alternatively, if the button is disabled/hidden, check the browser console for network requests

4. **Verify the rejection:**
   - **Expected result:** Modal does not appear, or shows error toast:
     ```
     "Your slot hold has expired. Please book again."
     ```
   - Backend response status: **400 Bad Request**
   - **Before fix:** QR would be generated despite booking being in `cancelled` status, allowing payment into a dead slot

### Frontend Error Display

The frontend `handlePayViaQr()` function will catch the 400 response and display:
```
toast.error('Your slot hold has expired. Please book again.');
```

### Logs to Look For

```
Backend: (no QR generation attempted, only the expiry check)
```

---

## Test 3: QR Timer Countdown Sync (Before Expiry)

**Objective:** Verify that the QR modal's countdown timer matches the booking's payment-pending timer and auto-closes on expiry.

**Duration:** ~4 minutes

### Steps

1. **Create a booking:**
   - Go to "My Bookings" → "New Booking"
   - Select a parking space
   - Confirm booking
   - Don't wait for expiry

2. **Open "Scan & Pay" modal WHILE time remains:**
   - Click "Scan & Pay" while "Payment pending — expires in X:XX" shows 2:30 or more
   - Modal should open with QR code displayed

3. **Observe the countdown timer:**
   - **Expected result:** QR modal now shows a live countdown: `QR expires in X:XX`
   - This countdown should match (or be slightly ahead of) the booking card's "Payment pending" timer
   - Both should reach 0:00 at approximately the same time

4. **Wait for countdown to reach zero:**
   - Watch the countdown: `2:30`, `2:29`, `2:28`, ... down to `0:00`
   - When it hits `0:00`, the timer should change to red: `QR code expired`
   - **Expected result:** Modal auto-closes after a brief delay (or immediately)
   - **Before fix:** Modal would stay open with a stale "Valid for 10 mins" label, confusing users

5. **Verify no stale QR image:**
   - After auto-close, the modal should not reappear
   - If the user tries to click "Scan & Pay" again, they'll get the expiry error (Test 2)

### Visual Indicators

**Before fix:**
```
"UPI QR Code · Valid for 10 mins"     ← static, never updates
"QR expires at 3:45 PM"               ← static time, no countdown
```

**After fix:**
```
"UPI QR Code"                         ← clean header
"QR expires in 1:23"                  ← live countdown, updates every second
(auto-closes when reaches 0:00)
```

### Verify Synchronization

Measure the difference between:
- Booking's "Payment pending — expires in X:XX" countdown
- QR modal's "QR expires in X:XX" countdown

**Expected:** Less than 2 seconds difference at any point in time.

---

## Test 4: Refund Badge Regression (Normal Cancellation)

**Objective:** Verify that the existing buyer-cancellation path still works correctly (no regression).

**Duration:** ~2 minutes

### Steps

1. **Create a booking:**
   - Go to "My Bookings" → "New Booking"
   - Select a parking space
   - Confirm booking
   - **IMPORTANT:** Payment must be completed before cancellation can refund
   - Pay via UPI, card, or other method

2. **Mark booking as completed (or active):**
   - For testing, you may need to artificially set status to `'active'` in DB
   - Or wait for booking to start naturally

3. **Cancel the booking:**
   - From "My Bookings" → booking card → "Cancel Booking"
   - System calculates refund based on cancellation policy
   - Razorpay refund is initiated

4. **Verify the badge:**
   - Refresh page
   - Navigate back to "My Bookings"
   - **Expected result:** Badge shows `Refunded ₹X.XX` (e.g., ₹40.00)
   - **Status should be:** `'processed'` (user-initiated cancellations are marked processed immediately if Razorpay succeeds)
   - **No regression:** Badge should NOT disappear or show ₹0.00

### MongoDB Check

```javascript
db.parkfindersecondBooking.findOne({ _id: ObjectId("...") }, { "refund": 1 })
```

**Expected:**
```json
{
  "refund": {
    "percent": 80,
    "amount": 40,
    "status": "processed",
    "reason": "user_cancellation"
  }
}
```

---

## Test 5: Double-Booking Race (No Regression)

**Objective:** Verify that the new QR expiry check doesn't break normal, on-time QR payments.

**Duration:** ~5 minutes

### Steps

1. **Run the race test script:**
   ```bash
   cd backend
   npm run seed  # Ensure test data exists
   node scripts/double-booking-race.js
   ```

2. **Observe the test:**
   - Script books 10 concurrent buyers across 2 parking spaces
   - Each buyer pays via QR
   - Look for output:
     ```
     ✅ PASSED: Only 1 booking was created for vehicle "..."
     ```

3. **Verify no QR rejections for valid bookings:**
   - The new expiry check only rejects if `Date.now() >= windowExpiresAt`
   - The race test runs fast (under 3 minutes), so no QR should be rejected
   - If any QR is rejected, that's a **regression**

### Expected Output

```
✅ Hold results: 10 succeeded, 0 failed.
✅ PASSED: Only 1 booking was created for vehicle "UK07DF3997"...
```

---

## Test 6: Edge Case - Booking Cancelled Status Check

**Objective:** Verify that QR creation is also rejected if booking.status is already `'cancelled'`.

**Duration:** ~2 minutes

### Steps

1. **Manually set a booking to `'cancelled'` in DB:**
   ```javascript
   db.parkfindersecondBooking.updateOne(
     { _id: ObjectId("...") },
     { $set: { "status": "cancelled" } }
   )
   ```

2. **Try to open "Scan & Pay" on that booking:**
   - Navigate to "My Bookings"
   - Try to click "Scan & Pay" on the manually-cancelled booking
   - **Expected:** Error toast appears: `Your slot hold has expired. Please book again.`

3. **Verify the logic:**
   - The backend check includes: `|| booking.status === 'cancelled'`
   - This catches both expired (via createdAt check) and manually-cancelled bookings

---

## Summary of Expected Outcomes

| Test | Scenario | Before Fix | After Fix | Success Criteria |
|------|----------|-----------|-----------|------------------|
| 1 | Orphan refund amount | Badge: ₹0.00 | Badge: ₹5.40 | Amount is persisted |
| 2 | QR after expiry | QR generated | Error: expired | No QR for dead booking |
| 3 | QR countdown | Static "10 mins" | Live countdown | Auto-closes on zero |
| 4 | Normal cancel | Working | Working | No regression |
| 5 | Race test | Passing | Passing | No interference |
| 6 | Cancelled status | QR generated | Error: expired | Status check works |

---

## Rollback Instructions

If any test fails catastrophically, you can rollback:

```bash
git revert c097b80
git push origin laksh
```

However, the fixes address real bugs, so rollback should only be temporary while debugging.

---

## Debugging Tips

### Check if orphan reconciler is running

In server logs, look for:
```
[Reconciler] ...
```

If not present, verify `orphanPaymentWorker.js` is imported and started in `index.js`:
```javascript
import './workers/orphanPaymentWorker.js';
```

### Check if QR expiry cap is applied

Add a log to `createQr()` to verify:
```javascript
console.log(`[createQr] windowExpiresAt: ${new Date(windowExpiresAt)}, closeBy: ${closeBy}, capped: ${closeBy < flatCloseBy}`);
```

### Check frontend QrExpiryTimer component

Verify it's properly imported and rendering by checking browser DevTools:
```javascript
// In browser console
document.querySelector("[class*='QrExpiryTimer']")
```

Or search for the timer text in the DOM:
```javascript
// Look for countdown text
Array.from(document.querySelectorAll('*')).find(el => el.textContent.includes('QR expires in'))
```

---

## Notes

- All times are measured from **booking.createdAt**, not from QR creation time
- PAYMENT_WINDOW_MS is defined in `backend/config/timings.js` (currently 180000 ms = 3 minutes)
- The orphan reconciler runs every 5 minutes; adjust timing in `orphanPaymentWorker.js` if needed for faster testing
- Razorpay test keys should be in `.env` — verify RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are populated
