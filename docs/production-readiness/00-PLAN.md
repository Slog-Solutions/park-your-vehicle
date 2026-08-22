# Production Readiness Assessment — ParkFinder / ParkingVehicle
## Master Plan

**Owner:** Laksh Raj Kumar
**Created:** 2026-08-19
**System under test:** ParkFinder backend (Node/Express/Mongo/Redis/Socket.IO) + React frontend
**Production endpoint:** https://parking.slogsolutions.com/ (black-box, read-only)
**Final deliverable:** `docs/production-readiness/PRODUCTION_READINESS_REPORT.md`

---

## 1. Context — why this plan exists

The system is already live on AWS (ALB → 2× EC2 → Docker → ECR images, MongoDB Atlas,
separate Redis EC2, SSM Parameter Store as config source of truth). It handles **real money**
(Razorpay payments, seller payouts, commission ledgers, GST) and **real bookings**.

What does **not** exist today:

- **Zero automated tests.** No unit, integration, or E2E suite anywhere in the repo
  (a full search across the tree returns nothing but `node_modules`).
- **Zero load/performance data.** No k6, autocannon, artillery, or benchmark artifacts.
- **No documented capacity number.** Nobody can answer "how many concurrent users
  does this survive?"

So this exercise produces two things at once:

1. A **load test report** with real numbers (RPS, p50/p95/p99, breaking point, capacity).
2. A **production-readiness report** across 20 engineering dimensions, ending in a
   Go / Conditional-Go / No-Go verdict.

**Hard constraint:** no code can be pushed to production right now. Therefore all
instrumentation, chaos testing, and heavy load runs happen on **localhost**. Production
is only touched **black-box and read-only** through its public API.

---

## 2. The two tracks

### Track A — Localhost (full freedom)
Everything that needs code changes, fault injection, DB inspection, or heavy load.
This is where the real numbers come from.

### Track B — Production (read-only, black-box)
Only what is safe against a live money-handling system:
- health/readiness probes
- TLS / security header inspection
- response-shape and error-contract checks on **public GET** endpoints
- a **very light** latency baseline (see the hard limits below)

