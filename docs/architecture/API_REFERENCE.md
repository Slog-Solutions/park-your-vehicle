# Enterprise API Reference (`API_REFERENCE.md`)

This document provides developers with a structured API specification for the `ParkYourVehicle` backend, detailing authentication, common headers, standard JSON response schemas, and domain endpoint contracts.

---

## 1. Authentication & Common Headers

All protected endpoints require an HTTP Authorization header carrying an OAuth2/JWT Bearer token issued during login/OTP verification:
```http
Authorization: Bearer <jwt_token>
Content-Type: application/json
```

---

## 2. Standard JSON Response Schemas

### A. Success Response (`200 OK` / `201 Created`)
```json
{
  "success": true,
  "message": "Operation completed successfully",
  "booking": {
    "_id": "64d2f...",
    "user": "64c1a...",
    "parkingSpace": "64b9e...",
    "status": "confirmed",
    "paymentStatus": "paid",
    "totalAmount": 150.00
  }
}
```

### B. Standard Error Response (`400`, `401`, `403`, `404`, `409`, `500`)
```json
{
  "success": false,
  "message": "Specific error description explaining the rejection",
  "error": "Detailed error string or error code"
}
```

---

## 3. Booking Domain API Specification (`/api/booking`)

| Endpoint | Method | Auth | Payload / Parameters | Success Response |
|---|---|---|---|---|
| `/api/booking/hold-slot` | `POST` | User | `{ "parkingSpaceId", "vehicleType", "startTime", "endTime" }` | `200 OK` `{ "success": true, "reservationId", "expiresAt" }` |
| `/api/booking/hold-slot/:id` | `DELETE` | User | URL Param: `id` (Reservation ID) | `200 OK` `{ "success": true, "message": "Slot released" }` |
| `/api/booking` | `POST` | User | `{ "parkingSpaceId", "vehicleType", "durationType", "startTime", "endTime", "passType" }` | `201 Created` `{ "booking", "availableVehicleTypes" }` |
| `/api/booking/seller/walk-in` | `POST` | Seller | `{ "parkingSpaceId", "vehicleType", "customerName", "mobileNumber", "startTime", "endTime" }` | `201 Created` `{ "booking", "message" }` |
| `/api/booking/seller/:id/otp/send` | `POST` | Seller | URL Param: `id` | `200 OK` `{ "success": true, "message": "Check-in OTP sent" }` |
| `/api/booking/seller/:id/checkout-otp/send` | `POST` | Seller | URL Param: `id` | `200 OK` `{ "success": true, "message": "Checkout OTP sent" }` |
| `/api/booking/my-bookings` | `GET` | User | Query Params: `status`, `page`, `limit` | `200 OK` `[ { "booking" }, ... ]` |
| `/api/booking/provider-bookings` | `GET` | Provider | Query Params: `parkingSpaceId`, `status`, `page`, `limit` | `200 OK` `{ "bookings", "total", "page" }` |
| `/api/booking/status` | `PUT` | Auth | `{ "bookingId", "status", "paymentStatus" }` | `200 OK` `{ "success": true, "booking" }` |
| `/api/booking/:id/otp` | `POST` | Auth | URL Param: `id` | `200 OK` `{ "success": true, "message": "OTP generated" }` |
| `/api/booking/verify-otp` | `POST` | Auth | `{ "bookingId", "otp" }` | `200 OK` `{ "success": true, "booking", "message" }` |
| `/api/booking/verify-second-otp` | `POST` | Auth | `{ "bookingId", "otp" }` | `200 OK` `{ "success": true, "booking", "message" }` |
| `/api/booking/extend` | `PUT` | User | `{ "bookingId", "extendHours" }` | `200 OK` `{ "success": true, "booking", "additionalAmount" }` |
| `/api/booking/pass/my-passes` | `GET` | User | None | `200 OK` `[ { "passBooking" }, ... ]` |
| `/api/booking/pass/checkin` | `POST` | Provider | `{ "bookingId", "providerId" }` | `200 OK` `{ "success": true, "message": "Check-in successful" }` |
| `/api/booking/pass/checkout` | `POST` | Provider | `{ "bookingId", "providerId" }` | `200 OK` `{ "success": true, "message": "Check-out successful" }` |
| `/api/booking/:id` | `GET` | Auth | URL Param: `id` | `200 OK` `{ "booking" }` |

