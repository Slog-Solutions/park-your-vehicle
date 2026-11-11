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
- **Primary Responsibility:** Authoritative owner of parking space inventory rules, slot capacity overrides, online/offline gating, availability mapping, and Parking CRUD lifecycle (Sessions 1 & 2 scope).
- **Core Public Methods:**
  - `getApplicableSpots(parking, date)`: Calculates applicable total spots based on date range or day-of-week overrides.
  - `getParkingSpaceAvailability(spaceId)`: Retrieves live slot availability array and flattens slot schedules.
  - `setOnlineStatus({ id, user, isOnline, protocol, host })` — Verifies owner authorization and toggles parking space `isOnline` state.
  - `updateParkingSlots({ id, user, totalSpots, protocol, host })` — Validates total spot inventory against active future bookings in `BookedSlot` and updates capacity.
  - `registerParkingSpace({ userId, body, photos, protocol, host })` — Registers a new parking space with validation for vehicle spots, hourly pricing slabs, coordinates, amenities, duration registration, and pricing/slot overrides.
  - `updateParkingSpace({ id, user, body, newPhotos, protocol, host })` — Updates existing parking space details, handles duration extensions, type switches, and override schedules.
  - `deleteParkingSpace({ id, user })` — Performs soft deletion (`isDeleted: true`, `deletedAt: new Date()`) on a parking space owned by the user.
  - `getParkingSpaceById({ id, protocol, host })` — Retrieves single parking space by ID with live availability calculation and photo URL normalization.
  - `getMyParkingSpaces({ user, query, protocol, host })` — Lists spaces owned by the provider with date/time range availability filtering.
- **Dependencies:** `ParkingSpace`, `BookedSlot`, `SystemConfig`, `availabilityService`, `parkingMedia.service.js`.

---

### D.2 Parking Media Domain (`services/parkingMedia.service.js`)
- **Primary Responsibility:** Authoritative owner of all media and photo capabilities for Parking Domain (Session 3 scope: Multer request processing, image validation, buffer handling, Cloudinary upload/delete, URL normalization).
- **Core Public Methods:**
  - `processUploadedPhotos(req)`: Orchestrates upload of `req.files` (memory buffer or local file path) to Cloudinary or falls back to local `/uploads` URL.
  - `uploadBufferToCloudinary(buffer, originalName, folder)`: Streams image buffer to Cloudinary `upload_stream`.
  - `uploadFilePathToCloudinary(filePath, originalName, folder)`: Uploads local disk image path to Cloudinary.
  - `deletePhotoFromCloudinary(photoUrlOrPublicId)`: Deletes an image asset from Cloudinary given URL or public_id.
  - `deleteParkingSpaceMedia(photos)`: Performs batch Cloudinary cleanup for photos of a deleted parking space.
  - `normalizePhotoUrls(photos, protocol, host)`: Single source of truth for formatting image URLs in API response payloads.
### D.3 Parking Search & Discovery Domain (`services/parkingSearch.service.js`)
- **Primary Responsibility:** Authoritative owner of parking search, geospatial discovery, attribute filtering, rating aggregation, pricing slab overrides, and sorting (Session 4 scope).
- **Core Public Methods:**
  - `getParkingSpaces({ query, protocol, host })`: Executes public discovery search with optional geospatial (`$near`), amenities, discount/offer, pink parking, and parking type filters; enriches spaces with batch rating aggregation (`Rating.aggregate`), slot/pricing overrides, and vehicle availability.
  - `getApplicablePricing(parking, date)`: Computes applicable pricing slab override based on date range or day-of-week override schedules.
- **Dependencies:** `ParkingSpace`, `Rating`, `SystemConfig`, `availabilityService`, `parkingService.getApplicableSpots`, `parkingMedia.service.js`.
- **Consumers:** `backend/controllers/parking.js` (`getParkingSpaces`).
- **Future Extension Points:** Caching search results (e.g., Redis for frequent bounding-box or lat/lng queries), personalized recommendation ranking, and full-text search across amenities and space names.

