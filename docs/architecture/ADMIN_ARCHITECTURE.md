# Enterprise Admin & Payouts Domain Architecture (`ADMIN_ARCHITECTURE.md`)

This document is the authoritative **Pre-Modification Analysis and Architectural Specification** for **Phase 4C** of the `ParkYourVehicle` backend restructuring: **Admin Domain (`routes/admin.js`) & Payouts Domain (`payout.controller.js`)**.

In accordance with Enterprise Service Layer Governance (`SERVICES.md`), this specification defines the boundary separation, dependency graph, endpoint inventory, function mapping, MongoDB aggregation pipelines, and regression safety rules before any code is modified.

---

## 1. Executive Summary & Separation of Concerns

### A. Core Architectural Problem
Currently, `backend/routes/admin.js` is a **35,402-byte (1,206-line)** file that violates standard MVC and layered service architecture by embedding 100% of its route definitions, HTTP request handling, validation rules, Mongoose queries, and complex MongoDB aggregation pipelines directly inside inline route callbacks.
Similarly, `backend/controllers/payout.controller.js` is a **19,137-byte (~500-line)** controller that executes raw MongoDB aggregations and payout accounting directly within HTTP handlers.

### B. Target Architecture (Phase 4C)
1. **Admin Domain (`/api/admin`):**
   - **`backend/services/admin.service.js` (NEW):** Authoritative owner of all SuperAdmin/Admin domain business logic, MongoDB aggregation pipelines (`dashboard-stats`, `locations`), user moderation, captain onboarding review, booking/parking space bulk operations, platform settings (`SystemConfig`), notifications (`NotificationService`), and B2B partner client credential management (`PartnerClient`).
   - **`backend/controllers/admin.controller.js` (NEW):** Thin HTTP delegation layer parsing requests, calling `admin.service.js`, and returning standard responses.
   - **`backend/routes/admin.js` (REFACTORED):** Thin declarative Express router (~100 lines) mapping endpoints and middleware (`protect`, `adminOnly`, `superAdminOnly`, `adminOrHiredCaptain`) to `admin.controller.js` handlers.
2. **Payouts Domain (`/api/payouts`):**
   - **`backend/services/payout.service.js` (NEW):** Authoritative owner of seller revenue aggregations, commission holding rules, weekly payout previews, and SuperAdmin settlement recording (`PayoutRecord`).
   - **`backend/controllers/payout.controller.js` (REFACTORED):** Thinned to pure HTTP delegation calling `payout.service.js`.

---

## 2. Dependency Graph

```
========================================================================================
                          ADMIN & PAYOUTS DOMAIN DEPENDENCY GRAPH
========================================================================================

 [ HTTP Clients / SuperAdmin Dashboard / Seller Panel ]
       │                                  │
       ▼                                  ▼
 ┌─────────────────────────────┐   ┌───────────────────────────────────┐
 │ routes/admin.js (Router)    │   │ routes/payout.routes.js (Router)  │
 └─────────────┬───────────────┘   └─────────────────┬─────────────────┘
               │                                     │
               ▼                                     ▼
 ┌─────────────────────────────┐   ┌───────────────────────────────────┐
 │ admin.controller.js         │   │ payout.controller.js              │
 │ (Thin HTTP Layer - 36 EPs)  │   │ (Thin HTTP Layer - 7 EPs)         │
 └─────────────┬───────────────┘   └─────────────────┬─────────────────┘
               │                                     │
               ▼                                     ▼
 ┌─────────────────────────────┐   ┌───────────────────────────────────┐
 │ admin.service.js            │   │ payout.service.js                 │
 │ (Authoritative Admin Logic) │   │ (Authoritative Payout Accounting) │
 └──────┬──────────────┬───────┘   └────────┬────────────────┬─────────┘
        │              │                    │                │
        │              ▼                    │                ▼
        │     ┌──────────────────┐          │     ┌─────────────────────┐
        │     │ External / Utils │          │     │ PayoutRecord Model  │
        │     ├──────────────────┤          │     │ Booking Model       │
        │     │ NotificationSvc  │          │     │ ParkingSpace Model  │
        │     │ seeder()         │          │     └─────────────────────┘
        │     │ sendParkStatus   │          │
        │     └──────────────────┘          │
        │                                   │
        ▼                                   ▼
 ┌─────────────────────────────────────────────────────────────────────┐
 │ Core Domain Models & Aggregations                                   │
 ├─────────────────────────────────────────────────────────────────────┤
 │ • User         • Booking        • ParkingSpace   • SystemConfig     │
 │ • PartnerClient • UserToken     • DeviceToken    • CaptainProfile   │
 └─────────────────────────────────────────────────────────────────────┘
```

