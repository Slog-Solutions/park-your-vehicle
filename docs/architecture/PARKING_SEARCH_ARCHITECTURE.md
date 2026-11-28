# Parking Search & Discovery Architecture & Pre-Modification Analysis (Gate 3B – Session 4)

## Executive Summary
This document provides the authoritative architectural specification and pre-modification analysis for **Phase 3B – Session 4 (Parking Search & Discovery Layer)**.
Session 4 completes the extraction of the Parking Domain by moving the remaining business logic—parking discovery, geospatial queries, filtering, rating enrichment, pricing overrides, and sorting—from `backend/controllers/parking.js` into a dedicated service layer (`backend/services/parkingSearch.service.js`).

---

## 1. Remaining Function Inventory (`backend/controllers/parking.js`)

Prior to Session 4, `backend/controllers/parking.js` contained 9 exported route handlers and 1 internal helper function.
Of these, 8 handlers were already thinned in Sessions 1, 2, and 3 to delegate 100% of their business logic to `parking.service.js` and `parkingMedia.service.js`.

The inventory of functions analyzed in `backend/controllers/parking.js` before Session 4 modification:

| Function Name | Responsibility | Approx. Line Range | Models Used | External APIs / Services Used | Response Type | Status Before Session 4 |
|---|---|---|---|---|---|---|
| `getApplicablePricing` | Helper: computes applicable pricing slab override based on date range or day of week | L13–L36 | None (in-memory) | None | `Object` (pricing structure) | **To extract to `parkingSearch.service.js`** |
| `registerParkingSpace` | Handler: registers new parking space | L51–L75 | L8 (via service) | `parkingMediaService`, `parkingService` | HTTP `201 Created` | Thinned (Sessions 2 & 3) |
| `getParkingSpaceAvailability` | Handler: fetches space slot availability | L78–L93 | None (via service) | `parkingService` | HTTP `200 OK` | Thinned (Session 1) |
| `updateParkingSpace` | Handler: updates space details & photos | L96–L117 | None (via service) | `parkingMediaService`, `parkingService` | HTTP `200 OK` | Thinned (Sessions 2 & 3) |
| `setOnlineStatus` | Handler: toggles online/offline status | L120–L142 | None (via service) | `parkingService` | HTTP `200 OK` | Thinned (Session 1) |
| `deleteParkingSpace` | Handler: soft deletes a parking space | L145–L159 | None (via service) | `parkingService` | HTTP `200 OK` | Thinned (Session 2) |
| `getParkingSpaces` | Handler: public discovery, geo search, filtering, ratings, pricing overrides, sorting | L162–L408 | `ParkingSpace`, `Rating`, `SystemConfig` | `availabilityService.getAvailabilityForSpaces`, `parkingService.getApplicableSpots` | HTTP `200 OK` (`Array`) | **To extract to `parkingSearch.service.js`** |
| `getParkingSpaceById` | Handler: get single space by ID | L411–L425 | None (via service) | `parkingService` | HTTP `200 OK` | Thinned (Session 2) |
| `getMyParkingSpaces` | Handler: get spaces owned by user | L428–L444 | None (via service) | `parkingService` | HTTP `200 OK` | Thinned (Session 2) |
| `updateParkingSlots` | Handler: update total spots inventory | L446–L468 | None (via service) | `parkingService` | HTTP `200 OK` | Thinned (Session 1) |

---

## 2. Responsibility Analysis

The remaining business logic in `getParkingSpaces` (approx. 247 lines) groups into the following logical responsibilities:

1. **Search & Geo Queries (`$near`):**
   - Builds MongoDB filter queries for `isDeleted: { $ne: true }` and `isOnline: true`.
   - Constructs geospatial `$near` query using longitude/latitude and search radius (`default 5000m`).
   - Filters by registration type (`permanent` vs. `duration` window overlap).
2. **Attribute Filtering:**
   - Filters by comma-separated `amenities` list (`$in`).
   - Filters by minimum discount (`minDiscount`) or active offer presence (`hasOffer === "true"` -> `discount > 0`).
   - Filters by pink parking restriction (`pinkParkingOnly`).
   - Filters by parking provider type (`government` | `private`).
