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
6. **URL Normalization:** Normalizes photo paths via `parkingMediaService.normalizePhotoUrls(photos, protocol, host)` and returns HTTP `200 OK`.

---

## 6. Walkthrough Flow E: Parking Space Registration & Media Upload (`POST /api/parking` and `PUT /api/parking/:id`)

1. **Request Reception:** Provider submits `POST /api/parking` with `multipart/form-data` payload containing fields and up to 5 image files (`photos`).
2. **Authentication & Multer Middleware:** `protect` validates JWT; `upload.array('photos', 5)` parses files into memory buffers (`req.files`).
3. **Media Processing:** `parkingController.registerParkingSpace` calls `parkingMediaService.processUploadedPhotos(req)`:
   - Streams buffers/files to Cloudinary via `uploadBufferToCloudinary` / `uploadFilePathToCloudinary`.
   - On error, falls back to accessible local disk `/uploads/filename` URL without failing the request.
4. **Service Layer Delegation:** Passes validated payload and resolved `photos` URL array to `parkingService.registerParkingSpace({ userId, body, photos, protocol, host })`.
5. **Business Validation:** `parkingService.registerParkingSpace`:
   - Validates total spots, coordinates, vehicle type spots, and hourly pricing slabs.
6. **Persistence & Response:** Saves `ParkingSpace` document, normalizes response photo URLs via `parkingMediaService.normalizePhotoUrls`, and returns HTTP `201 Created`.

---

## 7. Walkthrough Flow F: Parking Search & Discovery (`GET /api/parking`)

1. **Request Reception:** Client submits public discovery request `GET /api/parking` with optional query parameters (`lat`, `lng`, `radius`, `startTime`, `endTime`, `onlyAvailable`, `rating`, `amenities`, `minPrice`, `maxPrice`, `minDiscount`, `hasOffer`, `pinkParkingOnly`, `parkingType`, `vehicleType`).
2. **Controller Delegation:** `parkingController.getParkingSpaces` delegates query processing to `parkingSearchService.getParkingSpaces({ query: req.query, protocol, host })`.
3. **Geospatial & Attribute Filtering:**
   - Constructs MongoDB filter query (`isDeleted: { $ne: true }, isOnline: true`).
   - For coordinates (`lat`, `lng`), executes MongoDB `$near` spherical query up to `radius` (default 5000m).
   - Filters by `amenities`, `discount`, `hasOffer`, `pinkParking`, and `parkingType`.
   - Validates time window (`startTime`, `endTime`) and filters out expired or non-overlapping duration registrations.
4. **Rating Aggregation:**
   - Aggregates review scores in batch across matched space IDs (`Rating.aggregate`) to compute `avgRating` and `totalReviews`.
5. **Availability & Pricing Enrichment:**
   - Computes slot count overrides (`getApplicableSpots`) per space for the target search date.
   - Computes batch availability across spaces via `availabilityService.getAvailabilityForSpaces(adjustedSpaces, { start, end, config })`.
   - Computes pricing slab overrides via `getApplicablePricing(p, checkDateForOverrides)` and sets `dynamicTotalSpots = appliedSpots`.
   - Maps vehicle availability (`twoWheeler`, `fourWheeler`, `heavyWheeler`) and normalizes photo URLs via `parkingMediaService.normalizePhotoUrls`.
6. **In-Memory Filtering & Sorting:**
   - Applies post-query filters: price slab bounds (`minPrice`, `maxPrice`), availability requirement (`onlyAvailable === 'true'`), and rating threshold (`rating`).
   - Sorts results by `createdAt` descending and returns HTTP `200 OK` JSON array.

---

## 8. Walkthrough Flow G: Authentication Core (`POST /api/auth/login`)

1. **Request Reception & Validation:** Client sends credentials `{ "email", "password" }` to `POST /api/auth/login`. Route middleware executes `express-validator` checks (`isEmail`, `exists`).
2. **Controller Delegation:** `authController.login` checks `validationResult(req)` and delegates business logic to `authService.login({ email, password })`.
3. **User Lookup & Status Enforcement:**
   - Queries `User.findOne({ email })`.
   - If user has `isDeletedAccount = true`, throws HTTP `403 Forbidden` (`"Account has been deleted. Contact support."`).
   - Compares hashed password using `user.comparePassword(password)`. If mismatch or user not found, throws HTTP `401 Unauthorized` (`"Invalid credentials"`).
4. **Status Restoration:**
   - Evaluates `user.checkAndRestoreStatus()`. If disabled status has expired or been restored, persists changes via `user.save()`.