---

## 4. Payment Domain API Specification (`/api/payment`)

| Endpoint | Method | Auth | Payload / Parameters | Success Response |
|---|---|---|---|---|
| `/api/payment/webhook` | `POST` | Public (HMAC) | Raw Razorpay Webhook JSON | `200 OK` `{ "status": "ok" }` |
| `/api/payment/create-qr` | `POST` | Auth | `{ "bookingId" }` | `200 OK` `{ "qrCode", "orderId", "amount" }` |
| `/api/payment/initiate-payment` | `POST` | Auth | `{ "bookingId" }` | `200 OK` `{ "orderId", "keyId", "amount" }` |
| `/api/payment/verify-payment` | `POST` | Auth | `{ "razorpay_order_id", "razorpay_payment_id", "razorpay_signature" }` | `200 OK` `{ "success": true, "booking" }` |
| `/api/payment/cash-payment/:bookingId` | `POST` | Seller | URL Param: `bookingId`, `{ "amount" }` | `200 OK` `{ "success": true, "booking" }` |
| `/api/payment/invoice/:bookingId` | `GET` | Auth | URL Param: `bookingId` | `200 OK` `application/pdf` binary stream |

---

## 5. Parking Domain API Specification (`/api/parking`)

| Endpoint | Method | Auth | Payload / Parameters | Success Response | Session Scope |
|---|---|---|---|---|---|
| `/api/parking/:id/availability` | `GET` | Auth | URL Param: `id` | `200 OK` `{ "availability": [ { "startTime", "endTime", "isBooked" } ] }` | **Session 1** |
| `/api/parking/:id/slots` | `PATCH` | Auth (Owner) | `{ "totalSpots": 20 }` | `200 OK` `{ "message": "Parking slots updated successfully", "parkingSpace" }` | **Session 1** |
| `/api/parking/:id/online` | `PATCH` | Auth (Owner) | `{ "isOnline": true }` | `200 OK` `{ "message": "Status updated", "parkingSpace" }` | **Session 1** |
| `/api/parking` | `POST` | Auth | `multipart/form-data` (photos + fields) | `201 Created` `{ "parkingSpace" }` | **Session 2 & 3** |
| `/api/parking/:id` | `PUT` | Auth (Owner) | `multipart/form-data` (photos + fields) | `200 OK` `{ "parkingSpace" }` | **Session 2 & 3** |
| `/api/parking/:id` | `DELETE` | Auth (Owner) | URL Param: `id` | `200 OK` `{ "message": "Parking space removed successfully" }` | **Session 2** |
| `/api/parking/my-spaces` | `GET` | Auth | None | `200 OK` `[ { "parkingSpace" }, ... ]` | **Session 2** |
| `/api/parking/:id` | `GET` | Public | URL Param: `id` | `200 OK` `{ "parkingSpace" }` | **Session 2** |
| `/api/parking` | `GET` | Public | Query: `latitude`, `longitude`, `vehicleType`, `radius` | `200 OK` `[ { "parkingSpace" }, ... ]` | **Session 4** |

> **Note on Parking Media (Session 3):** All `multipart/form-data` requests with `photos` are processed by `backend/services/parkingMedia.service.js` which manages Multer buffer/file path uploads to Cloudinary, error fallbacks, and URL normalization across all parking endpoints.
> **Note on Parking Search & Discovery (Session 4):** All discovery queries (`GET /api/parking`) are processed by `backend/services/parkingSearch.service.js` which manages geospatial `$near` queries, amenities/discount/offer/pink parking filters, batch rating aggregation, pricing slab overrides (`getApplicablePricing`), and sorting.

---

## 6. Auth & User Profile Domain API Specification (`/api/auth` - Phase 4A.1, 4A.2 & 4A.3)

