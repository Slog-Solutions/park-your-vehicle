# Enterprise Architecture Specification: Phase 4A.2 – OTP Domain (`OTP_DOMAIN_ARCHITECTURE.md`)

This document defines the architectural scope, dependency graph, function inventory, SMS integration specifications, and state lifecycle for **Phase 4A.2 – OTP Domain Extraction** within the `ParkYourVehicle` backend.

---

## 1. Scope & Objective
- **Objective:** Extract all phone verification and OTP login business logic from `backend/controllers/auth.js` into `backend/services/auth.service.js`.
- **In-Scope Handlers:**
  1. `sendPhoneOtp` — Dispatch verification OTP for existing or new phone numbers.
  2. `verifyPhoneOtp` — Verify OTP and mark phone number as verified (`phoneVerified = true`).
  3. `sendPhoneOtpLogin` — Dispatch login OTP, creating user record if phone number does not exist.
  4. `verifyPhoneOtpLogin` — Verify OTP login, mark `phoneVerified = true` & `isVerified = true`, update optional user name, and generate JWT access token.
- **Out of Scope:**
  - Core Auth handlers (Completed in Phase 4A.1).
  - User Profile & Captain Onboarding handlers (`getMe`, `updateProfile`, `setOnlineStatus`, `deleteAccount`, `onBoarding`, `getMyOnboarding`, `requestOnboardingUpdate`, `approveUpdateRequest`, `acceptTerms` – reserved for Phase 4A.3).
  - Booking SMS OTP check-in / check-out handlers (owned by `booking.service.js`).

---

## 2. OTP Dependency Graph
```
Client (Frontend / Mobile App)
  │
  ▼
Express Routes (backend/routes/auth.js)
  │  (POST /api/auth/send-otp, /api/auth/verify-otp, /api/auth/send-otp-login, /api/auth/verify-otp-login)
  ▼
Controller Layer (backend/controllers/auth.js)
  │  (Thin HTTP delegation handlers)
  ▼
Authoritative Service Layer (backend/services/auth.service.js)
  │
  ├── User Model (models/User.js -> phone, otp, otpExpire, phoneVerified, isVerified, name)
  │
  ├── SMS Provider Utility (utils/sendBulkSms.js -> Fast2SMS / Twilio Bulk SMS API)
  │
  └── JWT Token Generator (authService.generateToken)
```

---

## 3. OTP Endpoint Inventory

| Endpoint | HTTP Method | Authentication | Controller Handler | Service Method | Purpose |
|---|---|---|---|---|---|
| `/api/auth/send-otp` | `POST` | Public / Protected | `sendPhoneOtp` | `authService.sendPhoneOtp({ phone })` | Send 6-digit verification OTP via SMS |
| `/api/auth/verify-otp` | `POST` | Public / Protected | `verifyPhoneOtp` | `authService.verifyPhoneOtp({ phone, code })` | Validate OTP and set `phoneVerified = true` |
| `/api/auth/send-otp-login` | `POST` | Public | `sendPhoneOtpLogin` | `authService.sendPhoneOtpLogin({ phone })` | Send login OTP via SMS (upserts user) |
| `/api/auth/verify-otp-login` | `POST` | Public | `verifyPhoneOtpLogin` | `authService.verifyPhoneOtpLogin({ phone, code, name })` | Validate login OTP, set verified flags, and return JWT |

---

## 4. OTP Function Inventory & Service Mapping

| Original Function (`controllers/auth.js`) | Extracted Service Method (`services/auth.service.js`) | Input Parameters | Database Operations | External Calls | Return Payload / Exception |
|---|---|---|---|---|---|
| `sendPhoneOtp` | `sendPhoneOtp({ phone })` | `{ phone }` | `User.findOneAndUpdate({ phone }, { otp, otpExpire }, { upsert: true, new: true })` | `sendBulkSms(phone.replace("+91", ""), otp)` | `{ message: "OTP sent successfully via Bulk SMS" }` or error `{ status: 400/500, message }` |
| `verifyPhoneOtp` | `verifyPhoneOtp({ phone, code })` | `{ phone, code }` | `User.findOne({ phone })`, `user.save()` | None | `{ message: "Phone verified successfully" }` or error `{ status: 400/404, message }` |
| `sendPhoneOtpLogin` | `sendPhoneOtpLogin({ phone })` | `{ phone }` | `User.findOne({ phone })`, `User.create({ phone })`, `user.save()` | `sendBulkSms(phone.replace("+91", ""), otp)` | `{ message: "OTP sent via Bulk SMS" }` or error `{ status: 400/500, message }` |
| `verifyPhoneOtpLogin` | `verifyPhoneOtpLogin({ phone, code, name })` | `{ phone, code, name }` | `User.findOne({ phone })`, `user.save()` | None | `{ message: "Login successful", token, user }` or error `{ status: 400/500, message }` |

---

## 5. SMS Integration & Phone Number Normalization
- **Number Normalization:** Both verification and login flows check if `phone.startsWith("+")`. If not, `+91` is prepended to ensure international E.164 consistency in MongoDB.
- **Bulk SMS Dispatch:** Prior to calling `sendBulkSms(phone.replace("+91", ""), otp)`, the `+91` prefix is stripped because `sendBulkSms` expects a 10-digit Indian domestic mobile number.
- **OTP Generation & Lifetime:**
  - Standard 6-digit numeric string: `Math.floor(100000 + Math.random() * 900000).toString()`.
  - Expiry window: Exactly **60 seconds** (`Date.now() + 60 * 1000`).

---

## 6. Execution & Regression Safety Constraints
1. **Verbatim Business Rules:** Do not alter OTP expiry time (60 seconds), math generation algorithm, error messages, or SMS integration syntax.
2. **Controller Thinning:** Every controller handler in `controllers/auth.js` must catch error objects thrown by `auth.service.js` (`error.status`) and return identical HTTP status codes and response JSON shapes.
3. **Zero Regression:** All routes for Booking, Parking, Payment, Refund, and Profile must remain untouched and fully functioning.