---

## 3. Comprehensive Endpoint & Function Inventory

### A. Admin Domain (`/api/admin` — 36 Endpoints)

| # | HTTP Method | Route Path | Middleware / Roles | Controller Function (`admin.controller.js`) | Extracted Service Method (`admin.service.js`) | Purpose / Responsibility |
|---|---|---|---|---|---|---|
| 1 | `POST` | `/firebase` | Public / Admin | `sendFirebaseNotification` | `sendPushNotification(opts)` | Send FCM push notification to target user(s), token, or all users via `NotificationService` |
| 2 | `POST` | `/save-token-basic` | Public | `saveTokenBasic` | `saveFcmToken(body)` | Save basic FCM device token in `DeviceToken` |
| 3 | `POST` | `/android-basic-save` | Public | `saveAndroidToken` | `saveAndroidDeviceToken(body)` | Save Android FCM token in `DeviceToken` |
| 4 | `GET` | `/debug/tokens` | Public / Admin | `getDebugTokens` | `debugDeviceTokens(query)` | Inspect registered FCM/device token mappings |
| 5 | `POST` | `/seed` | `protect`, `superAdminOnly` | `runSeeder` | `executeSeeder(user)` | Invoke database `seeder()` for test environments |
| 6 | `GET` | `/users` | Public / Admin | `listAllUsers` | `getAllUsers(query)` | Basic user list retrieval |
| 7 | `GET` | `/get-users` | `protect`, `adminOnly` | `getPaginatedUsers` | `getUsersPaginated(query)` | Paginated & filtered user list with search |
| 8 | `PUT` | `/users/:id` | `protect`, `adminOnly` | `updateUserById` | `updateUser({ id, body })` | Update user profile, roles, or attributes |
| 9 | `PATCH` | `/users/:id/verify` | `protect`, `adminOnly` | `toggleUserVerification` | `setUserVerified({ id, verified })` | Toggle user KYC/email verification status |
| 10 | `DELETE` | `/users/:id` | `protect`, `adminOnly` | `deleteUserById` | `deleteUser(id)` | Delete individual user account |
| 11 | `POST` | `/users/bulk-delete` | `protect`, `adminOnly` | `bulkDeleteUsers` | `deleteUsersBulk(ids)` | Bulk delete multiple user accounts |
| 12 | `POST` | `/users/:id/request-disable` | `protect`, `adminOnly` | `requestDisableUser` | `requestUserDisable({ id, reason, admin })` | Admin requests account disabling |
| 13 | `POST` | `/users/:id/approve-disable` | `protect`, `superAdminOnly` | `approveDisableUser` | `approveUserDisable({ id, superAdmin })` | SuperAdmin approves account disabling |
| 14 | `POST` | `/users/:id/reject-disable` | `protect`, `superAdminOnly` | `rejectDisableUser` | `rejectUserDisable({ id, superAdmin })` | SuperAdmin rejects account disabling |
| 15 | `GET` | `/fetch-suspicious-user` | Public / Admin | `fetchSuspiciousUsers` | `getSuspiciousUsers()` | List accounts flagged with suspicious activity |
| 16 | `GET` | `/fetch-captains` | `protect`, `superAdminOnly` | `fetchCaptains` | `getCaptainApplications(query)` | Retrieve captain (seller) onboarding applications |
| 17 | `GET` | `/fetch-admins` | `protect`, `superAdminOnly` | `fetchAdmins` | `getAdminUsers()` | Retrieve list of all Admin/SuperAdmin accounts |
| 18 | `GET` | `/settings` | `protect`, `adminOnly` | `getSystemSettings` | `getSettings()` | Retrieve platform configuration (`SystemConfig`) |
| 19 | `PUT` | `/settings` | `protect`, `adminOnly` | `updateSystemSettings` | `updateSettings(body)` | Update platform configuration (`SystemConfig`) |
| 20 | `GET` | `/locations` | `protect`, `adminOnly` | `getParkingLocations` | `getLocationsStats()` | Aggregate parking locations and spot counts |
| 21 | `GET` | `/dashboard-stats` | `protect`, `adminOnly` | `getDashboardStats` | `getDashboardStatistics()` | MongoDB aggregation pipelines for revenue, bookings, signups, and occupancy |
| 22 | `GET` | `/bookings` | `protect`, `adminOnly` | `getPaginatedBookings` | `getBookingsPaginated(query)` | Paginated & filtered admin booking listing |
| 23 | `PUT` | `/bookings/:id` | `protect`, `adminOnly` | `updateBookingById` | `updateBooking({ id, body })` | Admin override for booking attributes |
| 24 | `PATCH` | `/bookings/:id/status` | `protect`, `adminOnly` | `updateBookingStatus` | `setBookingStatus({ id, status })` | Transition booking status |
| 25 | `DELETE` | `/bookings/:id` | `protect`, `adminOnly` | `deleteBookingById` | `deleteBooking(id)` | Delete booking record |
| 26 | `POST` | `/bookings/bulk-delete` | `protect`, `adminOnly` | `bulkDeleteBookings` | `deleteBookingsBulk(ids)` | Bulk delete multiple bookings |
| 27 | `GET` | `/parkingspaces` | `protect`, `adminOnly` | `getPaginatedParkingSpaces` | `getParkingSpacesPaginated(query)` | Paginated & filtered parking space listing |
| 28 | `PUT` | `/parkingspaces/:id` | `protect`, `adminOrHiredCaptain` | `updateParkingSpaceById` | `updateParkingSpace({ id, body })` | Update parking space attributes |
| 29 | `PATCH` | `/parkingspaces/:id/status` | `protect`, `adminOrHiredCaptain` | `updateParkingSpaceStatus` | `setParkingSpaceStatus({ id, status })` | Toggle space active/approval state & send email |
| 30 | `DELETE` | `/parkingspaces/:id` | `protect`, `adminOrHiredCaptain` | `deleteParkingSpaceById` | `deleteParkingSpace(id)` | Delete parking space |
| 31 | `POST` | `/parkingspaces/bulk-delete` | `protect`, `adminOrHiredCaptain` | `bulkDeleteParkingSpaces` | `deleteParkingSpacesBulk(ids)` | Bulk delete multiple parking spaces |
| 32 | `GET` | `/debug` | `protect`, `adminOnly` | `getAdminDebugInfo` | `getDebugInfo()` | System debug counts for users, bookings, & spaces |
| 33 | `POST` | `/partners` | `protect`, `adminOnly` | `createPartnerClient` | `registerPartnerClient(body)` | Register new B2B partner client API credentials |
| 34 | `GET` | `/partners` | `protect`, `adminOnly` | `listPartnerClients` | `getPartnerClients(query)` | List registered B2B partner clients |
| 35 | `PATCH` | `/partners/:id` | `protect`, `adminOnly` | `updatePartnerClient` | `updatePartnerClient({ id, body })` | Modify partner scopes, webhook URL, or rate limits |
| 36 | `POST` | `/partners/:id/rotate-secret` | `protect`, `adminOnly` | `rotatePartnerSecret` | `rotatePartnerClientSecret(id)` | Generate and hash new API secret for partner |

