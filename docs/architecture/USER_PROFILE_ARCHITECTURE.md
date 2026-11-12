# Enterprise Architecture Specification: Phase 4A.3 – User Profile & Captain Onboarding Domain (`USER_PROFILE_ARCHITECTURE.md`)

This document defines the architectural scope, dependency graph, function inventory, KYC/document upload lifecycle, account deletion snapshot workflow, and state lifecycle for **Phase 4A.3 – User Profile & Captain Onboarding Domain Extraction** within the `ParkYourVehicle` backend.

---

## 1. Scope & Objective
- **Objective:** Extract all user profile management, online status toggling, account soft-deletion, terms acceptance, and Captain (seller) onboarding lifecycle logic from `backend/controllers/auth.js` into an authoritative service layer: `backend/services/user.service.js`.
- **In-Scope Handlers:**
  1. `getMe` — Fetch logged-in user profile without password, triggering status restoration check (`checkAndRestoreStatus`).
  2. `updateProfile` — Update user bio, name/alias, Aadhar number, KYC details (`drivingLicense` / `digilocker`), and address (`userAddressStatus`).
  3. `setOnlineStatus` — Update boolean `onlineStatus` for logged-in user.
  4. `deleteAccount` — Soft-delete user account (`isDeletedAccount = true`), create historical snapshot of profile and bookings, and archive in `DeletedUser`.
  5. `onBoarding` — Validate Aadhar & profile images, upload via Cloudinary buffer helper (`uploadBuffer`), create `CaptainProfile`, send seller agreement mail (`sendAgreementMail`), and set `isCaptain = true`, `onBoarding = true`.
  6. `getMyOnboarding` — Fetch `CaptainProfile` for logged-in seller with populated approver reference.
  7. `requestOnboardingUpdate` — Compare requested profile changes against current profile and store in `updateRequest` (`status: "pending"`).
  8. `approveUpdateRequest` — Approve pending update request, merge `gstDetails` and profile attributes, and mark status `"approved"`.
  9. `acceptTerms` — Record terms acceptance timestamp (`termsAccepted = true`, `termsAcceptedAt = new Date()`).
- **Out of Scope:**
  - Auth Core & OTP verification handlers (Completed in Phase 4A.1 & 4A.2, owned by `auth.service.js`).
  - Booking & Parking domains.

---

## 2. User Profile & Onboarding Dependency Graph
```
Client (Frontend / Mobile App)
  │
  ▼
Express Routes (backend/routes/auth.js)
  │  (GET /me, PATCH /me, PATCH /online, DELETE /delete-account, POST /onboarding, GET /get-onboarding, etc.)
  ▼
Controller Layer (backend/controllers/auth.js)
  │  (100% Thin HTTP delegation wrappers calling userService & authService)
  ▼
Authoritative Service Layer (backend/services/user.service.js)
  │
  ├── User Model (models/User.js -> profile, KYC, address, soft-delete flags)
  ├── CaptainProfile Model (models/CaptainProfile.model.js -> seller KYC, bank, GST, documents)
  ├── Booking Model (models/Booking.js -> fetch historical bookings for deletion snapshot)
  ├── DeletedUser Model (models/deletedUser.js -> archive snapshot on account deletion)
  ├── Cloudinary Upload Utility (utils/uploadToCloudinary.js -> uploadBuffer for Aadhar & picture)
  └── Email Utility (config/mail.config.js -> sendAgreementMail)
```

---

## 3. User Profile Endpoint Inventory