### E. Authentication & OTP Domain (`services/auth.service.js`)
- **Primary Responsibility:** Authoritative owner of user registration, login, OAuth/Social authentication (Google, Firebase, Apple), password reset flows, email verification, role selection, and OTP phone verification/login (Phase 4A.1 & 4A.2 scope).
- **Core Public Methods (Phase 4A.1 - Auth Core):**
  - `generateToken(user)`: Centralized helper for generating `1y` JWT access tokens.
  - `register({ name, email, password })`: Creates new user account and initializes captain application flag.
  - `login({ email, password })`: Authenticates email/password credentials, verifies account status (deleted/disabled), restores status if eligible, and returns JWT token and payload.
  - `googleAuth({ credential })`: Verifies Google OAuth ID token via `OAuth2Client` and finds or creates verified user.
  - `firebaseLogin({ token })`: Verifies Firebase ID token via `admin.auth()` and finds or creates verified user.
  - `appleLogin({ identityToken, email, fullName })`: Decodes Apple token header, fetches Apple public JWKs, converts to PEM, verifies JWT signature, and finds or creates user.
  - `forgotPassword({ email })`: Generates `sha256` hashed reset token with 10-minute expiration and sends reset email.
  - `resetPassword({ token, password })`: Verifies unexpired reset token and updates user password.
  - `verifyEmail({ token })`: Verifies email token, sets `isVerified = true`, and returns JWT token.
  - `resendVerification({ email })`: Generates new 24-hour verification token and sends email.
  - `selectRole({ userId, role })`: Permanently sets user role to `buyer` or `seller`.
- **Core Public Methods (Phase 4A.2 - OTP Domain):**
  - `sendPhoneOtp({ phone })`: Normalizes phone prefix (`+91`), generates 60-second numeric OTP, stores in DB, and dispatches via Bulk SMS.
  - `verifyPhoneOtp({ phone, code })`: Validates OTP code/expiration and marks user `phoneVerified = true`.
  - `sendPhoneOtpLogin({ phone })`: Finds or creates user by phone number, sets 60-second OTP, and dispatches SMS.
  - `verifyPhoneOtpLogin({ phone, code, name })`: Validates OTP code, marks `phoneVerified = true` & `isVerified = true`, updates user name if provided, and returns JWT token.
- **Dependencies:** `User` model, `google-auth-library`, `firebase-admin`, `jwk-to-pem`, `axios`, `email.js` utility, `sendBulkSms.js` utility.
- **Consumers:** `backend/controllers/auth.js`.

---

### F. Availability & Capacity Services (`services/availabilityService.js`, `services/inventoryService.js`)
- **Primary Responsibility:** Single source of truth for dynamic parking slot occupancy and vehicle-type availability.
- **Core Public Methods:**
  - `getAvailability(parkingSpaceId, opts)`: Derives real-time free spots by subtracting active reservations (`Reservation`, `Booking`) from total capacity.
  - `getCapacity(parkingSpaceId, vehicleType)`: Resolves total physical or configured capacity for a space.

---

### E. Lock Service (`services/lockService.js`)
- **Primary Responsibility:** Prevents race conditions during slot booking and checkout via mutex locking.
- **Core Public Methods:**
  - `withLock(lockKey, timeoutMs, fn)`: Acquires an exclusive lock for `lockKey` before executing `fn`.