> ### Production testing rules — non-negotiable
>
> 1. **No load test above ~5 concurrent connections / 10 seconds against production.**
>    Anything heavier is a self-inflicted DoS on a live business.
> 2. **Never POST to /api/booking, /api/payment/*, /api/auth/register, or any
>    webhook on production.** These create real rows, real Razorpay orders, real ledger
>    entries.
> 3. **No auth brute-force / injection fuzzing against production.** The auth limiter is
>    currently a *global* counter (see Finding F-01) — 20 failed attempts would lock out
>    every real user on the platform for 15 minutes.
> 4. Run production probes **outside business hours** and note the exact timestamps in
>    the report.
> 5. Get explicit written sign-off before ANY production probe beyond /api/health.
>
> Everything aggressive belongs on localhost. Production gets observation only.

---

## 3. Known findings to verify (from the initial code read)

These came out of reading the repo before any testing. Each becomes a report line item —
the plan's job is to **confirm, quantify, and rate** them, not to re-discover them.

| ID | Finding | Where | Area |
|---|---|---|---|
| F-01 | `app.set('trust proxy', 1)` is off-by-one for `client → ALB → nginx → backend`. `req.ip` resolves to nginx/ALB private IP, so the auth rate limiter (max: 20/15min) is **one global counter for the whole platform** — trivial DoS and useless as brute-force protection. | [backend/index.js:137](../../backend/index.js#L137), [backend/index.js:192-202](../../backend/index.js#L192-L202) | Security, Availability |
| F-02 | **No Socket.IO Redis adapter.** `new Server(...)` is constructed with no `createAdapter` anywhere in the codebase. With 2 EC2 instances behind an ALB, a user on instance A never receives an emit from instance B. Socket.IO also starts on long-polling, so without target-group stickiness the handshake bounces between instances. | [backend/index.js:144-150](../../backend/index.js#L144-L150) | Scalability, Reliability |
| F-03 | **No MongoDB transactions anywhere.** A search for `startSession`/`withTransaction` returns zero files. Booking + payment + ledger consistency rests entirely on a Redis lock. | `backend/services/*` | Data Integrity |
| F-04 | **`lockService` fails OPEN.** When Redis is unavailable, `acquireLock` returns `{ acquired: true }` and relies on "MongoDB optimistic locking" — which, given F-03, does not exist for the booking path. Redis down means double-booking risk. | [backend/services/lockService.js:6-12](../../backend/services/lockService.js#L6-L12) | Data Integrity, Fault Tolerance |
| F-05 | **Rate limiting exists on 4 auth routes only.** `/api/booking`, `/api/payment`, `/api/parking` (geo search), `/api/admin` are entirely unlimited. | [backend/index.js:199-202](../../backend/index.js#L199-L202) | Security, Availability |
| F-06 | **NODE_ENV is unset in production — confirmed live.** `GET https://parking.slogsolutions.com/api/health` returned `"env":"development"` on 2026-08-19. `envValidation.js` is therefore in *warn* mode, not *halt* mode. Cutover step 5 in `deploy/README.md` is still pending. | [backend/config/envValidation.js](../../backend/config/envValidation.js), [docker-compose.prod.yml:50-57](../../docker-compose.prod.yml#L50-L57) | Deployment, Config |
| F-07 | **/uploads is a per-instance local Docker volume** (`apps_uploads_data`). With 2 instances, roughly half of `/uploads/<file>` reads miss. Belongs in Cloudinary/S3. | [docker-compose.prod.yml:72-73](../../docker-compose.prod.yml#L72-L73) | Data Integrity, Architecture |
| F-08 | **`protect` middleware does a `User.findById` on every authenticated request** — one extra Mongo round-trip per API call, no cache. Direct driver of DB load under user growth. | [backend/middlewares/auth.js:16](../../backend/middlewares/auth.js#L16) | Performance, Scalability |
| F-09 | **Long-lived AWS access keys in GitHub secrets** rather than OIDC. | [.github/workflows/deploy.yml:24-27](../../.github/workflows/deploy.yml#L24-L27) | Security |
| F-10 | **Socket.IO CORS is fully open** (`origin: (origin, cb) => cb(null, true)`) while the HTTP CORS list is restrictive. | [backend/index.js:146](../../backend/index.js#L146) | Security |
| F-11 | `uncaughtException`/`unhandledRejection` handlers **log and continue** rather than exiting. A process left in an undefined state keeps serving traffic and keeps passing the shallow /health liveness check. | [backend/index.js:96-101](../../backend/index.js#L96-L101) | Reliability |
| F-12 | **Empty VITE_GOOGLE_CLIENT_ID / VITE_BASE_URL / VITE_SOCKET_URL** in the production frontend build. | [deploy/frontend-build.env](../../deploy/frontend-build.env) | Integrations |

**Credit where due:** the deploy pipeline is genuinely strong — immutable per-SHA images,
Parameter Store as source of truth, single-flight + debounced SSM Automation, ALB
drain → converge → deep /health/ready gate → re-register (in a `finally`), MaxErrors: 0,
tmpfs secrets, 30-min drift correction, per-SHA instant rollback. Areas 12 and 13 will
likely score well. Say so plainly in the report — a readiness report that only lists
problems is not an honest one.

---

## 4. Phases

Each phase is self-contained: run it, drop its evidence into `evidence/`, write its
section file. The final report is assembled from the section files in Phase 8.

### Directory layout to create

```
docs/production-readiness/
├── 00-PLAN.md                     ← this file
├── PRODUCTION_READINESS_REPORT.md ← final deliverable (Phase 8)
├── sections/                      ← one .md per area, written as you go
│   ├── 01-availability.md
│   ├── ...
│   └── 20-go-no-go.md
└── evidence/
    ├── load/                      ← k6 JSON summaries, autocannon output
    ├── prod/                      ← curl headers, TLS scans, timestamps
    ├── chaos/                     ← fault-injection logs
    ├── security/                  ← npm audit, header dumps
    └── screenshots/

tests/
├── load/                          ← k6 scripts (git-tracked, no secrets)
│   ├── lib/                       ← shared helpers: auth, config, thresholds
│   ├── 01-smoke.js
│   ├── 02-baseline.js
│   ├── 03-search-load.js
│   ├── 04-auth-load.js
│   ├── 05-booking-journey.js
│   ├── 06-stress-rampup.js
│   ├── 07-spike.js
│   ├── 08-soak.js
│   └── 09-websocket.js
├── concurrency/                   ← double-booking race harness
└── .env.loadtest.example          ← template; real one gitignored
```

Add `tests/.env.loadtest` and `docs/production-readiness/evidence/prod/` secrets to
`.gitignore` before the first commit.

---

### Phase 0 — Environment & tooling setup
**Goal:** a localhost stack that mirrors production closely enough for the numbers to mean something.

1. **Install tooling**
   - k6 (`winget install k6 --source winget` or Chocolatey) — scenario-based load, thresholds, WebSocket support
   - autocannon (`npm i -g autocannon`) — quick single-endpoint RPS numbers
   - `mongosh` — index/`explain()` inspection
   - `redis-cli` — lock and cache inspection
   - optional: `bombardier`, `wrk` as cross-checks

2. **Stand up localhost**
   - `docker compose -f docker-compose.dev.yml up -d`
   - Point `MONGODB_URI` at a **local Mongo or a dedicated Atlas test DB** — never the prod cluster.
   - Set `REDIS_URL` so Redis-dependent paths are actually exercised (they silently no-op without it).
   - **Record the machine spec** (CPU cores, RAM, whether Mongo is local or Atlas, network RTT).
     Localhost numbers are only interpretable next to the hardware they came from — this
     goes at the top of the load section.

3. **Seed realistic data** using the existing `backend/scripts/seeder.js` and
   `@faker-js/faker` (already a dependency):
   - ~5,000 parking spaces with **geographically spread 2dsphere points** (a single
     clustered point makes `$geoNear` unrealistically fast)
   - ~10,000 users, ~50,000 historical bookings
   - Record exact seed counts — capacity numbers are meaningless without dataset size.

4. **Baseline resource capture:** idle CPU/RAM of the backend container, Mongo connection
   count, Redis memory. `docker stats` snapshot into `evidence/load/00-idle.txt`.

**Output:** `sections/00-methodology.md` — environment spec, dataset size, tool versions,
and the explicit caveat that localhost is not the same as 2 EC2 instances behind an ALB.

---

### Phase 1 — Business-critical workflow validation (Area 16)
**Goal:** prove the end-to-end journey works before measuring how fast it is. Load-testing
a broken flow produces confident nonsense.

Walk the full journey on localhost, scripted (k6 or plain Node + axios), capturing
request/response at each hop:

```
Register → Login → Search parking (geo) → Check availability
 → Hold slot → Create booking → Payment (Razorpay TEST keys)
 → Confirmation → Check-in OTP → Check-out OTP → Cancellation / Refund
```

Real endpoints, from the route files:
- `POST /api/auth/register`, `POST /api/auth/login`
- `GET /api/parking` (list/search), `GET /api/parking/:id`, `GET /api/parking/:id/availability`
- `POST /api/booking/hold-slot`, `DELETE /api/booking/hold-slot/:id`
- `POST /api/booking`, `GET /api/booking/my-bookings`, `GET /api/booking/:id`
- `POST /api/payment/*` (Razorpay **test mode only**)
- OTP check-in/check-out (`generateOTP`, `verifyOTP`, `verifySecondOtp`)
- cancellation → `backend/services/refund.service.js`
- revenue side-effects: `revenue.service.js`, `SellerWalletLedger`, GST, commission, late fees

For each step record: HTTP status, latency, and **the DB side-effects** (which collections
changed). The last part is what turns this from a smoke test into evidence for Area 7.

**Output:** `sections/16-critical-workflows.md` plus a reusable authenticated-journey helper
in `tests/load/lib/` that Phase 2 builds on.

---

### Phase 2 — Load & performance testing (Areas 3, 4, 17) — the headline
**Goal:** the actual load test report. Numbers, curves, a breaking point.

**Define SLOs first, before running anything.** Otherwise you rationalise whatever you get:

| Metric | Target | Fail |
|---|---|---|
| Read endpoint p95 | < 300 ms | > 800 ms |
| Search ($geoNear) p95 | < 500 ms | > 1500 ms |
| Booking write p95 | < 800 ms | > 2000 ms |
| Error rate | < 0.1 % | > 1 % |
| Availability during soak | > 99.9 % | < 99 % |

Encode these as k6 `thresholds` so runs self-grade pass/fail.

**Test ladder** (each run = one k6 script + one JSON summary in `evidence/load/`):

| # | Test | Shape | Answers |
|---|---|---|---|
| 1 | Smoke | 1 VU, 1 min | Does the harness work at all? |
| 2 | Baseline / single-endpoint | autocannon, 10 conn, 30 s, per endpoint | Raw per-endpoint ceiling: /api/health, /api/parking, /api/parking/:id, /api/statepricing |
| 3 | Search load | k6 ramp 0→200 VU over 5 min, hold 5 min | $geoNear behaviour under load — the likely first bottleneck |
| 4 | Auth load | ramp to 100 VU | bcrypt cost + JWT sign; and confirms F-01 — if 20 requests lock the whole test out, the global-counter bug is proven |
| 5 | Booking journey | 50 → 200 VU running the full Phase-1 journey | Realistic mixed load; where writes fall over |
| 6 | Stress / ramp-up | ramp until failure: 100 → 250 → 500 → 1000 VU | The breaking point. Record the VU count and RPS where p95 crosses the fail line or errors exceed 1% |
| 7 | Spike | idle → 500 VU in 10 s → idle | Recovery behaviour after a traffic burst |
| 8 | Soak | 50 VU, 60–120 min | Memory leaks, connection-pool exhaustion, FD leaks, Mongo pool saturation at maxPoolSize: 50 |
| 9 | WebSocket | k6 ws — ramp Socket.IO connections to 1000+ | Connection ceiling, memory per connection; and F-02 — with a second local instance, prove cross-instance emit failure |

**During every run, capture:**
- `docker stats` (CPU/RAM/net) sampled to CSV
- Mongo: `db.serverStatus().connections`, `db.currentOp()` slow ops
- Redis: `INFO memory`, `INFO stats`, hit/miss ratio
- Node event-loop lag (add a temporary `perf_hooks.monitorEventLoopDelay` probe — localhost only)

**Then find why it broke:**
- `explain("executionStats")` on the geo search, `my-bookings`, and admin list queries —
  any COLLSCAN on a hot path is a report finding
- Is maxPoolSize: 50 the wall? Raise it and re-run — if throughput moves, that's the bottleneck named
- Is bcrypt cost saturating CPU on login?
- Is `protect`'s per-request findById (F-08) a measurable share of latency? Measure it.

**Output:** `sections/03-user-load.md`, `sections/04-performance.md`, `sections/17-capacity.md`
— with the capacity table filled in for real:

| Metric | Localhost measured | Extrapolated (2× EC2) | Target |
|---|---|---|---|
| Read endpoint p95 (`/api/health`) | **25ms** @ 100c | ~25ms | < 300 ms |
| Search ($geoNear) p95 | **2770ms** @ 100c | ~2000ms | < 500 ms |
| Detail Query p95 (`/api/parking/:id`) | **TIMEOUT** @ 100c | TIMEOUT | < 500 ms |
| Booking write p95 | Not Tested | | < 800 ms |
| Requests/sec | — | — | — |
| API p95 | — | — | — |
| WebSocket connections | — | — | — |
| DB connections | — | — | — |

Extrapolation must be stated as an **estimate with its assumptions written out**, not
presented as measurement. Localhost has no ALB, no network hop to Atlas, and different
CPU. Say so.

---

### Phase 3 — Data integrity & concurrency (Area 7) — highest business risk
**Goal:** try hard to double-book a slot and to double-charge a customer. This matters
more than raw throughput — a system that is fast and takes money twice is worse than a
slow one.

Harness in `tests/concurrency/`:

1. **Double-booking race** — N=50 clients firing `POST /api/booking/hold-slot` +
   `POST /api/booking` for the same slot, same time window, simultaneously.
   Expected: exactly 1 success. Assert against `BookedSlot`/`Reservation` rows.
2. **Same test with Redis stopped** — this is the F-04 proof. `acquireLock` returns
   `acquired: true` when Redis is down, and F-03 says there's no transaction underneath.
   Predict double-booking; verify; quantify.
3. **Payment/booking consistency** — kill the backend between "payment captured" and
   "booking confirmed". Does `orphanPaymentWorker.js` reconcile it? How long does it take?
   That worker exists precisely because this gap is real — measure its window.
4. **Duplicate payment webhook** — replay the same Razorpay webhook payload twice.
   Verify signature checking (`express.raw` is correctly wired at
   [backend/index.js:180](../../backend/index.js#L180)) and idempotency.
5. **Idempotency coverage** — `PartnerIdempotency` model exists for the partner API
   only. Check whether the consumer booking/payment path has any equivalent. If not,
   that's a finding.
6. **Ledger correctness under concurrency** — run 100 concurrent bookings, then assert
   `SellerWalletLedger` + commission + GST sum to the expected total. Money that doesn't
   reconcile is a No-Go item.
7. **Unique-constraint verification** — confirm the `unique: true` declarations in
   `PaymentRecord.js` are actually built as indexes in the live DB
   (`db.collection.getIndexes()`); a schema declaration is not a guarantee that the index
   exists on an existing collection.

**Output:** `sections/07-data-integrity.md` — with pass/fail per scenario and row counts as evidence.

---

### Phase 4 — Reliability, fault tolerance & chaos (Areas 5, 8)
**Goal:** break things on purpose, localhost only.

| Fault | How | What to record |
|---|---|---|
| Redis down | `docker stop redis` | Does the API stay up? (design says yes — `connectRedis().catch(() => {})`). What silently degrades? Locks (F-04), cache, BullMQ queues, AI context |
| MongoDB unreachable | block the port / stop container | /health still 200 (shallow, by design) but /health/ready must 503. Verify. Recovery time on restore |
| Backend crash | `docker kill` | restart: always recovery time; in-flight request loss |
| Container OOM | run with --memory cap under load | Restart behaviour, data loss |
| Payment gateway unreachable | block Razorpay host | Error surfaced to user? Booking left dangling? Does abandonedBookingWorker clean up? |
| Slow dependency | tc netem / a stub proxy adding 5s | Any timeout at all? axios has no global timeout configured — check for hanging requests |
| Network partition mid-payment | drop packets during checkout | Money/booking divergence |

Also audit statically:
- **Timeouts:** search for `timeout` across `services/` — Mongo has
  serverSelectionTimeoutMS: 5000 / socketTimeoutMS: 45000; Redis has connectTimeout: 5000.
  Do outbound axios calls (Razorpay, Exotel, KWIK, Firebase, OpenAI/Gemini) have any?
- **Retries:** withLock retries 3× with 500ms backoff. Is there any retry for external HTTP?
- **F-11:** confirm that after an uncaughtException the process keeps serving and keeps
  passing /health. Demonstrate it.

**Output:** `sections/05-reliability.md`, `sections/08-fault-tolerance.md` with a measured
recovery time (RTO) per fault.

---

### Phase 5 — Security assessment (Areas 6, 19)
**Localhost only for anything active.** Production gets header inspection only.

1. **Dependency scan** — `npm audit --json` in backend/ and frontend/; record critical/high counts.
   Note `multer@1.4.5-lts.1` (1.x is EOL) and `crypto@1.0.1` (a deprecated npm placeholder
   shadowing the Node builtin) as specific items to check.
2. **AuthN/AuthZ matrix** — for each role (buyer, seller, captain, police, admin,
   superAdmin) × each sensitive endpoint, attempt access. Build the grid. Especially:
   can a buyer read another buyer's booking via GET /api/booking/:id? Test IDOR
   systematically — it's the most common real vulnerability in this shape of app.
3. **JWT** — check expiry is set, algorithm is pinned (`jwt.verify` with no `algorithms`
   option accepts whatever the token claims), secret strength, and that tokens are
   accepted via `req.query.token` ([auth.js:10](../../backend/middlewares/auth.js#L10)) —
   query tokens land in access logs and Referer headers. Flag it.
4. **Rate limiting** — prove F-01 (global counter) and F-05 (unprotected write endpoints)
   empirically on localhost.
5. **Injection** — `express-mongo-sanitize` is applied globally
   ([index.js:189](../../backend/index.js#L189)); verify it actually blocks $ne/$gt operator
   injection on login. Check express-validator coverage across routes — find which routes
   have validators and which don't.
6. **File upload** — `parking.routes.js` has `fileFilter` commented out
   ([parking.routes.js:57](../../backend/routes/parking.routes.js#L57)) with only a 5MB limit.
   Try uploading a non-image. That's a live finding.
7. **Headers/TLS (safe on prod)** — helmet with contentSecurityPolicy: false
   ([index.js:140](../../backend/index.js#L140)). Check HSTS, X-Frame-Options, ACM cert, TLS
   version, HTTP→HTTPS redirect. `curl -I` and `testssl.sh` against production are read-only
   and safe.
8. **CORS** — HTTP allowlist is reasonable but includes a substring match on
   `origin.includes('slogsolution.com')` (note: missing the trailing "s" vs the real
   slogsolutions.com) — a substring match like this also matches
   evil-slogsolution.com.attacker.net. Socket.IO CORS is fully open (F-10).
9. **Secrets** — scan git history for committed secrets; note `backend/.env` exists in
   the working tree — confirm it is gitignored and was never committed.
10. **IAM / Security Groups** — desk review of deploy/aws/iam-*.json. The least-privilege
    split (EC2 role gets no elasticloadbalancing:*) is genuinely good — say so.
11. **PII / payments (Area 19)** — what personal data is stored, is AuditLog actually
    written to, is there a data-deletion path (deletedUser.js model suggests yes — verify),
    is card data ever touched (Razorpay-hosted means reduced PCI scope, confirm), retention policy.

**Output:** `sections/06-security.md`, `sections/19-compliance-privacy.md` with a severity-rated
findings table (Critical / High / Medium / Low).

---

### Phase 6 — Infrastructure desk review (Areas 1, 2, 9, 10, 11, 12, 13, 14, 18)
**Goal:** these are largely answered by reading deploy/ + AWS console, no load required.
Batch them into one focused pass.

- **Area 1 Availability** — ALB health check now on /api/health (traverses nginx→backend, good),
  deregistration_delay 30s, 2 EC2 instances, restart: always, MaxErrors: 0 rolling.
  SPOFs to name explicitly: single Redis EC2 (no replica), single ALB AZ config (verify
  multi-AZ), MongoDB Atlas tier, and — from F-02 — WebSocket delivery is already effectively broken.
- **Area 2 Scalability** — backend is stateless except `connectedProviders` (an in-memory
  object at [index.js:316](../../backend/index.js#L316)) and Socket.IO rooms. Both break at 2
  instances. Horizontal scaling is capped until F-02 is fixed. Verify ALB stickiness setting.
- **Area 9 Disaster Recovery** — MongoDB Atlas backup tier/frequency, PITR enabled?
  Actually perform a restore drill into a scratch cluster and time it — an untested
  backup is not a backup. Define RPO/RTO. Redis persistence (AOF/RDB) on that separate EC2.
  Infra rebuild path (setup.sh is idempotent — that's a real DR asset).
- **Area 10 Observability** — this is likely the weakest area. Logging is console.log
  plus utils/logger.js; container logs are json-file capped at 10MB × 3 — so logs are
  lost on rotation and there is no central aggregation. No APM, no tracing, no error
  tracking (Sentry). CloudWatch alarm exists only for HealthyHostCount. Enumerate exactly
  what you could and could not answer during an incident.
- **Area 11 Maintainability** — good architecture docs (14 *_ARCHITECTURE.md files),
  clean controller/service/model split, genuinely good explanatory comments in the
  deploy scripts. Against that: zero tests, no migration framework (ad-hoc scripts in
  backend/scripts/), scratch/ and debug_bookings.txt committed, no TypeScript despite
  tsc in the build script.
- **Area 12 CI/CD** — walk deploy.yml plus the two SSM documents. Verify rollback by
  actually doing an image-tag rollback in a non-prod context if possible. Note pr-check.yml
  scope. Note that CI runs no tests because none exist.
- **Area 13 Architecture** — reproduce the architecture diagram from deploy/README.md,
  validate against the AWS console, mark every SPOF.
- **Area 14 Database** — index inventory (Booking has 8+ compound indexes, ParkingSpace
  has 2dsphere — good), explain() the hot queries from Phase 2, Atlas tier/IOPS,
  connection pool maxPoolSize: 50 × 2 instances = 100 connections vs the Atlas tier limit
  (check this — an M10 caps at 1500, but a shared tier caps far lower), collection sizes,
  growth projection, Redis maxmemory policy.
- **Area 18 Cost** — itemise from AWS Cost Explorer: 2× EC2, Redis EC2, ALB, ECR
  storage, data transfer, CloudWatch, Atlas, Cloudinary, plus per-transaction Razorpay,
  Twilio/Exotel, OpenAI/Gemini. Derive cost-per-1000-bookings and the cost curve at
  10×/100× the capacity number from Phase 2.

**Output:** one section file per area.

---

### Phase 7 — Production black-box validation (safe subset)
**Only after sign-off on the rules in section 2.**

- GET /api/health and /api/health/ready from multiple times/days → real availability sample
- Verify F-06 is still true ("env":"development" was confirmed on 2026-08-19)
- TLS/cert/header inspection (curl -I, testssl.sh) — read-only
- Public GET latency baseline: `autocannon -c 5 -d 10` against /api/health and one public
  read endpoint. That is the ceiling. Note the timestamp.
- Confirm ALB is actually distributing across both instances (response header or timing variance)
- Confirm /api-docs (Swagger) exposure on production — an unauthenticated, fully
  enumerable API surface at [index.js:210](../../backend/index.js#L210). Check whether it's
  reachable publicly; if yes, that's a Medium finding.
- Compare production behaviour against localhost baseline for the same endpoints

**Output:** `sections/prod-validation.md` with timestamps and full command lines for reproducibility.

---

### Phase 8 — Compile the final report
Assemble PRODUCTION_READINESS_REPORT.md:

1. **Executive summary** — one page, the verdict up front, for a non-engineer reader
2. **Scope, methodology & limitations** — say plainly that load numbers are localhost, that
   production was black-box only, and what that means for confidence
3. **Twenty sections**, each answering its question with evidence, not assertion
4. **Load test results** — the headline: tables + latency-distribution and RPS-vs-VU charts
5. **Findings register** — every finding with ID, severity, area, evidence link, and remediation
6. **Go/No-Go scorecard**

| Area | Status | Risk | Evidence |
|---|---|---|---|
| 1. Availability | | | |
| ... | | | |
| 20. Overall | | | |

7. **Remediation roadmap** — three tiers:
   - **P0 — must fix before scaling up** (expected: F-02 Socket.IO adapter, F-04 fail-open
     lock, F-01 rate limiter, plus anything Phase 3 finds about money)
   - **P1 — fix within 30 days** (observability, F-05 rate limits, F-07 uploads→S3, tests)
   - **P2 — plan for** (OIDC, TypeScript, autoscaling, multi-AZ Redis)
8. **Appendices** — raw k6 output, commands, environment spec

**On the verdict:** let the evidence decide it. Do not open the exercise having already
decided on a headline number. If Phase 3 finds a double-booking under Redis failure, that
is a Conditional-Go with a named P0 blocker, and the report should say so.

---

## 5. Suggested sequencing

| Step | Phase | Rough effort | Depends on |
|---|---|---|---|
| 1 | Phase 0 — setup & seed | 0.5–1 day | — |
| 2 | Phase 1 — E2E workflows | 1 day | Phase 0 |
| 3 | Phase 2 — load tests | 2–3 days | Phase 1 (reuses the journey helper) |
| 4 | Phase 3 — data integrity | 1–2 days | Phase 0 |
| 5 | Phase 4 — chaos | 1 day | Phase 0 |
| 6 | Phase 5 — security | 1–2 days | Phase 0 |
| 7 | Phase 6 — infra desk review | 1 day | AWS console access |
| 8 | Phase 7 — prod validation | 0.5 day | sign-off |
| 9 | Phase 8 — write the report | 1 day | everything |

Phases 4, 5, and 6 are independent of 2 and 3 — parallelise if there's more than one person.

**If time is short, do Phase 3 before Phase 2.** Throughput numbers are nice to have;
a double-booking or double-charge bug is a business-ending one.

---

## 6. Definition of done

- [ ] PRODUCTION_READINESS_REPORT.md exists and answers all 20 questions with evidence
- [ ] Capacity table filled with measured numbers, extrapolations labelled as such
- [ ] k6 scripts committed under tests/load/ and re-runnable by anyone
- [ ] Every raw result in evidence/, linked from the report
- [ ] Every finding has a severity, an owner, and a remediation
- [ ] Go/No-Go verdict with explicitly named blocking conditions
- [ ] Zero production writes performed; production probe timestamps recorded