---

### B. Payouts Domain (`/api/payouts` — 7 Endpoints)

| # | HTTP Method | Route Path | Middleware / Roles | Controller Function (`payout.controller.js`) | Extracted Service Method (`payout.service.js`) | Purpose / Responsibility |
|---|---|---|---|---|---|---|
| 1 | `GET` | `/seller/panel` | `protect` | `getSellerPayoutPanel` | `getSellerPayoutSummary(sellerId)` | Seller revenue summary, weekly received amount, total received, and pending amount |
| 2 | `GET` | `/seller/bookings-payouts` | `protect` | `getSellerBookingsPayouts` | `getSellerCompletedBookings(sellerId, query)` | Paginated completed bookings for seller's spaces |
| 3 | `GET` | `/super-admin/panel` | `protect`, `superAdminOnly` | `getSuperAdminPayInPanel` | `getSuperAdminPayoutPanel()` | Aggregate all sellers, parking counts, generated revenue, paid-out amounts, and payable balances |
| 4 | `GET` | `/super-admin/sellers/:sellerId` | `protect`, `superAdminOnly` | `getSuperAdminSellerPayInDetails` | `getSellerPayInDetails(sellerId)` | Detailed accounting ledger for one seller |
| 5 | `POST` | `/super-admin/payments` | `protect`, `superAdminOnly` | `recordSellerPayout` | `recordSingleSellerPayout(body)` | SuperAdmin records a manual weekly payout to a seller |
| 6 | `GET` | `/super-admin/weekly-preview` | `protect`, `superAdminOnly` | `previewWeeklySellerPayouts` | `calculateWeeklyPayoutsPreview()` | Preview seller-wise weekly payout after holding commission |
| 7 | `POST` | `/super-admin/weekly-payouts` | `protect`, `superAdminOnly` | `recordWeeklySellerPayouts` | `executeWeeklyPayouts(body, superAdmin)` | Batch record weekly payouts for all payable sellers |

