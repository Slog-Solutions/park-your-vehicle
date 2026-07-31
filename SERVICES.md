# Enterprise Service Layer Architecture (`SERVICES.md`)

This document defines the **Service Layer** architecture for the `ParkYourVehicle` backend. Every business domain in the system is structured around an authoritative service layer that owns domain logic, database operations, timers, and external integrations.

---

## 1. Architectural Rules for Services

1. **Single Responsibility & Ownership:** Each domain has one authoritative service module (`<domain>.service.js`). Controllers must never execute Mongoose queries, schedule timers, or invoke external APIs directly; they delegate to services.
2. **Standardized Responses:** Service methods return standard structured objects (`{ statusCode: 200, data: { ... } }` or `{ error: true, statusCode: 400, data: { ... } }`) or throw `ApiError` instances.
3. **Transactional Integrity & Locking:** Concurrency-critical domain operations (booking creation, slot hold, payment confirmation) must acquire distributed/in-memory locks via `lockService.js` (`withLock`).
4. **Availability Derivation:** No service may read or modify deprecated static occupancy counters (`availableSpots`). All slot availability must be dynamically derived via `availabilityService.js`.

---

## 2. Core Domain Services Inventory

### A. Booking Domain (`services/booking.service.js`)
- **Primary Responsibility:** Authoritative owner of parking reservation lifecycle, walk-in creation, OTP check-in/check-out, pass subscriptions, hold timers, and booking status transitions.
- **Core Public Methods:**
  - `holdSlot(req)`: Temporarily holds a slot and schedules an auto-release timer (`HOLD_WINDOW_MS`).
  - `releaseSlot(req)`: Releases a held slot early and clears timer.
  - `createBooking(req)`: Creates a consumer booking, checks capacity via `availabilityService`, calculates price via `pricing.helper.js`, and schedules auto-cancel payment window (`PAYMENT_WINDOW_MS`).
  - `createSellerWalkInBooking(req)`: Creates an immediate walk-in booking for on-site customers.
  - `sendSellerCheckinOtp(req)` / `sendSellerCheckoutOtp(req)`: Dispatches SMS verification codes.
  - `verifyOTP(req)` / `verifySecondOtp(req)`: Verifies customer OTP for entry/exit and updates reservation state.
  - `updateBookingStatus(req)`: Transitions booking status (`confirmed`, `cancelled`, `completed`) and triggers refunds if applicable.
  - `passCheckin(req)` / `passCheckOut(req)`: Handles entry and exit for monthly/daily pass subscribers.
- **Dependencies:** `Booking`, `ParkingSpace`, `User`, `BookedSlot`, `AuditLog`, `availabilityService`, `pricing.helper.js`, `lockService`, `sendBulkSms`, `global.io`.

---

### B. Payment Domain (`services/payment.service.js`)
- **Primary Responsibility:** Authoritative owner of Razorpay order generation, HMAC SHA-256 signature verification, webhook signature checks, and payment calculations.
- **Core Public Methods:**
  - `createRazorpayOrder({ amount, currency, receipt, notes })`: Wraps Razorpay order creation API.
  - `verifyPaymentSignature({ orderId, paymentId, signature })`: Validates checkout payment signatures.
  - `verifyWebhookSignature({ rawBody, signature, secret })`: Validates Razorpay webhook signatures.
  - `normalizeToPaise(amount, opts)`: Standardizes INR currency to paise integers.
  - `calculateFee(fee)`: Calculates flat/percentage discount rules.
- **Dependencies:** `razorpay` SDK, `crypto`, `availabilityService`.

---

### C. Refund Domain (`services/refund.service.js`)
- **Primary Responsibility:** Authoritative owner of financial refund processing and late-payment auto-refunds.
- **Core Public Methods:**
  - `processRazorpayRefund(paymentId, options)`: Standard Razorpay refund API wrapper with error logging.
  - `refundExpiredCapture({ booking, paymentId, amountPaise, record })`: Idempotently refunds a payment captured after the booking hold window expired, updates `Booking.paymentStatus = 'refunded'`, generates `AuditLog`, and emits `booking-updated` socket event.
- **Dependencies:** `razorpay` SDK, `Booking`, `AuditLog`, `sendNotificationToUser`.

---

### D. Parking Domain (`services/parking.service.js`)
- **Primary Responsibility:** Authoritative owner of parking space inventory rules, slot capacity overrides, online/offline gating, and availability mapping (Session 1 scope).
- **Core Public Methods:**
  - `getApplicableSpots(parking, date)`: Calculates applicable total spots based on date range or day-of-week overrides.
  - `getParkingSpaceAvailability(spaceId)`: Retrieves live slot availability array and flattens slot schedules.
  - `setOnlineStatus({ id, user, isOnline, protocol, host })` — Verifies owner authorization and toggles parking space `isOnline` state.
  - `updateParkingSlots({ id, user, totalSpots, protocol, host })` — Validates total spot inventory against active future bookings in `BookedSlot` and updates capacity.
- **Dependencies:** `ParkingSpace`, `BookedSlot`, `availabilityService`.

---

### E. Availability & Capacity Services (`services/availabilityService.js`, `services/inventoryService.js`)
- **Primary Responsibility:** Single source of truth for dynamic parking slot occupancy and vehicle-type availability.
- **Core Public Methods:**
  - `getAvailability(parkingSpaceId, opts)`: Derives real-time free spots by subtracting active reservations (`Reservation`, `Booking`) from total capacity.
  - `getCapacity(parkingSpaceId, vehicleType)`: Resolves total physical or configured capacity for a space.

---

### E. Lock Service (`services/lockService.js`)
- **Primary Responsibility:** Prevents race conditions during slot booking and checkout via mutex locking.
- **Core Public Methods:**
  - `withLock(lockKey, timeoutMs, fn)`: Acquires an exclusive lock for `lockKey` before executing `fn`.

---

## 3. Supporting & Integration Services
- **`services/NotificationService.js`**: Push notifications and email alerts.
- **`modules/bookingchat/bookingChat.service.js`**: Customer-seller live chat management for active bookings.
