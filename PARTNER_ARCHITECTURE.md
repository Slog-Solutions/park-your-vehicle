# Enterprise Architecture Specification: Phase 4B – Partner / Provider Domain (`PARTNER_ARCHITECTURE.md`)

This document defines the architectural scope, dependency graph, endpoint inventory, function mapping, business workflows, authorization/validation rules, and integration safety constraints for **Phase 4B – Partner / Provider Domain Restructuring** within the `ParkYourVehicle` backend.

---

## 1. Scope & Objective
- **Objective:** Extract all B2B Partner integration business logic, idempotency handling, customer auto-creation, quote/pricing calculations, Razorpay payment order & signature verification, check-in/checkout OTP lifecycle, and asynchronous webhook dispatching from `backend/controllers/partner.js` into an authoritative service layer: `backend/services/partner.service.js`.
- **In-Scope Endpoints (18 routes in `routes/partner.js`):**
  1. `partnerHealth` (`GET /api/partner/health`)
  2. `getPartnerParkingSpaces` (`GET /api/partner/parking/spaces`)
  3. `getPartnerParkingSpaceById` (`GET /api/partner/parking/spaces/:spaceId`)
  4. `getPartnerParkingAvailability` (`GET /api/partner/parking/spaces/:spaceId/availability`)
  5. `quotePartnerBooking` (`POST /api/partner/bookings/quote`)
  6. `createPartnerBooking` (`POST /api/partner/bookings`)
  7. `listPartnerBookings` (`GET /api/partner/bookings`)
  8. `getPartnerBookingById` (`GET /api/partner/bookings/:bookingId`)
  9. `cancelPartnerBooking` (`POST /api/partner/bookings/:bookingId/cancel`)
  10. `extendPartnerBooking` (`POST /api/partner/bookings/:bookingId/extend`)
  11. `generatePartnerCheckinOtp` (`POST /api/partner/bookings/:bookingId/checkin/otp/generate`)
  12. `verifyPartnerCheckinOtp` (`POST /api/partner/bookings/:bookingId/checkin/otp/verify`)
  13. `generatePartnerCheckoutOtp` (`POST /api/partner/bookings/:bookingId/checkout/otp/generate`)
  14. `verifyPartnerCheckoutOtp` (`POST /api/partner/bookings/:bookingId/checkout/otp/verify`)
  15. `createPartnerPaymentOrder` (`POST /api/partner/payments/orders`)
  16. `verifyPartnerPayment` (`POST /api/partner/payments/verify`)
  17. `getPartnerRefundByBooking` (`GET /api/partner/refunds/:bookingId`)
  18. `createPartnerWebhookSubscription` (`POST /api/partner/webhooks/subscriptions`)
  19. `deletePartnerWebhookSubscription` (`DELETE /api/partner/webhooks/subscriptions/:id`)
- **Out of Scope:**
  - Admin, Payouts, Booking, Payment, Refund, Parking, Authentication, Notifications, Workers, Cron.
  - Payout settlement logic (`payout.controller.js`).

---

## 2. Partner Dependency Graph
```
B2B Partner Client / Provider Integration
  │
  ▼
Express Routes (backend/routes/partner.js)
  │  (Protected by issuePartnerToken, protectPartner, requirePartnerScope middleware)
  ▼
Controller Layer (backend/controllers/partner.js)
  │  (100% Thin HTTP request parsing & response delegation)
  ▼
Authoritative Service Layer (backend/services/partner.service.js)
  │
  ├── Database Models:
  │    ├── PartnerClient (Partner integration credentials, scopes, IP whitelist)
  │    ├── PartnerIdempotency (Idempotency key & payload hash replay cache)
  │    ├── PartnerWebhookSubscription (Event subscription URLs & signing secrets)
  │    ├── Booking & BookedSlot (Partner-attributed reservations)
  │    ├── ParkingSpace (Inventory lookup)
  │    └── User (Auto-created partner customer accounts)
  │
  ├── Shared Domain Services:
  │    └── availabilityService.js (getAvailability -> real-time spot occupancy)
  │
  └── External Integrations:
       ├── Razorpay API (Orders create/fetch, Payments fetch, HMAC-SHA256 signature verification)
       └── axios (HMAC-SHA256 signed webhook delivery headers: x-partner-event, x-partner-signature)
```

---

## 3. Endpoint Inventory

