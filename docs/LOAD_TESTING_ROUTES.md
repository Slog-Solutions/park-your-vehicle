# API Route Catalog & Load Testing Guide

This document outlines the primary API routes across user journeys (authentication, buyer search, checkout, seller management, and utility payments), their Redis caching configuration, and how to execute high-throughput and concurrency load tests.

---

## 1. User Workflow Route Map

### Phase 1: Authentication & App Launch (Every User)
Triggered when a user opens the application or authenticates.

| Method | Endpoint | Description | Cache Status | Rate Limit |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | User/Seller authentication | **Do Not Cache** | 20 req / 15m |
| `GET` | `/api/users/profile` | Current session & account details | Direct DB | Global (120 req/m) |
| `GET` | `/api/stats/me` | User statistics & aggregate counts | **Cached** (60s, User-Scoped) | Global (120 req/m) |
| `GET` | `/api/banner` | Homepage banners | **Cached** (1 hour) | Global (120 req/m) |
| `GET` | `/api/partnership-banner` | Strategic partner banners | **Cached** (1 hour) | Global (120 req/m) |
| `GET` | `/api/terms-conditions/latest?type=buyer` | Platform legal terms | **Cached** (24 hours) | Global (120 req/m) |

---

### Phase 2: Buyer Discovery & Search (Highest Read Traffic)
The primary browsing flow where users explore nearby parking spaces and view detailed slot maps.

| Method | Endpoint | Description | Cache Status | Rate Limit |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/parking?lat=28.6139&lng=77.2090&radius=5000&vehicleType=fourWheeler` | Geospatial parking search | **Cached** (60s, Query Hash + In-flight Lock) | 60 req / 1m |
| `GET` | `/api/recommendations` | Personalized "Book Again" & suggestions | **Cached** (5 mins, User-Scoped) | Global (120 req/m) |
| `GET` | `/api/booking/data/vehicles` | User vehicle list | Direct DB | Global (120 req/m) |
| `GET` | `/api/parking/:id` | Parking space overview (photos, rates, rules) | **Cached** (10 mins) | Global (120 req/m) |
| `GET` | `/api/ratings/parking/:parkingSpaceId` | User reviews & average ratings | **Cached** (10 mins) | Global (120 req/m) |
| `GET` | `/api/parking/:id/layout/published` | Published slot blueprint layout | **Cached** (30 mins) | Global (120 req/m) |
| `GET` | `/api/parking/:id/slots/availability?start=...&end=...` | Real-time slot availability | **Do Not Cache** (Live State) | Global (120 req/m) |

---

### Phase 3: Checkout, Pre-Booking & Active Parking
Triggered when a buyer selects a slot and initiates a booking.

| Method | Endpoint | Description | Cache Status | Rate Limit |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/coupon/available` | Active promotional coupons | **Cached** (5 mins) | Global (120 req/m) |
| `GET` | `/api/terms-conditions/latest?type=buyer` | Checkout terms agreement | **Cached** (24 hours) | Global (120 req/m) |
| `POST` | `/api/booking/hold-slot` | Temporary lock on slot during payment | **Do Not Cache** (Distributed Lock) | Booking limiter |
| `POST` | `/api/payment/create-order` | Gateway checkout order generation | **Do Not Cache** (Distributed Lock) | Payment limiter |
| `GET` | `/api/booking/my-bookings` | User active & historical bookings | Direct DB | Global (120 req/m) |
| `GET` | `/api/booking/:id` | Single booking QR & pass details | Direct DB | Global (120 req/m) |

---

### Phase 4: Seller & Operator Management Flow
Continuously polled and refreshed by parking space owners and attendants.

| Method | Endpoint | Description | Cache Status | Rate Limit |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/dashboard/provider-stats` | High-level earnings & spot counts | **Cached** (60s, Seller-Scoped) | Global (120 req/m) |
| `GET` | `/api/dashboard/deep-analytics?timeframe=7d` | Deep aggregation analytics charts | **Cached** (60s, Seller-Scoped) | Global (120 req/m) |
| `GET` | `/api/dashboard/provider-stats/:spaceId` | Individual space statistics | **Cached** (60s, Seller-Scoped) | Global (120 req/m) |
| `GET` | `/api/parking/my-spaces` | Registered spaces owned by seller | Direct DB | Global (120 req/m) |
| `GET` | `/api/parking/:id/slot-grid` | Operator live slot matrix | Direct DB | Global (120 req/m) |
| `GET` | `/api/parking/:id/slots/live` | Real-time vehicle check-in/out status | **Do Not Cache** (Live State) | Global (120 req/m) |
| `GET` | `/api/booking/provider-bookings` | Incoming bookings for seller | Direct DB | Global (120 req/m) |

---

### Phase 5: Value-Added Utilities (BBPS & Mobile Recharge)
High-read reference catalogs accessed frequently by users for bill payment and recharges.

| Method | Endpoint | Description | Cache Status | Rate Limit |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/bbps/categories` | Utility service categories | **Cached** (1 hour) | Global (120 req/m) |
| `GET` | `/api/bbps/billers/:service` | Operators by utility category | **Cached** (1 hour) | Global (120 req/m) |
| `GET` | `/api/bbps/biller/:opid` | Required biller parameter schema | **Cached** (1 hour) | Global (120 req/m) |
| `POST` | `/api/bbps/bill-fetch` | External KwikAPI bill lookup | **Cached** (5 mins, BBPS Cache) | Global (120 req/m) |
| `GET` | `/api/recharge/mobile/plans?opid=...&circle_code=...` | Prepaid telecom plans | **Cached** (1 hour) | Global (120 req/m) |
| `GET` | `/api/recharge/dth/operators` | DTH provider catalog | **Cached** (1 hour) | Global (120 req/m) |
| `GET` | `/api/recharge/dth/plans/:opid` | DTH recharge plans | **Cached** (1 hour) | Global (120 req/m) |

---

## 2. Load Testing Execution Guide

### Step 1: Disable Rate Limiting During Testing
To prevent the client IP from being throttled with `429 Too Many Requests`:
In `backend/.env`, set:
```env
DISABLE_RATE_LIMITING=true
```
*(Remember to remove or set to `false` when tests are complete).*

---

### Step 2: High-Throughput Read Benchmark (Target: 500 – 2,000+ RPS)
Verify that cached responses are served from Redis memory with sub-10ms response times and MongoDB CPU stays flat.

**Candidate Endpoints:**
* `GET /api/terms-conditions/latest?type=buyer`
* `GET /api/parking/:id`
* `GET /api/parking/:id/layout/published`
* `GET /api/bbps/categories`
* `GET /api/dashboard/provider-stats` *(with Bearer auth token)*

**Sample Autocannon Command:**
```bash
npx autocannon -c 100 -d 30 -m GET "http://localhost:5000/api/terms-conditions/latest?type=buyer"
```

**What to Check:**
* Verify response headers contain `X-Cache: HIT`.
* Latency should be `< 15ms` for the 95th percentile (p95).
* Zero 429 or 500 status codes.

---

### Step 3: Transactional Concurrency Test (Target: 20 – 100 RPS)
Verify that distributed locking (`withLock`) prevents race conditions and double slot allocation.

**Candidate Endpoints:**
* `POST /api/booking/hold-slot`
* `POST /api/booking`
* `POST /api/payment/create-order`

**What to Check:**
* No slot is ever double-allocated for overlapping time slots.
* MongoDB transactional rollbacks or lock timeouts return structured errors rather than unhandled server crashes.

