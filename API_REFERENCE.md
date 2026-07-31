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
| `/api/parking` | `POST` | Auth | `multipart/form-data` (photos + fields) | `201 Created` `{ "parkingSpace" }` | Session 2/3 |
| `/api/parking/:id` | `PUT` | Auth (Owner) | `multipart/form-data` (photos + fields) | `200 OK` `{ "parkingSpace" }` | Session 2/3 |
| `/api/parking/:id` | `DELETE` | Auth (Owner) | URL Param: `id` | `200 OK` `{ "message": "Parking space removed successfully" }` | Session 2 |
| `/api/parking/my-spaces` | `GET` | Auth | None | `200 OK` `[ { "parkingSpace" }, ... ]` | Session 2 |
| `/api/parking/:id` | `GET` | Public | URL Param: `id` | `200 OK` `{ "parkingSpace" }` | Session 2 |
| `/api/parking` | `GET` | Public | Query: `latitude`, `longitude`, `vehicleType`, `radius` | `200 OK` `[ { "parkingSpace" }, ... ]` | Session 4 |
