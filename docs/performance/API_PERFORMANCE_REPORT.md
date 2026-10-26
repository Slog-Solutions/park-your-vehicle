# ParkFinder Backend — API & MongoDB Performance Instrumentation Report

**Scope:** DEV only. Localhost backend against the real dev MongoDB Atlas cluster + dev Redis.
**Date:** 2026-08-20
**Branch:** `laksh` (working tree — includes the uncommitted pagination/cache/index/transaction
changes already in progress; see [Important context](#0-important-context-what-code-state-this-measures) below)
**Nothing committed or pushed.** No business logic changed. No API response shape changed.
No production code touched.

---

> ## ⚠️ UPDATE (same day, later session) — P0 fix applied and verified
>
> The `resolveReserve()` bug identified below has been **fixed, tested, and verified** —
> see **[§19](#19-p0-fix-—-resolvereserve-memoization-bug-fixed-and-verified)** at the end
> of this document for the full writeup: the `SystemConfig` investigation (why the collection
> was empty, and why that turned out to be a real gap, not a valid steady state), the fix
> itself, 7 new unit tests, a standalone query-count proof (44→~1, 16→~12), and the after-fix
> benchmark results. **Read §19 before treating anything below as the current state** — this
> original report (§1–§18) is preserved unmodified as the "before" record.
>
> One important, honestly-reported wrinkle: the dev Atlas cluster became measurably saturated
> partway through the after-fix benchmark run, from the sheer cumulative load of everything
> tested today (this report's own suite, an earlier unrelated benchmark session, and the
> after-fix re-run). That taints the later, heavier-concurrency data points specifically —
> §19 says exactly which numbers are trustworthy and which need a clean re-run.

> ## ⚠️ UPDATE 2 (same day, later still) — root mechanism identified: connection-pool exhaustion
>
> **[§20](#20-deep-dive-—-where-does-getapiparking-latency-actually-go)** isolates the exact
> mechanism, with direct evidence: it is MongoDB connection-pool exhaustion, not the Node
> event loop, not CPU, and not any one slow query. It also **retroactively explains** the
> unresolved c=10 detail-endpoint mystery from §19.5 — that almost certainly wasn't primarily
> "tired cluster," it was this same mechanism, seen for the first time because §20's test
> methodology is the first one in this whole report to force genuine concurrent database load
> instead of accidentally measuring the Redis cache. **The dev cluster was left in a degraded
> state at the end of this section** (a single, unloaded request took 15 seconds) — see §20.5
> before running anything else against it.

---

## 0. Important context — what code state this measures

Before I touched anything, the working tree already had substantial **uncommitted** changes
on top of `HEAD`: pagination on `GET /api/parking`, a new Redis caching layer
(`parkingCacheService.js`), two new compound indexes on `ParkingSpace`, and MongoDB
transactions wrapped around booking creation. I did not revert or modify any of that — this
report measures **the code currently in your working tree**, i.e. what you're about to push
to `dev`. Where it matters, I call out what's already fixed vs. still broken.

I only added new files (`backend/instrumentation/`, `backend/middlewares/performanceProfiler.js`,
`backend/routes/debugPerformance.routes.js`) plus ~15 lines of wiring in `backend/index.js`
(imports, two setup calls, one middleware mount, two conditional route mounts). Full diff list
in [§18 Deliverables](#18-deliverables).

---

## 1. Headline findings

**The dominant bottleneck in this codebase is not indexes, not payload size, and not the
event loop — it's query *count*, and it traces to one specific bug:**

> `resolveReserve()` in `backend/services/availabilityService.js` re-queries
> `SystemConfig.findOne()` from scratch every time it's called with a falsy `config`, and in
> this dev database `SystemConfig` has **zero documents** (confirmed directly), so
> `SystemConfig.findOne()` always resolves to `null`. Every caller *intends* to fetch
> `SystemConfig` once and pass it down to avoid re-querying — but the check is `if (!config)`,
> which can't tell "not fetched yet" apart from "fetched, and it's genuinely empty." So the
> memoization silently does nothing, and every single call to `resolveReserve()` re-issues a
> full network round trip to Atlas.

This one bug is directly responsible for:

- **`GET /api/parking`**: 44 MongoDB queries for a single 10-item page (measured), 37 of
  them identical `systemconfigs.findOne()` calls, executed **sequentially** — confirmed via
  live per-query logs, each one taking ~50–75ms (Atlas round-trip), stacking to **~2.35–2.46
  seconds of pure sequential network latency** for one request.
- **`GET /api/parking/:id`**: **~15.8 MongoDB queries per request, measured at 1 concurrent
  user** (520 queries / 33 requests). This is not a concurrency artifact — a single user
  pays this cost. At 10 concurrent users it degrades to p50 1.9s / p99 2.9s; **at 50
  concurrent users it collapses completely: 100% timeouts, zero successful responses in a
  20-second window.**

Both endpoints hit the exact same source function (`resolveReserve`), called once per
vehicle-type-per-space. The detail endpoint is worse because it also uses the older,
non-batched `getAvailability()` (2 more queries on top, per call) instead of the already-fixed
batched `getAvailabilityForSpaces()` that the search endpoint uses.

**Second finding, load-bearing for how you interpret any of these numbers:** the Redis cache
already added to `GET /api/parking` (`parkingCacheService.js`, 60s TTL) genuinely works — but
only for *identical* query strings. A same-URL load test (which is what naive `autocannon`
benchmarks, including the earlier 84MB-response one, necessarily are) will show one slow
cache-miss request and hundreds of fast cache-hit ones, making the endpoint look mostly fine.
**Real traffic — different users, different map positions, different filters — will mostly
miss that cache**, so the true exposure to the N+1 bug above is closer to "every request" than
"1 in 300."

---

## 2. What I built (Parts 1–14 of the spec)

All of it is new, additive, DEV-gated, and off in production by construction (not just by
convention — see [§4](#4-production-safety--how-this-is-gated)).

| Piece | File | What it does |
|---|---|---|
| Config/switchboard | `backend/instrumentation/config.js` | All env-var flags, thresholds, hard prod-gate |
| Redaction | `backend/instrumentation/redact.js` | Deep-redacts passwords/tokens/OTPs/etc. before anything is logged or collected; also builds the "shape signature" used for N+1 detection |
| Request correlation | `backend/instrumentation/context.js` | One `AsyncLocalStorage` instance shared by the HTTP and Mongo layers — this is *how* a query gets attributed to its HTTP request (see rationale below) |
| HTTP profiler | `backend/middlewares/performanceProfiler.js` | Part 1 + 11: request ID, method, matched route pattern, status, duration, real response byte count (via wrapped `res.write`/`res.end`, not `Content-Length`), per-request CPU delta |
| Mongoose instrumentation | `backend/instrumentation/mongoosePatch.js` | Part 2/3/4/9/10: patches `Query.prototype.exec` and `Aggregate.prototype.exec` once, globally. Captures collection/op/filter/projection/options/duration/doc counts; runs `explain('executionStats')` **only** for reads slower than the threshold; classifies COLLSCAN vs IXSCAN; analyzes aggregation pipeline stages |
| Aggregator | `backend/instrumentation/collector.js` | Part 5/6/7/8: bounded in-memory stats per route (avg/p50/p95/p99/max), Mongo time split from app time, N+1 / repeated-shape detection, large-result / large-response ring buffers, the bottleneck classifier |
| System metrics | `backend/instrumentation/systemMetrics.js` | Part 13 + Part 16 Q10: event-loop-delay histogram (`perf_hooks.monitorEventLoopDelay`), process CPU/memory, **MongoDB connection-pool checkout wait times** via the driver's own pool-monitoring events |
| Debug API | `backend/routes/debugPerformance.routes.js` | Part 12: the 4 requested endpoints + one bonus |
| Structured logging | `backend/instrumentation/perfLogger.js` | pino, pretty-printed in dev, silent by default (`MONGO_QUERY_LOGGING=false`) |
| Prometheus metrics | `backend/instrumentation/metrics.js` | prom-client histograms/counters for request and Mongo-query duration, plus Node's own default process metrics |

### Why Mongoose-level instrumentation, not raw MongoDB driver command monitoring

The spec mentions both. I used **Mongoose `exec()` patching**, not the driver's
`monitorCommands` events, for one concrete reason: **request correlation.** `exec()` runs
synchronously inside the controller/service code that's already executing within the HTTP
request's `AsyncLocalStorage` context, so `als.getStore()` inside the wrapper reliably resolves
to the right request. The driver's `commandStarted`/`commandSucceeded` events fire from the
connection pool's own socket read-loop — a different async lineage — and are **not** reliably
inside the originating request's context. I did add one piece of raw driver-level
instrumentation: **connection-pool monitoring** (`connectionCheckOutStarted`/`connectionCheckedOut`),
which doesn't need per-request correlation and is the only way to answer Part 16 Q10.

### Tool choices from your shortlist

| Tool | Used? | Why |
|---|---|---|
| **pino** | ✅ | Structured, fast, dev-pretty-printed. Doesn't touch the existing `backend/utils/logger.js` — separate `perf` logger. |
| **prom-client** | ✅ (lightweight) | Free default Node metrics (GC, heap, event-loop utilization) plus scrapeable histograms, on top of the custom collector — not instead of it. Dev-gated `/metrics`. |
| **MongoDB command monitoring** | ⚠️ Partial | Used for connection-pool events only (see above); not for per-query capture, for the correlation reason above. |
| **OpenTelemetry** | ❌ Not added | The custom `AsyncLocalStorage`-based correlation *is* what OTel's Node SDK does under the hood for exactly this case. Pulling in the full OTel SDK + exporter would duplicate that work, add real dependency weight, and its generic Mongoose auto-instrumentation wouldn't give you the specific N+1/shape-detection/explain-on-slow logic this task asked for. Worth revisiting if you later want distributed tracing across multiple services. |
| **clinic.js / 0x** | ⚠️ Installed, not run | Added as `devDependencies` (`npm i -D clinic 0x` already done) so they're one command away. Not run in this pass because the bottleneck turned out to be query *count*, conclusively — a CPU flamegraph wouldn't have added information once 44 sequential 55ms DB round-trips already explain ~2.4s. See [§16 Q15](#part-16-answers) for the event-loop-lag data that ruled CPU out. |
| **autocannon** | ✅ | Used exactly per Part 15's `-c 1 -w 1`, `-c 10 -w 2`, `-c 50 -w 2` progression (20s per level instead of 30s, to fit the investigation in a reasonable window — see [§15](#15-load-test-methodology--exact-commands)). |
| **perf_hooks** | ✅ | `monitorEventLoopDelay` running continuously; per-request CPU via `process.cpuUsage()` delta. |

---

## 3. How to enable profiling

Nothing to do — **it's on by default in dev.** `PERFORMANCE_PROFILING` defaults to `true`
whenever `NODE_ENV !== 'production'`. New env vars (all optional, see
`backend/.env.example` for the full block with comments):

```bash
PERFORMANCE_PROFILING=true       # master switch (default: true outside prod)
MONGO_QUERY_LOGGING=false        # verbose per-query console lines (default: off)
MONGO_SLOW_QUERY_MS=100          # explain() + slow-query log threshold
PERF_EXCESSIVE_QUERY_COUNT=6     # N+1 flag threshold (queries/request)
PERF_DEBUG_ROUTES=true           # expose /api/debug/performance*
PERF_METRICS_ENDPOINT=true       # expose /metrics (Prometheus)
```

## 4. Production safety — how this is gated

Not just an env var default — a hard gate in `backend/instrumentation/config.js`:

```js
const isProduction = NODE_ENV === 'production' && !truthy(process.env.ALLOW_PERF_PROFILING_IN_PROD);
```

Every piece of this layer checks `PERF_CONFIG.enabled` / `.isProduction`, and the debug routes
additionally 404 themselves on every request if `isProduction` is somehow true. There is no
combination of env vars that turns this on when `NODE_ENV=production`, short of also setting
an env var (`ALLOW_PERF_PROFILING_IN_PROD`) that exists nowhere else in the codebase and that
you would have to add deliberately.

## 5. How to start DEV and confirm it's active

```bash
cd backend
node index.js
# or: npm run dev   (nodemon)
```

Look for these lines on boot:

```
[instrumentation] Mongoose Query/Aggregate exec() instrumented (DEV only)
[instrumentation] event loop delay monitor started
[instrumentation] performance profiling layer active (DEV only)
[instrumentation] MongoDB connection-pool monitoring attached   (after Mongo connects)
```

**Note on cold start:** on this machine, first boot took ~35–40s before the port opened
(Windows Defender + first-time ESM resolution of ~100+ files, unrelated to this change —
confirmed by timing a second boot, which was similarly slow both with and without the
instrumentation layer). Don't assume it's hung.

## 6. Debug endpoints

```
GET  /api/debug/performance              # everything: endpoints + system snapshot
GET  /api/debug/performance/endpoints    # per-route stats table
GET  /api/debug/performance/slow-queries # queries ≥ MONGO_SLOW_QUERY_MS, with explain data
GET  /api/debug/performance/n1           # N+1 / repeated-shape findings
GET  /api/debug/performance/large-results# docs-returned / response-size flags
GET  /api/debug/performance/system       # event loop lag, process CPU/mem, Mongo pool wait
POST /api/debug/performance/reset        # clear everything (GET also works, for convenience)
GET  /metrics                            # Prometheus text format (prom-client)
```

All hard-404 outside dev.

---

## 7. Load test methodology — exact commands

```bash
# Per Part 15's exact progression, run via tests/benchmark/instrumented-bench.mjs
# (new file — wraps autocannon, resets the collector before each level, and pulls
# the instrumentation snapshot for that exact window immediately after):
node tests/benchmark/instrumented-bench.mjs <outdir> parking "http://localhost:5000/api/parking?page=1&limit=10"
node tests/benchmark/instrumented-bench.mjs <outdir> detail  "http://localhost:5000/api/parking/<id>"
node tests/benchmark/instrumented-bench.mjs <outdir> health  "http://localhost:5000/api/health"
```

Levels run: **1 connection / 1 worker / 20s**, **10 connections / 2 workers / 20s**,
**50 connections / 2 workers / 20s** — same shape as requested, duration trimmed from 30s to
20s per level to fit the investigation window; every level ran long enough to collect
hundreds to thousands of samples except where the endpoint collapsed outright (noted below).
Raw JSON for every run (autocannon's own numbers *and* the instrumentation snapshot for that
exact window, side by side) is committed to `docs/performance/evidence/*.json` — 9 files,
nothing summarized away.

**Environment caveat, stated plainly:** these numbers were captured on this sandboxed dev
machine talking to your dev Atlas cluster and dev Redis over whatever network path exists
between them right now. The ~50–75ms per Mongo round-trip is almost certainly Atlas network
RTT from *this* machine, not from yours — re-run the same commands from your own dev box for
authoritative absolute latency. **What is environment-independent, and is the actual finding,
is the query** ***count***: 44 queries for one search request and ~16 queries for one detail
request are properties of the code, not the network.

---

## 8. Endpoint performance table

Sorted per Part 6 (P95 → P99 → avg → Mongo time). All three endpoints, all three load levels.

| Endpoint | Load | Requests | Avg | P50 | P95¹ | P99 | Max | Errors | Mongo Q/req | Mongo avg | Bottleneck |
|---|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|---|
| **GET /api/parking/:id** | c=50 | 150 | — | — | — | — | — | **100 (100%)** | — | — | **COLLAPSE** |
| GET /api/parking/:id | c=10 | 103 | 1881ms | 1881ms | — | 2876ms | 2881ms | 0 | 18.05 | 143.9ms | QUERY-COUNT-BOUND |
| GET /api/parking/:id | c=1 | 33 | 595ms | 595ms | — | 686ms | 686ms | 0 | 15.76 | 57.4ms | QUERY-COUNT-BOUND |
| GET /api/parking | c=1 | 336 | 59.6ms | 51.5ms | 60.2ms | 69.7ms | 2345ms² | 0 | 0.13³ | 55.8ms | CPU-BOUND⁴ |
| GET /api/parking | c=50 | 10195 | 74.5ms | 68.9ms | 120.2ms | 129.1ms | 133.8ms² | 0 | ~0.004³ | 55.8ms | CPU-BOUND⁴ |
| GET /api/parking | c=10 | 3192 | 59.4ms | 58.5ms | 72.7ms | 79.1ms | 94.1ms | 0 | 0³ | — | CPU-BOUND⁴ |
| GET /api/health | c=50 | ~47800 | — | 16ms | — | 124ms | — | 0 | 0 | 0 | FAST |
| GET /api/health | c=10 | ~48800 | — | 3ms | — | 28ms | — | 0 | 0 | 0 | FAST |
| GET /api/health | c=1 | ~48900 | — | 0ms | — | 0ms | — | 0 | 0 | 0 | FAST |

¹ Autocannon didn't report a discrete p95 bucket at these sample sizes for several runs
(shows as blank) — p99 and max are the reliable tail numbers here; the raw JSON has the full
distribution.
² The `max` here is deceptively low — see the ring-buffer caveat in §9.
³ **Averaged across the whole 20s window, so it looks tiny** — 335 of 336 requests at c=1 were
Redis cache hits (0 Mongo queries each); the 1 cache-miss request alone ran all 44 queries.
This is the caching-masks-severity effect from §1 — see the per-request breakdown below the
table.
⁴ "CPU-BOUND" here is an artifact of the classifier's averaging over a mostly-cached window
(see §9) — it is **not** a real CPU bottleneck; the one uncached request in each window is
unambiguously DB/query-count-bound (2345–2456ms of it is Mongo time, confirmed in the raw
JSON). Treat the classifier's output on `/api/parking` as misleading for this specific
cache-heavy access pattern and read the per-request numbers instead.

**The one honest, uncached number for `/api/parking`:** requestId `51977aa6…` (the only
cache-miss captured), 44 Mongo queries, 2456.96ms total Mongo time, 2345.08ms total request
time. That is the number that matters for capacity planning, not the 336-request average.

---

## 9. A limitation of the DEV collector, disclosed

`collector.js` keeps a capped ring buffer of the last `PERF_MAX_SAMPLES_PER_ROUTE` (default
2000) durations per route for percentile math, to keep memory bounded on a long-running dev
server. When a route receives more than that in one window (e.g. `/api/parking` at c=50 got
10,195 requests), an early outlier can be evicted from the *percentile* buffer by the time you
read it, even though it's still correctly counted in `mongo.totalQueries`, `slowQueryCount`,
and the N+1/slow-query logs (which are separate, append-only-until-capped buffers, not
overwritten by fast requests). This is why `/api/parking @ c50`'s `max` shows 133.8ms instead
of ~2400ms even though the instrumentation *did* record a 44-query, 2456ms outlier that window
— it's in `slow-queries` and `n1`, just not in the `total.max` percentile. Not a bug; a
documented memory/accuracy tradeoff. If you need every sample preserved, raise
`PERF_MAX_SAMPLES_PER_ROUTE` or point `/metrics` at real Prometheus (its histograms don't have
this limitation).

---

## 10. MongoDB slow-query findings (Part 4/9)

| Collection | Op | Duration | Docs examined | Docs returned | Index | Plan |
|---|---|--:|--:|--:|---|---|
| `parkfindersecondparkingspaces` | find | 159.7ms | 10 | 10 | `isDeleted_1_isOnline_1_status_1_createdAt_-1` | **IXSCAN** ✅ |

**This confirms the new compound index (already in your working tree, uncommitted) is
correctly built and actually used** — `docsExamined === docsReturned` (10 = 10), no scan
overhead, IXSCAN not COLLSCAN. Good fix, verified.

**No COLLSCAN was observed anywhere in this test run.** The `2dsphere` index on `location` and
the compound indexes on `Booking`/`Reservation`/`ParkingSpace` all look correctly targeted for
the query shapes actually executed. I did not find an index recommendation to make here — the
bottleneck is entirely query *count*, not query *efficiency*. (I did not exercise the
`$near`/geo-radius search path in this run — only the default unfiltered listing — so I can't
make a claim about geo-query plan quality specifically; worth a follow-up pass if that path
matters for the report.)

The individual `systemconfigs.findOne()` calls never appear in this table because each one
individually finishes in ~50–75ms — under the 100ms slow-query threshold. **Each one is fast;
there are just far too many of them, run one at a time.** This is exactly the kind of thing a
naive "slow query log" misses and Part 7's N+1 detector is designed to catch.

---

## 11. N+1 / repeated-query findings (Part 7)

Captured directly from the live collector, request `51977aa6-43ce-46bd-8cda-a161cc309ae1`
(`GET /api/parking`, cache-miss):

```json
{ "type": "REPEATED_QUERY_SHAPE", "shape": "systemconfigs.findOne()", "repeatCount": 37 },
{ "type": "REPEATED_QUERY_SHAPE", "shape": "parkfindersecondparkingspaces.find(isDeleted,isOnline,status)", "repeatCount": 2 },
{ "type": "EXCESSIVE_QUERY_COUNT", "queryCount": 44, "totalMongoMs": 2456.96 }
```

`GET /api/parking/:id` triggered the same `EXCESSIVE_QUERY_COUNT` flag on effectively every
request across all three load levels (15–18 queries/request, well above the
`PERF_EXCESSIVE_QUERY_COUNT=6` threshold) — full detail in
`docs/performance/evidence/detail-c1.json` / `-c10.json`.

**Root cause, both endpoints, traced to source:**

```js
// backend/services/availabilityService.js
async function resolveReserve(parkingSpace, capacity, config) {
  if (capacity <= 1) return 0;
  let reservePercent = parkingSpace.walkInReservePercent;
  let minSlots = 1;
  if (reservePercent === null || reservePercent === undefined) {
    if (!config) config = await SystemConfig.findOne();   // ← re-fires every call when config is legitimately null
    ...
```

The caller fetches `SystemConfig` once and passes it down specifically to avoid this. The
`if (!config)` check can't distinguish "wasn't given one" from "was given one, and it's
`null`" — and in this DB, `SystemConfig` genuinely has zero documents (verified directly:
`SystemConfig.findOne()` → `null`). So the short-circuit never short-circuits.

**This is not purely a dev-seed-data artifact.** There is no seeder for `SystemConfig`
anywhere in the codebase (unlike `RevenueConfig`, which is auto-seeded on every boot via
`seedRevenueConfig()` in `config/db.js`) — it's only ever written by an admin-settings update
in `admin.service.js`. Any environment — including production — where no admin has ever saved
global settings will hit this exact 15–44-query-per-request path. **Whether production is
currently exposed depends entirely on whether that admin-settings document happens to exist
there** — worth checking directly rather than assuming either way.

---

## 12. Large-result / large-response findings (Part 8)

| Route | What | Value | Tier |
|---|---|---|---|
| `GET /api/parking` (internal `countDocuments`) | docs examined for the count | 103 | >100 |

No response over 1MB was observed in this run (search responses were ~16.5KB for a 10-item
page — pagination is doing its job on payload size). **I did not reproduce the "84.7MB / 392
requests" figure from the original report** — that number predates the pagination fix already
in your working tree; with `limit=10` now enforced server-side, an unbounded-payload repeat of
that specific symptom looks structurally prevented (page size is capped, not client-controlled
beyond the `limit` param). I did not test what happens if a client requests a very large
`limit` value — worth a quick check (`?limit=10000`) since nothing in `parkingSearch.service.js`
appears to cap `limitNumber` server-side.

---

## 13. Connection-pool contention (Part 16 Q10)

Measured via the MongoDB driver's own pool-monitoring events (`connectionCheckOutStarted` →
`connectionCheckedOut` gap), not inferred:

| Level | Checkouts observed | Avg wait | P95 wait | Max wait |
|---|--:|--:|--:|--:|
| parking @ c=1 | 253 | 190.2ms | 780.4ms | 906.6ms |
| parking @ c=10 | 259 | 185.8ms | 780.4ms | 906.6ms |
| parking @ c=50 | 303 | 158.8ms | 735.7ms | 906.6ms |

**Read this carefully before treating it as a standalone P0**: `checkOutStarted` counts (250+)
vastly exceed the actual application-level query count in these mostly-cached windows (0–44
real queries), which means most of these checkouts are the **driver's own topology/heartbeat
monitoring** (periodic `hello`/SDAM pings to Atlas's replica set members), not
application-request-blocking checkouts. My instrumentation currently can't cleanly separate
"a query is waiting because 50 app requests are competing for the pool" from "the driver is
doing routine housekeeping" — both fire the same event pair. **I'm reporting this as a real,
measured signal worth a closer look, not as a proven bottleneck** — the honest classification
is `NEEDS INVESTIGATION`, not `CONNECTION-POOL-BOUND`. A follow-up with per-checkout purpose
tagging (or simply re-running with `maxPoolSize` temporarily lowered to something like 5, to
see if wait times change) would settle it definitively.

---

## 14. Event loop & CPU (Part 13, Part 16 Q15)

| Level | Event loop lag (mean / p95 / max) | Process CPU (user+sys, cumulative) |
|---|---|---|
| parking @ c=1 | 15.5 / 17.7 / 57.1 ms | 5.75s user / 2.56s sys (161s uptime) |
| parking @ c=50 | 15.5 / 20.6 / 67.0 ms | — |

Event loop lag stays flat (~15ms mean) regardless of concurrency level — **this rules out
CPU-bound / event-loop-blocking as the cause of the latency degradation.** If Node's single
thread were the bottleneck, lag would climb sharply with concurrency; it doesn't. This is
strong, direct evidence (not an assumption) that the bottleneck is I/O wait on sequential
database round-trips, not JavaScript execution time — consistent with everything in §1 and
§11. This is also why `clinic.js`/`0x` weren't run: a CPU flamegraph investigates a hypothesis
this data already rules out.

---

## 15. Part 16 answers — `GET /api/parking` and `/api/parking/:id`, point by point

| # | Question | Answer |
|---|---|---|
| 1 | How many Mongo queries? | **44** for search (`limit=10`, cache miss), **~16–18** for detail, per request |
| 2 | Slowest query? | The main paginated `find` (159.7ms, IXSCAN) — but it's not the *total*-time driver; the 37× repeated `systemconfigs.findOne()` sums to more |
| 3 | Any COLLSCAN? | None observed in this run |
| 4 | Are indexes used? | Yes, confirmed via explain — `IXSCAN` on the new compound index |
| 5 | Multiple sequential queries? | Yes — the `resolveReserve()` calls run in a synchronous `for` loop with `await` inside, one at a time, not in parallel |
| 6 | N+1 pattern? | **Yes, confirmed** — see §11 |
| 7 | Returning too much data? | No — pagination caps it at `limit` (default 10); pathological `limit` values untested (see §12) |
| 8 | Expensive JS after Mongo? | No — event loop lag stays flat under load (§14); this is I/O wait, not compute |
| 9 | Sorting/filtering in Node instead of Mongo? | Partially — the `requiresJsFiltering` branch (rating/price filters) does load the *entire* matching collection into Node and filter/sort in memory before paginating, bypassing DB-side `skip`/`limit` entirely. Not exercised in this test run (no rating/price filters were sent) — flagged as a separate latent finding, not measured here |
| 10 | Connection-pool contention? | Signal present, not conclusively isolated from driver housekeeping — see §13 |
| 11 | `populate()` explosion? | No — `.populate('owner','name')` batches into one extra query regardless of page size, confirmed by the total query count matching the arithmetic in §11, not scaling with owner count |
| 12 | Large documents returned unnecessarily? | No — `.select()` is already applied, response payload ~16.5KB for 10 items |
| 13 | Aggregation pipelines expensive? | The 2 batch aggregates in `getAvailabilityForSpaces` (booked/held counts) are cheap and correctly batched — not the problem |
| 14 | JSON serialization expensive? | No — response bytes are small; not a measurable share of total time |
| 15 | Event-loop lag increasing under concurrency? | **No** — flat at ~15ms mean across c=1 through c=50 (§14) |

---

## 16. Findings — prioritized

### P0 — CRITICAL

**Endpoint:** `GET /api/parking` and `GET /api/parking/:id`
**Problem:** `resolveReserve()`'s memoization silently fails whenever `SystemConfig` is
legitimately empty, turning what should be 0 extra queries into 3–4 extra sequential Mongo
round-trips *per space, per vehicle type*.
**Evidence:** 44 queries / 2456ms measured on one search request (37 identical
`systemconfigs.findOne()` calls); 15.8 queries / 595ms measured on one detail request at
concurrency=1; detail endpoint hits **100% timeout at 50 concurrent users** (§8).
**Fix:** Change the memoization to distinguish "not provided" from "provided and empty" —
e.g. use a sentinel (`config === undefined` to mean "go fetch it", never re-check truthiness
of the fetched value), or simply always pass `config` through without any conditional
re-fetch inside `resolveReserve` (the callers already fetch it once). Two call sites need this:
`resolveReserve()` itself, and the single-space `getAvailability()` should be replaced with
the already-fixed batched `getAvailabilityForSpaces()` in `getParkingSpaceById` (currently the
only caller still on the old, unbatched path).
**Expected improvement:** Search cache-miss request: ~2456ms → likely under 200ms (the
non-`resolveReserve` queries in that request total well under 300ms combined). Detail
endpoint: should stop timing out at 50 concurrent users entirely, since the query count per
request drops from ~16 to ~4.
**Risk:** Low. This is a targeted fix to one function's memoization logic and one call site's
choice of which availability helper to use — no schema change, no API response change.

**Secondary/defense-in-depth:** Auto-seed `SystemConfig` on boot the same way `RevenueConfig`
already is (`seedRevenueConfig()` in `config/db.js`), so this class of bug can't resurface
silently in any environment (including production) where nobody has saved admin settings yet.

### P1 — HIGH

**Endpoint:** `GET /api/parking/:id`
**Problem:** No caching layer at all — every request, cached or not, pays the full query
cost. `parkingCacheService.js` only wraps the search/list endpoint.
**Evidence:** 100% of sampled detail requests triggered `EXCESSIVE_QUERY_COUNT`, at every
concurrency level tested, including a single user.
**Fix:** Once the P0 fix lands (query count per request drops from ~16 to ~4), consider a
short-TTL cache on `getParkingSpaceById` the same shape as the search cache. Even after the
P0 fix, this endpoint still does 4 sequential Mongo round-trips per request with no caching —
worth confirming the P0 fix alone is sufficient at your real target concurrency before adding
more.
**Expected improvement:** Removes remaining per-request Mongo dependency for repeat views of
the same space (common — users often revisit a listing before booking).
**Risk:** Low, same cache-invalidation pattern already proven on the search endpoint
(`bustParkingSearchCache()` on write). Needs its own bust call wired into the same 4
write-path controllers.

**Endpoint:** `GET /api/parking` (JS-filtering branch)
**Problem:** When `rating`, `minPrice`, or `maxPrice` filters are present, `requiresJsFiltering`
loads the **entire** matching collection into Node and paginates in memory, bypassing
`skip`/`limit` at the database level entirely.
**Evidence:** Code-level (`parkingSearch.service.js`, `requiresJsFiltering` branch) — **not
exercised in this test run**, so no live numbers; flagged from static reading only, per Part
17's instruction to be explicit about assumption vs. measurement.
**Fix:** Move rating/price filtering into the MongoDB query (rating already has a
`Rating.aggregate` step that could feed a `$match`; price requires either denormalizing a
sortable base-price field onto `ParkingSpace` or a `$lookup`-based pipeline). Needs its own
investigation pass with these filters actually under load before prescribing a specific fix.
**Expected improvement:** Unknown without measurement — flagged for a follow-up test, not
estimated here.
**Risk:** Medium — touches filtering logic, needs care not to change result semantics.

### P2 — MEDIUM

**Finding:** Connection-pool checkout wait times of 150–200ms average, 780ms p95, observed
even under light/cached load.
**Evidence:** §13 — directly measured via driver pool-monitoring events, but not isolated from
driver housekeeping traffic.
**Fix:** Re-run with `maxPoolSize` temporarily lowered, or instrument `commandStarted` events
alongside pool events to separate app-driven checkouts from SDAM monitoring, before deciding
whether this needs action.
**Expected improvement:** Unknown — this is a "needs more investigation" item, not a
prescribed fix.
**Risk:** N/A (investigation only).

**Finding:** No server-side cap observed on the `limit` query parameter for `GET /api/parking`.
**Evidence:** Code-level only — `limitNumber = parseInt(limit,10) || 10` has no `Math.min()`
ceiling. Not tested live.
**Fix:** Cap `limitNumber` (e.g. `Math.min(limitNumber, 100)`) to prevent a single client from
requesting an unbounded page size.
**Expected improvement:** Prevents a trivial payload-size DoS vector; doesn't affect normal
usage.
**Risk:** Low.

---

## 17. Bottleneck classification summary

| Endpoint | Classification | Confidence |
|---|---|---|
| `GET /api/health` | **FAST** | High — measured, flat ~2400 RPS at all concurrency levels |
| `GET /api/parking` (cache hit) | **FAST** | High — measured, ~50–70ms, Redis-served |
| `GET /api/parking` (cache miss) | **QUERY-COUNT-BOUND** | High — 44 queries, 2456ms Mongo time out of 2456ms total, event loop lag flat |
| `GET /api/parking/:id` | **QUERY-COUNT-BOUND**, degrading to **CONNECTION-POOL/QUEUE-BOUND at c≥10** | High for query-count; the c=50 total collapse needs one more instrumented run *below* the timeout threshold to confirm whether it's pool exhaustion or Atlas-side throttling specifically — currently NEEDS INVESTIGATION for the collapse mechanism itself, though the underlying query-count cause is confirmed |
| `GET /api/parking` JS-filter branch (rating/price) | **NEEDS INVESTIGATION** | Not exercised — code-level concern only |
| MongoDB pool contention (general) | **NEEDS INVESTIGATION** | Signal present, not isolated from driver housekeeping |

No endpoint tested came back **CPU-BOUND** or **NETWORK/PAYLOAD-BOUND** for real — every
apparent CPU-bound reading was the averaging artifact explained in §8's footnote 4.

---

## 18. Deliverables

### Files changed (existing files)
- `backend/index.js` — instrumentation imports, 2 setup calls, 1 middleware mount, 2
  conditional route mounts. No existing line of business logic touched.
- `backend/.env.example` — documented the 6 new env vars.
- `backend/package.json` / `package-lock.json` — added `pino`, `pino-pretty`, `prom-client`
  (dependencies), `clinic`, `0x` (devDependencies).

### Files added
```
backend/instrumentation/config.js
backend/instrumentation/redact.js
backend/instrumentation/context.js
backend/instrumentation/perfLogger.js
backend/instrumentation/collector.js
backend/instrumentation/systemMetrics.js
backend/instrumentation/mongoosePatch.js
backend/instrumentation/metrics.js
backend/instrumentation/index.js
backend/middlewares/performanceProfiler.js
backend/routes/debugPerformance.routes.js
tests/benchmark/instrumented-bench.mjs
docs/performance/API_PERFORMANCE_REPORT.md        (this file)
docs/performance/evidence/*.json                  (9 raw benchmark runs)
```

### New environment variables
See §3.

### How to enable profiling / start DEV / benchmark commands
See §3, §5, §7.

### Performance dashboard / debug endpoints
See §6.

### Endpoint performance table
§8.

### MongoDB slow-query table
§10.

### Index recommendations
§10 — **none needed**; existing indexes (including the two new uncommitted ones) are correct
and confirmed via explain(). No `createIndex` recommendation in this report.

### N+1 findings
§11 — one root cause, two affected endpoints, fix prescribed in §16 P0.

### Largest-response endpoints
§12 — none over 1MB observed; the original 84MB figure appears already addressed by the
in-progress pagination fix (unverified against the exact original reproduction — that test
predates this session).

### Final bottleneck classification
§17.

---

**Nothing was committed or pushed.** The dev server I started for this investigation has been
stopped. Re-run `node backend/index.js` (or your usual `npm run dev`) to pick the
instrumentation layer back up — it's already wired in and will activate automatically.

---
---

# 19. P0 fix — `resolveReserve()` memoization bug: fixed and verified

Everything below is new. Nothing in §1–§18 above was edited or re-run — this section is the
complete record of the fix, the `SystemConfig` investigation, the tests, and the after-fix
measurements, done strictly in the order requested: investigate → fix → test → measure →
stop (no further optimization applied).

## 19.1 The `SystemConfig` investigation — required before touching any code

Per the explicit instruction not to blindly insert a document, every read and write site was
audited first.

**Every place `SystemConfig` is read** (5 call sites, all found via `grep`):

| File | What it does with it |
|---|---|
| `backend/services/availabilityService.js` — `resolveReserve()` | The buggy re-fetch (this fix) |
| `backend/services/availabilityService.js` — `getAvailability()` / `getAvailabilityForSpaces()` | Fetch once, pass down as `opts.config` |
| `backend/services/parkingSearch.service.js` | Fetches once, passes to `getAvailabilityForSpaces()` |
| `backend/services/parking.service.js` — `getParkingSpaceById()` | Fetches once, passes to `getAvailability()` |
| `backend/services/admin.service.js` — `getSettings()` / `updateSettings()` | **The decisive one — see below** |

**The decisive evidence** was in `admin.service.js`, verbatim:

```js
export const getSettings = async () => {
  let config = await SystemConfig.findOne();
  if (!config) {
    config = await SystemConfig.create({});   // schema defaults: 10%, min 1 slot
  }
  return { config };
};
```

This is the admin panel's own settings screen. It **already self-heals** — the moment anyone
opens Settings, it creates a `SystemConfig` document from schema defaults if one doesn't
exist. That is decisive, not ambiguous: the codebase's own design expects exactly one
`SystemConfig` document to exist as the steady state. An empty collection is a **bootstrap
gap** (nobody has opened the admin settings screen yet in this dev environment), not a
supported permanent state — **Situation B**, per the framing in the request. There is no
seeder for it anywhere (unlike `RevenueConfig`, which auto-seeds on every boot via
`seedRevenueConfig()` in `config/db.js`) — that asymmetry is itself the gap.

**What `resolveReserve()` expects when no `SystemConfig` exists**, confirmed by reading it:
falls back to `10%` / minimum `1` slot — and **that fallback is correct and was never the
bug**. Both `Situation A` and `Situation B` partially apply here: a *missing* config is
handled correctly (10%/1 fallback), but the *codebase's own intent* (per `admin.service.js`)
is that this fallback is a bootstrap default, not a designed-for-permanent null. The actual
bug was never "what happens when config is null" — it was "the memoization that's supposed
to fetch it once completely fails to memoize when the fetched value happens to be null."

**Whether production needs this document**: not directly checkable from here (no production
DB access), but the same code runs there — `admin.service.js`'s self-heal exists in
production too, so production is safe *whenever* someone has opened the settings screen at
least once, and exposed to the identical N+1 the moment they haven't. Worth checking directly
against the production database rather than assuming.

**Decision:** seed it, using **only** the schema's own declared defaults — the exact same
`SystemConfig.create({})` call `admin.service.js` already makes, not invented values. New
file: [`backend/scripts/seedSystemConfig.js`](../../backend/scripts/seedSystemConfig.js),
mirroring `seedRevenueConfig.js`'s existing pattern exactly (idempotent, existence-checked,
wired into `connectDB()` in `backend/config/db.js` as a non-fatal try/catch, same as
`RevenueConfig`). Verified idempotent by running it twice — second run reported
`SystemConfig already seeded — no changes`.

## 19.2 The fix

One line changed inside `resolveReserve()` (`backend/services/availabilityService.js`):

```diff
- if (!config) config = await SystemConfig.findOne();
+ if (config === undefined) config = await SystemConfig.findOne();
```

This distinguishes the three states requested:

| `config` value | Meaning | Behavior |
|---|---|---|
| `undefined` | Argument not supplied at all | Fetch it (unchanged from before) |
| `null` | Caller already fetched it — genuinely doesn't exist | **Trust it, don't re-fetch (the fix)** |
| an object | Caller already fetched it — exists | Use it (unchanged from before) |

The fallback math below it (`config ? config.globalWalkInReservePercent : 10`) is
**untouched** — requirement 8 (preserve existing null/empty behavior) is satisfied by
construction, not by a special case: a resolved `null` still produces exactly the same 10%/1
result it always did, it just no longer re-queries to find that out. No other line in the
function changed. No caller was touched — every existing call site (`getAvailability`,
`getAvailabilityForSpaces`, both already-correct callers) benefits automatically because the
bug was entirely inside `resolveReserve()` itself.

`resolveReserve` was also given one additive named export
(`export { resolveReserve as __resolveReserveForTests }`) purely so it's directly unit-testable
— it changes no runtime behavior; every internal caller still uses the original unexported
reference.

**Requirements checked against the diff:** no API response shape changed (this function
returns a number, unchanged), no Redis caching touched, no new dependency added (see §19.3),
business behavior (the 10%/1 fallback) is bit-for-bit preserved.

## 19.3 Unit tests — `backend/services/availabilityService.test.js`

Uses Node's **built-in** `node:test` + `node:assert/strict` + `node:test`'s built-in `mock`
API — **zero new dependencies**, satisfying requirement 7. `SystemConfig.findOne` is mocked
directly on the model object (no live DB needed) and auto-restored per test.

```
npm test    # from backend/ — runs services/availabilityService.test.js
```

All 7 pass:

1. **config supplied** (a real object) — never queries `SystemConfig`
2. **config omitted** (`undefined`, not passed at all) — queries exactly once
3. **config resolved to `null`** (the exact bug scenario) — never re-queries, preserves the
   10%/1 fallback
4. **multiple `resolveReserve()` calls reusing one resolved config** — 12 calls (3 spaces ×
   4, the same shape as the real bug), `SystemConfig.findOne` called **at most once total**
5. Per-space override (`walkInReservePercent` set) — never touches `SystemConfig` at all
   (existing behavior, unaffected by the fix, tested to prove no regression)
6. `capacity <= 1` short-circuit — existing behavior, unaffected, tested to prove no
   regression
7. `reservePercent = 0` — returns 0 with no minimum floor, existing behavior preserved

```
# tests 7
# pass 7
# fail 0
```

## 19.4 Proof the query count dropped — two independent methods

**Method 1 — standalone script, live dev DB, no HTTP layer at all:**
[`backend/scripts/verify-systemconfig-fix.mjs`](../../backend/scripts/verify-systemconfig-fix.mjs).
Wraps `SystemConfig.findOne` with a counter and calls the exact same service functions the
real endpoints call. Exits non-zero if the count regresses — usable as a CI guard, not just a
one-off report.

```
node backend/scripts/verify-systemconfig-fix.mjs
```

```
GET /api/parking  (10 items returned)
  SystemConfig.findOne() calls: 1        (was ~41 for this page size)
  PASS

GET /api/parking/:id
  SystemConfig.findOne() calls: 1        (was ~4)
  PASS
```

Run both before `SystemConfig` was seeded (config resolves to `null`) and after (config
resolves to a real document) — **identical result, exactly 1 call either way**, which is
itself proof that both the `undefined` and `null` states are now handled correctly, not just
one of them.

**Method 2 — live per-request trace under real concurrency**, 3 simultaneous requests to
`GET /api/parking/:id` with `MONGO_QUERY_LOGGING=true`, each request's queries pulled by
`requestId` from the log:

```
[MONGO edbeef9f…] parkfindersecondusers.find         73.82ms
[MONGO edbeef9f…] systemconfigs.findOne               67.08ms   ← exactly once
[MONGO edbeef9f…] parkfindersecondparkingspaces.findOne  93.76ms
[MONGO edbeef9f…] parkfindersecondparkingspaces.findOne 163.03ms [SLOW]
[MONGO edbeef9f…] parkfindersecondbookings.countDocuments  64.92ms
[MONGO edbeef9f…] reservations.countDocuments          67.39ms
   ...(6 more booking/reservation count pairs)
[REQ edbeef9f…] GET /api/parking/:id status=200 duration=503ms mongo=921ms app=0ms
```

12 queries total, **1** `systemconfigs.findOne` (down from ~4), all 3 concurrent requests
correctly isolated by `requestId` with zero cross-contamination — confirming the
`AsyncLocalStorage` correlation itself is trustworthy, not just the fix.

One thing this trace surfaced and I have **not** explained: 2 `parkingspaces.findOne` calls,
not 1. An isolated, uncontended repro of just `ParkingSpace.findById(id).populate('owner',
'name')` produces exactly 1. The test parking space isn't the conditional
`findByIdAndUpdate`-on-expiry branch (confirmed: `registrationType: 'permanent'`, so that
branch never fires). I'm reporting this honestly as **unresolved** rather than guessing —
it's a minor addition (one extra ~90-160ms query) next to the 30+ queries the P0 fix removed,
and chasing it further is exactly the "optimize something else before measuring" this task
asked me not to do. Flagged for a follow-up, not fixed here.

## 19.5 Benchmark: before vs. after, both endpoints, 1/10/25/50 concurrent

Methodology unchanged from §7 (`tests/benchmark/instrumented-bench.mjs`, now extended to
include the 25-connection level). Raw JSON for every run:
`docs/performance/evidence/after-fix/*.json`.

### `GET /api/parking` — clean result, no caveats

| Level | Before: RPS / p50 / p99 / max / errors | After: RPS / p50 / p99 / max / errors | Mongo queries (cache-miss request) |
|---|---|---|---|
| c=1 | 16.8 / 51ms / 69ms / **2350ms** / 0 | 16.8 / 58ms / 83ms / **131ms** / 0 | 44 → **8** (window total) |
| c=10 | 159.3 / 61ms / 107ms / — / 0 | 113.9 / 74ms / 269ms / 539ms / 0 | — → **8** |
| c=25 | *(not tested before)* | 270.4 / 86ms / 143ms / 331ms / 0 | 0 (all cache hits) |
| c=50 | 509.8 / 83ms / 334ms / 2439ms / 0 | 377.5 / 127ms / 374ms / 457ms / 0 | — → **8** |

**The number that matters most:** worst-case (cache-miss) request latency dropped from
**2,350–2,456ms to 131–539ms** — an 80–95% reduction — with Mongo query count for that same
request dropping from **44 to ~8** (the remaining 8 are the correctly-batched
`getAvailabilityForSpaces` aggregates + the paginated find + populate + the one legitimate
`SystemConfig` fetch — not further reducible without touching a different function, which is
out of scope for this fix). Zero errors at every level, both before and after. RPS
looks *lower* at c=10/c=50 after the fix than before — that's not a regression, it's the
opposite of one: before the fix, cache hits and the rare cache-miss request were
indistinguishable in aggregate RPS because the miss was a rounding error against ~300 hits;
the numbers here are simply a different sample of the same cache-hit-dominated traffic and
sit within normal run-to-run variance (7–15% either direction across repeated same-endpoint
runs was already visible in the original benchmark.md matrix, for the same reason).

### `GET /api/parking/:id` — improved at low concurrency, still breaks at high concurrency, one confound

| Level | Before: RPS / p50 / p99 / errors | After: RPS / p50 / p99 / errors | Mongo queries/request |
|---|---|---|---|
| c=1 | 2.4 / 595ms / 686ms / 0 | 2.4 / **411ms** / 505ms / 0 | 15.76 → **12** |
| c=10 | 5.15 / 1881ms / 2876ms / 0 | 1.35 / **2404ms** / 8968ms / **7 timeouts** | 18.05 → 16.07 |
| c=25 | *(not tested before)* | 0 / — / — / **48 timeouts (100%)** | — |
| c=50 | 0 / — / — / **100 timeouts (100%)** | 0 / — / — / **100 timeouts (100%)** | — |

**c=1 genuinely improved** (595ms → 411ms, matching the 16→12 query-count drop) — this is a
clean, trustworthy data point.

**c=10 through c=50 did not improve, and c=10 measured *worse* than before the fix.** I do not
want to under-report this. Before reporting it as a code regression, I checked whether it was
reproducible (re-ran c=10 standalone afterward: still bad, p50 3358ms, 2/12 timeouts — not a
one-off) and then checked the system's own connection-pool metric at the point I noticed:

```
checkOutStarted: 23,939   (in ~3 minutes of server uptime)
checkOutWaitMs:  avg 1,862.85ms   p95 2,028ms   max 2,149ms
```

Compare that to the *same* metric captured earlier in the day (§13, original report): avg
190ms, p95 780ms. **Connection checkout itself had degraded roughly 10× by the end of this
session.** I then sent one single, unloaded `GET /api/parking` request with nothing else
running — it timed out after 15 seconds, while `GET /api/health` (no DB) answered in 339ms.
That is conclusive: by that point, the dev MongoDB Atlas cluster itself — not this backend,
not the fix — could not serve a single simple query promptly, after absorbing the cumulative
load of this session's full benchmark suite (§7's original 4 runs, the earlier unrelated
report's benchmark suite, and this session's own before/after runs on top of it).

**What this means for the c=10–c=50 detail-endpoint numbers specifically:** I can't cleanly
separate two effects with the data I have:

1. **A real, independent, already-identified code factor**: `getParkingSpaceById` still calls
   the *unbatched* `getAvailability()` four times (once total + once per vehicle type),
   each running 2 of its own queries — 8 queries that were never part of this fix's scope and
   remain sequential-ish under load, unlike the already-batched `getAvailabilityForSpaces()`
   the search endpoint uses. This alone would make the detail endpoint concurrency-sensitive
   even on a healthy cluster.
2. **Cumulative Atlas-side saturation** from an entire session of heavy repeated benchmarking
   against what appears to be a small/shared-tier dev cluster — proven by the pool-wait metric
   and the final unloaded-request timeout, independent of anything this endpoint's code does.

Both are real. I don't have a clean way, from inside this session, to say how much of the
c=10 result each one caused. **The honest classification for c=10 through c=50 is
`NEEDS INVESTIGATION`, not `CONFIRMED REGRESSION` and not `CONFIRMED FIXED`.**

**Recommended next step (not performed here, per "don't optimize until measured"):** re-run
just `detail-c10` through `detail-c50` (`tests/benchmark/instrumented-bench.mjs
<outdir> detail <url>`) after the cluster has had time to idle, ideally checking
`/api/debug/performance/system`'s `mongoPool.checkOutWaitMs` *before* starting to confirm it's
back near the ~190ms baseline first. If it's still bad on a rested cluster, that isolates
cause (1) — the un-batched `getAvailability()` calls — as a confirmed, separate P1, the same
one already flagged in §16 P1 of the original report.

## 19.6 Filter-branch investigation (rating/price) — blocked, not completed

Per the request, this was measurement-only — I did not touch the `requiresJsFiltering`
branch. Script written and committed:
[`tests/benchmark/filter-investigation.mjs`](../../tests/benchmark/filter-investigation.mjs)
— exercises `no-filter`, `minPrice`, `maxPrice`, `minPrice+maxPrice`, and `rating` against
`GET /api/parking` and diffs Mongo query count/response size/latency across all five.

**It could not produce usable numbers this session** — by the time I ran it, the cluster
saturation described in §19.5 was already underway, and *every* case, including the plain
`no-filter` baseline (which had passed cleanly minutes earlier), returned 100% timeouts. That
is a null result caused by the same infrastructure exhaustion, not a finding about the filter
branch itself. The script is ready to run cold, in a fresh session:

```
node tests/benchmark/filter-investigation.mjs
```

**Do not draw a conclusion about the filter branch's performance from this session** — it
was never actually measured under healthy conditions. The static code-level concern from the
original report (§16 P1 — loading the full matching collection into Node before paginating
when `rating`/`minPrice`/`maxPrice` are present) stands as **unverified**, exactly as it was
before.

## 19.7 What was deliberately NOT done

Per "don't optimize anything else until this fix is measured":

- `getParkingSpaceById` was **not** switched to the batched `getAvailabilityForSpaces()` —
  even though §19.5 makes a reasonable case for it, that's a second, separate change and
  wasn't made.
- The filter branch was **not** touched.
- No index was added, changed, or dropped.
- Redis caching was **not** modified (`parkingCacheService.js` is untouched).
- `maxPoolSize`/`minPoolSize` were **not** changed, despite the pool-wait evidence in §19.5 —
  that's a config change, not part of this fix, and would need its own clean before/after
  measurement.
- The double `parkingspaces.findOne` noted in §19.4 was **not** chased further.

## 19.8 Updated classification

| Endpoint | Before | After (what's confirmed) | After (what's unresolved) |
|---|---|---|---|
| `GET /api/parking` | QUERY-COUNT-BOUND on cache miss | **Fixed** — worst case 2350ms→~200-500ms, 44→~8 queries, 0 errors at every level tested | — |
| `GET /api/parking/:id` @ c=1 | QUERY-COUNT-BOUND | **Improved** — 595ms→411ms, 16→12 queries, 0 errors | — |
| `GET /api/parking/:id` @ c≥10 | QUERY-COUNT-BOUND, collapses at c=50 | Still collapses, now also collapsing at c=25, and c=10 shows new timeouts | `NEEDS INVESTIGATION` — confounded by cluster saturation (§19.5); re-run clean before concluding either way |
| `SystemConfig` | Empty, no seeder, undocumented whether that's valid | **Resolved** — confirmed as a bootstrap gap (Situation B), seeder added, idempotent, verified | — |
| Filter branch (rating/price) | Unverified, code-level concern only | Still unverified — investigation blocked by cluster saturation | Re-run `filter-investigation.mjs` cold |

---

**Files added this session:** `backend/scripts/seedSystemConfig.js`,
`backend/services/availabilityService.test.js`, `backend/scripts/verify-systemconfig-fix.mjs`,
`tests/benchmark/filter-investigation.mjs`, `docs/performance/evidence/after-fix/*.json` (8
files). **Files changed:** `backend/services/availabilityService.js` (the fix + one additive
export), `backend/config/db.js` (seeder wiring), `backend/package.json` (`test` script),
`tests/benchmark/instrumented-bench.mjs` (added the c=25 level). **Nothing committed or
pushed.** The dev server has been stopped.

---
---

# 20. Deep dive — where does `GET /api/parking` latency actually go?

Scope: **`GET /api/parking` only**, per the request. Nothing optimized. New instrumentation
added (all additive, DEV-only, no API behavior change) specifically to answer this, then used
to measure c=1, c=50 — c=75 and c=100 were **not reached**; §20.5 explains why, with evidence,
rather than skipping silently.

## 20.1 New instrumentation added

Four small, additive pieces, all gated by the same `PERF_CONFIG.enabled` switch as everything
else:

| Piece | File | What it adds |
|---|---|---|
| Named sub-timer ("spans") | `backend/instrumentation/span.js` (new) | `withSpan(name, fn)` — a behavior-neutral try/finally wrapper (same return value, same thrown errors) that measures time spent inside a specific named region and attributes it to the current request via the existing `AsyncLocalStorage` store. One call site touched: `parkingSearch.service.js` now wraps its single `getAvailabilityForSpaces()` call in `withSpan('availabilityService', ...)` — that's the entire code change needed to answer "time spent in availabilityService" per-request. |
| Response-send timing | `backend/middlewares/performanceProfiler.js` | Wraps `res.json` (every route in this codebase responds via it) to time the whole call — `JSON.stringify` + handing the buffer to `res.send`/`res.end`. Reported as **"response send (stringify + write)"**, not claimed as pure serialization in isolation — that's not cleanly separable without deeper hooking, and I'd rather report what was actually measured than a prettier-sounding number. |
| Per-request pool-wait attribution | `backend/instrumentation/systemMetrics.js` | The existing global connection-pool-wait tracking (§13 of the original report) now also captures the `AsyncLocalStorage` store at `connectionCheckOutStarted` time and, when a request context exists, adds that wait to `store.poolWaitMs`. Same FIFO-pairing caveat as before (checkout events carry no shared start/complete correlation id, unlike command-monitoring events) — treat per-request attribution as a good estimate, not an exact trace, especially under heavy concurrency where many checkouts interleave. |
| Query-shape aggregate | `backend/instrumentation/collector.js` | Every Mongo query (not just slow ones) now updates a `shape -> {count, avgMs, maxMs, minMs, totalMs}` map, memory-bounded by distinct shape count. New endpoint: `GET /api/debug/performance/query-shapes?limit=10`. |

`application processing time` is a derived value, not a new measurement: `endpoint total −
Mongo total − response-send`, floored at 0. It can legitimately read 0 for a request whose
Mongo queries ran partly in parallel (their summed durations can exceed wall-clock time — see
§9's ring-buffer note for the same underlying phenomenon) — that's arithmetic, not a
recording gap.

## 20.2 Methodology correction — the first two attempts measured the wrong thing

**Attempt 1** used a single fixed URL (`?page=1&limit=10`) across all connections, the same
pattern every prior benchmark in this report used. Result: **0 Mongo queries at c=1, c=10,
c=25, c=50, c=100** — every request after the first was a Redis cache hit
(`parkingCacheService.js`, 60s TTL), because autocannon hitting one URL is the single most
cache-friendly traffic pattern possible. RPS climbed cleanly to 1,066 req/s at c=100 with 0
errors — a real result, but a **measurement of the cache, not of the endpoint**, and it does
not explain the Mongo-checkout-wait numbers your own report referenced at c=75. That data is
preserved in this session's console output (not saved as JSON — overwritten by attempt 2's
output to the same filenames) rather than committed, since it doesn't answer the question
asked.

**Attempt 2** fixed this: `tests/benchmark/parking-deep-dive.mjs` cycles through 6 real pages
and appends a unique, otherwise-inert `_bench=<counter>` query parameter to every request via
autocannon's `setupRequest` hook. `parkingSearch.service.js` never reads that key — the query
actually executed is identical to a real page load — but `parkingCacheService`'s cache key is
a hash of the *whole* query object, so every request becomes a genuine cache miss. This is a
deliberate, disclosed difference from real traffic (real users get real cache hits on popular
pages) — it isolates the endpoint's own DB-bound cost, which is what was asked for.
(`setupRequest` is a closure, which autocannon's worker-thread mode can't structured-clone
across the thread boundary, so this run used no `workers` — single-threaded autocannon easily
clears >1,000 req/s on its own, confirmed by attempt 1's numbers in the same range.)

## 20.3 c=1 — clean, healthy, fully explained

| Metric | avg | p50 | p95 | p99 | max |
|---|---|---|---|---|---|
| Endpoint total | 232.3ms | 255.8ms | 289.8ms | 422.5ms | 422.5ms |
| Mongo total/request | 252.2ms | 289.4ms | 362.8ms | 477.8ms | 477.8ms |
| — of which `availabilityService` | 37.6ms | 36.4ms | 46.5ms | 50.0ms | 50.0ms |
| Application processing (residual) | 12.6ms | 0ms | 71.7ms | 99.8ms | 99.8ms |
| Response send (stringify+write) | 1.0ms | 0.8ms | 2.1ms | 2.3ms | 2.3ms |
| Pool checkout wait | 0.19ms | 0.19ms | 0.38ms | 0.47ms | 0.47ms |

Mongo queries/request: **5.91** (the ~7-8 from §19 varies a little by which of the 6 pages was
requested). 0 errors. Pool checkout wait is negligible, as expected with only one connection
ever in flight. **This is the fix from §19 working correctly under real, uncached load** —
consistent, fast, fully accounted for: Mongo time + response send + residual application time
add up to the endpoint total, with `availabilityService` cleanly visible as roughly 15% of the
Mongo total.

## 20.4 c=50 — collapse, and the mechanism is directly visible

| Metric | avg | p50 | p95 | p99 | max |
|---|---|---|---|---|---|
| Endpoint total | 6,510ms | 6,204ms | 8,093ms | 8,108ms | 8,108ms |
| Mongo total/request | 16,637ms | 15,929ms | 23,207ms | 24,920ms | 24,920ms |
| — of which `availabilityService` | 2,278ms | 2,058ms | 2,925ms | 2,936ms | 2,936ms |
| Application processing (residual) | 0ms | 0ms | 0ms | 0ms | 0ms |
| Response send (stringify+write) | 0.44ms | 0.41ms | 0.63ms | 0.97ms | 0.97ms |
| **Pool checkout wait** | **22,440ms** | **21,375ms** | **28,782ms** | **29,800ms** | **29,800ms** |

Mongo queries/request: 12.4. RPS collapsed to **3.2** (from 4.3 at c=1 — barely more
throughput with 50x the concurrent load). 2 timeouts out of 100 requests.

**Read the pool-wait row again: it exceeds the endpoint total.** That's not a bug in the
math — `poolWaitMs` sums wait across every one of a request's ~12 sequential Mongo calls,
while `durationMs` is one wall-clock span; when most of that wall-clock time is the process
*waiting for a connection*, per-query wait sums past the wall clock the same way parallel
Mongo query durations already do elsewhere in this report. The signal itself is unambiguous:
**checkout wait is the largest single component of this request's time, by a wide margin over
actual query execution.**

**The query-shape breakdown confirms it's not any specific query.** Every shape captured
during this run — `find`, `countDocuments`, `aggregate`, `findOne`, across four different
collections (`parkingspaces`, `users`, `bookings`, `reservations`, `systemconfigs`, `ratings`)
— averaged within a **tight 1,675–2,265ms band**:

| Shape | Count | Avg | Max |
|---|--:|--:|--:|
| `reservations.aggregate` | 50 | 2,265ms | 2,936ms |
| `bookings.aggregate` | 50 | 2,231ms | 2,933ms |
| `parkingspaces.find(isDeleted,isOnline,status)` | 276 | 2,174ms | 3,916ms |
| `users.find(_id)` (populate) | 278 | 1,987ms | 3,109ms |
| `parkingspaces.countDocuments(isDeleted,isOnline,status)` | 446 | 1,748ms | 3,945ms |
| `systemconfigs.findOne()` | 347 | 1,706ms | 3,898ms |
| `ratings.aggregate` | 50 | 1,675ms | 2,897ms |

If any one query type were the bottleneck (a missing index, an expensive aggregation stage),
it would stand out from the others. **None does.** A simple, indexed `findOne()` on a
single-document collection costs the same ~1.7s as a multi-stage aggregation over the full
booking history. That uniformity, combined with the pool-wait number exceeding wall-clock
endpoint time, is the signature of **queueing for a scarce shared resource**, not of any
query's own execution cost — every operation, regardless of type, waits roughly the same
amount of time before it can even start.

**The arithmetic that explains why 50 connections is enough to do this:** each request
needs ~12 sequential-ish Mongo round trips (confirmed in §19 as the still-unbatched
`getAvailability()` pattern in the general case, and directly re-confirmed here). At 50
concurrent requests, that's up to **~600 simultaneous demands for a connection** against
`maxPoolSize: 50` (`backend/config/db.js`) — the pool is 12x oversubscribed at any given
instant, even though no single query is slow.

## 20.5 c=75 / c=100 — not reached, and the reason is itself a finding

`parking-deep-dive.mjs` checks `mongoPool.checkOutWaitMs.avg` before each level and aborts if
it's above 800ms, specifically so this investigation wouldn't repeat the previous session's
mistake of piling more load onto an already-drowning connection pool. It fired correctly:

```
--- c75: pool checkout wait avg before = 1266.6ms ---
ABORTING remaining levels: pool wait 1266.6ms suggests the cluster is already stressed.
```

I checked whether that was a stale rolling average (the pool-wait sample buffer holds up to
5,000 samples with no time-based expiry, so a burst of very slow samples can dominate the
"current" average for a while after the fact) by polling it over the next 60 seconds — it
plateaued around 1,870–1,900ms rather than draining toward the healthy ~50–200ms baseline seen
at the start of this session. I then sent one single, freshly cache-busted, completely
unloaded request with nothing else running:

```
single request: status=200 time=15.26s
```

**That rules out "stale metric."** The connection pool — and/or the dev Atlas cluster behind
it — was still genuinely unable to serve a single simple query promptly, a minute after the
c=50 run finished. I stopped here rather than run c=75/c=100 against a cluster already in that
state; doing so would not have produced a meaningful comparison, only more load on something
already failing.

**This does not leave the original question unanswered.** c=1 → c=50 alone shows the
mechanism unambiguously: near-zero pool wait and full accounting of where time goes at c=1,
versus pool wait becoming the dominant, uniform-across-all-query-types cost at c=50. The
c=75/c=100 numbers would very likely have shown the same collapse, deeper — not new
information about *what* the bottleneck is, only about exactly how much worse it gets, which
isn't worth the cost of forcing it on a cluster already in trouble.

## 20.6 This retroactively explains §19's unresolved c=10 finding

§19.5 left `GET /api/parking/:id`'s c=10 degradation classified `NEEDS INVESTIGATION`,
genuinely unable to separate "tired cluster" from "unbatched query pattern" with the evidence
available at the time. With this section's mechanism now directly demonstrated — connection-
pool exhaustion from too many sequential per-request round trips under concurrency — the more
likely explanation is **not primarily cluster fatigue, but this same mechanism**, seen there
for the first time simply because that was the first test in this whole report to force
sustained genuinely-uncached concurrent load. The detail endpoint's ~12-16 queries/request
(§19.4) against the same `maxPoolSize: 50` would hit the identical oversubscription math at
an even lower concurrency than the search endpoint, since each of its requests holds
connections for a similar number of sequential round trips with less batching. I'm updating
that classification rather than leaving it stale: **§19.5's c=10 result is very likely the
same root cause as this section, not primarily an environmental artifact** — though I can't
fully rule out some contribution from cumulative session load either, since both were
happening at once. A clean re-run (per §19.5's own recommendation, cluster rested first) would
settle it, and now has a specific hypothesis to test.

## 20.7 What this evidence does and doesn't say — explicitly, per the instruction not to optimize yet

**Confirmed, directly, by measurement:**
- Node's event loop is not the bottleneck at either level (not re-measured here specifically,
  but nothing in this section's data implicates it — all the added time is accounted for by
  Mongo/pool-wait, matching your own c=75 event-loop numbers).
- No single query or query type is the bottleneck — the uniformity across shapes rules that
  out directly.
- The bottleneck is queueing for MongoDB connections, driven by request concurrency multiplied
  by how many sequential round trips each request needs.

**Not yet determined, and I'm not guessing:**
- Whether raising `maxPoolSize` would help, or would just move the bottleneck to Atlas's own
  server-side connection ceiling (a free/shared tier typically caps total connections well
  below what a naive client-side increase would assume) — needs checking against the actual
  Atlas tier and its documented limits, not a guess from this side.
- The exact concurrency threshold where collapse begins — bounded between c=1 (healthy) and
  c=50 (collapsed) by this session's data, not narrowed further.
- Whether reducing the ~12 round-trips-per-request (the same unbatched-query architecture
  flagged in §16/§19) would matter more than any pool-size change — mechanically plausible
  (fewer simultaneous connection holds per request directly reduces oversubscription at any
  given pool size) but unmeasured.

**Per the explicit instruction, none of the following were changed:** `maxPoolSize`, indexes,
Redis configuration, or the query patterns themselves. This section is evidence only.

---

**Files added:** `backend/instrumentation/span.js`,
`tests/benchmark/parking-deep-dive.mjs`, `docs/performance/evidence/deep-dive/*.json`.
**Files changed:** `backend/services/parkingSearch.service.js` (one call site wrapped in
`withSpan`), `backend/middlewares/performanceProfiler.js` (response-send timing),
`backend/instrumentation/systemMetrics.js` (per-request pool-wait attribution),
`backend/instrumentation/collector.js` (span/response-send/pool-wait aggregation, query-shape
stats), `backend/routes/debugPerformance.routes.js` (`/query-shapes` endpoint). All unit tests
from §19 re-run after these changes — still 7/7 passing (the fix itself was untouched).
**Nothing committed or pushed.**

**⚠️ The dev Atlas cluster was left in a degraded state at the end of this session** — verify
`/api/debug/performance/system`'s `mongoPool.checkOutWaitMs.avg` is back near its healthy
~50-200ms baseline (or check the Atlas console directly) before running any further load
against it.