5. **Token Generation & Response Formatting:**
   - Generates JWT access token via `generateToken(user)` with a standard `1y` expiration and payload `{ id, isAdmin, isCaptain, isSuperAdmin }`.
   - Returns HTTP `200 OK` JSON containing `token` and safe user profile payload (`id`, `name`, `email`, `isVerified`, `isSuperAdmin`, `onBoarding`, `userAddressStatus`, `termsAccepted`, `isActive`, `disabledAt`, `disabledUntil`, `disableReason`, `isAdharNumberGiven`, `role`).

---

## 9. Walkthrough Flow H: OTP Phone Login (`POST /api/auth/send-otp-login` & `/api/auth/verify-phone-otp-login`)

1. **Send OTP Request (`POST /api/auth/send-otp-login`):**
   - Client submits `{ "phone": "9876543210" }`.
   - Controller delegates to `authService.sendPhoneOtpLogin({ phone })`.
   - Normalizes phone prefix: if `!phone.startsWith("+")`, prepends `+91`.
   - Queries `User.findOne({ phone })`. If user does not exist, creates record `User.create({ phone })`.
   - Generates 6-digit random number and sets `user.otp = otp; user.otpExpire = Date.now() + 60 * 1000`.
   - Saves user and calls `sendBulkSms(phone.replace("+91", ""), otp)`.
   - Returns HTTP `200 OK` `{ "message": "OTP sent via Bulk SMS" }`.
2. **Verify OTP & Login (`POST /api/auth/verify-phone-otp-login`):**
   - Client submits `{ "phone": "9876543210", "code": "123456", "name": "John Doe" }`.
   - Controller delegates to `authService.verifyPhoneOtpLogin({ phone, code, name })`.
   - Normalizes phone prefix to `+91` and queries `User.findOne({ phone })`.
   - Validates code match `user.otp === code`. If mismatch or missing user, throws HTTP `400 Bad Request` (`"Invalid OTP"`).
   - Generates `1y` JWT access token via `generateToken(user)` and returns HTTP `200 OK` `{ "message": "Login successful", "token", "user" }`.

---

## 10. Walkthrough Flow I: Captain (Seller) Onboarding & Profile Updates (`POST /api/auth/onboarding` & `PATCH /api/auth/me`)

1. **Submit Captain Onboarding (`POST /api/auth/onboarding`):**
   - Authenticated user submits `multipart/form-data` with files (`aadharFront`, `aadharBack`, `picture`) and form fields (`aadharNumber`, `businessType`, `acceptedTerms`, `addressAsPerAadhar`, `parkName`, `address`, `bankDetails`).
   - Controller delegates to `userService.onBoarding({ userId, files, body })`.
   - Checks duplicate submission via `CaptainProfile.findOne({ user: userId })`. If existing, throws HTTP `400 Bad Request`.
   - Validates required images and body fields, safely parsing JSON strings for `address` and `addressAsPerAadhar`.
   - Uploads file buffers via `uploadBuffer(buffer, folder)` to Cloudinary (`parkfinder/aadhar` and `parkfinder/profile`).
   - Creates `CaptainProfile` document with `onboardingStatus: "submitted"`.
   - Dispatches seller agreement email via `sendAgreementMail` with PDF link.
   - Updates user document: `User.findByIdAndUpdate(userId, { onBoarding: true, isCaptain: true })`.
   - Returns HTTP `201 Created` `{ "success": true, "message": "Onboarding submitted successfully", "profile", "user" }`.
2. **Update User Profile (`PATCH /api/auth/me`):**
   - Authenticated user submits JSON payload (`name`, `bio`, `adharNumber`, `kycMethod`, `kycData`, `userAddress`).
   - Controller delegates to `userService.updateProfile({ userId, body })`.
   - Validates Aadhar number format and KYC method (`drivingLicense` / `digilocker`).
   - Updates user address fields (`fullAddress`, `city`, `state`, `pincode`) and automatically sets `userAddressStatus = true` when all 4 address fields are present.
   - Saves changes via `user.save()` and returns HTTP `200 OK` user object without password.

---

## 11. Walkthrough Flow J: B2B Partner Booking & Idempotency Execution (`POST /api/partner/bookings`)

1. **Idempotency Key Verification (`POST /api/partner/bookings`):**
   - Authenticated Partner Client sends request with `Idempotency-Key` header and payload (`parkingSpaceId`, `startTime`, `endTime`, `customer`, etc.).
   - Controller delegates to `partnerService.createPartnerBooking({ partner, idempotencyKey, body })`.
   - `runWithIdempotency` checks if an entry exists in `PartnerIdempotency` for `(partnerClient, route: 'partner.booking.create', key)`.
   - If key exists with matching `requestHash`, returns cached replay response (`replay: true`). If hash differs, throws HTTP `409 Conflict`.
2. **Capacity Validation & Customer Provisioning:**
   - Validates space exists and checks `computeBookedCount(spaceId, startTime, endTime)` via `availabilityService`. If slots are exhausted (`overlappingCount >= totalSpots`), returns `400 Bad Request`.
   - Resolves customer via `ensurePartnerCustomer(partnerCode, customer)`, creating a new verified user account if email is not found.