---

## 4. Core MongoDB Aggregation Pipelines (Phase 4C Scope)

### A. Dashboard Statistics Pipeline (`admin.service.js -> getDashboardStatistics`)
- **Revenue by Day/Month:** `$group` on `Booking.createdAt` where `paymentStatus === 'paid'`, summing `totalPrice`.
- **Occupancy & Space Utilization:** `$group` on `ParkingSpace` spot types (`fourWheelerSpots`, `twoWheelerSpots`) compared against active future/ongoing entries in `BookedSlot`.
- **User Growth:** `$group` on `User.createdAt` by date interval.

### B. Seller Payout Panel Pipeline (`payout.service.js -> getSellerPayoutSummary`)
1. **Find Seller Spaces:** Query `ParkingSpace.find({ user: sellerId })` to resolve owned space IDs.
2. **Aggregate Revenue:** `$match` on `Booking` where `parkingSpace: { $in: spaceIds }`, `status: 'completed'`, and `paymentStatus: 'paid'`.
3. **Aggregate Paid Payouts:** `$group` on `PayoutRecord` for `seller: sellerId` to compute total disbursed amount.
4. **Compute Balance:** `pendingAmount = Math.max(0, totalGeneratedRevenue - totalPaidOut)`.

### C. SuperAdmin Weekly Preview Pipeline (`payout.service.js -> calculateWeeklyPayoutsPreview`)
- Computes gross revenue across all sellers for the preceding 7-day accounting period.
- Applies configured platform commission percentage (`SystemConfig.commissionRate` or default `10%`) to derive seller net payable amount.

---

## 5. Models & External Integrations

### A. Models Used
- **Core Domain:** `User`, `Booking`, `ParkingSpace`, `SystemConfig`, `BookedSlot`.
- **Admin / Partner Management:** `PartnerClient`, `UserToken`, `DeviceToken`, `CaptainProfile`, `DeletedUser`.
- **Financial / Settlement:** `PayoutRecord`.

### B. External Integrations
- **Notification Layer:** `NotificationService.sendToDevice`, `NotificationService.sendToMultiple`.
- **Email Dispatch:** `sendParkStatusMail(email, parkName, status)`.
- **Database Utilities:** `seeder()` module for development reset.

---

## 6. Authorization & Validation Rules

1. **Role Governance:**
   - **`adminOnly` Endpoints:** Accessible by users with `isAdmin: true` or `isSuperAdmin: true`.
   - **`superAdminOnly` Endpoints:** Strictly accessible only by `isSuperAdmin: true` (`/api/admin/seed`, `/api/admin/fetch-captains`, `/api/admin/fetch-admins`, and account disable approval/rejection).
   - **`adminOrHiredCaptain` Endpoints:** Accessible by admin or the captain assigned to the parking space.
2. **Input Validation:**
   - All bulk operations (`bulk-delete`) must validate that `ids` is a non-empty array of valid ObjectIds.
   - Payout recording (`recordSellerPayout`, `recordWeeklySellerPayouts`) must ensure positive non-zero amounts and prevent duplicate settlement records for the same transaction period.

---

## 7. Implementation & Verification Plan (Gate 4C)

### Step 1: Payout Domain Extraction (`payout.service.js`)
- Create `backend/services/payout.service.js` containing the 7 seller and SuperAdmin payout accounting methods.
- Refactor `backend/controllers/payout.controller.js` to delegate to `payout.service.js`.
- Verify AST syntax and existing HTTP signatures.

### Step 2: Admin Domain Extraction (`admin.service.js` & `admin.controller.js`)
- Create `backend/services/admin.service.js` containing all 36 Admin domain business logic handlers and MongoDB aggregation pipelines.
- Create `backend/controllers/admin.controller.js` as a thin HTTP delegation layer.
- Refactor `backend/routes/admin.js` from a 1,206-line monolithic file into a clean declarative Express router (~100 lines).
- Verify AST syntax and regression safety across all 36 Admin routes and 7 Payout routes.

### Step 3: Documentation & Gate 4 Validation
- Update `SERVICES.md`, `ROUTES.md`, `API_REFERENCE.md`, `REQUEST_FLOW.md`, and `IMPLEMENTATION_PROGRESS.md`.
- Perform Gate 4 Regression Verification across Auth (4A), Partner (4B), and Admin/Payouts (4C).
