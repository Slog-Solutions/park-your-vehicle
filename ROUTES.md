# Enterprise Routing Architecture (`ROUTES.md`)

This document catalogs the HTTP API routes and routing structure for the `ParkYourVehicle` backend. Every router is a thin, declarative module that binds HTTP paths and Express middleware to controller handlers without embedding inline business logic.

---

## 1. Routing Governance

- **Declarative Only:** Route files (`routes/*.js`) must only contain route declarations, authentication middleware bindings (`protect`, `superAdminOnly`, `authorize`), and controller delegations.
- **Order of Specificity:** Static paths (e.g., `/overdue`, `/my-bookings`) must be registered **before** parameterized paths (e.g., `/:id`) to prevent Express routing collisions.
- **Middleware Safety:** Every protected route must explicitly attach `protect` from `middleware/auth.js`.

---

## 2. Booking Routes (`routes/booking.js`)
**Base URL:** `/api/booking`  
**Controller:** `controllers/booking.js` -> delegates to `services/booking.service.js`

| Method | Route Path | Authentication | Controller Handler | Purpose |
|---|---|---|---|---|
| `POST` | `/hold-slot` | `protect` (User) | `holdSlot` | Reserve a parking slot temporarily (hold window) |
| `DELETE` | `/hold-slot/:id` | `protect` (User) | `releaseSlot` | Release a held slot before timer expires |
| `GET` | `/overdue` | `protect` (User/Admin) | `getOverdueBookings` | Get list of overdue parking bookings |
| `POST` | `/` | `protect` (User) | `createBooking` | Create standard app booking |
| `POST` | `/seller/walk-in` | `protect` (Seller) | `createSellerWalkInBooking` | Create walk-in booking at parking site |
| `POST` | `/seller/:id/otp/send` | `protect` (Seller) | `sendSellerCheckinOtp` | Dispatch SMS check-in OTP to customer |
| `POST` | `/seller/:id/checkout-otp/send` | `protect` (Seller) | `sendSellerCheckoutOtp` | Dispatch SMS check-out OTP to customer |
| `GET` | `/seller/:id/checkout-readiness` | `protect` (Seller) | `getSellerCheckoutReadiness` | Verify if booking is ready for checkout |
| `GET` | `/my-bookings` | `protect` (User) | `getMyBookings` | Get logged-in user's bookings |
| `GET` | `/provider-bookings` | `protect` (Provider) | `getProviderBookings` | Get seller/provider parking bookings |
| `PUT` | `/status` | `protect` | `updateBookingStatus` | Update booking status (`confirmed`, `cancelled`, etc.) |
| `POST` | `/:id/otp` | `protect` | `generateOTP` | Generate entry/exit verification OTP |
| `POST` | `/verify-otp` | `protect` | `verifyOTP` | Verify check-in OTP & start timer |
| `POST` | `/verify-second-otp` | `protect` | `verifySecondOtp` | Verify check-out OTP & mark completed |
| `PUT` | `/extend` | `protect` (User) | `extendBooking` | Extend booking duration & calculate additional fee |
| `GET` | `/pass/my-passes` | `protect` (User) | `getMyAllPasses` | Get all active user subscription passes |
| `GET` | `/pass/details/:id` | `protect` (User) | `getMyPassDetails` | Get subscription pass details |
| `GET` | `/pass/provider-bookings` | `protect` (Provider) | `getProviderPassBookings` | Get provider active pass bookings |
| `GET` | `/pass/provider-history` | `protect` (Provider) | `getPassHistory` | Get provider pass checkin history |
| `POST` | `/pass/checkin` | `protect` (Provider) | `passCheckin` | Perform pass entry scan |
| `POST` | `/pass/checkout` | `protect` (Provider) | `passCheckOut` | Perform pass exit scan |
| `GET` | `/:id` | `protect` | `getBookingById` | Get full booking details by ID |
| `DELETE` | `/:id` | `protect` (Admin) | `deleteById` | Admin delete booking |

---

## 3. Payment Routes (`routes/payment.js`)
**Base URL:** `/api/payment`  
**Controller:** `controllers/payment.controller.js` -> delegates to `services/payment.service.js` & `services/refund.service.js`

| Method | Route Path | Authentication | Controller Handler | Purpose |
|---|---|---|---|---|
| `POST` | `/webhook` | Public (HMAC Verified) | `handleWebhook` | Process Razorpay payment & refund webhooks |
| `POST` | `/create-qr` | `protect` | `createQr` | Create checkout QR code |
| `POST` | `/initiate-payment` | `protect` | `initiatePayment` | Create Razorpay order |
| `POST` | `/verify-payment` | `protect` | `verifyPayment` | Verify HMAC signature & confirm payment |
| `POST` | `/cash-payment/:bookingId` | `protect` (Seller) | `cashPayment` | Record on-site cash payment |
| `GET` | `/details` | `protect` | `getPaymentDetails` | Get payment summary |
| `GET` | `/admin/payments` | `protect` + `superAdminOnly` | `getAdminPayments` | Admin payment pagination & search |
| `GET` | `/invoice/:bookingId` | `protect` | `getInvoice` | Download PDF invoice |

---

## 4. Parking Domain Router (`routes/parking.js` -> `/api/parking`)

**Authoritative Controller:** `backend/controllers/parking.js`  
**Authoritative Service Layer:** `backend/services/parking.service.js` (Session 1: Inventory, Capacity, Availability)  
**Authentication Middleware:** `protect` (`backend/middleware/auth.js`)  

| Method | Route Path | Authentication | Controller Handler | Authoritative Service / Scope | Purpose |
|---|---|---|---|---|---|
| `GET` | `/:id/availability` | `protect` | `getParkingSpaceAvailability` | `parking.service.js` (Session 1) | Get space slot availability times & booking flags |
| `PATCH` | `/:id/slots` | `protect` | `updateParkingSlots` | `parking.service.js` (Session 1) | Update total spot inventory (protected against active bookings) |
| `PATCH` | `/:id/online` | `protect` | `setOnlineStatus` | `parking.service.js` (Session 1) | Toggle parking space online/offline status |
| `POST` | `/` | `protect` + `upload.array(5)` | `registerParkingSpace` | Pending Session 2/3 | Register new parking space with images |
| `PUT` | `/:id` | `protect` + `upload.array(5)` | `updateParkingSpace` | Pending Session 2/3 | Update parking space details & images |
| `DELETE` | `/:id` | `protect` | `deleteParkingSpace` | Pending Session 2 | Soft delete parking space (`isDeleted = true`) |
| `GET` | `/my-spaces` | `protect` | `getMyParkingSpaces` | Pending Session 2 | Get user's owned parking spaces |
| `GET` | `/:id` | Public | `getParkingSpaceById` | Pending Session 2 | Get parking space by ID |
| `GET` | `/` | Public | `getParkingSpaces` | Pending Session 4 | Search & filter parking spaces |

---

## 5. Other System Routers
- **`routes/user.js`** (`/api/user`): User profile and authentication (Pending Phase 4).
- **`routes/admin.js`** (`/api/admin`): SuperAdmin system dashboards (Pending Phase 4).
