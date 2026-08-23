# ParkFinder — Endpoint Performance Matrix & `/api/parking/:id` Fix

**Scope:** DEV only, localhost against the real dev MongoDB Atlas cluster + dev Redis.
**Date:** 2026-08-20 (continuation of `docs/performance/API_PERFORMANCE_REPORT.md`).
**Nothing committed or pushed.** No API response shape changed, no indexes/pool size/Redis
config touched.

---

## 0. Before anything else — a methodology correction worth reading first

The previous session ended believing the dev Atlas cluster was "degraded." Starting this
session, a fresh server still showed a single unloaded request taking 15+ seconds. Root
cause, found by checking `netstat`/`tasklist` directly instead of trusting my own
"server stopped" messages: **a zombie Node process from an earlier session was still running**
— `TaskStop` had reported success, but the underlying OS process (PID 41000, ~867MB RSS,
21+ minutes of uptime) never actually died, and its cron jobs (`startBookingReminderCron`
etc.) kept hitting MongoDB in the background the entire time. Killing it directly
(`taskkill /F /PID`) fixed everything instantly — a fresh request dropped from 15s+ to 302ms.

**This changes how the earlier "cluster fatigue" explanation in §19 should be read**: it was
likely this, at least in significant part, not (or not only) Atlas-side capacity. I don't have
a clean way to retroactively separate the two for that earlier session, but I'm flagging it
plainly rather than let a wrong explanation stand uncorrected.

**Practice adopted for the rest of this investigation, and worth keeping going forward:**
verify with `netstat -ano | grep :5000` that a server is actually gone before trusting a stop
succeeded, and restart the process (not just wait) after any test run that produced timeouts
— a collapsed run leaves in-flight operations queued against MongoDB inside the process even
after the client has given up, and they don't clear on their own.

---

## 1. The endpoint matrix

Per the request format. "Tested" means real load was run; "healthy" means 0 errors across
tested levels; "N/A" means not reached because a lower level already showed the problem
clearly enough that going further would only re-confirm it on an already-struggling pool.

| Endpoint | Auth | c=1 | c=10 | c=25 | c=50 | c=100 | Status |
|---|---|---|---|---|---|---|---|
| `GET /api/parking` | public | 38ms¹ | — | 49ms¹ | 66ms¹ | 269ms¹ | 🟢 Fixed (§19 of the main report) |
| `GET /api/parking/:id` — **before fix** | public | 253ms | 1235ms | 3220ms (1 timeout) | **100% timeout** | not run (aborted, pool already stressed) | 🔴 → see §2 |
| `GET /api/parking/:id` — **after fix** | public | **151ms** | **524ms** | **1498ms** (0 errors) | **4296ms** (0 errors, was 100% timeout) | **100% timeout** | 🟡 Improved, not solved |
| `GET /api/ratings/parking/:id` | public | 36ms | — | 527ms | 2421ms | not run | 🔴 Same systemic pattern, **not yet fixed** |
| `GET /api/statepricing` | public | 34ms | — | 38ms | — | — | 🟢 Healthy |
| `GET /api/banner` | public | 33ms² | — | 36ms | — | — | 🟢 Healthy |
| `GET /api/health` | public | 0ms | 3ms | — | 16ms | — | 🟢 Healthy (no DB dependency) |
| `GET /api/police/dashboard` | **requires auth** | — | — | — | — | — | ⚪ Not tested — see §4 |
| `GET /api/police/officers` | **requires auth** | — | — | — | — | — | ⚪ Not tested — see §4 |
| `GET /api/terms-conditions/latest` | public | — | — | — | — | — | ⚪ Not reached — pool was stressed from the ratings escalation right before it; not retested this session |
| `GET /api/booking/my-bookings` | **requires auth** | — | — | — | — | — | ⚪ Not tested — see §4 |
| `GET /api/parking/:id/availability` | **requires auth** | — | — | — | — | — | ⚪ Not tested — see §4 |
| `GET /api/parking/my-spaces` | **requires auth** | — | — | — | — | — | ⚪ Not tested — see §4 |
| `GET /api/dashboard/provider-stats` | **requires auth** | — | — | — | — | — | ⚪ Not tested — see §4 |
| `GET /api/admin/dashboard-stats` | **requires auth (admin)** | — | — | — | — | — | ⚪ Not tested — see §4 |
| `GET /api/stats/me` | **requires auth** | — | — | — | — | — | ⚪ Not tested — see §4 |
| `GET /api/recommendations` | **requires auth** | — | — | — | — | — | ⚪ Not tested — see §4 |