| Endpoint | Method | Auth | Payload / Parameters | Success Response | Phase Scope |
|---|---|---|---|---|---|
| `/api/auth/register` | `POST` | Public | `{ "name", "email", "password" }` | `201 Created` `{ "message": "User registered successfully." }` | **Phase 4A.1** |
| `/api/auth/login` | `POST` | Public | `{ "email", "password" }` | `200 OK` `{ "token", "user" }` | **Phase 4A.1** |
| `/api/auth/google` | `POST` | Public | `{ "credential" }` | `200 OK` `{ "token", "user" }` | **Phase 4A.1** |
| `/api/auth/firebase-login` | `POST` | Public | `{ "token" }` | `200 OK` `{ "token", "user" }` | **Phase 4A.1** |
| `/api/auth/apple-login` | `POST` | Public | `{ "identityToken", "fullName", "email" }` | `200 OK` `{ "token", "user", "onboardingCompleted" }` | **Phase 4A.1** |
| `/api/auth/forgot-password` | `POST` | Public | `{ "email" }` | `200 OK` `{ "message": "Password reset email sent" }` | **Phase 4A.1** |
| `/api/auth/reset-password/:token` | `POST` | Public | URL Param: `token`, `{ "password" }` | `200 OK` `{ "message": "Password updated successfully" }` | **Phase 4A.1** |
| `/api/auth/verify-email/:token` | `GET` | Public | URL Param: `token` | `200 OK` `{ "message", "token", "user" }` | **Phase 4A.1** |
| `/api/auth/resend-verification` | `POST` | Public | `{ "email" }` | `200 OK` `{ "message": "Verification email resent" }` | **Phase 4A.1** |
| `/api/auth/select-role` | `POST` | `protect` | `{ "role": "buyer" \| "seller" }` | `200 OK` `{ "success": true, "message", "user" }` | **Phase 4A.1** |
| `/api/auth/send-phone-otp` | `POST` | `protect` | `{ "phone" }` | `200 OK` `{ "message": "OTP sent successfully via Bulk SMS" }` | **Phase 4A.2** |
| `/api/auth/verify-phone-otp` | `POST` | `protect` | `{ "phone", "code" }` | `200 OK` `{ "message": "Phone verified successfully" }` | **Phase 4A.2** |
| `/api/auth/send-otp-login` | `POST` | Public | `{ "phone" }` | `200 OK` `{ "message": "OTP sent via Bulk SMS" }` | **Phase 4A.2** |
| `/api/auth/verify-phone-otp-login` | `POST` | Public | `{ "phone", "code", "name" }` | `200 OK` `{ "message": "Login successful", "token", "user" }` | **Phase 4A.2** |
| `/api/auth/me` | `GET` | `protect` | None | `200 OK` `{ "_id", "name", "email", "role", ... }` | **Phase 4A.3** |
| `/api/auth/me` | `PATCH` | `protect` | `{ "name", "bio", "adharNumber", "kycMethod", "kycData", "userAddress" }` | `200 OK` Updated user profile object | **Phase 4A.3** |
| `/api/auth/online` | `PATCH` | `protect` | `{ "online": true \| false }` | `200 OK` `{ "message": "Online status updated", "onlineStatus" }` | **Phase 4A.3** |
| `/api/auth/delete-account` | `DELETE` | `protect` | None | `200 OK` `{ "success": true, "message": "Account deleted successfully" }` | **Phase 4A.3** |
| `/api/auth/onboarding` | `POST` | `protect` (`multer`) | FormData: files (`aadharFront`, `aadharBack`, `picture`), seller details | `201 Created` `{ "success": true, "message", "profile", "user" }` | **Phase 4A.3** |
| `/api/auth/get-onboarding` | `GET` | `protect` | None | `200 OK` `{ "success": true, "profile" }` | **Phase 4A.3** |
| `/api/auth/onboarding/request-update` | `POST` | `protect` | `{ "phone", "parkName", "businessType", "gstDetails" }` | `200 OK` `{ "success": true, "message", "requestedChanges" }` | **Phase 4A.3** |
| `/api/auth/onboarding/approve-update/:profileId` | `POST` | `protect` / Admin | URL Param: `profileId` | `200 OK` `{ "success": true, "message": "Update approved", "profile" }` | **Phase 4A.3** |
---

## 7. Partner / Provider Integration Domain API Specification (`/api/partner` - Phase 4B)