3. **Rating & Review Enrichment:**
   - Runs MongoDB aggregation (`Rating.aggregate`) across matched parking space IDs to compute average rating (`avgRating`) and total review count (`totalReviews`).
4. **Availability & Capacity Computation:**
   - Evaluates slot count overrides (`getApplicableSpots`) per space for the target search date.
   - Computes batch slot availability via `availabilityService.getAvailabilityForSpaces(adjustedSpaces, { start, end, config })`.
   - Maps vehicle-specific availability counts (`twoWheeler`, `fourWheeler`, `heavyWheeler`).
5. **Pricing Slab Overrides (`getApplicablePricing`):**
   - Checks if a space has a matching date-range or day-of-week pricing override schedule and attaches `pricing = appliedPricing`.
6. **In-Memory Post-Filtering & Sorting:**
   - Filters by minimum and maximum hourly slab price (`minPrice`, `maxPrice`) against `selectedVehicleType`.
   - Filters by `onlyAvailable === 'true'` (`availableSpots > 0`).
   - Filters by minimum rating score (`rating`).
   - Sorts results by `createdAt` descending.
7. **URL Normalization:**
   - Normalizes photo paths for frontend client display.

---

## 3. Service Recommendation & Architectural Justification

We evaluate two possible architectural approaches for Session 4:

### Option A: Create Dedicated `backend/services/parkingSearch.service.js` (RECOMMENDED)
- **Why it is appropriate:**
  - `getParkingSpaces` is a large, cohesive 247-line read/query subsystem with specialized dependencies (geospatial queries, aggregation pipelines, multi-space batch availability, pricing slab filtering, sorting).
  - Isolating search and discovery into `parkingSearch.service.js` establishes a clean **Command Query Responsibility Segregation (CQRS)** pattern across the Parking Domain:
    1. `parking.service.js` — **Command / Lifecycle Owner:** CRUD, inventory rules, slot capacity overrides, online/offline toggling.
    2. `parkingMedia.service.js` — **Media Owner:** Multer request processing, Cloudinary upload/delete, image URL normalization.
    3. `parkingSearch.service.js` — **Query / Discovery Owner:** Search, geospatial filtering, rating enrichment, pricing overrides, and sorting.
  - This avoids bloating `parking.service.js` (currently ~725 lines) into a monolithic 1000+-line file.

### Option B: Create fragmented micro-services (`parkingPricing.service.js`, `parkingLocation.service.js`)
- **Why it is rejected:**
  - `getApplicablePricing` is a small 25-line helper function only used by search and single-space reads. Creating a dedicated `parkingPricing.service.js` for 25 lines would violate the explicit service rule: *"Do NOT create unnecessary services. Avoid services that only contain one or two small methods. If fewer services produce a cleaner architecture, prefer fewer services."*
  - Similarly, separating location `$near` queries from attribute filtering would fracture cohesive search logic across files.

### Architectural Decision
We proceed with **Option A**: create **`backend/services/parkingSearch.service.js`** owning `getParkingSpaces` and exporting `getApplicablePricing`.

---

## 4. Verification Plan

After extracting `getParkingSpaces` and `getApplicablePricing` into `backend/services/parkingSearch.service.js` and thinning `backend/controllers/parking.js`:

1. **Syntax Verification:**
   - Execute `node --check backend/services/parkingSearch.service.js`
   - Execute `node --check backend/controllers/parking.js`
   - Execute `node --check backend/index.js`
2. **Regression & Behavior Verification:**
   - Verify that `GET /api/parking` with no params returns spaces sorted by `createdAt` descending.
   - Verify that geospatial query parameters (`lat`, `lng`, `radius`) construct identical `$near` MongoDB filters.
   - Verify that `minPrice`, `maxPrice`, `rating`, `amenities`, `minDiscount`, `hasOffer`, `pinkParkingOnly`, `parkingType`, and `onlyAvailable` filters perform identically.
   - Verify that `getApplicablePricing` and `getApplicableSpots` override evaluations remain 100% identical.
   - Verify that API payloads and HTTP status codes (`200 OK`, `400 Bad Request` on invalid date ranges, `500 Internal Server Error`) remain 100% backward compatible.