3. **Reservation & Webhook Dispatch:**
   - Creates `Booking` (`status: 'accepted', paymentStatus: 'pending'`, tagged with `partnerClient`, `vendorBookingRef`, and `idempotencyKey`) and `BookedSlot`.
   - Dispatches asynchronous webhook `'booking.created'` to partner's active `PartnerWebhookSubscription` endpoints via `emitPartnerWebhook` (HMAC-SHA256 signature in `'x-partner-signature'` header).
   - Returns HTTP `201 Created` with serialized booking and quote object.

---

## 12. Walkthrough Flow K: Partner Payment Verification & Webhook Dispatch (`POST /api/partner/payments/verify`)

1. **Signature Verification (`POST /api/partner/payments/verify`):**
   - Client submits `{ "bookingId", "razorpay_order_id", "razorpay_payment_id", "razorpay_signature", "fine", "extend" }`.
   - Controller delegates to `partnerService.verifyPartnerPayment({ partner, body })`.
   - Computes expected HMAC SHA-256 signature using `RAZORPAY_KEY_SECRET`. Throws `400 Bad Request` (`"Invalid payment signature"`) if signature mismatch.
2. **Payment Processing & Extensions:**
   - Fetches paid amount from Razorpay API (`razorpay.payments.fetch` or `razorpay.orders.fetch`).
   - Increments `booking.totalPrice` and sets `booking.paymentStatus = 'paid'`.
   - If `extend: true`, extends `booking.endTime` by 1 hour and updates `BookedSlot`.
   - If `fine: true`, generates fine checkout OTP (`secondOtp`).
   - Returns HTTP `200 OK` with paid amount, updated booking, and optional checkout OTP.

---

## 13. Walkthrough Flow L: Admin Parking Space Moderation & Notification Dispatch (`PUT /api/admin/parkingspaces/:id`)

1. **Request Reception & Middleware Authorization (`PUT /api/admin/parkingspaces/:id`):**
   - Authenticated user hits endpoint with update payload `{ "status": "approved" | "rejected" | "active" | "inactive" }`.
   - Router middleware `protect` validates JWT and `adminOrHiredCaptain` ensures caller is an Admin or an assigned Hired Captain.
2. **Service Layer Delegation & Change Detection:**
   - `admin.controller.js` delegates to `adminService.updateParkingSpace({ id, body })`.
   - `ParkingSpace.findById(id).populate("owner")` retrieves existing space to check previous status.
   - Updates record via `ParkingSpace.findByIdAndUpdate(id, body, { new: true, runValidators: true })`.
3. **Automated Notification & Email Alert Dispatch:**
   - If `oldStatus !== newStatus`, the service detects a lifecycle change:
     - Queries `UserToken.find({ userId: owner._id })` for all registered FCM device tokens.
     - Dispatches Firebase push notification via `NotificationService.sendToMultiple(tokens, title, messageBody, { type: "PARK_STATUS_UPDATE", parkId, status })`.
     - Sends rich HTML status update email via `sendParkStatusMail({ email, name, parkName, status })`.
4. **Response Formatting:**
   - Returns HTTP `200 OK` `{ "success": true, "message": "Parking space updated successfully", "space" }`.

---

## 14. Walkthrough Flow M: Seller Weekly Payout Settlement (`POST /api/payouts/superadmin/weekly-record`)

1. **SuperAdmin Authorization (`POST /api/payouts/superadmin/weekly-record`):**
   - SuperAdmin submits payload `{ "payoutDate": "2026-07-31", "notes": "Weekly batch settlement" }`.
   - Middleware `protect` and `superAdminOnly` enforce strict SuperAdmin access.
2. **Aggregating Seller Pay-In Ledger:**
   - `payout.controller.js` delegates to `payoutService.recordWeeklySellerPayouts({ user, body })`.
   - Executes MongoDB aggregation pipeline over `Booking` matching `status: 'completed'` and groups by `parkingSpace` -> seller owner ID.
   - For each seller, calculates `grossRevenue = sum(totalPrice)`, subtracts existing settlements (`sum(PayoutSettlement.amount)`), and computes `netPayable = pendingBalance * (1 - COMMISSION_PERCENT / 100)`.
3. **Batch Settlement Creation:**
   - Inserts new `PayoutSettlement` documents for all sellers with `netPayable > 0`, recording `seller`, `amount`, `grossRevenue`, `commissionDeducted`, `payoutDate`, and `processedBy: superAdmin._id`.
   - Returns HTTP `201 Created` with summary `{ "success": true, "message": "Weekly payouts recorded successfully", "payoutsRecorded" }`.