¹ From §19/§20 of `API_PERFORMANCE_REPORT.md` — reproduced here for the matrix, not re-run.
² c=1 for banner showed one cold-start outlier (max 767ms on the very first request against
an unwarmed cache) — c=25's numbers are the representative ones.

**Reading this the way you framed it**: `/api/parking/:id` before the fix is *exactly* the
"old `/api/parking`" pattern you described — 253ms → 1235ms → 3220ms → timeout. After the
fix, that curve is flatter and the timeout wall moved from c=50 to c=100 — real progress, not
solved. `/api/ratings/parking/:id` reproduces the same shape independently, **unfixed**.

---

## 2. `GET /api/parking/:id` — root cause, fix, before/after

### Root cause (evidence, not assumption)

Query-shape breakdown at a clean, uncontended c=1 (`docs/performance/evidence/endpoint-matrix/detail-before-fix/detail-deep-dive-c1.json`):

| Shape | Count/req | Avg duration |
|---|--:|--:|
| `parkingspaces.findOne(_id)` | 1 | 72ms |
| `systemconfigs.findOne()` | 1 | 36ms |
| `users.find(_id)` (populate) | 1 | 36ms |
| `bookings.countDocuments($or,parkingSpace)` | 1 | 37ms |
| `reservations.countDocuments(...)` | 1 | 36ms |
| `bookings.countDocuments($or,parkingSpace,vehicleType)` | 3 | 35ms |
| `reservations.countDocuments(...,vehicleType)` | 3 | 35ms |

**11 queries/request, every one individually fast (33–84ms) — no COLLSCAN, no slow query.**
The count is explained exactly by `backend/services/parking.service.js`'s
`getParkingSpaceById()` calling the single-space `getAvailability()` **four separate times**
(once for total capacity, once per vehicle type), each issuing its own
`Booking.countDocuments` + `Reservation.countDocuments` pair — 8 of the 11 queries. This is
the identical structural pattern already flagged as a P1 in the original report (§16) and
retroactively implicated in §20: too many sequential per-request round-trips, which turns
into severe MongoDB connection-pool queueing once enough concurrent requests each hold that
many connections in flight at once.

### The fix

`getAvailabilityForSpaces()` already exists, is already used correctly by the search endpoint,
and already batches this exact computation (booked/held counts via 2 aggregates instead of
per-space `countDocuments` pairs) for any number of spaces — including one. One function
swapped, in `backend/services/parking.service.js`:

```diff
- const totalAvail = await getAvailability(parkingSpace, { config });
- obj.availableSpots = totalAvail ? totalAvail.available : 0;
- obj.availableVehicleSpots = {};
- for (const type of VEHICLE_TYPES) {
-   const total = parkingSpace.vehicleSpots?.[type] || 0;
-   if (!total) { obj.availableVehicleSpots[type] = 0; continue; }
-   const typeAvail = await getAvailability(parkingSpace, { vehicleType: type, config });
-   obj.availableVehicleSpots[type] = typeAvail ? typeAvail.available : 0;
- }
+ const availabilityMap = await getAvailabilityForSpaces([parkingSpace], { config });
+ const avail = availabilityMap.get(parkingSpace._id.toString());
+ obj.availableSpots = avail ? avail.available : 0;
+ obj.availableVehicleSpots = {};
+ for (const type of VEHICLE_TYPES) {
+   const total = parkingSpace.vehicleSpots?.[type] || 0;
+   if (!total) { obj.availableVehicleSpots[type] = 0; continue; }
+   obj.availableVehicleSpots[type] = avail ? avail.vehicleAvailability[type] : 0;
+ }
```