| Endpoint | Method | Auth & Scopes | Payload / Parameters | Success Response | Phase Scope |
|---|---|---|---|---|---|
| `/api/partner/auth/token` | `POST` | Public | `{ "code", "apiKey", "apiSecret" }` | `200 OK` `{ "token", "expiresIn", "scopes" }` | **Phase 4B** |
| `/api/partner/health` | `GET` | `protectPartner` | None | `200 OK` `{ "ok": true, "partner", "time", "service": "partner-v1" }` | **Phase 4B** |
| `/api/partner/parking/spaces` | `GET` | `protectPartner`, `inventory:read` | Query: `lat`, `lng`, `radius`, `startTime`, `endTime` | `200 OK` `{ "spaces": [...] }` | **Phase 4B** |
| `/api/partner/parking/spaces/:spaceId` | `GET` | `protectPartner`, `inventory:read` | URL Param: `spaceId` | `200 OK` `{ "id", "title", "totalSpots", "availableSpots", ... }` | **Phase 4B** |
| `/api/partner/parking/spaces/:spaceId/availability` | `GET` | `protectPartner`, `inventory:read` | URL Param: `spaceId`, Query: `startTime`, `endTime` | `200 OK` `{ "spaceId", "totalSpots", "bookedSpots", "availableSpots", "window" }` | **Phase 4B** |
| `/api/partner/bookings/quote` | `POST` | `protectPartner`, `booking:write` | `{ "parkingSpaceId", "startTime", "endTime" }` | `200 OK` `{ "canBook", "availableSpots", "quote": { "amount", "currency" } }` | **Phase 4B** |
| `/api/partner/bookings` | `POST` | `protectPartner`, `booking:write` | Header: `Idempotency-Key`, Body: `{ "parkingSpaceId", "startTime", "endTime", "customer", ... }` | `201 Created` `{ "message", "booking", "quote" }` | **Phase 4B** |
| `/api/partner/bookings` | `GET` | `protectPartner`, `booking:read` | Query: `status`, `vendorBookingRef`, `page`, `limit` | `200 OK` `{ "page", "limit", "total", "bookings": [...] }` | **Phase 4B** |
| `/api/partner/bookings/:bookingId` | `GET` | `protectPartner`, `booking:read` | URL Param: `bookingId` | `200 OK` `{ "booking": { ... } }` | **Phase 4B** |
| `/api/partner/bookings/:bookingId/cancel` | `POST` | `protectPartner`, `booking:write` | URL Param: `bookingId` | `200 OK` `{ "message", "booking", "refund": { "percent", "amount" } }` | **Phase 4B** |
| `/api/partner/bookings/:bookingId/extend` | `POST` | `protectPartner`, `booking:write` | URL Param: `bookingId`, `{ "hours" }` | `200 OK` `{ "message", "booking" }` | **Phase 4B** |
| `/api/partner/bookings/:bookingId/checkin/otp/generate` | `POST` | `protectPartner`, `booking:write` | URL Param: `bookingId` | `200 OK` `{ "bookingId", "otp", "expiresAt", "type": "checkin" }` | **Phase 4B** |
| `/api/partner/bookings/:bookingId/checkin/otp/verify` | `POST` | `protectPartner`, `booking:write` | URL Param: `bookingId`, `{ "otp" }` | `200 OK` `{ "message": "Check-in OTP verified", "booking" }` | **Phase 4B** |
| `/api/partner/bookings/:bookingId/checkout/otp/generate` | `POST` | `protectPartner`, `booking:write` | URL Param: `bookingId` | `200 OK` `{ "bookingId", "otp", "expiresAt", "type": "checkout" }` | **Phase 4B** |
| `/api/partner/bookings/:bookingId/checkout/otp/verify` | `POST` | `protectPartner`, `booking:write` | URL Param: `bookingId`, `{ "otp" }` | `200 OK` `{ "message": "Checkout OTP verified", "booking" }` | **Phase 4B** |
| `/api/partner/payments/orders` | `POST` | `protectPartner`, `payment:write` | Header: `Idempotency-Key`, Body: `{ "bookingId", "amount" }` | `200 OK` `{ "bookingId", "orderId", "amount", "currency", "receipt" }` | **Phase 4B** |
| `/api/partner/payments/verify` | `POST` | `protectPartner`, `payment:write` | `{ "bookingId", "razorpay_order_id", "razorpay_payment_id", "razorpay_signature" }` | `200 OK` `{ "message": "Payment verified", "paidAmount", "booking" }` | **Phase 4B** |
| `/api/partner/refunds/:bookingId` | `GET` | `protectPartner`, `booking:read` | URL Param: `bookingId` | `200 OK` `{ "bookingId", "status", "paymentStatus", "refund" }` | **Phase 4B** |
| `/api/partner/webhooks/subscriptions` | `POST` | `protectPartner`, `webhook:manage` | `{ "url", "events", "secretOverride" }` | `201 Created` `{ "message", "subscription": { "id", "url", "events" } }` | **Phase 4B** |
| `/api/partner/webhooks/subscriptions/:id` | `DELETE` | `protectPartner`, `webhook:manage` | URL Param: `id` | `200 OK` `{ "message": "Webhook subscription deleted" }` | **Phase 4B** |

