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
**Authoritative Service Layer:** `backend/services/parking.service.js` (S1/S2: Inventory & CRUD), `backend/services/parkingMedia.service.js` (S3: Media), & `backend/services/parkingSearch.service.js` (S4: Search & Discovery)  
**Authentication Middleware:** `protect` (`backend/middleware/auth.js`)  

| Method | Route Path | Authentication | Controller Handler | Authoritative Service / Scope | Purpose |
|---|---|---|---|---|---|
| `GET` | `/:id/availability` | `protect` | `getParkingSpaceAvailability` | `parking.service.js` (Session 1) | Get space slot availability times & booking flags |
| `PATCH` | `/:id/slots` | `protect` | `updateParkingSlots` | `parking.service.js` (Session 1) | Update total spot inventory (protected against active bookings) |
| `PATCH` | `/:id/online` | `protect` | `setOnlineStatus` | `parking.service.js` (Session 1) | Toggle parking space online/offline status |
| `POST` | `/` | `protect` + `upload.array(5)` | `registerParkingSpace` | `parking.service.js` (S2) + `parkingMedia.service.js` (S3) | Register new parking space with images |
| `PUT` | `/:id` | `protect` + `upload.array(5)` | `updateParkingSpace` | `parking.service.js` (S2) + `parkingMedia.service.js` (S3) | Update parking space details & images |
| `DELETE` | `/:id` | `protect` | `deleteParkingSpace` | `parking.service.js` (Session 2) | Soft delete parking space (`isDeleted = true`) |
| `GET` | `/my-spaces` | `protect` | `getMyParkingSpaces` | `parking.service.js` (Session 2) | Get user's owned parking spaces |
| `GET` | `/:id` | Public | `getParkingSpaceById` | `parking.service.js` (Session 2) | Get parking space by ID |
| `GET` | `/` | Public | `getParkingSpaces` | `parkingSearch.service.js` (Session 4) | Search & filter parking spaces by geo, amenities, and price |

---

## 5. Auth Domain Router (`routes/auth.js` -> `/api/auth`)

**Authoritative Controller:** `backend/controllers/auth.js`  
**Authoritative Service Layer:** `backend/services/auth.service.js` (Phase 4A.1: Authentication Core)  
**Authentication Middleware:** `protect` (`backend/middleware/auth.js`)  

| Method | Route Path | Authentication | Controller Handler | Authoritative Service / Scope | Purpose |
|---|---|---|---|---|---|
| `POST` | `/register` | Public | `register` | `auth.service.js` (Phase 4A.1) | Register a new user account |
| `POST` | `/login` | Public | `login` | `auth.service.js` (Phase 4A.1) | Email/password login and JWT token generation |
| `POST` | `/google` | Public | `googleAuth` | `auth.service.js` (Phase 4A.1) | Google OAuth login/signup |
| `POST` | `/firebase-login` | Public | `firebaseLogin` | `auth.service.js` (Phase 4A.1) | Firebase ID token login/signup |
| `POST` | `/apple-login` | Public | `appleLogin` | `auth.service.js` (Phase 4A.1) | Apple ID token login/signup |
| `POST` | `/forgot-password` | Public | `forgotPassword` | `auth.service.js` (Phase 4A.1) | Trigger password reset email |
| `POST` | `/reset-password/:token` | Public | `resetPassword` | `auth.service.js` (Phase 4A.1) | Reset password with token |
| `GET` | `/verify-email/:token` | Public | `verifyEmail` | `auth.service.js` (Phase 4A.1) | Verify email address token |
| `POST` | `/send-phone-otp` | `protect` | `sendPhoneOtp` | `auth.service.js` (Phase 4A.2) | Send OTP via Bulk SMS |
| `POST` | `/verify-phone-otp` | `protect` | `verifyPhoneOtp` | `auth.service.js` (Phase 4A.2) | Verify OTP and mark phoneVerified |
| `POST` | `/send-otp-login` | Public | `sendPhoneOtpLogin` | `auth.service.js` (Phase 4A.2) | Send login OTP via Bulk SMS |
| `POST` | `/verify-phone-otp-login` | Public | `verifyPhoneOtpLogin` | `auth.service.js` (Phase 4A.2) | Verify login OTP and return JWT token |
| `GET` | `/me` | `protect` | `getMe` | `user.service.js` (Phase 4A.3) | Get logged-in user profile |
| `PATCH` | `/me` | `protect` | `updateProfile` | `user.service.js` (Phase 4A.3) | Update user profile, KYC, & address |
| `PATCH` | `/online` | `protect` | `setOnlineStatus` | `user.service.js` (Phase 4A.3) | Toggle online status |
| `DELETE` | `/delete-account` | `protect` | `deleteAccount` | `user.service.js` (Phase 4A.3) | Soft-delete account and archive snapshot |
| `POST` | `/onboarding` | `protect` (`multer`) | `onBoarding` | `user.service.js` (Phase 4A.3) | Submit Captain onboarding application |
| `GET` | `/get-onboarding` | `protect` | `getMyOnboarding` | `user.service.js` (Phase 4A.3) | Get Captain profile & review status |
| `POST` | `/onboarding/request-update` | `protect` | `requestOnboardingUpdate` | `user.service.js` (Phase 4A.3) | Submit profile update request |
| `POST` | `/onboarding/approve-update/:profileId` | `protect` / Admin | `approveUpdateRequest` | `user.service.js` (Phase 4A.3) | Approve Captain update request |
| `POST` | `/accepet-term` | `protect` | `acceptTerms` | `user.service.js` (Phase 4A.3) | Accept platform terms & conditions |