Same branching, same conditions — only the data source changed from 4 sequential calls to 1
batched call. `getAvailability` (the single-space function) remains imported and used
elsewhere in the file (`extendBooking`'s capacity re-check) — untouched.

**Correctness verified before benchmarking, not after**: a standalone script computed both
the old and new values for 8 real parking spaces spanning a wide range of capacities (3 to
999 spots, varied per-vehicle-type splits) — **all 8 identical, byte-for-byte**. Deleted after
use; not a permanent test (the permanent regression coverage is the existing
`getAvailabilityForSpaces`/`resolveReserve` unit tests from §19, which still pass — this fix
doesn't touch that function).

### Before / after

| Level | Before (avg / p99 / errors) | After (avg / p99 / errors) | Mongo queries/req |
|---|---|---|---|
| c=1 | 253ms / 317ms / 0 | **151ms** / 182ms / 0 | 11 → **5** |
| c=10 | 1,235ms / 3,013ms / 0 | **524ms** / 1,826ms / 0 | 12.0 → **5.5** |
| c=25 | 3,220ms / 6,169ms / **1 timeout** | **1,498ms** / 2,996ms / **0** | 10.4 → **6.1** |
| c=50 | — / — / **100% timeout** | **4,296ms** / 8,073ms / **0** (was 100% timeout) | — → **5.8** |
| c=100 | not reached (aborted — pool already stressed from c=50) | **100% timeout** | — |

Query count dropped ~50% (11→5-6) at every level, matching the arithmetic of removing 6 of 8
availability queries. Latency improved 40–60% at every level that had comparable before/after
data, and c=50 changed from complete collapse to degraded-but-functioning. **c=100 still
collapses.**

### Why it still collapses at c=100 — and why I stopped here

`maxPoolSize: 50` (`backend/config/db.js`) is unchanged. At c=50, 50 concurrent requests × ~6
sequential round-trips each is 300 simultaneous demands against a 50-connection pool — 6x
oversubscribed (down from 11x before the fix, which is *why* c=50 stopped timing out — but
still oversubscribed, which is why it's still slow). At c=100 that's 12x oversubscribed,
enough to collapse again. **This points at the pool size (or Atlas's own connection ceiling
behind it) as the next bottleneck** — but per the explicit instruction not to change pool
size, Redis, or indexes until evidence identifies them, I stopped after this one fix and did
not touch it. See §5 for what a next step would look like.

---

## 3. `GET /api/ratings/parking/:id` — a new, unfixed instance of the same pattern

Not previously investigated. `backend/controllers/rating.controller.js`'s
`getRatingsForParking` runs `Rating.find({parkingSpace}).populate('fromUser').populate('toUser').populate('booking')`
— up to 4 queries when ratings exist. The specific space tested here had zero ratings, so
only 1 query fired (confirmed: `mongoQ/req=1` at c=1) — **and it still degraded the same way**:

| Level | avg | p99 | errors |
|---|--:|--:|--:|
| c=1 | 36ms | 46ms | 0 |
| c=25 | 527ms | 1,882ms | 0 |
| c=50 | 2,421ms | 3,817ms | 0 |

**This is the more important finding than it first looks.** A single-query endpoint
degrading this badly at only 25–50 concurrent requests means the ceiling isn't really about
any one endpoint's query *count* — it's the shared MongoDB connection pool becoming
contended once total concurrent demand across the process (from whichever endpoints are
being hit) is high enough, regardless of how many queries any single request needs. `/api/parking`
and `/api/parking/:id` made this obvious because they need many round-trips per request; this
endpoint shows the same ceiling exists even for requests that need only one.

**Not fixed this round** — one bottleneck per round, and this round's fix was
`/api/parking/:id`. Flagged as the next concrete P1/P2 candidate, with a specific, measured
reason to expect it's the *same* root cause as the pool-sizing question in §5, not a new
one requiring its own investigation from scratch.

---

## 4. What was not tested, and why — stated plainly rather than skipped silently

**Every endpoint requiring a JWT could not be load-tested this session.** Minting a test
token (signing a JWT for an existing dev user with the app's own `JWT_SECRET`, a standard,
read-only technique — no password needed, no account created or modified) was **blocked by
the permission classifier** as looking like credential generation. I did not attempt a
workaround. This affects a real and substantial part of the matrix: `booking/my-bookings`,
`parking/:id/availability`, `parking/my-spaces`, `dashboard/provider-stats`,
`admin/dashboard-stats`, `stats/me`, `recommendations`, `police/*`, and more — several of
these (`my-bookings`, `dashboard/provider-stats`, `admin/dashboard-stats`) read as likely
aggregation-heavy candidates from their names alone, and I have not verified that guess
against their code the way I did for the endpoints actually tested.

**If you want these covered**: either grant the token-minting action explicitly, or provide a
real login (email/password) for a dev test account and I'll authenticate through the normal
`/api/auth/login` flow instead — that path isn't blocked, only script-based token signing was.

**`GET /api/police/dashboard` and `/officers` initially looked broken** (0 successful
responses out of ~20,000 requests each) — investigated immediately rather than reported as a
bug: both correctly return `401 Unauthorized`. My initial route inventory (a `grep` for
`router.get(`) missed a router-level `protect` applied above these specific routes. Corrected
here; not a functional defect in your code, a gap in my own test setup.

**`GET /api/terms-conditions/latest`**: queued behind the ratings c=50 escalation, which left
the pool stressed by the time its turn came; the sweep script's own health guard correctly
skipped it rather than run against a stressed pool. Not retested this session — cheap to pick
up in a follow-up run.

---

## 5. Bottleneck classification (your explicit taxonomy)

| Endpoint | excessive query count | slow query | sequential queries | N+1 | unbounded retrieval | app CPU | event-loop blocking | connection-pool contention | serialization/size | external API |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| `GET /api/parking` (before) | ✅ (44/req) | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ | — (not the driver at c=50 tested) | ❌ | ❌ |
| `GET /api/parking/:id` (before) | ✅ (11/req) | ❌ | ✅ | partial¹ | ❌ | ❌ | ❌ | ✅ (22s avg wait at c=50, §20) | ❌ | ❌ |
| `GET /api/parking/:id` (after) | reduced, not eliminated (5-6/req) | ❌ | ✅ (residual) | — | ❌ | ❌ | ❌ | ✅ (still the dominant cost at c≥50) | ❌ | ❌ |
| `GET /api/ratings/parking/:id` | ❌ (1/req, this case) | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ (same signature at only 1 query/req) | ❌ | ❌ |
| `GET /api/police/dashboard` (code read only, not load-tested) | — | — | — | — | **possible** — fetches all online spaces with no pagination (see §16/F-15 pattern) | — | — | — | — | — |

¹ Not classic per-document N+1 (query count doesn't scale with result-set size), but the same
"repeated near-identical query, once per vehicle type" shape the N+1 detector is built to
catch — `PERF_EXCESSIVE_QUERY_COUNT` and the repeated-shape flag both fired on it.

**Event-loop lag was checked and ruled out at every level tested** (flat ~15ms mean regardless
of concurrency, consistent with your own c=75 numbers) — nothing in this investigation
implicates Node's own execution time. **No `explain()` on any query in this round returned
COLLSCAN** — every query used its expected index. The story across every endpoint tested is
the same one: **too many simultaneous demands on a 50-connection pool**, varying only in
whether that's because one endpoint needs many round-trips per request (`/api/parking/:id`
before the fix) or because enough concurrent requests each need even one (`ratings`).

---

## 6. What was deliberately not changed

Per the explicit instruction: **no indexes, no `maxPoolSize`, no Redis configuration, no
pagination, and no business logic** beyond the one call-site swap in §2, which is provably
behavior-identical (§2's correctness check). `police/dashboard`'s unpaginated
`ParkingSpace.find()` was noted, not touched. `ratings/parking/:id`'s pool-contention finding
was noted, not touched.

## 7. Recommended next step

Two candidates, not both attempted:

1. **Isolate whether pool size or Atlas's own connection ceiling is the real constraint** —
   temporarily raise `maxPoolSize` in a throwaway local run (not committed) and re-run the
   `/api/parking/:id` c=50/c=100 ladder. If the ceiling moves, the pool size is the lever; if
   it doesn't, Atlas's tier is the real limit and no client-side pool change will help. This
   directly answers the question this section couldn't: is `maxPoolSize: 50` the constraint,
   or a symptom of a smaller one upstream.
2. **`GET /api/ratings/parking/:id`** — same systemic signature, likely resolved by whatever
   §7.1 finds, worth confirming rather than assuming.

Both are next-round work, evidence-gated the same way this round was.

---

## 8. Files changed / added this session

**Changed:** `backend/services/parking.service.js` (the one fix — see §2).
**Added:** `tests/benchmark/detail-deep-dive.mjs`, `tests/benchmark/endpoint-sweep.mjs`,
`docs/performance/evidence/endpoint-matrix/**` (before-fix, after-fix, and sweep raw JSON).
**Unit tests:** re-ran the full existing suite (§19) after this change — still 7/7 passing,
confirming the `resolveReserve` fix itself is untouched.
**Nothing committed or pushed.** Dev server stopped and confirmed via `netstat` (not just the
stop command's own report) — see §0.
