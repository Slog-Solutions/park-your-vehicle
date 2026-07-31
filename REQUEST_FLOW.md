# Enterprise Request Lifecycle & Flow (`REQUEST_FLOW.md`)

This document illustrates the end-to-end lifecycle of HTTP requests and async webhooks flowing through the `ParkYourVehicle` backend. It serves as an architectural trace guide for new developers onboarding onto the codebase.

---

## 1. Universal Request Pipeline

```
[HTTP Client / Frontend]
        |
        v  HTTP Request (Bearer Token)
[Express Server (index.js)]
        |
        +--> 1. Security & Parsing (cors, helmet, express.json)
        |
        +--> 2. Authentication Middleware ('protect')
        |       • Verifies JWT token, loads req.user from MongoDB
        |
        +--> 3. Router Binding ('routes/booking.js', 'routes/payment.js')
        |       • Validates URL path & binds controller handler
        |
        +--> 4. Controller Layer ('controllers/*.js')
        |       • Extracts req.body, req.params, req.query, req.user
        |       • Invokes authoritative domain Service method
        |
        +--> 5. Service Layer ('services/*.service.js')
        |       • Acquires Distributed/Mutex Lock ('withLock')
        |       • Checks Availability ('availabilityService')
        |       • Calculates Pricing ('pricing.helper.js')
        |       • Executes MongoDB Atomic Queries
        |       • Emits Socket.io Events ('global.io.emit')
        |       • Sends Notifications (SMS / Email)
        |
        v  Standard JSON Response / ApiError
[Express Error Handler Middleware ('middleware/error.middleware.js')]
```

---

## 2. Walkthrough Flow A: Standard Booking Creation (`POST /api/booking`)

1. **Request Reception:** Client sends `POST /api/booking` with `{ parkingSpaceId, vehicleType, startTime, endTime }` and `Bearer` token.
2. **Authentication:** `protect` middleware decodes token and sets `req.user`.
3. **Controller Delegation:** `routes/booking.js` routes to `createBooking` in `controllers/booking.js`, which calls `bookingService.createBooking(req)`.
4. **Concurrency Lock:** `bookingService` acquires `withLock("booking_space_" + parkingSpaceId)`.
5. **Availability Check:** Calls `availabilityService.getAvailability(parkingSpaceId, { vehicleType })`. If full, throws HTTP `400` / `409`.
6. **Price Calculation:** Calls `pricing.helper.calculatePrice` with active `pricingOverrides` and hourly slabs.
7. **Database Transaction:** Creates `Booking` record with `status: 'pending'` and `paymentStatus: 'pending'`, plus a `BookedSlot` interval record.
8. **Timer Scheduling:** Schedules `PAYMENT_WINDOW_MS` timer. If unpaid when timer fires, automatically transitions booking to `cancelled`.
9. **Real-Time Notification:** Emits `booking-updated` to user room and `provider-booking-received` to parking seller room. Dispatches confirmation SMS.
10. **Controller Response:** Returns HTTP `201 Created` with booking payload and `availableVehicleTypes`.

---

## 3. Walkthrough Flow B: Webhook Payment Capture & Late-Capture Auto-Refund

1. **Razorpay Webhook:** Razorpay sends POST `/api/payment/webhook` with event `order.paid` / `payment.captured` and signature header.
2. **Signature Verification:** `paymentController.handleWebhook` calls `paymentService.verifyWebhookSignature`. Rejects invalid signatures with HTTP `400`.
3. **Idempotency Check:** Looks up existing `PaymentRecord`. If `webhookProcessed: true`, returns HTTP `200` immediately.
4. **Late-Payment Check:** Finds target `Booking`. If `booking.status === 'cancelled'` (e.g., hold window expired before payment completed):
   - Calls `refund.service.refundExpiredCapture({ booking, paymentId, amountPaise, record })`.
   - Idempotently calls `razorpay.payments.refund(...)` to return funds.
   - Updates `Booking.paymentStatus = 'refunded'`.
   - Emits `booking-updated` socket event and sends SMS alert explaining automatic refund.
5. **Standard Payment Confirmation:** If booking is active/pending, marks `paymentStatus = 'paid'` and `status = 'confirmed'`, triggers PDF invoice email, and emits socket updates.

---

## 4. Walkthrough Flow C: Customer OTP Entry Verification (`POST /api/booking/verify-otp`)

1. **Request Reception:** Seller/Customer submits check-in OTP via `POST /api/booking/verify-otp` (`{ bookingId, otp }`).
2. **Service Validation:** `bookingService.verifyOTP(req)` acquires space lock and verifies OTP match against `booking.otp`.
3. **State Transition:** Updates `booking.status = 'active'`, records check-in timestamp, and creates an audit entry in `AuditLog`.
4. **Timer Management:** Updates `bookingTimers` Map with checkout reminder timeout.
5. **Real-Time Sync:** Emits `booking-updated` via `global.io` to refresh customer mobile app and seller dashboard in real-time.

---

## 5. Walkthrough Flow D: Parking Slot Inventory & Online Gating (`PATCH /api/parking/:id/slots` and `/online`)

1. **Request Reception:** Owner submits `PATCH /api/parking/:id/slots` (`{ "totalSpots": 20 }`) or `/api/parking/:id/online` (`{ "isOnline": true }`).
2. **Authentication Middleware:** `protect` validates JWT and attaches `req.user`.
3. **Controller Delegation:** `parkingController.updateParkingSlots` / `setOnlineStatus` validates request syntax and calls `parkingService.updateParkingSlots` / `setOnlineStatus`.
4. **Owner Authorization & Inventory Verification:**
   - Checks `parkingSpace.owner.toString() === user._id.toString()`.
   - For slot updates: queries `BookedSlot.countDocuments(...)` for future uncancelled bookings. If `totalSpots < bookedCount`, throws HTTP `400` error to prevent inventory underflow.
5. **Database Mutation:** Updates `parkingSpace.totalSpots` or `parkingSpace.isOnline` and calls `.save()`.
6. **URL Normalization:** Normalizes photo paths to full URLs (`protocol + host + /uploads/filename`) and returns HTTP `200 OK`.