| Endpoint | HTTP Method | Authentication | Controller Handler | Service Method | Purpose |
|---|---|---|---|---|---|
| `/api/auth/me` | `GET` | `protect` | `getMe` | `userService.getMe({ userId })` | Get authenticated user profile |
| `/api/auth/me` | `PATCH` | `protect` | `updateProfile` | `userService.updateProfile({ userId, body })` | Update user profile, KYC, & address |
| `/api/auth/online` | `PATCH` | `protect` | `setOnlineStatus` | `userService.setOnlineStatus({ user, online })` | Toggle user online status |
| `/api/auth/delete-account` | `DELETE` | `protect` | `deleteAccount` | `userService.deleteAccount({ userId })` | Soft-delete account and archive snapshot |
| `/api/auth/onboarding` | `POST` | `protect` (`multer`) | `onBoarding` | `userService.onBoarding({ userId, files, body })` | Submit Captain onboarding application |
| `/api/auth/get-onboarding` | `GET` | `protect` | `getMyOnboarding` | `userService.getMyOnboarding({ userId })` | Get Captain profile & review status |
| `/api/auth/onboarding/request-update` | `POST` | `protect` | `requestOnboardingUpdate` | `userService.requestOnboardingUpdate({ userId, body })` | Submit profile update request |
| `/api/auth/onboarding/approve-update/:profileId` | `POST` | `protect` / Admin | `approveUpdateRequest` | `userService.approveUpdateRequest({ profileId })` | Approve pending Captain update request |
| `/api/auth/accepet-term` | `POST` | `protect` | `acceptTerms` | `userService.acceptTerms({ userId })` | Accept platform terms & conditions |

---

## 4. Function Inventory & Service Mapping

| Original Function (`controllers/auth.js`) | Extracted Service Method (`services/user.service.js`) | Input Parameters | Database Operations | External Calls | Return Payload / Exception |
|---|---|---|---|---|---|
| `getMe` | `getMe({ userId })` | `{ userId }` | `User.findById(userId).select('-password')`, `user.checkAndRestoreStatus()`, `user.save()` | None | User profile object |
| `updateProfile` | `updateProfile({ userId, body })` | `{ userId, body }` | `User.findById(userId)`, `user.save()` | None | Updated user profile object |
| `setOnlineStatus` | `setOnlineStatus({ user, online })` | `{ user, online }` | `user.onlineStatus = online`, `user.save()` | None | `{ message: "Online status updated", onlineStatus }` |
| `deleteAccount` | `deleteAccount({ userId })` | `{ userId }` | `User.findById(userId)`, `Booking.find({ user })`, `DeletedUser.create(...)`, `user.save()` | None | `{ success: true, message: "Account deleted successfully" }` |
| `onBoarding` | `onBoarding({ userId, files, body })` | `{ userId, files, body }` | `CaptainProfile.findOne`, `CaptainProfile.create`, `User.findByIdAndUpdate` | `uploadBuffer(...)`, `sendAgreementMail(...)` | `{ success: true, message, profile, user }` |
| `getMyOnboarding` | `getMyOnboarding({ userId })` | `{ userId }` | `CaptainProfile.findOne({ user: userId }).populate(...)` | None | `{ success: true, profile }` |
| `requestOnboardingUpdate` | `requestOnboardingUpdate({ userId, body })` | `{ userId, body }` | `CaptainProfile.findOne({ user: userId })`, `profile.save()` | None | `{ success: true, message, requestedChanges }` |
| `approveUpdateRequest` | `approveUpdateRequest({ profileId })` | `{ profileId }` | `CaptainProfile.findById(profileId)`, `profile.save()` | None | `{ success: true, message, profile }` |
| `acceptTerms` | `acceptTerms({ userId })` | `{ userId }` | `User.findById(userId)`, `user.save()` | None | `{ message, termsAccepted, termsAcceptedAt }` |

---

## 5. Execution & Regression Safety Constraints
1. **Verbatim Business Rules:** Preserve 100% of address parsing (`JSON.parse` safe try/catch), Aadhar address verification, GST conditional validation, DigiLocker / Driving License KYC structures, Cloudinary upload folders (`parkfinder/aadhar` and `parkfinder/profile`), and email notification payloads.
2. **Controller Thinning:** Every controller handler in `backend/controllers/auth.js` must delegate to `user.service.js` or `auth.service.js`, catching `error.status` and returning identical HTTP status codes and response JSON shapes.
3. **Zero Regression:** All routes for Booking, Parking, Payment, Refund, and Auth Core / OTP must remain untouched and fully functioning.
