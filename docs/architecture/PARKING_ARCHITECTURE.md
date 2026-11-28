# Parking Domain Architecture & Pre-Modification Analysis (`ParkYourVehicle`)

**Reference Architecture:** `Code-Structure.md`  
**Domain:** Parking Management  
**Current Phase:** Phase 3B – Session 1 (Inventory, Capacity, Availability)  

---

## 1. Parking Dependency Graph

```mermaid
graph TD
    subgraph Upstream [Upstream Dependents]
        BookingService[booking.service.js]
        PaymentController[payment.controller.js]
        AvailabilityService[availabilityService.js]
    end

    subgraph ParkingDomain [Parking Domain]
        ParkingController[controllers/parking.js]
        ParkingService[services/parking.service.js]
        ParkingRoutes[routes/parking.js]
    end

    subgraph Downstream [Downstream Dependencies]
        ParkingModel[models/ParkingSpace.js]
        BookedSlotModel[models/BookedSlot.js]
        BookingModel[models/Booking.js]
        RatingModel[models/Rating.js]
        SystemConfigModel[models/SystemConfig.js]
        Cloudinary[config/cloudinary.js]
        Multer[multer memoryStorage]
        PricingHelper[helpers/pricing.helper.js]
    end

    ParkingRoutes --> ParkingController
    ParkingController --> ParkingService
    ParkingService --> ParkingModel
    ParkingService --> BookedSlotModel
    ParkingService --> AvailabilityService
    BookingService --> ParkingService
    ParkingController --> Cloudinary
    ParkingController --> PricingHelper
```

---

## 2. Parking Endpoint Inventory

| HTTP Method | Route Path | Controller Handler | Session Scope | Description |
|---|---|---|---|---|
| `GET` | `/api/parking/:id/availability` | `getParkingSpaceAvailability` | **Session 1** | Fetches live slot availability times and booked status for a space |
| `PATCH` | `/api/parking/:id/slots` | `updateParkingSlots` | **Session 1** | Updates total spot inventory while protecting existing future bookings |
| `PATCH` | `/api/parking/:id/online` | `setOnlineStatus` | **Session 1** | Owner-controlled toggle to take a parking space online/offline |
| `POST` | `/api/parking` | `registerParkingSpace` | **Session 2 & 3** | Registers a new parking space with up to 5 image uploads |
| `PUT` | `/api/parking/:id` | `updateParkingSpace` | **Session 2 & 3** | Updates parking space details and photo gallery |
| `DELETE` | `/api/parking/:id` | `deleteParkingSpace` | Session 2 | Performs soft deletion (`isDeleted = true`) of a parking space |
| `GET` | `/api/parking/my-spaces` | `getMyParkingSpaces` | Session 2 | Lists parking spaces owned by the authenticated user |
| `GET` | `/api/parking/:id` | `getParkingSpaceById` | Session 2 | Retrieves single parking space details with pricing & slot overrides |
| `GET` | `/api/parking` | `getParkingSpaces` | **Session 4** | Searches and filters spaces by location, amenities, vehicle type, and capacity |

---

## 3. Parking Function Inventory

### A. Extracted to `services/parking.service.js` (Sessions 1 & 2)
1. `getApplicableSpots(parking, date)` — Evaluates date range and day-of-week capacity overrides (Session 1).
2. `getParkingSpaceAvailability(spaceId)` — Retrieves availability array and flattens slot schedules (Session 1).
3. `setOnlineStatus({ id, user, isOnline, protocol, host })` — Verifies owner authorization and toggles `isOnline` (Session 1).
4. `updateParkingSlots({ id, user, totalSpots, protocol, host })` — Validates against active future bookings in `BookedSlot` and updates total spots (Session 1).
5. `registerParkingSpace({ userId, body, photos, protocol, host })` — Validates coordinates, hourly slabs, overrides, and saves new `ParkingSpace` document (Session 2).
6. `updateParkingSpace({ id, user, body, newPhotos, protocol, host })` — Validates owner authorization, handles duration updates/type switch, merges photos, and updates `ParkingSpace` document (Session 2).
7. `deleteParkingSpace({ id, user })` — Validates owner authorization and performs soft deletion (`isDeleted = true`) (Session 2).
8. `getParkingSpaceById({ id, protocol, host })` — Retrieves space by ID, checks duration expiry, normalizes photos, and calculates live availability (Session 2).
9. `getMyParkingSpaces({ user, query, protocol, host })` — Lists owner's parking spaces with optional date range filtering and dynamic availability (Session 2).