| Endpoint | HTTP Method | Authentication & Scopes | Controller Handler | Service Method | Purpose |
|---|---|---|---|---|---|
| `/api/partner/health` | `GET` | `protectPartner` | `partnerHealth` | `partnerService.partnerHealth({ partner })` | Return partner health check status |
| `/api/partner/parking/spaces` | `GET` | `protectPartner` + `inventory:read` | `getPartnerParkingSpaces` | `partnerService.getPartnerParkingSpaces(...)` | List parking spaces near lat/lng |
| `/api/partner/parking/spaces/:spaceId` | `GET` | `protectPartner` + `inventory:read` | `getPartnerParkingSpaceById` | `partnerService.getPartnerParkingSpaceById(...)` | Get space details & live availability |
| `/api/partner/parking/spaces/:spaceId/availability` | `GET` | `protectPartner` + `inventory:read` | `getPartnerParkingAvailability` | `partnerService.getPartnerParkingAvailability(...)` | Check space availability for time interval |
| `/api/partner/bookings/quote` | `POST` | `protectPartner` + `booking:write` | `quotePartnerBooking` | `partnerService.quotePartnerBooking(...)` | Compute price quote for time window |
| `/api/partner/bookings` | `POST` | `protectPartner` + `booking:write` | `createPartnerBooking` | `partnerService.createPartnerBooking(...)` | Create partner booking (with idempotency) |
| `/api/partner/bookings` | `GET` | `protectPartner` + `booking:read` | `listPartnerBookings` | `partnerService.listPartnerBookings(...)` | List bookings belonging to partner |
| `/api/partner/bookings/:bookingId` | `GET` | `protectPartner` + `booking:read` | `getPartnerBookingById` | `partnerService.getPartnerBookingById(...)` | Get booking details by ID |
| `/api/partner/bookings/:bookingId/cancel` | `POST` | `protectPartner` + `booking:write` | `cancelPartnerBooking` | `partnerService.cancelPartnerBooking(...)` | Cancel partner booking & calculate refund |
| `/api/partner/bookings/:bookingId/extend` | `POST` | `protectPartner` + `booking:write` | `extendPartnerBooking` | `partnerService.extendPartnerBooking(...)` | Extend active booking duration |
| `/api/partner/bookings/:bookingId/checkin/otp/generate` | `POST` | `protectPartner` + `booking:write` | `generatePartnerCheckinOtp` | `partnerService.generatePartnerCheckinOtp(...)` | Generate 6-digit check-in OTP |
| `/api/partner/bookings/:bookingId/checkin/otp/verify` | `POST` | `protectPartner` + `booking:write` | `verifyPartnerCheckinOtp` | `partnerService.verifyPartnerCheckinOtp(...)` | Verify check-in OTP & activate booking |
| `/api/partner/bookings/:bookingId/checkout/otp/generate` | `POST` | `protectPartner` + `booking:write` | `generatePartnerCheckoutOtp` | `partnerService.generatePartnerCheckoutOtp(...)` | Generate 6-digit checkout OTP |
| `/api/partner/bookings/:bookingId/checkout/otp/verify` | `POST` | `protectPartner` + `booking:write` | `verifyPartnerCheckoutOtp` | `partnerService.verifyPartnerCheckoutOtp(...)` | Verify checkout OTP & complete booking |
| `/api/partner/payments/orders` | `POST` | `protectPartner` + `payment:write` | `createPartnerPaymentOrder` | `partnerService.createPartnerPaymentOrder(...)` | Create Razorpay order (with idempotency) |
| `/api/partner/payments/verify` | `POST` | `protectPartner` + `payment:write` | `verifyPartnerPayment` | `partnerService.verifyPartnerPayment(...)` | Verify Razorpay HMAC signature & update payment |
| `/api/partner/refunds/:bookingId` | `GET` | `protectPartner` + `booking:read` | `getPartnerRefundByBooking` | `partnerService.getPartnerRefundByBooking(...)` | Fetch refund status for cancelled booking |
| `/api/partner/webhooks/subscriptions` | `POST` | `protectPartner` + `webhook:manage` | `createPartnerWebhookSubscription` | `partnerService.createPartnerWebhookSubscription(...)` | Create webhook event subscription |
| `/api/partner/webhooks/subscriptions/:id` | `DELETE` | `protectPartner` + `webhook:manage` | `deletePartnerWebhookSubscription` | `partnerService.deletePartnerWebhookSubscription(...)` | Delete webhook event subscription |

---

## 4. Function Inventory & Mapping