---

## 6. Partner / Provider Integration Routes (`/api/partner` – Phase 4B Scope)

| HTTP Method | Route Path | Middleware / Scopes | Controller Method (`partner.js`) | Extracted Service (`partner.service.js`) | Purpose |
|---|---|---|---|---|---|
| `POST` | `/auth/token` | Public | `issuePartnerToken` | `partnerAuth.js` (Middleware) | Exchange API Key & Secret for Partner Bearer Token |
| `GET` | `/health` | `protectPartner` | `partnerHealth` | `partner.service.js` | Partner API health check |
| `GET` | `/parking/spaces` | `protectPartner`, `inventory:read` | `getPartnerParkingSpaces` | `partner.service.js` | List parking spaces near coordinates |
| `GET` | `/parking/spaces/:spaceId` | `protectPartner`, `inventory:read` | `getPartnerParkingSpaceById` | `partner.service.js` | Get single space details & live availability |
| `GET` | `/parking/spaces/:spaceId/availability` | `protectPartner`, `inventory:read` | `getPartnerParkingAvailability` | `partner.service.js` | Check availability for time interval |
| `POST` | `/bookings/quote` | `protectPartner`, `booking:write` | `quotePartnerBooking` | `partner.service.js` | Quote price and check availability for interval |
| `POST` | `/bookings` | `protectPartner`, `booking:write` | `createPartnerBooking` | `partner.service.js` | Create partner reservation (with idempotency) |
| `GET` | `/bookings` | `protectPartner`, `booking:read` | `listPartnerBookings` | `partner.service.js` | List bookings created by partner |
| `GET` | `/bookings/:bookingId` | `protectPartner`, `booking:read` | `getPartnerBookingById` | `partner.service.js` | Retrieve partner booking details |
| `POST` | `/bookings/:bookingId/cancel` | `protectPartner`, `booking:write` | `cancelPartnerBooking` | `partner.service.js` | Cancel booking & calculate tiered refund |
| `POST` | `/bookings/:bookingId/extend` | `protectPartner`, `booking:write` | `extendPartnerBooking` | `partner.service.js` | Extend active booking duration |
| `POST` | `/bookings/:bookingId/checkin/otp/generate` | `protectPartner`, `booking:write` | `generatePartnerCheckinOtp` | `partner.service.js` | Generate 6-digit check-in OTP |
| `POST` | `/bookings/:bookingId/checkin/otp/verify` | `protectPartner`, `booking:write` | `verifyPartnerCheckinOtp` | `partner.service.js` | Verify check-in OTP & activate booking |
| `POST` | `/bookings/:bookingId/checkout/otp/generate` | `protectPartner`, `booking:write` | `generatePartnerCheckoutOtp` | `partner.service.js` | Generate 6-digit checkout OTP |
| `POST` | `/bookings/:bookingId/checkout/otp/verify` | `protectPartner`, `booking:write` | `verifyPartnerCheckoutOtp` | `partner.service.js` | Verify checkout OTP & complete booking |
| `POST` | `/payments/orders` | `protectPartner`, `payment:write` | `createPartnerPaymentOrder` | `partner.service.js` | Create Razorpay order (with idempotency) |
| `POST` | `/payments/verify` | `protectPartner`, `payment:write` | `verifyPartnerPayment` | `partner.service.js` | Verify Razorpay HMAC signature & update payment |
| `GET` | `/refunds/:bookingId` | `protectPartner`, `booking:read` | `getPartnerRefundByBooking` | `partner.service.js` | Check refund details for cancelled booking |
| `POST` | `/webhooks/subscriptions` | `protectPartner`, `webhook:manage` | `createPartnerWebhookSubscription` | `partner.service.js` | Subscribe to webhook events (`*` or specific) |
| `DELETE` | `/webhooks/subscriptions/:id` | `protectPartner`, `webhook:manage` | `deletePartnerWebhookSubscription` | `partner.service.js` | Delete webhook event subscription |

---

## 7. Admin & Payouts Routers (Phase 4C Restructuring)
- **`routes/admin.js`** (`/api/admin`): 36 Admin endpoints refactored to declarative routing delegating to `controllers/admin.controller.js` -> `services/admin.service.js` (push notifications, user/captain/booking/space moderation, system settings, dashboard MongoDB aggregation statistics, B2B partner client credentials).
- **`routes/payout.routes.js`** (`/api/payouts`): 7 Payout endpoints refactored to delegate to `controllers/payout.controller.js` -> `services/payout.service.js` (seller revenue panel, completed bookings payout ledger, SuperAdmin weekly payout previews, batch settlement recording).
