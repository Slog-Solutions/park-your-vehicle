# Authentication Core Domain Architecture (`Phase 4A.1`)

**Authoritative Controller:** `backend/controllers/auth.js` (Core Auth handlers only)  
**Authoritative Service Layer:** `backend/services/auth.service.js`  
**Status:** Phase 4A.1 – Authentication Core Extraction  
**Last Updated:** 2026-07-31  

---

## 1. Scope & Pre-Modification Analysis

This phase extracts the **Authentication Core Domain (Phase 4A.1)** from `backend/controllers/auth.js` into an authoritative `backend/services/auth.service.js` service layer.

### A. Phase 4A.1 Scope (Authentication Core ONLY)
- `register`: New user account creation and initial captain status setting.
- `login`: Email/password authentication, account status verification (deleted/disabled), status restoration (`checkAndRestoreStatus`), and JWT generation.
- `googleAuth`: Google ID token verification via `OAuth2Client` and user find/create.
- `firebaseLogin`: Firebase ID token verification via `admin.auth()` and user find/create.
- `appleLogin`: Apple Identity Token header decoding, public JWK key retrieval and PEM conversion (`jwkToPem`), verification, and user find/create.
- `forgotPassword`: Generation of `sha256` hashed password reset tokens and email triggering.
- `resetPassword`: Validation of unexpired reset tokens and password update.
- `verifyEmail`: Validation of email verification tokens and setting `isVerified = true`.
- `resendVerification`: Generating new verification tokens and triggering verification email.
- `selectRole`: Setting permanent user role (`buyer` or `seller`) for authenticated user.
- `generateToken`: Centralized helper for JWT creation (`1y` expiration).

### B. Out of Scope (Reserved for Phase 4A.2 and 4A.3)
- **Phase 4A.2 (OTP Domain):** `sendPhoneOtp`, `verifyPhoneOtp`, `sendPhoneOtpLogin`, `verifyPhoneOtpLogin`.
- **Phase 4A.3 (User Profile Domain):** `getMe`, `updateProfile`, `setOnlineStatus`, `deleteAccount`, `onBoarding`, `getMyOnboarding`, `requestOnboardingUpdate`, `approveUpdateRequest`, `acceptTerms`.

---

## 2. Pre-Modification Inventory

### Files to Create
- `AUTH_CORE_ARCHITECTURE.md`
- `backend/services/auth.service.js`

### Files to Modify
- `backend/controllers/auth.js`

### Functions to Extract
1. `register`
2. `login`
3. `googleAuth`
4. `firebaseLogin`
5. `appleLogin`
6. `forgotPassword`
7. `resetPassword`
8. `verifyEmail`
9. `resendVerification`
10. `selectRole`

### Business Logic to Move
- User existence checks and document creation (`User.findOne`, `User.create`).
- Password comparison (`user.comparePassword(password)`) and status restoration (`user.checkAndRestoreStatus()`).
- Google ID token verification (`googleClient.verifyIdToken`).
- Firebase token verification (`admin.auth().verifyIdToken`).
- Apple JWK-to-PEM conversion and JWT signature verification (`jwt.verify`).
- Reset token hashing and 10-minute expiry window check.
- Verification token lookup and 24-hour expiry window check.
- Role permanence validation (`user.role && user.role !== "none"`).
- Standardized JWT token generation (`generateToken(user)`).

### External Integrations
- **Google OAuth:** `google-auth-library` (`OAuth2Client`).
- **Firebase Auth:** `firebase-admin` (`admin.auth()`).
- **Apple Auth:** Apple public JWK keys endpoint (`https://appleid.apple.com/auth/keys`) via `axios` + `jwk-to-pem`.
- **Email Utilities:** `sendVerificationEmail`, `sendPasswordResetEmail` (`backend/utils/email.js`).

### Database Operations
- `User.findOne(query)`
- `User.findById(id)`
- `User.create(doc)`
- `user.save()`

### API Endpoints Affected
| Method | Route Path | Controller Handler | Authoritative Service |
|---|---|---|---|
| `POST` | `/api/auth/register` | `register` | `auth.service.js` |
| `POST` | `/api/auth/login` | `login` | `auth.service.js` |
| `POST` | `/api/auth/google` | `googleAuth` | `auth.service.js` |
| `POST` | `/api/auth/firebase-login` | `firebaseLogin` | `auth.service.js` |
| `POST` | `/api/auth/apple-login` | `appleLogin` | `auth.service.js` |
| `POST` | `/api/auth/forgot-password` | `forgotPassword` | `auth.service.js` |
| `POST` | `/api/auth/reset-password/:token` | `resetPassword` | `auth.service.js` |
| `GET` | `/api/auth/verify-email/:token` | `verifyEmail` | `auth.service.js` |
| `POST` | `/api/auth/resend-verification` | `resendVerification` | `auth.service.js` |
| `POST` | `/api/auth/select-role` | `selectRole` | `auth.service.js` |

---

## 3. Implementation Rules

1. **100% Backward Compatibility:** All API routes, HTTP status codes, error payloads, and success responses must remain identical.
2. **No Business Logic Rewrites:** Password comparison, Apple JWT decoding, token generation, and account restoration logic must be copied verbatim.
3. **Controller Rule:** `backend/controllers/auth.js` handlers must only validate request data (via `express-validator` where applicable), invoke `authService`, and format HTTP responses.