### B. Extracted to `services/parkingMedia.service.js` (Session 3)
1. `processUploadedPhotos(req)` — Orchestrates upload of `req.files` to Cloudinary or falls back to local `/uploads/filename`.
2. `uploadBufferToCloudinary(buffer, originalName, folder)` — Streams memory buffer to Cloudinary `upload_stream`.
3. `uploadFilePathToCloudinary(filePath, originalName, folder)` — Uploads local disk image path to Cloudinary.
4. `normalizePhotoUrls(photos, protocol, host)` — Single source of truth for formatting image URLs in API responses.

### C. Extracted to `services/parkingSearch.service.js` (Session 4)
1. `getParkingSpaces({ query, protocol, host })` — Executes public discovery search with optional geospatial (`$near`), amenities, discount/offer, pink parking, and parking type filters; enriches spaces with batch rating aggregation (`Rating.aggregate`), slot/pricing overrides, and vehicle availability.
2. `getApplicablePricing(parking, date)` — Computes applicable pricing slab override based on date range or day-of-week override schedules.

### D. Remaining in `controllers/parking.js` (None - 100% Extracted)
- Zero business logic remains in `controllers/parking.js`. All 9 exported handlers are thin delegation wrappers calling `parkingService`, `parkingMediaService`, or `parkingSearchService`.


---

## 4. Parking Business Logic Inventory

1. **Inventory & Capacity Rules (Session 1):**
   - Parking spaces define default `totalSpots` and optional `slotOverrides` (date range or day-of-week based).
   - Decreasing `totalSpots` is forbidden if the new value is less than the count of active future bookings in `BookedSlot`.
2. **Availability Scheduling (Session 1):**
   - Availability is represented as time windows (`startTime`, `endTime`) and occupancy flags (`isBooked`).
   - Slot availability is dynamically derived via `services/availabilityService.js`.
3. **Owner Authorization & Online State (Session 1):**
   - Only the authenticated owner (`req.user._id === parkingSpace.owner`) can toggle `isOnline` or change `totalSpots`.
4. **Pricing Overrides & Dynamic Math (Session 4):**
   - Date range overrides take precedence over day-of-week overrides, which take precedence over base pricing.
5. **Image Upload & Storage (Session 3):**
   - Multer memory storage buffers up to 5 images per upload; streamifier sends buffers to Cloudinary.

---

## 5. Models Used

| Model Name | Purpose in Parking Domain |
|---|---|
| `ParkingSpace` | Primary domain document storing location, amenities, pricing, availability, and owner reference |
| `BookedSlot` | Queried during `updateParkingSlots` to ensure future bookings are not exceeded |
| `Booking` | Referenced during occupancy and search checks |
| `Rating` | Queried during space listings and details to aggregate rating scores |
| `SystemConfig` | Configures system-wide defaults for search and parking rules |

---

## 6. External Integrations

- **Cloudinary:** Used via `uploadBufferToCloudinary` and `uploadFilePathToCloudinary` for storing parking facility images and generating persistent URLs.

---

## 7. Socket Events

- No direct Socket.IO events are emitted by the Parking controller. Real-time notifications for bookings occurring at parking spaces are managed by `booking.service.js`.

---

## 8. Pricing Dependencies

- `getApplicablePricing(parking, date)` evaluates pricing slabs, daily rates, pass rates, and custom override schedules.
- `helpers/pricing.helper.js` (`calculatePrice`) consumes `ParkingSpace` pricing structures when computing checkout amounts.

---

## 9. Availability Dependencies

- `services/availabilityService.js` (`getAvailabilityForSpaces`, `getAvailability`, `VEHICLE_TYPES`) serves as the single source of truth for real-time slot occupancy across vehicle types (`twoWheeler`, `fourWheeler`, `heavyWheeler`).

---

## 10. Image Upload Flow

```mermaid
sequenceDiagram
    participant Client
    participant Multer as Multer Middleware
    participant Controller as controllers/parking.js
    participant MediaService as services/parkingMedia.service.js
    participant Cloudinary as Cloudinary API
    participant DB as MongoDB (ParkingSpace)

    Client->>Multer: POST /api/parking (photos[] files)
    Multer->>Controller: req.files[] (Buffer in Memory / Disk Path)
    Controller->>MediaService: processUploadedPhotos(req)
    MediaService->>Cloudinary: uploadBufferToCloudinary(streamifier) / uploadFilePathToCloudinary
    Cloudinary-->>MediaService: Secure Image URLs (with local /uploads/ fallback)
    MediaService-->>Controller: Resolved photo URLs array
    Controller->>DB: Save ParkingSpace document with photo URLs
    DB-->>Controller: Saved document
    Controller-->>Client: 201 Created (with normalized photo URLs)
```