### G. User Profile & Captain Onboarding Domain (`services/user.service.js`)
- **Primary Responsibility:** Authoritative owner of user profile management (`getMe`, `updateProfile`), online status toggling, account soft-deletion with historical snapshots (`DeletedUser`), terms acceptance, and Captain (seller) onboarding lifecycle (`CaptainProfile`, KYC, document uploads via Cloudinary, agreement emails).
- **Core Public Methods (Phase 4A.3 - Profile Scope):**
  - `getMe({ userId })`: Fetches user profile without password and checks/restores disabled status if eligible (`checkAndRestoreStatus`).
  - `updateProfile({ userId, body })`: Updates name/alias, bio, Aadhar number, KYC (`drivingLicense` / `digilocker`), and address (`userAddressStatus`).
  - `setOnlineStatus({ user, online })`: Toggles boolean `onlineStatus` on user profile.
  - `deleteAccount({ userId })`: Fetches user and bookings, archives snapshot in `DeletedUser`, and soft-deletes user (`isDeletedAccount = true`).
  - `onBoarding({ userId, files, body })`: Validates Aadhar/profile images, uploads buffers via `uploadBuffer`, creates `CaptainProfile`, sends seller agreement email via `sendAgreementMail`, and sets `isCaptain = true; onBoarding = true`.
  - `getMyOnboarding({ userId })`: Fetches seller's `CaptainProfile` with populated approver details.
  - `requestOnboardingUpdate({ userId, body })`: Compares profile changes and records `updateRequest` (`status: "pending"`).
  - `approveUpdateRequest({ profileId })`: Applies pending requested changes to `CaptainProfile` and marks `updateRequest` `"approved"`.
  - `acceptTerms({ userId })`: Records terms acceptance timestamp (`termsAccepted = true`).
- **Dependencies:** `User`, `CaptainProfile`, `Booking`, `DeletedUser` models, `uploadBuffer` utility, `sendAgreementMail` utility.
- **Consumers:** `backend/controllers/auth.js`.

---

### H. Partner / Provider Integration Domain (`services/partner.service.js`)
- **Primary Responsibility:** Authoritative owner of B2B partner API capabilities, idempotency execution (`runWithIdempotency`), synthetic customer provisioning (`ensurePartnerCustomer`), price quote computations, Razorpay order creation/HMAC-SHA256 signature verification, check-in/checkout OTP lifecycle for partner bookings, and asynchronous HMAC-signed webhook event dispatching (`emitPartnerWebhook`).
- **Core Public Methods (Phase 4B Scope):**
  - `partnerHealth({ partner })`: Returns service health status and partner code.
  - `getPartnerParkingSpaces(...)` / `getPartnerParkingSpaceById(...)` / `getPartnerParkingAvailability(...)`: Geo-near discovery and real-time availability checks via `availabilityService`.
  - `quotePartnerBooking(...)`: Computes price quotes and capacity checks for partner booking requests.
  - `createPartnerBooking(...)`: Idempotently creates partner reservations (`Booking` and `BookedSlot`), auto-provisions user accounts, and emits `booking.created` webhook.
  - `listPartnerBookings(...)` / `getPartnerBookingById(...)`: Lists and retrieves partner-attributed bookings.
  - `cancelPartnerBooking(...)`: Validates advance notice window, computes tiered refund percentages, cancels bookings, and emits `booking.cancelled` webhook.
  - `extendPartnerBooking(...)`: Checks capacity conflicts and extends booking `endTime`.
  - `generatePartnerCheckinOtp(...)` / `verifyPartnerCheckinOtp(...)`: Generates and verifies 6-digit check-in OTP codes to activate bookings.
  - `generatePartnerCheckoutOtp(...)` / `verifyPartnerCheckoutOtp(...)`: Generates and verifies 6-digit checkout OTP codes to complete bookings and emits `booking.completed` webhook.
  - `createPartnerPaymentOrder(...)` / `verifyPartnerPayment(...)`: Wraps Razorpay order creation and HMAC-SHA256 payment signature verification, updates booking payment state, and emits `payment.verified` webhook.
  - `getPartnerRefundByBooking(...)`: Retrieves refund details for cancelled bookings.
  - `createPartnerWebhookSubscription(...)` / `deletePartnerWebhookSubscription(...)`: Manages partner webhook subscriptions.
- **Dependencies:** `PartnerClient`, `PartnerIdempotency`, `PartnerWebhookSubscription`, `Booking`, `BookedSlot`, `ParkingSpace`, `User` models, `availabilityService.js`, `razorpay` SDK, `axios`.
- **Consumers:** `backend/controllers/partner.js`.

---