| Original Function (`controllers/partner.js`) | Extracted Service Method (`services/partner.service.js`) | Input Parameters | Database Operations | External Calls |
|---|---|---|---|---|
| `partnerHealth` | `partnerHealth({ partner })` | `{ partner }` | None | None |
| `getPartnerParkingSpaces` | `getPartnerParkingSpaces({ query, protocol, host })` | `{ query, protocol, host }` | `ParkingSpace.find(...)`, `getAvailability(...)` | None |
| `getPartnerParkingSpaceById` | `getPartnerParkingSpaceById({ spaceId, protocol, host })` | `{ spaceId, protocol, host }` | `ParkingSpace.findById(...)`, `getAvailability(...)` | None |
| `getPartnerParkingAvailability` | `getPartnerParkingAvailability({ spaceId, startTime, endTime })` | `{ spaceId, startTime, endTime }` | `ParkingSpace.findById(...)`, `getAvailability(...)` | None |
| `quotePartnerBooking` | `quotePartnerBooking({ parkingSpaceId, startTime, endTime })` | `{ parkingSpaceId, startTime, endTime }` | `ParkingSpace.findById(...)`, `getAvailability(...)` | None |
| `createPartnerBooking` | `createPartnerBooking({ partner, idempotencyKey, body })` | `{ partner, idempotencyKey, body }` | `PartnerIdempotency`, `User.findOne/create`, `Booking.create`, `BookedSlot.create` | Webhook HTTP (`emitPartnerWebhook`) |
| `listPartnerBookings` | `listPartnerBookings({ partnerId, query })` | `{ partnerId, query }` | `Booking.countDocuments(...)`, `Booking.find(...)` | None |
| `getPartnerBookingById` | `getPartnerBookingById({ partnerId, bookingId })` | `{ partnerId, bookingId }` | `Booking.findOne(...)` | None |
| `cancelPartnerBooking` | `cancelPartnerBooking({ partner, bookingId })` | `{ partner, bookingId }` | `Booking.findOne`, `booking.save()`, `BookedSlot.deleteMany` | Webhook HTTP (`emitPartnerWebhook`) |
| `extendPartnerBooking` | `extendPartnerBooking({ partnerId, bookingId, hours })` | `{ partnerId, bookingId, hours }` | `Booking.findOne`, `getAvailability`, `booking.save()`, `BookedSlot.findOneAndUpdate` | None |
| `generatePartnerCheckinOtp` | `generatePartnerCheckinOtp({ partnerId, bookingId })` | `{ partnerId, bookingId }` | `Booking.findOne`, `booking.save()` | None |
| `verifyPartnerCheckinOtp` | `verifyPartnerCheckinOtp({ partnerId, bookingId, otp })` | `{ partnerId, bookingId, otp }` | `Booking.findOne`, `booking.save()` | None |
| `generatePartnerCheckoutOtp` | `generatePartnerCheckoutOtp({ partnerId, bookingId })` | `{ partnerId, bookingId }` | `Booking.findOne`, `booking.save()` | None |
| `verifyPartnerCheckoutOtp` | `verifyPartnerCheckoutOtp({ partner, bookingId, otp })` | `{ partner, bookingId, otp }` | `Booking.findOne`, `booking.save()` | Webhook HTTP (`emitPartnerWebhook`) |
| `createPartnerPaymentOrder` | `createPartnerPaymentOrder({ partner, idempotencyKey, body })` | `{ partner, idempotencyKey, body }` | `PartnerIdempotency`, `Booking.findOne` | `razorpay.orders.create` |
| `verifyPartnerPayment` | `verifyPartnerPayment({ partner, body })` | `{ partner, body }` | `Booking.findOne`, `booking.save()`, `BookedSlot.findOneAndUpdate` | `razorpay.payments.fetch` / `razorpay.orders.fetch`, Webhook HTTP |
| `getPartnerRefundByBooking` | `getPartnerRefundByBooking({ partnerId, bookingId })` | `{ partnerId, bookingId }` | `Booking.findOne(...)` | None |
| `createPartnerWebhookSubscription` | `createPartnerWebhookSubscription({ partnerId, body })` | `{ partnerId, body }` | `PartnerWebhookSubscription.create` | None |
| `deletePartnerWebhookSubscription` | `deletePartnerWebhookSubscription({ partnerId, subId })` | `{ partnerId, subId }` | `PartnerWebhookSubscription.findOneAndDelete` | None |

---

## 5. Business Workflow & Validation Rules

### A. Idempotency Execution (`runWithIdempotency`)
- Computes SHA-256 hash of `requestBody`.
- Checks `PartnerIdempotency` collection for existing entry matching `(partnerClient, route, key)`.
- If found with matching `requestHash`, returns replay response (`replay: true`).
- If found with differing `requestHash`, throws `409 Conflict` (`"Idempotency key reused with different payload"`).
- Otherwise, executes service handler and stores `PartnerIdempotency` entry.

### B. Partner Customer Provisioning (`ensurePartnerCustomer`)
- Resolves customer email from `customer.email` or generates synthetic email `${partnerCode}-${customer.externalCustomerId || Date.now()}@partner.local`.
- If user exists by email, returns existing user; otherwise creates a verified user (`isVerified: true`) with 18-byte base64url random password.

### C. Booking Cancellation & Tiered Refund
- Verifies booking is not already `completed`, `active`, `overdue`, or `cancelled`.
- Enforces minimum 1-hour advance cancellation window before `startTime`.
- Calculates refund percentage:
  - `> 3 hours` -> `60%`
  - `> 2 hours` -> `40%`
  - `> 1 hour`  -> `10%`
  - `<= 1 hour` -> `0%`

### D. Asynchronous Webhook Delivery (`emitPartnerWebhook`)
- Queries `PartnerWebhookSubscription` matching event or wildcard `'*'`.
- Signs JSON payload with HMAC-SHA256 using `secretOverride` or partner `webhookSigningSecret`.
- Sends POST request via `axios` with 8-second timeout and headers:
  - `x-partner-event: <event>`
  - `x-partner-signature: <signature>`