## 8. Admin & Payouts Domain API Specification (`/api/admin` & `/api/payouts` - Phase 4C)

### Admin Domain (`/api/admin`) - Refactored to `admin.controller.js` -> `admin.service.js`
| Endpoint | Method | Auth Middleware | Request Payload | Response Success Format | Phase |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/api/admin/firebase` | `POST` | Public / System | `{ "title", "body", "userId", ... }` | `200 OK` `{ "success": true, "tokensSent", "response" }` | **Phase 4C** |
| `/api/admin/save-token-basic` | `POST` | Public | `{ "fcmToken", "userId", "deviceInfo" }` | `200 OK` `{ "success": true, "message", "token" }` | **Phase 4C** |
| `/api/admin/dashboard-stats` | `GET` | `protect`, `adminOnly` | None | `200 OK` `{ "totalUsers", "totalBookings", "revenue", ... }` | **Phase 4C** |
| `/api/admin/users/:id` | `PUT` | `protect`, `adminOnly` | User fields | `200 OK` `{ "user": { ... } }` | **Phase 4C** |
| `/api/admin/parkingspaces/:id` | `PUT` | `protect`, `adminOrHiredCaptain` | Space fields | `200 OK` `{ "success": true, "message", "space" }` | **Phase 4C** |
| `/api/admin/partners` | `POST` | `protect`, `adminOnly` | `{ "name", "code", "allowedIps", "scopes" }` | `201 Created` `{ "message", "partner", "credentials" }` | **Phase 4C** |

### Payouts Domain (`/api/payouts`) - Refactored to `payout.controller.js` -> `payout.service.js`
| Endpoint | Method | Auth Middleware | Request Payload | Response Success Format | Phase |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/api/payouts/seller/panel` | `GET` | `protect`, `sellerOnly` | Query: `startDate`, `endDate` | `200 OK` `{ "success": true, "grossRevenue", "receivedPayouts", ... }` | **Phase 4C** |
| `/api/payouts/seller/bookings` | `GET` | `protect`, `sellerOnly` | Query: `page`, `limit` | `200 OK` `{ "success": true, "bookings", "page", "pages" }` | **Phase 4C** |
| `/api/payouts/superadmin/payin-panel` | `GET` | `protect`, `superAdminOnly` | Query: `page`, `limit` | `200 OK` `{ "success": true, "sellers", "totalSellers" }` | **Phase 4C** |
| `/api/payouts/superadmin/record-payout` | `POST` | `protect`, `superAdminOnly` | `{ "sellerId", "amount", "notes" }` | `200 OK` `{ "success": true, "message", "payout" }` | **Phase 4C** |
| `/api/payouts/superadmin/weekly-preview` | `GET` | `protect`, `superAdminOnly` | None | `200 OK` `{ "success": true, "commissionPercentage", "sellersCount", ... }` | **Phase 4C** |
| `/api/payouts/superadmin/weekly-record` | `POST` | `protect`, `superAdminOnly` | `{ "payoutDate", "notes" }` | `201 Created` `{ "success": true, "message", "payoutsRecorded" }` | **Phase 4C** |