### I. Admin Domain (`services/admin.service.js`)
- **Primary Responsibility:** Authoritative owner of SuperAdmin and Admin domain business logic, MongoDB aggregation pipelines (`getDashboardStatistics`, `getLocationsStats`), user/captain account moderation, booking and parking space bulk operations, platform settings (`SystemConfig`), push notification dispatching, and B2B partner client registration/rotation.
- **Core Public Methods (Phase 4C Scope):**
  - `sendPushNotification(body)` / `saveFcmToken(body, ip)` / `saveAndroidDeviceToken(body, ip)` / `debugDeviceTokens(query)`: Notification & token management.
  - `executeSeeder()`: Database seed execution for development environments.
  - `getAllUsers()` / `getUsersPaginated(query)` / `updateUser({ id, body })` / `setUserVerified({ id, body })` / `deleteUser(id)` / `deleteUsersBulk(ids)`: Comprehensive Admin user CRUD & bulk moderation.
  - `requestUserDisable({ id, body, user })` / `getSuspiciousUsers()` / `approveUserDisable({ id })` / `rejectUserDisable({ id })`: Two-step user disabling workflow.
  - `getCaptainApplications({ query, user })` / `getAdminUsers({ query, user })`: SuperAdmin listings for captain applications and admin accounts.
  - `getSettings()` / `updateSettings(body)`: Platform configuration management (`SystemConfig`).
  - `getLocationsStats()` / `getDashboardStatistics()`: Complex MongoDB aggregation pipelines for revenue, bookings, user signups, and occupancy statistics.
  - `getBookingsPaginated()` / `updateBooking(...)` / `setBookingStatus(...)` / `deleteBooking(id)` / `deleteBookingsBulk(ids)`: Admin booking moderation.
  - `getParkingSpacesPaginated()` / `updateParkingSpace(...)` / `setParkingSpaceStatus(...)` / `deleteParkingSpace(id)` / `deleteParkingSpacesBulk(ids)`: Admin parking space moderation (auto-triggers FCM notifications and emails when status changes).
  - `getDebugInfo()`: System entity counts.
  - `registerPartnerClient(body)` / `getPartnerClients()` / `updatePartnerClient({ id, body })` / `rotatePartnerClientSecret(id)`: B2B partner client credential generation and secret rotation.
- **Dependencies:** `User`, `Booking`, `ParkingSpace`, `SystemConfig`, `PartnerClient`, `UserToken`, `DeviceToken` models, `NotificationService`, `seeder()`, `sendParkStatusMail`.
- **Consumers:** `backend/controllers/admin.controller.js`.

---

### J. Payouts Domain (`services/payout.service.js`)
- **Primary Responsibility:** Authoritative owner of seller payout accounting, revenue aggregations, platform commission holding calculations, weekly payout previews, and SuperAdmin settlement recording (`PayoutSettlement`).
- **Core Public Methods (Phase 4C Scope):**
  - `getSellerPayoutPanel({ user, query })`: Summarizes seller gross revenue, received payouts, and pending balance.
  - `getSellerBookingsPayouts({ user })`: Paginated completed bookings for seller's spaces with commission deduction details.
  - `getSuperAdminPayInPanel({ query })` / `getSuperAdminSellerPayInDetails({ sellerId, query })`: SuperAdmin ledger views for seller payouts and pending balances.
  - `recordSellerPayout({ user, body })`: Manual SuperAdmin payout recording for a seller.
  - `previewWeeklySellerPayouts({ query })`: Previews net payable amounts after platform commission.
  - `recordWeeklySellerPayouts({ user, body })`: Batch inserts weekly payout settlements (`PayoutSettlement`) for all payable sellers.
- **Dependencies:** `Booking`, `ParkingSpace`, `PayoutSettlement`, `User` models.
- **Consumers:** `backend/controllers/payout.controller.js`.

---

## 3. Supporting & Integration Services
- **`services/NotificationService.js`**: Push notifications and email alerts.
- **`modules/bookingchat/bookingChat.service.js`**: Customer-seller live chat management for active bookings.
