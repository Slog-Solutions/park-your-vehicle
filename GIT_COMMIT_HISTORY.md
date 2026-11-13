# Git Commit History & Engineering Documentation — `park-your-vehicle`

> Comprehensive repository analysis generated directly from Git history on **2026-11-12**.

---

## 1. Repository Snapshot

| Property | Value |
|---|---|
| **Repository Remote** | `https://github.com/Slog-Solutions/park-your-vehicle.git` |
| **Active Local Branch** | `kunal` (`523a77b`) |
| **Configured Git Author** | `Kunal Chauhan <official.kunal.7656@gmail.com>` |
| **History Span (`kunal`)** | `2025-09-22` -> `2026-11-12` |
| **Total Commits on `kunal`** | **876** commits |
| **Total Commits Across All Branches** | **929** commits (**53** commits on other remote branches not yet in `kunal`) |
| **Commits Ahead of `origin/main`** | **7** commits (`origin/main..HEAD`) |
| **Commits on `origin/hand` Behind `HEAD`** | **7** newer team commits (`HEAD..origin/hand`) |
| **Tags** | `frontend-architecture-stable` (`ac2fda4`, 2026-07-29) |

> **Attribution Clarity:** Under your configured Git author (`Kunal Chauhan <official.kunal.7656@gmail.com>`), **2 commits** exist directly in Git history (`d36f38e` and `523a77b`), where `d36f38e` consolidates **144 files** (**+7,774 / -2,320** lines) of observability, logging, timezone, container, and test engineering. Sections 2 & 3 analyze your direct commits and the `kunal` branch delta in detail; Sections 4–7 document the entire repository history across all contributors and branches.

---

## 2. Your Committed Work (`Kunal Chauhan`)

| Commit | Date & Time (IST) | Message | Scope |
|---|---|---|---|
| `523a77bd` (`523a77b`) | `2026-11-12 10:47:46 +0530` | `Merge remote kunal branch` | Merge `3dfb83a` (PR #247 / `origin/hand`) into `kunal`; adds final line/sync in `backend/tests/unit/sentry.telemetry.test.js` (+1 line) |
| `d36f38e1` (`d36f38e`) | `2026-11-12 10:34:36 +0530` | `updated` | **144 files changed**, **+7,774 / -2,320** lines — Complete observability, structured logging, Sentry dashboards, OpenTelemetry tracing/metrics, IST timezone, Docker/deploy, DB index cleanup, and unit test suite |

### Workstream Breakdown of Commit `d36f38e`

#### A. Structured Logging & Request Correlation (`Pino` + `pino-http`)
- Created/rebuilt [`backend/utils/logger.js`](backend/utils/logger.js) (+280 / -14): structured Pino JSON logs in production, colorized pretty output in development, `AsyncLocalStorage` (`logContext`) injection of `correlationId`, OpenTelemetry `traceId`/`spanId` mixin injection, query-param URL scrubbing (`sanitizeUrl`), circular/ObjectId/Buffer-safe deep PII sanitization (`sanitizeLogValue`), and `req.headers.authorization`/`cookie` redaction.
- Added [`backend/middlewares/correlationId.middleware.js`](backend/middlewares/correlationId.middleware.js) (+53 / -0) to accept/propagate `X-Correlation-Id` and bind request scope.
- Added [`backend/middlewares/pinoHttp.middleware.js`](backend/middlewares/pinoHttp.middleware.js) (+164 / -0) with low-cardinality Express route resolution, automatic HTTP request/response logging (`info` for 2xx/3xx, `warn` for 4xx, `error` for 5xx), active request tracking, and Sentry metric emission.
- Upgraded [`backend/middlewares/error.middleware.js`](backend/middlewares/error.middleware.js) (+70 / -8) to attach `correlationId`, active OTel `traceId`/`spanId`, record span exceptions (`5xx`), capture Sentry exceptions without duplicating logs emitted by `pino-http`, and sanitize query/params context.
- **Codebase-wide `console.*` -> `logger.*` Migration:** Verified via `git diff` across **102 backend modules** containing purely logging replacements (`console.log/warn/error/debug` -> `logger.info/warn/error/debug`), plus logger migration inside `backend/config/*`, `backend/middlewares/cache.js`, `backend/clean_globals.js`, `backend/models/User.js`, `auth.service.js`, and `bookingReminder.job.js`:
  - `backend/controllers/*`: **27** controllers (auth, admin, payment, booking, bbps, recharge, payout, partner, parking, overdue, kyc, captain, police, rating, coupon, banner, etc.)
  - `backend/scripts/*`: **26** scripts (seeders, migrations, concurrency/race checks, diagnostics)
  - `backend/services/*`: **19** services (18 pure logger migrations + `auth.service.js`)
  - `backend/scratch/*`: **14** scratch diagnostic & revenue-engine scripts
  - `backend/config/*` (**7** total incl. telemetry configs), `backend/routes/*` (**5**), `backend/middlewares/*` (**8**), `backend/utils/*` (**5**), `backend/workers/*` (**4**), `backend/jobs/*` (**4**), `backend/helpers/*` (**1**), `backend/models/*` (**2**).

#### B. Deep OpenTelemetry Tracing & Metrics (`@opentelemetry/sdk-node`)
- Split monolithic `backend/index.js` (+7 / -766) into a 10-line ESM telemetry bootstrap + [`backend/server.js`](backend/server.js) (+821 / -0) so `instrumentation.js` registers ESM loader hooks *before* Express, Mongoose, MongoDB, or Redis are imported.
- Created [`backend/instrumentation.js`](backend/instrumentation.js) (+435 / -0):
  - Selective `import-in-the-middle` ESM hook registration with `waitForAllMessagesAcknowledged()`.
  - Targeted instrumentations: HTTP, Express, MongoDB (`sanitizeDbStatement` keeping filter/update keys only, stripping PII values), Mongoose, IORedis, Socket.IO, Undici, and Node Runtime.
  - Environment-tuned sampling (`ParentBasedSampler` + `TraceIdRatioBasedSampler`: `1.0` dev / `0.2` prod, overridable via `OTEL_TRACES_SAMPLER_ARG`).
  - Multi-exporter span & metric pipelines: **Sentry OTLP traces** (`Sentry.getOtlpTracesEndpoint`), optional external OTLP (`OTEL_EXPORTER_OTLP_ENDPOINT`), opt-in Pino console exporters (`OTEL_LOG_SPANS=true`, `OTEL_LOG_METRICS=true`), and Prometheus scrape endpoint.
- Created [`backend/config/opentelemetry.js`](backend/config/opentelemetry.js) (+247 / -0): `getActiveTraceContext`, `annotateActiveSpan`, `recordSpanException`, `withSpan` (recording `app.operation.duration` + `app.operation.count`), `trackActiveHttpRequest` (`app.http.active_requests`), and `recordHttpMetrics` (`app.http.request.duration`, `app.http.errors`).
- Instrumented [`backend/services/auth.service.js`](backend/services/auth.service.js) (+44 / -29) with `withSpan` around `auth.jwt.sign` and `auth.bcrypt.compare` (login password check) so auth latency is directly visible in traces and metrics.
- Added protected `/metrics` Prometheus endpoint in [`backend/server.js`](backend/server.js) gated by `METRICS_SCRAPE_TOKEN` Bearer auth or `superAdminOnly`.

#### C. Sentry Dashboard Integration (`@sentry/node` v11)
- Created [`backend/config/sentry.js`](backend/config/sentry.js) (+248 / -0):
  - Connected Sentry to the unified OpenTelemetry `TracerProvider` (`Sentry.openTelemetryIntegration()`, `enableOpenTelemetrySetup: false`) so Issues, Logs, Metrics, and OTel traces share identical `traceId` values without duplicate spans.
  - Enabled **Sentry Logs** (`enableLogs: true`, `Sentry.pinoIntegration({ log: { levels: [info, warn, error, fatal] }, error: { levels: [] } })`) with `beforeSendLog` dropping noisy `[OTel Span]`/`[OTel Metrics]` dumps and filtering sensitive keys (`[Filtered]`).
  - Enabled **Node.js Runtime Metrics** (`Sentry.nodeRuntimeMetricsIntegration()`): CPU utilization, RSS/heap memory, event-loop delay (`p50`/`p99`), event-loop utilization, and process uptime.
  - Added `Sentry.metrics` emission (`http.server.request.duration`, `http.server.requests`, `http.server.errors` on `5xx`, `app.operation.duration`, `app.operation.count`).
  - Configured `beforeSend` PII/body/header scrubbing (`sanitizeUrl`, redacted `authorization`/`cookie`, deleted request body) and graceful shutdown `Sentry.flush(2000)` in `server.js`.

#### D. Indian Standard Time (`Asia/Kolkata`, `UTC+05:30`) Standardization
- Implemented [`formatIstIsoTimestamp`](backend/utils/logger.js) (`+05:30` ISO-8601 output) across Pino JSON `"time"`, `pino-pretty` timestamps, logged `Date` serialization, `bookingReminder.job.js`, and `/health` / `/health/ready`.
- Preserved valid Unix epoch timestamps on Sentry payloads while attaching `timestamp_ist` and `timezone: "Asia/Kolkata (+05:30)"` in `beforeSendLog` and `beforeSend`.
- Added `tzdata` + `ENV TZ=Asia/Kolkata` in [`backend/Dockerfile`](backend/Dockerfile), `TZ: Asia/Kolkata` in [`docker-compose.yml`](docker-compose.yml), [`docker-compose.dev.yml`](docker-compose.dev.yml), [`docker-compose.prod.yml`](docker-compose.prod.yml), and documented `TZ=Asia/Kolkata` in [`backend/.env.example`](backend/.env.example).

#### E. Database Index Hygiene, Build Config & Automated Tests
- **Duplicate Mongoose Index Fixes:** Removed duplicate `index: true` on `isPolice` in [`backend/models/User.js`](backend/models/User.js) and duplicate `DeviceTokenSchema.index({ token: 1 }, { unique: true })` in [`backend/models/DeviceToken.js`](backend/models/DeviceToken.js) to eliminate startup index warnings.
- **Deployment & Dependencies:** Added `SENTRY_RELEASE` injection in [`deploy-prod.sh`](deploy-prod.sh) & `backend/Dockerfile` (`CMD ["node", "--import", "./instrumentation.js", "index.js"]`), updated [`backend/package.json`](backend/package.json) (`start`, `dev`, `server`, `@opentelemetry/*`, `@sentry/node`, `pino*`), updated [`backend/swagger.js`](backend/swagger.js) to scan `server.js`, and updated `backend/package-lock.json` & `frontend/package-lock.json`.
- **Telemetry Test Coverage:** Created [`backend/tests/unit/pino.test.js`](backend/tests/unit/pino.test.js) (717 lines) and [`backend/tests/unit/sentry.telemetry.test.js`](backend/tests/unit/sentry.telemetry.test.js) (291 lines), wired correlation/logging middleware in [`backend/tests/helpers/testApp.js`](backend/tests/helpers/testApp.js), and updated logger spies in `config.test.js`, `helpers.test.js`, and `utils.test.js`.

> **Repository Hygiene Notice (`d36f38e`):** Commit `d36f38e` accidentally tracked a 63.69 MB Windows binary (`backend/.mongodb-binaries/mongod-x64-win32-7.0.14.exe` and `.md5`, downloaded by `mongodb-memory-server`) and edits inside `backend/scratch/*`. Consider adding `backend/.mongodb-binaries/` to `.gitignore` and removing the binary from tracked files in a follow-up cleanup commit.

<details>
<summary>Complete File Manifest for Commit <code>d36f38e</code> (144 files, +7,774 / -2,320)</summary>

| Status | File | +Added | -Deleted |
|---|---|---:|---:|
| `M` | `backend/.env.example` | 17 | 0 |
| `A` | `backend/.mongodb-binaries/mongod-x64-win32-7.0.14.exe` | binary | binary |
| `A` | `backend/.mongodb-binaries/mongod-x64-win32-7.0.14.exe.md5` | 1 | 0 |
| `M` | `backend/Dockerfile` | 8 | 3 |
| `M` | `backend/clean_globals.js` | 7 | 6 |
| `M` | `backend/config/db.js` | 9 | 8 |
| `M` | `backend/config/exotel.js` | 2 | 1 |
| `M` | `backend/config/mail.config.js` | 9 | 8 |
| `A` | `backend/config/opentelemetry.js` | 247 | 0 |
| `M` | `backend/config/razorpay.js` | 2 | 1 |
| `M` | `backend/config/redis.js` | 7 | 6 |
| `A` | `backend/config/sentry.js` | 248 | 0 |
| `M` | `backend/controllers/admin.controller.js` | 47 | 46 |
| `M` | `backend/controllers/auth.controller.js` | 18 | 17 |
| `M` | `backend/controllers/banner.controller.js` | 5 | 4 |
| `M` | `backend/controllers/bbps.controller.js` | 23 | 22 |
| `M` | `backend/controllers/booking.controller.js` | 24 | 23 |
| `M` | `backend/controllers/captain.controller.js` | 3 | 2 |
| `M` | `backend/controllers/coupon.controller.js` | 8 | 7 |
| `M` | `backend/controllers/dashboard.controller.js` | 4 | 3 |
| `M` | `backend/controllers/kyc.controller.js` | 5 | 4 |
| `M` | `backend/controllers/layout.controller.js` | 2 | 1 |
| `M` | `backend/controllers/operator.controller.js` | 2 | 1 |
| `M` | `backend/controllers/overdue.controller.js` | 6 | 5 |
| `M` | `backend/controllers/parking.controller.js` | 12 | 11 |
| `M` | `backend/controllers/partner.controller.js` | 19 | 18 |
| `M` | `backend/controllers/partnershipBanner.controller.js` | 5 | 4 |
| `M` | `backend/controllers/payment.controller.js` | 67 | 66 |
| `M` | `backend/controllers/payout.controller.js` | 5 | 4 |
| `M` | `backend/controllers/police.controller.js` | 5 | 4 |
| `M` | `backend/controllers/rating.controller.js` | 10 | 9 |
| `M` | `backend/controllers/recharge.controller.js` | 12 | 11 |
| `M` | `backend/controllers/recommendations.controller.js` | 3 | 2 |
| `M` | `backend/controllers/sellerToBuyerRating.controller.js` | 2 | 1 |
| `M` | `backend/controllers/stats.controller.js` | 3 | 2 |
| `M` | `backend/controllers/supportContext.controller.js` | 2 | 1 |
| `M` | `backend/controllers/termsConditions.controller.js` | 7 | 6 |
| `M` | `backend/controllers/userToken.controller.js` | 6 | 5 |
| `M` | `backend/controllers/voiceWebhook.controller.js` | 3 | 2 |
| `M` | `backend/helpers/notification.helper.js` | 3 | 2 |
| `M` | `backend/index.js` | 7 | 766 |
| `A` | `backend/instrumentation.js` | 435 | 0 |
| `M` | `backend/jobs/bbpsSync.job.js` | 8 | 7 |
| `M` | `backend/jobs/bookingReminder.job.js` | 15 | 14 |
| `M` | `backend/jobs/rechargeSync.job.js` | 11 | 10 |
| `M` | `backend/jobs/supportNotification.queue.js` | 2 | 1 |
| `M` | `backend/middlewares/auth.js` | 2 | 1 |
| `M` | `backend/middlewares/cache.js` | 12 | 9 |
| `A` | `backend/middlewares/correlationId.middleware.js` | 53 | 0 |
| `M` | `backend/middlewares/error.middleware.js` | 70 | 8 |
| `M` | `backend/middlewares/partnerAuth.js` | 3 | 2 |
| `A` | `backend/middlewares/pinoHttp.middleware.js` | 164 | 0 |
| `M` | `backend/middlewares/roles.js` | 3 | 2 |
| `M` | `backend/middlewares/validation.js` | 2 | 1 |
| `M` | `backend/models/DeviceToken.js` | 0 | 3 |
| `M` | `backend/models/User.js` | 8 | 8 |
| `M` | `backend/package-lock.json` | 3079 | 309 |
| `M` | `backend/package.json` | 11 | 2 |
| `M` | `backend/routes/auth.routes.js` | 2 | 1 |
| `M` | `backend/routes/booking.routes.js` | 7 | 6 |
| `M` | `backend/routes/bookingChat.routes.js` | 6 | 5 |
| `M` | `backend/routes/captain.routes.js` | 5 | 4 |
| `M` | `backend/routes/kwikBbps.routes.js` | 4 | 3 |
| `M` | `backend/scratch/check_gov_raw.js` | 7 | 6 |
| `M` | `backend/scratch/count_bookings.js` | 6 | 5 |
| `M` | `backend/scratch/diagnose_latency.js` | 21 | 20 |
| `M` | `backend/scratch/fix_overrides.js` | 5 | 4 |
| `M` | `backend/scratch/mongo_status.js` | 21 | 20 |
| `M` | `backend/scratch/test_booking_id.js` | 5 | 4 |
| `M` | `backend/scratch/test_my_bookings.js` | 3 | 2 |
| `M` | `backend/scratch/test_revenue_engine_e2e.js` | 25 | 24 |
| `M` | `backend/scratch/test_revenue_phase1.js` | 37 | 36 |
| `M` | `backend/scratch/test_revenue_phase2.js` | 15 | 14 |
| `M` | `backend/scratch/test_revenue_phase3.js` | 13 | 12 |
| `M` | `backend/scratch/test_revenue_phase4_api.js` | 16 | 15 |
| `M` | `backend/scratch/test_revenue_phase5_analytics.js` | 13 | 11 |
| `M` | `backend/scratch/verify-occupancy.js` | 46 | 45 |
| `M` | `backend/scripts/05-booking-journey-node.js` | 20 | 19 |
| `M` | `backend/scripts/ToCheckCurrentAvailablitySlots.js` | 46 | 45 |
| `M` | `backend/scripts/backfillParkingId.js` | 4 | 3 |
| `M` | `backend/scripts/double-booking-race.js` | 15 | 14 |
| `M` | `backend/scripts/double-booking-vehicle-race.js` | 22 | 21 |
| `M` | `backend/scripts/fix-pricing.js` | 6 | 5 |
| `M` | `backend/scripts/fix-test-parking.js` | 6 | 5 |
| `M` | `backend/scripts/full-seeder.js` | 10 | 9 |
| `M` | `backend/scripts/generateReportHtml.js` | 7 | 6 |
| `M` | `backend/scripts/inspect-pricing.js` | 12 | 11 |
| `M` | `backend/scripts/migrate-parking.js` | 8 | 7 |
| `M` | `backend/scripts/migrateLegacySettlements.js` | 7 | 6 |
| `M` | `backend/scripts/migrateRefundPolicy.js` | 6 | 5 |
| `M` | `backend/scripts/migrateWithdrawalHoldPeriod.js` | 6 | 5 |
| `M` | `backend/scripts/migrate_totalSpots.js` | 5 | 4 |
| `M` | `backend/scripts/seed-single-space.js` | 5 | 4 |
| `M` | `backend/scripts/seedRevenueConfig.js` | 6 | 5 |
| `M` | `backend/scripts/seedSuperAdmin.js` | 6 | 5 |
| `M` | `backend/scripts/seedSystemConfig.js` | 6 | 5 |
| `M` | `backend/scripts/seeder.js` | 3 | 2 |
| `M` | `backend/scripts/test-concurrency.js` | 23 | 22 |
| `M` | `backend/scripts/test-flow.js` | 10 | 9 |
| `M` | `backend/scripts/test_imports.js` | 3 | 2 |
| `M` | `backend/scripts/test_rating.js` | 5 | 4 |
| `M` | `backend/scripts/update-slabs.js` | 6 | 5 |
| `M` | `backend/scripts/verify-systemconfig-fix.mjs` | 15 | 14 |
| `A` | `backend/server.js` | 821 | 0 |
| `M` | `backend/services/NotificationService.js` | 7 | 6 |
| `M` | `backend/services/OneSignalService.js` | 2 | 1 |
| `M` | `backend/services/admin.service.js` | 25 | 24 |
| `M` | `backend/services/auth.service.js` | 44 | 29 |
| `M` | `backend/services/bbps.service.js` | 13 | 12 |
| `M` | `backend/services/bbpsCache.service.js` | 6 | 5 |
| `M` | `backend/services/booking.service.js` | 61 | 60 |
| `M` | `backend/services/kwikBbps.service.js` | 2 | 1 |
| `M` | `backend/services/lockService.js` | 4 | 3 |
| `M` | `backend/services/operator.service.js` | 2 | 1 |
| `M` | `backend/services/parkingCache.service.js` | 8 | 7 |
| `M` | `backend/services/parkingInsights.service.js` | 2 | 1 |
| `M` | `backend/services/parkingMedia.service.js` | 4 | 3 |
| `M` | `backend/services/partner.service.js` | 4 | 3 |
| `M` | `backend/services/posthog/posthog.controller.js` | 12 | 11 |
| `M` | `backend/services/posthog/posthog.service.js` | 3 | 2 |
| `M` | `backend/services/recharge.service.js` | 8 | 7 |
| `M` | `backend/services/supportNotification.service.js` | 4 | 3 |
| `M` | `backend/services/voice.service.js` | 2 | 1 |
| `M` | `backend/swagger.js` | 1 | 0 |
| `M` | `backend/tests/helpers/testApp.js` | 6 | 0 |
| `M` | `backend/tests/unit/config.test.js` | 3 | 2 |
| `M` | `backend/tests/unit/helpers.test.js` | 2 | 1 |
| `A` | `backend/tests/unit/pino.test.js` | 717 | 0 |
| `A` | `backend/tests/unit/sentry.telemetry.test.js` | 291 | 0 |
| `M` | `backend/tests/unit/utils.test.js` | 6 | 6 |
| `M` | `backend/utils/email.js` | 10 | 9 |
| `M` | `backend/utils/firebase.js` | 4 | 3 |
| `M` | `backend/utils/logger.js` | 280 | 14 |
| `M` | `backend/utils/notificationScheduler.js` | 3 | 2 |
| `M` | `backend/utils/sendBulkSms.js` | 4 | 3 |
| `M` | `backend/workers/abandonedBookingWorker.js` | 3 | 2 |
| `M` | `backend/workers/orphanPaymentWorker.js` | 13 | 12 |
| `M` | `backend/workers/scheduleNotifications.js` | 2 | 1 |
| `M` | `backend/workers/supportQueueWorker.js` | 4 | 3 |
| `M` | `deploy-prod.sh` | 8 | 0 |
| `M` | `docker-compose.dev.yml` | 1 | 0 |
| `M` | `docker-compose.prod.yml` | 3 | 0 |
| `M` | `docker-compose.yml` | 2 | 1 |
| `M` | `frontend/package-lock.json` | 99 | 143 |

</details>

---

## 3. Branch Delta & Sync Status

### Commits Ahead of `origin/main` (`origin/main..HEAD`, 7 commits)

| Commit | Date (IST) | Author | Subject |
|---|---|---|---|
| `523a77b` | `2026-11-12 10:47:46` | Kunal Chauhan | Merge remote kunal branch |
| `d36f38e` | `2026-11-12 10:34:36` | Kunal Chauhan | updated |
| `351e7c6` | `2026-11-09 17:36:29` | thevaibhavrajput | e2e testing done |
| `fb3cd5f` | `2026-11-09 13:38:54` | thevaibhavrajput | updated |
| `347a407` | `2026-11-06 12:26:39` | Srijan Rawat | loadtesting config |
| `25e1588` | `2026-11-05 21:21:43` | Srijan Rawat | feat: implemented redis cacheing on multiple routes with new type of cacheing middleware with multiple parameters |
| `8851f64` | `2026-11-04 12:50:44` | thevaibhavrajput | frontend & backend changes resolved |

Key upstream branch work included before your commits on `kunal`:
- **`8851f64`** (`2026-11-04`, `thevaibhavrajput`): Security hardening (`backend/middlewares/rateLimiter.js`, `utils/cryptoHelper.js`, `validators/revenueConfig.validator.js`, `.github/dependabot.yml`, `SECURITY_REMEDIATION_REPORT_HINGLISH.md`) plus major frontend landing/profile/search redesign (58 files, +7,321/-1,880).
- **`25e1588`** (`2026-11-05`, `Srijan Rawat`): Multi-parameter Redis caching middleware across routes (`ai`, `bbps`, `coupon`, `dashboard`, `parking`, `ratings`, `recharge`, `recommendations`, `stats`, `terms`) + `docs/LOAD_TESTING_ROUTES.md` (49 files, +1,008/-442).
- **`347a407`** (`2026-11-06`, `Srijan Rawat`): Load-testing Artillery configs (`loadtest-config.yml`, `test.yml`) and HTML report generator (`generateReportHtml.js`).
- **`fb3cd5f` & `351e7c6`** (`2026-11-09`, `thevaibhavrajput`): Comprehensive Vitest unit/integration suite (`backend/tests/unit/*`, `backend/tests/integration/*`, `frontend/src/tests/*`) + Playwright E2E suite (`frontend/e2e/*.spec.ts`).

### Remote Sync Gap: Commits on `origin/hand` Not Yet in `kunal` (`HEAD..origin/hand`, 7 commits)

| Commit | Date (IST) | Author | Subject |
|---|---|---|---|
| `38ba0f5` | `2026-11-11 16:12:04` | Laksh Raj Kumar | chore(nginx): disable caching on index.html so deploys bust old bundles |
| `51fb755` | `2026-11-11 16:03:30` | Laksh Raj Kumar | ci: run ci.yml only on dev/prod PRs and deploy workflow_call |
| `5ae45f8` | `2026-11-11 15:53:33` | Laksh Raj Kumar | feat(superadmin): add reconciler & refund audit console and fix dev same-origin build |
| `04dc5b6` | `2026-11-11 15:07:17` | Laksh Raj Kumar | fix(docker): include runtime-imported backend/scripts modules and surface dev deploy logs |
| `06f523e` | `2026-11-11 12:45:10` | Laksh Raj Kumar | ci: harden VPS deploy path resolution in deploy workflows |
| `0be6a04` | `2026-11-11 12:24:44` | Laksh Raj Kumar | ci: upgrade CI and Dockerfiles to Node 24 (npm 11) and optimize E2E build |
| `ab76a90` | `2026-11-10 18:56:52` | Laksh Raj Kumar | ci: fix deploy retry guard, parallelize test runners, and stabilize e2e |

---

## 4. Contributors & Monthly Commit Velocity

### Contributors (`kunal` / `HEAD` — 876 commits, vs All Branches — 929 commits)

| Author Name | Email | Commits on `HEAD` | Commits Across All Branches |
|---|---|---:|---:|
| slogsolutions | `slogsolutions.it@gmail.com` | 329 | 332 |
| Laksh Raj Kumar | `lakshrajkumar.791.lrk@gmail.com` | 168 | 176 |
| Cocogoat28 | `gvansh282@gmail.com` | 82 | 82 |
| lakshrajkumar26 | `110077095+lakshrajkumar26@users.noreply.github.com` | 46 | 49 |
| lakshrajkumar26 | `lakshrajkumar.791.lrk@gmail.com` | 44 | 46 |
| sarthakaggarwal19032001 | `1000012262@dit.edu.in` | 43 | 43 |
| Montysingh07 | `167907805+Montysingh07@users.noreply.github.com` | 19 | 37 |
| Abhishek Rawat | `rawatabhishek385@gmail.com` | 36 | 36 |
| slogsolutions | `shubham@slogsolutions.com` | 30 | 30 |
| Rajiv pathak | `r.n_pathak@Ghatorkach.local` | 11 | 25 |
| er-shubham-singh | `shubham.singh7985@gmail.com` | 19 | 19 |
| the-app-alchemist | `sumit@slogsolutions.com` | 17 | 17 |
| thevaibhavrajput | `vaibhavrajputofficial01@gmail.com` | 15 | 15 |
| Laksh Raj Kumar | `110077095+lakshrajkumar26@users.noreply.github.com` | 6 | 11 |
| shubham | `shubham.singh7985@gmail.com` | 3 | 3 |
| Kunal Chauhan | `official.kunal.7656@gmail.com` | 2 | 2 |
| Mohit Singh Rawat | `167907805+Montysingh07@users.noreply.github.com` | 2 | 2 |
| Srijan Rawat | `srijanrawat3@gmail.com` | 2 | 2 |
| Aryan | `hanukashyap9897@gmail.com` | 1 | 1 |
| Vansh Gupta | `112329151+Cocogoat28@users.noreply.github.com` | 1 | 1 |

### Monthly Activity Distribution (`HEAD`)

| Month | Commits | Major Engineering Focus |
|---|---:|---|
| `2026-11` | 7 | Security & rate-limiting hardening, multi-param Redis route caching, load testing, Vitest + Playwright E2E suites, and Kunal Chauhan's Pino + OpenTelemetry + Sentry + IST observability rollout |
| `2026-10` | 30 | Dynamic interactive parking layout (`slotMap`, `SlotPicker`), Operator Module, Seller/SuperAdmin payout analytics, i18next Hindi/English translations, booking latency fix (20s -> background dispatch) |
| `2026-09` | 11 | PYV-ID allotment & search, vehicle-number slot search, bank details & hold period tuning, prod build/lock fixes, simplified SSH deploy pipeline |
| `2026-08` | 84 | Vendor payout settlement system (3D/4D/7D, unsettled balance, Pay-In removal), Mongo pool queue bounds, Mongoose profiling cleanup, single-EC2 Docker/Nginx/CORS deployment |
| `2026-07` | 129 | Zod validation standardization, PostHog analytics, Police dashboard filters/UX, slot availability consolidation, Optional Auth middleware for BBPS/Recharge, "phase1 foundation" refactor |
| `2026-06` | 28 | Razorpay/recharge/BBPS service integrations, admin-to-seller withdrawals, slot-free & OTP fixes |
| `2026-05` | 116 | Walk-in payout support, analytics & cancellation options, pagination fixes, AWS CI/CD workflows |
| `2026-04` | 93 | KYC option, invoice creation & redesign, cash payment timing fixes, vehicle add/delete validation |
| `2026-03` | 130 | Razorpay payment issue fixes & overdue booking bug fixes |
| `2025-12` | 6 | Support chatbot creation/fixes and slot-changing updates |
| `2025-11` | 20 | Seller-to-buyer rating feature, parking popup UI fixes, documentation updates |
| `2025-10` | 110 | Popup glitch fixes, ratings, tracking updates, and README documentation refinements |
| `2025-09` | 112 | Initial repository setup, Express backend + React/Vite frontend import, WebView AuthContext, token & booking notification hooks, core UI/slot work |

---

## 5. Repository Branches & Tags

| Ref | Tip Commit | Last Commit Date | Subject |
|---|---|---|---|
| `hand` | `351e7c6` | `2026-11-09` | e2e testing done |
| `kunal` | `523a77b` | `2026-11-12` | Merge remote kunal branch |
| `origin/ARyan` | `2eefb84` | `2026-09-12` | change UI |
| `origin/HEAD` | `3dfb83a` | `2026-10-26` | Merge pull request #247 from Slog-Solutions/hand |
| `origin/Mohit` | `38d1339` | `2026-07-25` | fix otp |
| `origin/android` | `2e5ee0e` | `2025-10-16` | Update README.md |
| `origin/company-config` | `d47189f` | `2026-06-01` | fix issue of slot free and otp issue |
| `origin/dev` | `e3342c8` | `2026-11-11` | Merge pull request #250 from Slog-Solutions/hand |
| `origin/developer-vaibhav` | `dd4295d` | `2026-07-22` | updated |
| `origin/devops` | `0aab290` | `2026-07-25` | Add a deploy lock to deploy-dev.sh — prevent concurrent-deploy container-name races |
| `origin/hand` | `38ba0f5` | `2026-11-11` | chore(nginx): disable caching on index.html so deploys bust old bundles |
| `origin/kunal` | `523a77b` | `2026-11-12` | Merge remote kunal branch |
| `origin/laksh` | `499d904` | `2026-10-15` | added hindi content |
| `origin/laksh-to-dev` | `ae7e299` | `2026-08-25` | Merge pull request #208 from Slog-Solutions/hand |
| `origin/main` | `3dfb83a` | `2026-10-26` | Merge pull request #247 from Slog-Solutions/hand |
| `origin/prod` | `6bc8f0a` | `2026-10-26` | Merge pull request #248 from Slog-Solutions/hand |
| `origin/rajiv` | `a7a738b` | `2026-10-28` | Fix customer support calling , agent profile and AI preset questions controlled and managed by super admin |
| `origin/shubham` | `1067c79` | `2026-03-09` | fix payment issue for walk in |
| `origin/srijan2` | `347a407` | `2026-11-06` | loadtesting config |
| `origin/ui` | `f3a67ef` | `2026-07-31` | merged fastag feature and posthog |
| `origin/vaibhav-v2` | `b6d3364` | `2026-10-22` | enchance : added isActive and termAccepted |
| `origin/zod` | `b492ad5` | `2026-07-28` | conflict resolve |

---

## 6. Complete Chronological Commit Ledger (`kunal` — All 876 Commits)

All commits reachable from `HEAD` (`kunal`), grouped by month (newest first).

<details open>
<summary><strong>2026-11</strong> — 7 commits</summary>

| # | Commit | Date (IST) | Author | Refs | Message |
|---:|---|---|---|---|---|
| 1 | `523a77b` | `2026-11-12 10:47:46` | Kunal Chauhan | `HEAD -> kunal, origin/kunal` | Merge remote kunal branch |
| 2 | `d36f38e` | `2026-11-12 10:34:36` | Kunal Chauhan |  | updated |
| 3 | `351e7c6` | `2026-11-09 17:36:29` | thevaibhavrajput | `hand` | e2e testing done |
| 4 | `fb3cd5f` | `2026-11-09 13:38:54` | thevaibhavrajput |  | updated |
| 5 | `347a407` | `2026-11-06 12:26:39` | Srijan Rawat | `origin/srijan2` | loadtesting config |
| 6 | `25e1588` | `2026-11-05 21:21:43` | Srijan Rawat |  | feat: implemented redis cacheing on multiple routes with new type of cacheing middleware with multiple parameters |
| 7 | `8851f64` | `2026-11-04 12:50:44` | thevaibhavrajput |  | frontend & backend changes resolved |

</details>

<details>
<summary><strong>2026-10</strong> — 30 commits</summary>

| # | Commit | Date (IST) | Author | Refs | Message |
|---:|---|---|---|---|---|
| 1 | `3dfb83a` | `2026-10-26 13:12:17` | Laksh Raj Kumar | `origin/main, origin/HEAD` | Merge pull request #247 from Slog-Solutions/hand |
| 2 | `e71d3d9` | `2026-10-26 13:06:41` | Laksh Raj Kumar |  | feat: Parking-layout with slotMap \| CapacityBar \| SlotPicker \| PropertiesPanel \| types for Dynamic Pakring Slot design and Visuals |
| 3 | `5acfe5a` | `2026-10-24 15:54:12` | Laksh Raj Kumar |  | added : dynamic parking slot |
| 4 | `6d2d149` | `2026-10-24 11:25:12` | thevaibhavrajput |  | operator dashboard changes |
| 5 | `56b2f83` | `2026-10-22 17:12:14` | Laksh Raj Kumar |  | enhanced : Saves on every keystroke \| added: Shows a small ✓ Progress saved automatically · 10:42:13 |
| 6 | `b6d3364` | `2026-10-22 15:06:15` | Laksh Raj Kumar | `origin/vaibhav-v2` | enchance : added isActive and termAccepted |
| 7 | `e7f4750` | `2026-10-22 15:03:24` | Laksh Raj Kumar |  | enchance : removed unnesssary user's cred from login api |
| 8 | `290197a` | `2026-10-22 12:50:25` | Laksh Raj Kumar |  | feat: after added Opertor Module |
| 9 | `d18a0e5` | `2026-10-21 14:20:27` | Laksh Raj Kumar |  | Parking Space Insights API (GET /api/parking/:id/insights) \|  Enhanced Payout Endpoints with Week-wise & Dynamic Data Analytics GET /api/payouts/seller/balance \| GET /api/payouts/seller/analytics \| GET /api/payouts/super-admin/reports/analytics |
| 10 | `7b7241e` | `2026-10-21 10:19:24` | Laksh Raj Kumar |  | fix: restore prod translations on buyer pages and preserve latest feature changes |
| 11 | `e047045` | `2026-10-19 17:50:42` | Laksh Raj Kumar |  | . Photo Upload Server / 500 Error Analysis & Fix \| Home Parking Facility Type for Seller |
| 12 | `5a13378` | `2026-10-16 18:05:56` | Laksh Raj Kumar |  | fixed : added english & Day-wise pricing increase |
| 13 | `e69d30d` | `2026-10-16 18:02:56` | Laksh Raj Kumar |  | fix(frontend): add i18next and react-i18next to package.json for CI build |
| 14 | `eefb492` | `2026-10-16 17:30:38` | Laksh Raj Kumar |  | Merge origin/prod into hand keeping all changes from hand |
| 15 | `dd4edc8` | `2026-10-16 17:25:15` | Laksh Raj Kumar |  | fixed : added english & Day-wise pricing increase |
| 16 | `32c9138` | `2026-10-16 13:08:27` | Laksh Raj Kumar |  | to revese changes |
| 17 | `499d904` | `2026-10-15 13:21:53` | Laksh Raj Kumar | `origin/laksh` | added hindi content |
| 18 | `6ef27f9` | `2026-10-14 17:37:45` | Laksh Raj Kumar |  | translate version : English to Hindi |
| 19 | `bc2e626` | `2026-10-14 11:21:47` | Laksh Raj Kumar |  | Merge remote-tracking branch 'origin/prod' into hand |
| 20 | `fb16823` | `2026-10-14 11:21:18` | Laksh Raj Kumar |  | feat: buyer & parking info with booking schedule and visual refund slab meter; support chat socket fixes |
| 21 | `07664e4` | `2026-10-13 14:24:37` | Laksh Raj Kumar |  | Merge pull request #242 from Slog-Solutions/hand |
| 22 | `b826501` | `2026-10-13 14:20:56` | Laksh Raj Kumar |  | fixde the 20sec latency on /booking API : Notification Dispatch (background) \| DB Query Deduplication \|  Self-Healing Token Purging \| Serial Token Iteration over Accumulated Dead Tokens |
| 23 | `4ca9ad7` | `2026-10-13 11:30:23` | Laksh Raj Kumar |  | Merge pull request #241 from Slog-Solutions/hand |
| 24 | `9a1c9c8` | `2026-10-13 11:29:13` | Laksh Raj Kumar |  | fixed error from SuperAdminDashboard.jsx |
| 25 | `a60b03a` | `2026-10-12 16:01:59` | Laksh Raj Kumar |  | Merge pull request #240 from Slog-Solutions/hand |
| 26 | `f857d7e` | `2026-10-12 16:00:59` | Laksh Raj Kumar |  | removed LAKSH from Frontend and Backend |
| 27 | `b8cb7a7` | `2026-10-12 15:57:29` | Laksh Raj Kumar |  | Merge pull request #239 from Slog-Solutions/hand |
| 28 | `4b6d652` | `2026-10-12 15:53:29` | Laksh Raj Kumar |  | added laksh in API and frontend |
| 29 | `519457d` | `2026-10-12 15:44:24` | Laksh Raj Kumar |  | Merge pull request #238 from Slog-Solutions/hand |
| 30 | `940a7d7` | `2026-10-12 15:39:09` | Laksh Raj Kumar |  | fixed invoice |

</details>

<details>
<summary><strong>2026-09</strong> — 11 commits</summary>

| # | Commit | Date (IST) | Author | Refs | Message |
|---:|---|---|---|---|---|
| 1 | `e247c9f` | `2026-09-28 11:03:16` | Laksh Raj Kumar |  | added the PYV-ID searching + ID allotment |
| 2 | `7a7a38d` | `2026-09-22 10:50:49` | Laksh Raj Kumar |  | added feature:  the Vehicle Number searching \| parking slot wise vehicle appears under User Management |
| 3 | `fecbd49` | `2026-09-12 15:19:05` | lakshrajkumar26 |  | Merge pull request #236 from Slog-Solutions/hand |
| 4 | `0022975` | `2026-09-12 15:06:33` | Laksh Raj Kumar |  | Fix two broken prod builds: backend lock drift + stale lucide-react range |
| 5 | `bf3be82` | `2026-09-12 14:49:11` | lakshrajkumar26 |  | Merge pull request #235 from Slog-Solutions/ARyan |
| 6 | `c026024` | `2026-09-12 14:43:32` | lakshrajkumar26 |  | Merge pull request #233 from Slog-Solutions/hand |
| 7 | `51eacda` | `2026-09-12 13:25:03` | Laksh Raj Kumar |  | Replace prod CI/CD with the same simple SSH pipeline dev already uses |
| 8 | `4441cb8` | `2026-09-12 13:13:45` | lakshrajkumar26 |  | Merge pull request #232 from Slog-Solutions/dev |
| 9 | `2eefb84` | `2026-09-12 13:06:00` | Aryan | `origin/ARyan` | change UI |
| 10 | `3b45dbb` | `2026-09-01 14:52:48` | lakshrajkumar26 |  | Merge pull request #231 from Slog-Solutions/hand |
| 11 | `7d2dfc1` | `2026-09-01 14:46:20` | Laksh Raj Kumar |  | added features : the Bank details and hold time from 48 -> 0 , added config in setting and config |

</details>

<details>
<summary><strong>2026-08</strong> — 84 commits</summary>

| # | Commit | Date (IST) | Author | Refs | Message |
|---:|---|---|---|---|---|
| 1 | `7339dfb` | `2026-08-31 18:36:18` | Laksh Raj Kumar |  | added new intent and tried to fix |
| 2 | `323cd6a` | `2026-08-31 12:56:58` | lakshrajkumar26 |  | Merge pull request #230 from Slog-Solutions/hand |
| 3 | `aa9eade` | `2026-08-31 12:53:24` | Laksh Raj Kumar |  | changed the frontend/build.env |
| 4 | `2530fb4` | `2026-08-31 12:48:00` | lakshrajkumar26 |  | Merge pull request #229 from Slog-Solutions/hand |
| 5 | `19448e8` | `2026-08-31 12:36:28` | lakshrajkumar26 |  | Merge pull request #228 from Slog-Solutions/hand |
| 6 | `7f653be` | `2026-08-31 12:28:52` | lakshrajkumar26 |  | Merge pull request #227 from Slog-Solutions/hand |
| 7 | `c82e66d` | `2026-08-31 12:20:05` | lakshrajkumar26 |  | Merge pull request #226 from Slog-Solutions/hand |
| 8 | `03f71a1` | `2026-08-31 11:47:49` | lakshrajkumar26 |  | Merge pull request #225 from Slog-Solutions/hand |
| 9 | `e7d255b` | `2026-08-31 11:23:41` | lakshrajkumar26 |  | Merge pull request #224 from Slog-Solutions/hand |
| 10 | `ad5c7a7` | `2026-08-31 05:59:23` | Laksh Raj Kumar |  | chnaged nginx.conf added parking.slogolsutions |
| 11 | `b4d277a` | `2026-08-31 05:48:02` | Laksh Raj Kumar |  | chnaged CORS |
| 12 | `74985d7` | `2026-08-31 05:39:46` | Laksh Raj Kumar |  | chnaged values of frontend-build.env for BASE_URL and SOCKET_URL |
| 13 | `5465c4c` | `2026-08-31 05:29:11` | Laksh Raj Kumar |  | chnaged frontend-build.env |
| 14 | `347cc7a` | `2026-08-31 04:58:26` | Laksh Raj Kumar |  | chnaged the cors added AWS |
| 15 | `663ff58` | `2026-08-31 04:56:07` | Laksh Raj Kumar |  | chnaged the dockerfile.prod |
| 16 | `27fe9f1` | `2026-08-31 04:35:06` | Laksh Raj Kumar |  | chnaged the certbot removed and only nginx |
| 17 | `48d5e0e` | `2026-08-29 18:41:51` | lakshrajkumar26 |  | Merge pull request #223 from Slog-Solutions/hand |
| 18 | `57438eb` | `2026-08-29 18:40:30` | Laksh Raj Kumar |  | deploy-prod |
| 19 | `f116cf7` | `2026-08-29 16:55:42` | lakshrajkumar26 |  | Merge pull request #222 from Slog-Solutions/hand |
| 20 | `b3f5979` | `2026-08-29 16:54:51` | Laksh Raj Kumar |  | simplify prod deployment to single EC2 |
| 21 | `37cf7e0` | `2026-08-29 13:25:09` | lakshrajkumar26 |  | Merge pull request #221 from Slog-Solutions/hand |
| 22 | `e37a48b` | `2026-08-29 13:12:22` | Laksh Raj Kumar |  | added feature : PAYOUT VENDOR + 3D , 4D , 7D support |
| 23 | `1dd02cb` | `2026-08-29 12:33:39` | Laksh Raj Kumar |  | chore: fully delete Pay-In - dead code, confirmed with user |
| 24 | `0744366` | `2026-08-29 12:23:19` | Laksh Raj Kumar |  | chore: retire Pay-In from the Super Admin dashboard |
| 25 | `439c11b` | `2026-08-29 10:52:40` | Laksh Raj Kumar |  | feat: unsettled-balance visibility + per-vendor payout schedule |
| 26 | `685497f` | `2026-08-27 18:36:42` | Laksh Raj Kumar |  | fix: settlement eligibility filter matched zero bookings (stored vs default) |
| 27 | `a0ff7fb` | `2026-08-27 16:19:28` | Laksh Raj Kumar |  | feat: Payout Settlement — booking-level vendor payouts |
| 28 | `d7863eb` | `2026-08-26 13:29:14` | lakshrajkumar26 |  | Merge pull request #220 from Slog-Solutions/hand |
| 29 | `6f31fcb` | `2026-08-26 13:20:04` | lakshrajkumar26 |  | Merge pull request #219 from Slog-Solutions/hand |
| 30 | `ea46590` | `2026-08-26 13:01:27` | Laksh Raj Kumar |  | refactor: remove the MongoDB/Mongoose performance profiling layer |
| 31 | `8d7593b` | `2026-08-26 12:16:46` | Laksh Raj Kumar |  | fix: stop runaway explain() recursion in the profiling layer |
| 32 | `3239b91` | `2026-08-26 10:46:01` | lakshrajkumar26 |  | Merge pull request #218 from Slog-Solutions/hand |
| 33 | `d893985` | `2026-08-26 10:45:17` | lakshrajkumar26 |  | Merge pull request #217 from Slog-Solutions/hand |
| 34 | `f36dc02` | `2026-08-26 10:42:21` | Laksh Raj Kumar |  | fix: bound the Mongo pool wait queue so requests fail fast, not at 60s |
| 35 | `4a105a9` | `2026-08-26 10:31:47` | Laksh Raj Kumar |  | fix: right-size Mongo pool - cluster is at 435/500 connections |
| 36 | `71924c1` | `2026-08-25 21:59:45` | lakshrajkumar26 |  | Merge pull request #216 from Slog-Solutions/hand |
| 37 | `007d12a` | `2026-08-25 21:59:09` | lakshrajkumar26 |  | Merge pull request #215 from Slog-Solutions/hand |
| 38 | `bc631af` | `2026-08-25 21:58:30` | Laksh Raj Kumar |  | fixed the models/booking.js indeixng added bookingSchema.index({   user: 1,   status: 1,   createdAt: -1, }); |
| 39 | `b5f5e22` | `2026-08-25 21:17:40` | lakshrajkumar26 |  | Merge pull request #214 from Slog-Solutions/hand |
| 40 | `b9e30fd` | `2026-08-25 21:14:55` | lakshrajkumar26 |  | Merge pull request #213 from Slog-Solutions/hand |
| 41 | `4d71d5a` | `2026-08-25 21:08:42` | Laksh Raj Kumar |  | fixed the models/booking.js indeixng |
| 42 | `7e0891d` | `2026-08-25 20:39:44` | lakshrajkumar26 |  | Merge pull request #212 from Slog-Solutions/hand |
| 43 | `ab40baf` | `2026-08-25 20:39:01` | lakshrajkumar26 |  | Merge pull request #211 from Slog-Solutions/hand |
| 44 | `92fbaec` | `2026-08-25 20:37:12` | Laksh Raj Kumar |  | fixed cronjob again backend/services/booking.services.js |
| 45 | `333b7ee` | `2026-08-25 20:07:11` | lakshrajkumar26 |  | Merge pull request #210 from Slog-Solutions/hand |
| 46 | `2cdefa3` | `2026-08-25 20:05:08` | lakshrajkumar26 |  | Merge pull request #209 from Slog-Solutions/hand |
| 47 | `98f8140` | `2026-08-25 20:02:07` | Laksh Raj Kumar |  | fixed cron job problem for overhead conenction : Disabled bookingReminder and Monitored: \| Rewrote bookingReminder \| Re-enabled and Verified: \| Checked Other Workers |
| 48 | `e8dc9bd` | `2026-08-25 18:54:36` | Laksh Raj Kumar |  | perf: collapse getAdminPayments' 6 DB round trips into one $facet |
| 49 | `5c6107b` | `2026-08-25 18:44:31` | Laksh Raj Kumar |  | diag: add per-query timing to getAdminPayments |
| 50 | `d610329` | `2026-08-25 18:39:44` | Laksh Raj Kumar |  | fix: single-source-of-truth refund resolution + payment ledger perf |
| 51 | `f70c5cd` | `2026-08-25 17:24:27` | lakshrajkumar26 |  | Merge pull request #207 from Slog-Solutions/dev |
| 52 | `1a33ce6` | `2026-08-25 12:10:39` | lakshrajkumar26 |  | Merge pull request #206 from Slog-Solutions/laksh-to-dev |
| 53 | `4673d57` | `2026-08-25 12:06:14` | Laksh Raj Kumar |  | fixed /api/booking/:bookingid |
| 54 | `09f9ce6` | `2026-08-25 11:10:09` | lakshrajkumar26 |  | Merge pull request #205 from Slog-Solutions/laksh-to-dev |
| 55 | `8c641c5` | `2026-08-25 11:06:13` | Laksh Raj Kumar |  | fixed issues : Excel export 500 error  \| Date not showing \| More organized + column totals + our revenue |
| 56 | `114a75c` | `2026-08-25 05:23:47` | Laksh Raj Kumar |  | Refund Fix , Report Fix , my-booksing fix pagination based on params with status |
| 57 | `2043e1b` | `2026-08-24 13:09:59` | lakshrajkumar26 |  | Merge pull request #204 from Slog-Solutions/laksh-to-dev |
| 58 | `5535a37` | `2026-08-24 12:55:21` | Laksh Raj Kumar |  | feat: add pagination and missing fields to /api/booking/my-bookings |
| 59 | `9454d7f` | `2026-08-24 11:10:56` | lakshrajkumar26 |  | Merge pull request #203 from Slog-Solutions/laksh-to-dev |
| 60 | `7bb80f7` | `2026-08-24 11:03:46` | Laksh Raj Kumar |  | fixed issues: confict message showing to frontend now \| parkingspaces names disappear |
| 61 | `5d6e120` | `2026-08-24 10:58:28` | Laksh Raj Kumar |  | fix: correct error message extraction priority in booking error handler |
| 62 | `a057bcd` | `2026-08-24 10:49:04` | Laksh Raj Kumar |  | fix: improve error messaging and UX in booking modal |
| 63 | `9ec0307` | `2026-08-24 10:31:52` | Laksh Raj Kumar |  | fix: improve vehicle overlap error handling and messaging |
| 64 | `998e2ba` | `2026-08-24 10:17:14` | Laksh Raj Kumar |  | fix: correct parkingSpace field selection in getMyBookings |
| 65 | `4187006` | `2026-08-23 20:55:42` | lakshrajkumar26 |  | Merge pull request #202 from Slog-Solutions/laksh-to-dev |
| 66 | `91def30` | `2026-08-23 20:52:15` | Laksh Raj Kumar |  | after merge: added latest features major changes DEV |
| 67 | `13b9479` | `2026-08-23 20:49:28` | Laksh Raj Kumar |  | fix: correct validation middleware import paths |
| 68 | `6257127` | `2026-08-23 20:46:26` | Laksh Raj Kumar |  | fix: remove missing envValidation imports from index.js |
| 69 | `15b56cd` | `2026-08-23 20:39:27` | Laksh Raj Kumar |  | after merge: added latest features major changes DEV |
| 70 | `1443f09` | `2026-08-23 20:36:49` | Laksh Raj Kumar |  | Merge dev into laksh-to-dev: resolve conflicts, keep laksh changes |
| 71 | `879433d` | `2026-08-23 20:21:46` | Laksh Raj Kumar |  | ready to push to dev |
| 72 | `487e254` | `2026-08-23 19:47:41` | Laksh Raj Kumar |  | latest before prod |
| 73 | `c097b80` | `2026-08-22 13:19:47` | Laksh Raj Kumar |  | fix: resolve refund display bug and sync QR timer with slot-hold expiry |
| 74 | `da0d117` | `2026-08-19 11:12:17` | Laksh Raj Kumar |  | test |
| 75 | `7358353` | `2026-08-18 14:43:15` | Laksh Raj Kumar |  | fixed the CI-CD for direct from ECR and parameter store |
| 76 | `cec327d` | `2026-08-06 13:32:09` | Laksh Raj Kumar |  | fixed error : error from backend/services/partner.service.js fixed by changing the named import to a default import |
| 77 | `e0f9dad` | `2026-08-05 13:08:24` | Laksh Raj Kumar |  | final tested of commision based revenue and logging |
| 78 | `a9378ac` | `2026-08-05 12:16:11` | Laksh Raj Kumar |  | removed hardcoded GST 18% now dynamic GST and Ledger rocords |
| 79 | `04dd3d3` | `2026-08-05 11:31:41` | Laksh Raj Kumar |  | added Lat fees and commission |
| 80 | `cf1d0ee` | `2026-08-04 18:41:36` | Laksh Raj Kumar |  | changed the ui-ux changes |
| 81 | `f4b2a25` | `2026-08-04 17:54:22` | Laksh Raj Kumar |  | working admin panel |
| 82 | `8b40945` | `2026-08-03 17:51:56` | Laksh Raj Kumar |  | added parkingType : home supported |
| 83 | `2ca2036` | `2026-08-03 17:42:23` | Laksh Raj Kumar |  | changed the px-6 to px-8 and working on adding new parking type : home |
| 84 | `5638cb9` | `2026-08-03 16:15:34` | Laksh Raj Kumar |  | after payment adnmin changes |

</details>

<details>
<summary><strong>2026-07</strong> — 129 commits</summary>

| # | Commit | Date (IST) | Author | Refs | Message |
|---:|---|---|---|---|---|
| 1 | `7c76193` | `2026-07-31 18:50:37` | Laksh Raj Kumar |  | major change : changed the structure with more structured NOT TESTED [NOT DEPLOY] |
| 2 | `f7f9831` | `2026-07-31 16:07:49` | Laksh Raj Kumar |  | chanings going on |
| 3 | `c9faf72` | `2026-07-31 15:35:52` | Laksh Raj Kumar |  | refactor: phase1 foundation complete |
| 4 | `dcbd406` | `2026-07-31 14:49:14` | Laksh Raj Kumar |  | refactor: phase1 foundation complete |
| 5 | `0e49aab` | `2026-07-29 12:05:36` | lakshrajkumar26 |  | Merge pull request #200 from Slog-Solutions/zod |
| 6 | `020cd6b` | `2026-07-29 11:01:16` | lakshrajkumar26 |  | Merge pull request #199 from Slog-Solutions/dev |
| 7 | `6b5e66d` | `2026-07-29 12:26:21` | Laksh Raj Kumar |  | imporved the UI-UX: improved the UI for police |
| 8 | `b07db31` | `2026-07-29 12:16:04` | Laksh Raj Kumar |  | imporved the UI-UX: improved the UI for police |
| 9 | `a494477` | `2026-07-28 19:58:58` | lakshrajkumar26 |  | Merge pull request #197 from Slog-Solutions/dev |
| 10 | `d185eba` | `2026-07-29 01:25:17` | Laksh Raj Kumar |  | fixes : added support fort Alias and Graceful fallback for Manual Entry |
| 11 | `8901b81` | `2026-07-28 19:41:03` | lakshrajkumar26 |  | Merge pull request #196 from Slog-Solutions/dev |
| 12 | `79b9565` | `2026-07-29 01:08:52` | Laksh Raj Kumar |  | added filter : for Available and Occupied for Police dashboard |
| 13 | `368851a` | `2026-07-29 00:57:09` | Laksh Raj Kumar |  | fixed the police page from percentage to 7/10 and color coded |
| 14 | `6b43418` | `2026-07-28 18:55:20` | Laksh Raj Kumar |  | fixed the police page |
| 15 | `14ceb74` | `2026-07-28 18:41:09` | Laksh Raj Kumar |  | fixed the police flow |
| 16 | `b492ad5` | `2026-07-28 18:24:12` | Rajiv pathak | `origin/zod` | conflict resolve |
| 17 | `d42987b` | `2026-07-28 17:50:40` | Rajiv pathak |  | posthog implemented |
| 18 | `0e9a813` | `2026-07-28 17:38:48` | Laksh Raj Kumar |  | fixed the map not laoding issue for police user |
| 19 | `454915d` | `2026-07-28 17:15:07` | Laksh Raj Kumar |  | fixed searchbox on admin panel |
| 20 | `f470d0c` | `2026-07-28 09:51:52` | lakshrajkumar26 |  | Merge pull request #195 from Slog-Solutions/dev |
| 21 | `7b4539b` | `2026-07-28 15:21:11` | Rajiv pathak |  | conflict resolve |
| 22 | `11495a3` | `2026-07-28 15:16:52` | Laksh Raj Kumar |  | Merge branch 'dev' into laksh |
| 23 | `12980ae` | `2026-07-28 15:16:26` | Laksh Raj Kumar |  | added script file for check Availablity for parkingspaceId |
| 24 | `05741dc` | `2026-07-28 13:48:01` | Laksh Raj Kumar |  | Merge branch 'dev' into laksh |
| 25 | `7ac8b8e` | `2026-07-28 12:55:26` | Laksh Raj Kumar |  | fix: consolidate slot availability into one source of truth |
| 26 | `a324161` | `2026-07-28 12:29:52` | Rajiv pathak |  | zod validaton removed from env |
| 27 | `704469a` | `2026-07-28 11:25:23` | Laksh Raj Kumar |  | fix: card availability display ignored occupied/never-checked-out bookings |
| 28 | `27812f2` | `2026-07-27 20:41:52` | Laksh Raj Kumar |  | Merge dev into prod: Optional Auth Middleware for BBPS and Recharge |
| 29 | `ed38955` | `2026-07-27 20:37:13` | Laksh Raj Kumar |  | Optional Auth Middleware in auth.js \| BBPS controller \| Mobile & DTH Recharge \| except /bbps/my-transcation , /api/recharge/my-transaction , all /admin/ |
| 30 | `59d3a11` | `2026-07-27 18:44:31` | Rajiv pathak |  | refactor: standardize backend validation with Zod |
| 31 | `ee04270` | `2026-07-27 18:41:51` | Laksh Raj Kumar |  | deploy(dev): add TCP preflight + one retry, replacing opaque SSH timeouts |
| 32 | `6691dc6` | `2026-07-27 18:41:51` | Laksh Raj Kumar |  | deploy(dev): add TCP preflight + one retry, replacing opaque SSH timeouts |
| 33 | `f4a9727` | `2026-07-27 18:32:07` | Laksh Raj Kumar |  | fixed fasttags payment-types :fasttags |
| 34 | `9422705` | `2026-07-27 12:07:23` | lakshrajkumar26 |  | Merge pull request #190 from Slog-Solutions/laksh |
| 35 | `74234ec` | `2026-07-27 17:31:04` | Laksh Raj Kumar |  | removed protect middleware from bbps |
| 36 | `6af962e` | `2026-07-27 11:41:24` | lakshrajkumar26 |  | Merge pull request #189 from Slog-Solutions/dev |
| 37 | `8981e3d` | `2026-07-27 11:37:31` | lakshrajkumar26 |  | Merge pull request #188 from Slog-Solutions/laksh |
| 38 | `6c6d66c` | `2026-07-27 17:04:18` | Laksh Raj Kumar |  | commited the protect middleware for Recharge |
| 39 | `461eaf3` | `2026-07-27 16:09:27` | Laksh Raj Kumar |  | commited the OTPsend logic |
| 40 | `efde209` | `2026-07-27 15:24:04` | Laksh Raj Kumar |  | removed LAKSH test |
| 41 | `8cbf684` | `2026-07-27 12:27:41` | Laksh Raj Kumar |  | removed LAKSH  tested CI-CD working |
| 42 | `a4ed961` | `2026-07-27 12:21:32` | Laksh Raj Kumar |  | changed the workflow with env |
| 43 | `0f588ec` | `2026-07-27 12:01:54` | Laksh Raj Kumar |  | changed the workflow file for fixing the Region undefined issue |
| 44 | `000736d` | `2026-07-27 11:55:23` | Laksh Raj Kumar |  | added vars in repo with changed the frontend LAKSH and changed deploy.yml also |
| 45 | `706d92b` | `2026-07-27 11:48:25` | Laksh Raj Kumar |  | added vars in repo with changed the frontend LAKSH |
| 46 | `54776cf` | `2026-07-27 11:09:43` | Laksh Raj Kumar |  | added vars in repo with changed the frontend Laksh |
| 47 | `21e3c90` | `2026-07-27 10:56:41` | Laksh Raj Kumar |  | added vars in repo with changed the frontend Laksh |
| 48 | `7717a7f` | `2026-07-27 10:44:56` | Laksh Raj Kumar |  | Merge branch 'prod' of https://github.com/Slog-Solutions/test_park into prod |
| 49 | `f3fc9c1` | `2026-07-27 10:43:38` | Laksh Raj Kumar |  | added vars in repo |
| 50 | `8ec6658` | `2026-07-26 09:37:25` | lakshrajkumar26 |  | Merge pull request #187 from Slog-Solutions/dev |
| 51 | `883af17` | `2026-07-26 12:51:03` | Laksh Raj Kumar |  | deploy(prod): fetch prod by name, reset to FETCH_HEAD (single-branch boxes) |
| 52 | `841087a` | `2026-07-26 11:27:02` | Laksh Raj Kumar |  | deploy(prod): fix the app path that silently no-opped every deploy |
| 53 | `3288f02` | `2026-07-26 10:51:56` | Laksh Raj Kumar |  | chnaged JOB name |
| 54 | `24a4cc1` | `2026-07-25 21:34:25` | Laksh Raj Kumar |  | docs: rewrite README as an actual pipeline + contribution reference |
| 55 | `82551f6` | `2026-07-25 21:32:54` | Laksh Raj Kumar |  | chore: remove the abandoned ASG/OIDC prod pipeline, keep the one that's live |
| 56 | `9753e96` | `2026-07-25 21:31:43` | Laksh Raj Kumar |  | deploy(prod): make SSM rollout fail-fast instead of fire-and-forget |
| 57 | `6b40fbb` | `2026-07-25 18:48:30` | Laksh Raj Kumar |  | Fix duplicated content in deploy.yml |
| 58 | `3df4144` | `2026-07-25 18:44:41` | Laksh Raj Kumar |  | Fix AWS CLI SSM syntax error with jq |
| 59 | `69cd035` | `2026-07-25 18:29:07` | Laksh Raj Kumar |  | Restore ECR SSM deployment pipeline |
| 60 | `ec605dc` | `2026-07-25 13:29:20` | Laksh Raj Kumar |  | woking on ECR |
| 61 | `c9242c2` | `2026-07-25 13:13:35` | Laksh Raj Kumar |  | Add docs/PROD-DEPLOY.md — deploy guide (Path A: ship now, Path B: ECR/ASG migration) |
| 62 | `816a6a4` | `2026-07-25 13:12:33` | Laksh Raj Kumar |  | Decouple ECR pipeline from the working build-on-server prod compose |
| 63 | `6d7d6e5` | `2026-07-25 07:40:16` | lakshrajkumar26 |  | Merge pull request #186 from Slog-Solutions/rajiv |
| 64 | `3e1c8c3` | `2026-07-25 13:05:56` | Laksh Raj Kumar |  | Add production CI/CD: build to ECR, roll out to the ASG via SSM |
| 65 | `d597f72` | `2026-07-25 08:07:26` | Laksh Raj Kumar |  | Frontend money-bug fixes: honest refund amount, cancel button state, 3-min timer, revenue label |
| 66 | `7198b4f` | `2026-07-25 08:02:12` | Laksh Raj Kumar |  | Payment money-safety: 3-min windows, pay-after-expiry auto-refund, decoupled cancel, AuditLog fix |
| 67 | `c4be850` | `2026-07-25 02:45:52` | Laksh Raj Kumar |  | Fix env schema crashing the whole app over blank/unused VITE_* values |
| 68 | `b6394c5` | `2026-07-25 02:26:45` | Laksh Raj Kumar |  | Give the SSH deploy step realistic timeouts (60s connect, 20m command) |
| 69 | `1314722` | `2026-07-25 02:16:52` | Laksh Raj Kumar |  | Fix dev CI/CD lockfile drift; add INSTALL_MODE resilience + PR check gate |
| 70 | `b4de3a7` | `2026-07-25 02:06:06` | Rajiv pathak |  | remove rajiv from code |
| 71 | `da157c7` | `2026-07-24 20:21:15` | lakshrajkumar26 |  | Merge pull request #185 from Slog-Solutions/rajiv |
| 72 | `9090691` | `2026-07-25 01:48:26` | Rajiv pathak |  | added rajeev in PublicLanding.tsx with Validation using zod |
| 73 | `fa89e23` | `2026-07-25 01:42:31` | Rajiv pathak |  | Merge remote-tracking branch 'origin/devops' into rajiv |
| 74 | `a230b70` | `2026-07-25 01:39:46` | Rajiv pathak |  | term and condition edit feature  added |
| 75 | `0aab290` | `2026-07-25 01:32:44` | Laksh Raj Kumar | `origin/devops` | Add a deploy lock to deploy-dev.sh — prevent concurrent-deploy container-name races |
| 76 | `49e527e` | `2026-07-25 01:28:33` | Laksh Raj Kumar |  | Allow any origin in dev (NODE_ENV=development), fix masked 500 on CORS reject |
| 77 | `d7c94b7` | `2026-07-25 01:22:38` | Laksh Raj Kumar |  | changed .env problem and fixed for CICD |
| 78 | `8a9c8d4` | `2026-07-25 01:19:11` | Laksh Raj Kumar |  | Add dc-dev.sh: docker compose wrapper with --env-file baked in |
| 79 | `94a39ee` | `2026-07-25 00:58:24` | Laksh Raj Kumar |  | Dev CI/CD: source VITE_* build args from frontend/.env, no root .env |
| 80 | `31317b3` | `2026-07-25 00:50:48` | Laksh Raj Kumar |  | Simplify dev CI/CD: drop GHCR, build directly on the VPS |
| 81 | `5f61fcc` | `2026-07-25 00:43:27` | Laksh Raj Kumar |  | Rename dev GitHub Environment to dev-parkyourvehicle |
| 82 | `af66122` | `2026-07-25 00:30:13` | Rajiv pathak |  | validation added |
| 83 | `e1533ef` | `2026-07-25 00:23:26` | Laksh Raj Kumar |  | Fix hardcoded :5000 socket fallbacks — bypass nginx proxy on any non-default port |
| 84 | `8d92360` | `2026-07-25 00:23:04` | Laksh Raj Kumar |  | Redesign dev CI/CD: build once in CI (GHCR), VPS only pulls and runs |
| 85 | `c328b6a` | `2026-07-24 23:04:03` | Laksh Raj Kumar |  | Add dev CI/CD: docker-compose.dev.yml, deploy-dev.sh, deploy-dev workflow |
| 86 | `6a31df1` | `2026-07-24 22:24:25` | Laksh Raj Kumar |  | Remove hardcoded secrets from tracked source; lock down unauthenticated /admin/seed |
| 87 | `4850174` | `2026-07-24 22:24:00` | Laksh Raj Kumar |  | Fix QR payment confirmation: webhook never handled qr_code.credited, no reconciler coverage |
| 88 | `3549515` | `2026-07-24 22:23:41` | Laksh Raj Kumar |  | Fix booking oversell during the payment window |
| 89 | `8456855` | `2026-07-24 22:22:49` | Laksh Raj Kumar |  | Fix merge fallout: captain.routes.js uses ParkingSpace without importing it |
| 90 | `2257d6f` | `2026-07-24 22:07:22` | Rajiv pathak |  | merging devops into rajiv |
| 91 | `c78cdfa` | `2026-07-24 21:56:56` | Laksh Raj Kumar |  | latest deploy : payment fixed |
| 92 | `1d1a94f` | `2026-07-24 21:21:26` | Laksh Raj Kumar |  | Payment reliability: make webhook the source of truth, never drop captured payments |
| 93 | `1e813d7` | `2026-07-24 20:43:51` | Laksh Raj Kumar |  | Fix frontend deps: pin vite back to ^5.4.2 (was ^8.1.5, incompatible with plugin-react 4) |
| 94 | `88d21cf` | `2026-07-24 18:37:50` | Laksh Raj Kumar |  | Fix booking atomicity: consume reservation idempotently, block double-submit |
| 95 | `fb55855` | `2026-07-24 18:16:26` | Laksh Raj Kumar |  | Fix createBooking ReferenceError from merge: remove dead overlapQuery re-check |
| 96 | `ab744da` | `2026-07-24 15:33:45` | Laksh Raj Kumar |  | Merge Mohit branch: UI + security hardening into devops (payments/concurrency kept from devops) |
| 97 | `e8fa511` | `2026-07-24 15:01:01` | Montysingh07 |  | admin fixed |
| 98 | `5bd4a11` | `2026-07-24 13:46:49` | Laksh Raj Kumar |  | changed the CORS and fixed the frontend WS to window based |
| 99 | `336516e` | `2026-07-24 13:46:27` | Laksh Raj Kumar |  | fixed the |
| 100 | `b225730` | `2026-07-24 13:05:07` | Laksh Raj Kumar |  | added ALB_URL : the DNS for ALB for CORS |
| 101 | `495a67d` | `2026-07-24 12:42:37` | Laksh Raj Kumar |  | added : latest devops from prod |
| 102 | `92b390c` | `2026-07-24 12:17:54` | Laksh Raj Kumar |  | fixed : new healthy check endpoint |
| 103 | `07811cd` | `2026-07-24 11:58:57` | Laksh Raj Kumar |  | fixed the FlatESLint |
| 104 | `3e6dd98` | `2026-07-24 11:47:37` | Laksh Raj Kumar |  | devops latest : test local |
| 105 | `b423d89` | `2026-07-24 11:38:19` | Montysingh07 |  | ready to merge |
| 106 | `dafea01` | `2026-07-24 00:49:47` | Laksh Raj Kumar |  | feature added : Docker files created and tested locally |
| 107 | `c484f09` | `2026-07-23 21:40:02` | Laksh Raj Kumar |  | commit before: devops pipeline changes |
| 108 | `dcb1332` | `2026-07-23 17:18:06` | Montysingh07 |  | improve security and chat support |
| 109 | `c965dbd` | `2026-07-23 13:27:24` | Montysingh07 |  | Revert "Add Support Tickets navigation tab to Admin Dashboard and Captain Sidebar" |
| 110 | `41d0ae5` | `2026-07-23 13:19:41` | Montysingh07 |  | Add Support Tickets navigation tab to Admin Dashboard and Captain Sidebar |
| 111 | `68264d2` | `2026-07-23 12:39:25` | Montysingh07 |  | Add compound index for status, startTime, and endTime in Booking.js |
| 112 | `168720c` | `2026-07-23 12:35:02` | Montysingh07 |  | Fix cross-user notification leakage and deduplicate FCM tokens and socket emissions |
| 113 | `ea498b6` | `2026-07-23 12:28:35` | Montysingh07 |  | Standardize API base URL in PaymentPage.jsx |
| 114 | `ef1f5e5` | `2026-07-23 12:26:11` | Montysingh07 |  | Add concurrency race condition safeguard to createBooking controller |
| 115 | `53ebe67` | `2026-07-23 12:14:48` | Montysingh07 |  | Enterprise production readiness hardening: Helmet, CORS, RateLimiting, MongoSanitize, envValidation, ErrorBoundary, db pool, and payment security |
| 116 | `b494928` | `2026-07-22 18:38:53` | Montysingh07 |  | Red and Black fusion theme for Driver Profile in Profile.tsx |
| 117 | `25687d2` | `2026-07-22 18:36:30` | Montysingh07 |  | Fix all profile functionality and API integrations in Profile.tsx |
| 118 | `c172012` | `2026-07-22 18:34:59` | Montysingh07 |  | Navbar white theme, profile buyer theme, and mobile banner polish |
| 119 | `801eb96` | `2026-07-22 18:31:39` | Laksh Raj Kumar |  | Atomicity & Concurrency , parallel Booking user handling nd rservation event introducted |
| 120 | `1f8a1fc` | `2026-07-22 18:01:52` | Montysingh07 |  | small ui fix |
| 121 | `2076add` | `2026-07-22 17:45:34` | Montysingh07 |  | Landing page and buyer front |
| 122 | `a57b3ac` | `2026-07-22 17:26:31` | the-app-alchemist |  | Merge pull request #183 from Slog-Solutions/developer-vaibhav |
| 123 | `dd4295d` | `2026-07-22 17:17:48` | thevaibhavrajput | `origin/developer-vaibhav` | updated |
| 124 | `b33260f` | `2026-07-22 15:12:40` | Montysingh07 |  | Landing page |
| 125 | `afdef6c` | `2026-07-22 12:23:28` | thevaibhavrajput |  | updated |
| 126 | `3897650` | `2026-07-22 10:37:31` | Montysingh07 |  | sync all app features |
| 127 | `c0345c6` | `2026-07-20 17:36:30` | the-app-alchemist |  | Merge pull request #181 from Slog-Solutions/main |
| 128 | `b64141e` | `2026-07-20 17:35:18` | the-app-alchemist |  | Merge pull request #180 from Slog-Solutions/developer-vaibhav |
| 129 | `7bda281` | `2026-07-20 17:32:01` | thevaibhavrajput |  | Fix: Fixed unnecessary otp sent on number |

</details>

<details>
<summary><strong>2026-06</strong> — 28 commits</summary>

| # | Commit | Date (IST) | Author | Refs | Message |
|---:|---|---|---|---|---|
| 1 | `48860e4` | `2026-06-30 12:57:31` | the-app-alchemist |  | Merge pull request #179 from Slog-Solutions/main |
| 2 | `1e58dd3` | `2026-06-30 12:56:39` | the-app-alchemist |  | Merge pull request #178 from Slog-Solutions/developer-vaibhav |
| 3 | `7715277` | `2026-06-30 12:54:29` | thevaibhavrajput |  | updated |
| 4 | `9d97878` | `2026-06-27 15:33:48` | the-app-alchemist |  | Merge pull request #177 from Slog-Solutions/main |
| 5 | `6f65e97` | `2026-06-27 15:32:48` | the-app-alchemist |  | Merge pull request #176 from Slog-Solutions/developer-vaibhav |
| 6 | `42e79e5` | `2026-06-27 15:30:55` | thevaibhavrajput |  | updated |
| 7 | `ebecde7` | `2026-06-27 14:41:20` | the-app-alchemist |  | Merge pull request #175 from Slog-Solutions/main |
| 8 | `8aee1c6` | `2026-06-27 14:40:10` | the-app-alchemist |  | Merge pull request #174 from Slog-Solutions/developer-vaibhav |
| 9 | `d328c05` | `2026-06-27 14:37:53` | thevaibhavrajput |  | updated |
| 10 | `315a368` | `2026-06-27 12:51:07` | the-app-alchemist |  | Merge pull request #173 from Slog-Solutions/main |
| 11 | `f1393dd` | `2026-06-27 12:49:39` | the-app-alchemist |  | Merge pull request #172 from Slog-Solutions/developer-vaibhav |
| 12 | `86320db` | `2026-06-27 12:48:31` | the-app-alchemist |  | Merge pull request #171 from Slog-Solutions/prod |
| 13 | `e9947c6` | `2026-06-27 12:40:00` | thevaibhavrajput |  | fix and updated |
| 14 | `a9d629e` | `2026-06-26 16:27:42` | the-app-alchemist |  | Merge pull request #170 from Slog-Solutions/developer-vaibhav |
| 15 | `0b40cae` | `2026-06-26 16:22:50` | thevaibhavrajput |  | updated |
| 16 | `1835830` | `2026-06-26 15:02:14` | the-app-alchemist |  | Merge pull request #169 from Slog-Solutions/developer-vaibhav |
| 17 | `42431c3` | `2026-06-26 14:58:49` | thevaibhavrajput |  | updated |
| 18 | `5bb6ad1` | `2026-06-26 12:47:54` | the-app-alchemist |  | Merge pull request #168 from Slog-Solutions/developer-vaibhav |
| 19 | `ad6fe82` | `2026-06-26 12:45:19` | thevaibhavrajput |  | updated |
| 20 | `2eeec47` | `2026-06-25 18:34:10` | the-app-alchemist |  | Merge pull request #167 from Slog-Solutions/main |
| 21 | `570adb0` | `2026-06-25 18:31:32` | the-app-alchemist |  | Merge pull request #166 from Slog-Solutions/developer-vaibhav |
| 22 | `d319d01` | `2026-06-25 17:56:58` | thevaibhavrajput |  | feat: integrate razorpay, recharge, and bbps services |
| 23 | `ad8f307` | `2026-06-01 18:13:15` | slogsolutions |  | Merge pull request #165 from Slog-Solutions/main |
| 24 | `84bc705` | `2026-06-01 18:12:36` | slogsolutions |  | Merge pull request #164 from Slog-Solutions/company-config |
| 25 | `d47189f` | `2026-06-01 18:11:34` | slogsolutions | `origin/company-config` | fix issue of slot free and otp issue |
| 26 | `e8d9711` | `2026-06-01 13:26:44` | slogsolutions |  | Merge pull request #163 from Slog-Solutions/main |
| 27 | `fe48351` | `2026-06-01 13:22:54` | slogsolutions |  | Merge pull request #162 from Slog-Solutions/company-config |
| 28 | `cd2fec6` | `2026-06-01 13:21:49` | slogsolutions |  | feat: add payment withdra option from admin to seller , Feat: fix issue for slot |

</details>

<details>
<summary><strong>2026-05</strong> — 116 commits</summary>

| # | Commit | Date (IST) | Author | Refs | Message |
|---:|---|---|---|---|---|
| 1 | `f9629bc` | `2026-05-30 11:38:56` | slogsolutions |  | Merge pull request #161 from Slog-Solutions/main |
| 2 | `a784464` | `2026-05-30 11:34:51` | slogsolutions |  | Merge pull request #160 from Slog-Solutions/company-config |
| 3 | `7603483` | `2026-05-30 11:32:50` | slogsolutions |  | fix: error while booking is done walki as payout option |
| 4 | `2404d6d` | `2026-05-28 15:01:24` | slogsolutions |  | Merge pull request #159 from Slog-Solutions/main |
| 5 | `0ee6cd4` | `2026-05-28 15:00:37` | slogsolutions |  | Merge pull request #158 from Slog-Solutions/company-config |
| 6 | `957abaf` | `2026-05-28 14:59:33` | slogsolutions |  | fix issue add pay out option for walkin |
| 7 | `289b056` | `2026-05-28 12:34:07` | slogsolutions |  | Merge pull request #157 from Slog-Solutions/main |
| 8 | `1bc0664` | `2026-05-28 12:31:35` | slogsolutions |  | Merge pull request #156 from Slog-Solutions/company-config |
| 9 | `dbf7ae6` | `2026-05-28 12:29:55` | slogsolutions |  | add pay out option for walkin |
| 10 | `131f3fd` | `2026-05-27 17:28:19` | Mohit Singh Rawat |  | Merge pull request #155 from Slog-Solutions/main |
| 11 | `ae37b57` | `2026-05-27 17:25:37` | slogsolutions |  | Merge pull request #154 from Slog-Solutions/company-config |
| 12 | `f39cb28` | `2026-05-27 17:22:02` | slogsolutions |  | fix:fix pagination issue and analytics |
| 13 | `ba0a4e9` | `2026-05-27 15:21:45` | slogsolutions |  | Merge pull request #153 from Slog-Solutions/main |
| 14 | `4ce5f28` | `2026-05-27 15:16:19` | Mohit Singh Rawat |  | Merge pull request #152 from Slog-Solutions/main |
| 15 | `230fe8b` | `2026-05-27 15:09:41` | slogsolutions |  | Add analytics and cancelations option |
| 16 | `9d12855` | `2026-05-26 17:06:48` | slogsolutions |  | Merge pull request #151 from Slog-Solutions/main |
| 17 | `4eecc09` | `2026-05-26 17:05:35` | slogsolutions |  | Workflow changes |
| 18 | `1ec39eb` | `2026-05-26 16:45:01` | slogsolutions |  | Merge pull request #150 from Slog-Solutions/main |
| 19 | `50009cf` | `2026-05-26 16:43:59` | slogsolutions |  | Merge pull request #149 from Slog-Solutions/company-config |
| 20 | `ccb4013` | `2026-05-26 16:42:41` | slogsolutions |  | fic for aws |
| 21 | `54f82b9` | `2026-05-26 16:41:58` | slogsolutions |  | Merge pull request #148 from Slog-Solutions/main |
| 22 | `4ba981f` | `2026-05-26 16:41:19` | slogsolutions |  | Merge pull request #147 from Slog-Solutions/company-config |
| 23 | `e3460c6` | `2026-05-26 16:40:25` | slogsolutions |  | fic for aws |
| 24 | `64343f5` | `2026-05-26 16:18:08` | slogsolutions |  | Merge pull request #146 from Slog-Solutions/main |
| 25 | `980d5cb` | `2026-05-26 16:16:34` | slogsolutions |  | Merge pull request #145 from Slog-Solutions/company-config |
| 26 | `c22dc91` | `2026-05-26 15:58:36` | slogsolutions |  | fix:recomendation option |
| 27 | `20c063c` | `2026-05-26 14:41:53` | slogsolutions |  | Merge pull request #144 from Slog-Solutions/main |
| 28 | `1555925` | `2026-05-26 14:40:24` | slogsolutions |  | Merge pull request #143 from Slog-Solutions/company-config |
| 29 | `fb0c2ee` | `2026-05-26 14:21:19` | slogsolutions |  | feat: Add recomendation option |
| 30 | `e585648` | `2026-05-23 18:45:19` | slogsolutions |  | Merge pull request #142 from Slog-Solutions/main |
| 31 | `5a86770` | `2026-05-23 18:44:18` | Montysingh07 |  | Merge pull request #141 from Slog-Solutions/company-config |
| 32 | `4451b30` | `2026-05-23 17:04:16` | slogsolutions |  | Add SEO pages for parking near Clock Tower, Dehradun Railway Station, and ISBT Dehradun |
| 33 | `5913dfa` | `2026-05-23 12:53:50` | slogsolutions |  | Merge pull request #140 from Slog-Solutions/main |
| 34 | `e95bb68` | `2026-05-23 12:45:26` | Montysingh07 |  | Merge pull request #139 from Slog-Solutions/company-config |
| 35 | `00d241f` | `2026-05-23 12:39:32` | slogsolutions |  | fix: remove unnecessary blank line in FilterParkingPage component |
| 36 | `cc6af46` | `2026-05-23 12:34:31` | slogsolutions |  | feat: update SEO keywords for FilterParkingPage |
| 37 | `3ccc7b9` | `2026-05-22 18:43:42` | slogsolutions |  | Merge pull request #138 from Slog-Solutions/main |
| 38 | `3836348` | `2026-05-22 18:42:58` | slogsolutions |  | update find parking page |
| 39 | `017b21a` | `2026-05-22 16:41:23` | slogsolutions |  | Merge pull request #137 from Slog-Solutions/main |
| 40 | `c45e2f4` | `2026-05-22 16:40:03` | slogsolutions |  | add qr generation for recharge |
| 41 | `31dc90a` | `2026-05-22 15:26:50` | slogsolutions |  | Merge pull request #136 from Slog-Solutions/main |
| 42 | `943ed2c` | `2026-05-22 15:25:32` | slogsolutions |  | update  package json |
| 43 | `a9b4ff6` | `2026-05-22 14:53:57` | slogsolutions |  | Merge pull request #135 from Slog-Solutions/main |
| 44 | `456aa07` | `2026-05-22 14:52:47` | slogsolutions |  | update blog.ts |
| 45 | `a4402d0` | `2026-05-22 12:15:37` | slogsolutions |  | Merge pull request #134 from Slog-Solutions/main |
| 46 | `6b1fc98` | `2026-05-22 12:14:29` | slogsolutions |  | update sitemap and blog page |
| 47 | `499f6c0` | `2026-05-20 17:05:47` | slogsolutions |  | Merge pull request #133 from Slog-Solutions/main |
| 48 | `597df64` | `2026-05-20 17:04:04` | slogsolutions |  | update seo part |
| 49 | `7b9463e` | `2026-05-20 16:03:19` | slogsolutions |  | Merge pull request #132 from Slog-Solutions/main |
| 50 | `aa68a62` | `2026-05-20 16:02:01` | slogsolutions |  | update sitemap.xml |
| 51 | `98ce261` | `2026-05-20 14:48:01` | slogsolutions |  | Merge pull request #131 from Slog-Solutions/main |
| 52 | `a087422` | `2026-05-20 14:27:11` | slogsolutions |  | add chat option after pay and delete chat when check out |
| 53 | `b2b4fc6` | `2026-05-20 11:39:36` | slogsolutions |  | Merge pull request #130 from Slog-Solutions/main |
| 54 | `80098e2` | `2026-05-20 11:36:40` | slogsolutions |  | add chat option between user and  seller after booked and pay |
| 55 | `11e8a56` | `2026-05-16 12:57:59` | slogsolutions |  | Merge pull request #129 from slogsolutions/main |
| 56 | `ee986d0` | `2026-05-16 12:57:03` | slogsolutions |  | optimized for ser |
| 57 | `96d8233` | `2026-05-16 12:39:09` | slogsolutions |  | Merge pull request #128 from slogsolutions/main |
| 58 | `84f37f7` | `2026-05-16 12:38:24` | slogsolutions |  | add image in webp |
| 59 | `1e840cf` | `2026-05-16 11:32:49` | slogsolutions |  | Merge pull request #127 from slogsolutions/main |
| 60 | `f8c2096` | `2026-05-16 11:30:25` | slogsolutions |  | feat: add image optimization plugin and enhance image loading attributes |
| 61 | `f0c605a` | `2026-05-15 15:23:07` | slogsolutions |  | Merge pull request #126 from slogsolutions/main |
| 62 | `0231261` | `2026-05-15 15:21:45` | slogsolutions |  | add gsc file |
| 63 | `7fe933e` | `2026-05-15 14:58:25` | slogsolutions |  | Merge pull request #125 from slogsolutions/main |
| 64 | `1e86da4` | `2026-05-15 14:57:12` | slogsolutions |  | wor seo add meta tags |
| 65 | `e20e245` | `2026-05-15 12:11:09` | slogsolutions |  | Merge pull request #124 from slogsolutions/main |
| 66 | `2e7a4fa` | `2026-05-15 12:09:55` | slogsolutions |  | add chat option in between user and  seller |
| 67 | `d262084` | `2026-05-14 10:45:56` | slogsolutions |  | Merge pull request #123 from slogsolutions/main |
| 68 | `2b70769` | `2026-05-14 10:44:04` | slogsolutions |  | add chat option |
| 69 | `54302b2` | `2026-05-11 17:59:15` | slogsolutions |  | Merge pull request #122 from slogsolutions/main |
| 70 | `de12970` | `2026-05-11 17:57:12` | slogsolutions |  | Add popup for rating |
| 71 | `0dd6082` | `2026-05-11 10:58:24` | slogsolutions |  | Merge pull request #121 from slogsolutions/main |
| 72 | `813994f` | `2026-05-11 10:56:56` | slogsolutions |  | Add qr option |
| 73 | `757210f` | `2026-05-07 17:06:14` | slogsolutions |  | Merge pull request #120 from slogsolutions/main |
| 74 | `058cce1` | `2026-05-07 17:03:12` | slogsolutions |  | add for chat support |
| 75 | `e5b6f2f` | `2026-05-07 15:42:31` | slogsolutions |  | Merge pull request #119 from slogsolutions/main |
| 76 | `a1536ed` | `2026-05-07 15:39:58` | slogsolutions |  | add for chat support |
| 77 | `94ed94e` | `2026-05-06 14:46:50` | slogsolutions |  | Merge pull request #118 from slogsolutions/main |
| 78 | `4d67e1b` | `2026-05-06 14:45:05` | slogsolutions |  | add url of app |
| 79 | `3c70f4a` | `2026-05-05 16:49:29` | slogsolutions |  | Merge pull request #117 from slogsolutions/main |
| 80 | `21b853e` | `2026-05-05 16:47:33` | slogsolutions |  | fix vehicle detail bottom pb-32 |
| 81 | `d4dbc65` | `2026-05-05 16:19:28` | slogsolutions |  | Merge pull request #116 from slogsolutions/main |
| 82 | `09e9b40` | `2026-05-05 16:18:04` | slogsolutions |  | update deploy.sh |
| 83 | `c3e3942` | `2026-05-05 15:39:59` | slogsolutions |  | Merge pull request #115 from slogsolutions/main |
| 84 | `530d03f` | `2026-05-05 15:37:36` | slogsolutions |  | for frontend update |
| 85 | `3f95c2c` | `2026-05-05 15:31:02` | slogsolutions |  | Enhance EC2 deployment workflow with fetch and reset |
| 86 | `9f9c991` | `2026-05-05 15:16:57` | slogsolutions |  | Merge pull request #114 from slogsolutions/main |
| 87 | `f7ce69d` | `2026-05-05 15:15:12` | slogsolutions |  | for frontend update |
| 88 | `7006e91` | `2026-05-05 15:04:55` | slogsolutions |  | Merge pull request #113 from slogsolutions/main |
| 89 | `c3c07df` | `2026-05-05 15:03:32` | slogsolutions |  | for frontend update |
| 90 | `e936999` | `2026-05-05 14:41:42` | slogsolutions |  | Merge pull request #112 from slogsolutions/main |
| 91 | `418ce6d` | `2026-05-05 14:40:32` | slogsolutions |  | improve design |
| 92 | `19c0880` | `2026-05-04 18:27:12` | slogsolutions |  | Merge pull request #111 from slogsolutions/main |
| 93 | `7691938` | `2026-05-04 18:26:31` | slogsolutions |  | try |
| 94 | `003c6c4` | `2026-05-04 18:00:51` | slogsolutions |  | Merge pull request #110 from slogsolutions/main |
| 95 | `ce90a4c` | `2026-05-04 17:59:42` | slogsolutions |  | add google icon |
| 96 | `afb6f1d` | `2026-05-04 12:06:26` | slogsolutions |  | Merge pull request #109 from slogsolutions/main |
| 97 | `38f3c25` | `2026-05-04 12:05:27` | slogsolutions |  | Fix design of bottom |
| 98 | `c7b8c26` | `2026-05-04 11:22:00` | slogsolutions |  | Merge pull request #108 from slogsolutions/main |
| 99 | `d5e408b` | `2026-05-04 11:20:57` | slogsolutions |  | fix issue of apple login |
| 100 | `18e0822` | `2026-05-04 10:51:43` | slogsolutions |  | Merge pull request #107 from slogsolutions/main |
| 101 | `36e89e9` | `2026-05-04 10:46:53` | slogsolutions |  | Merge branch 'man of https://github.com/slogsolutions/test_park |
| 102 | `ea5c393` | `2026-05-04 10:46:23` | slogsolutions |  | fix issue for delete account |
| 103 | `808ce40` | `2026-05-02 18:29:53` | slogsolutions |  | Merge pull request #106 from slogsolutions/main |
| 104 | `17ebc57` | `2026-05-02 18:28:36` | slogsolutions |  | Add deletedUser.js model file |
| 105 | `a37e975` | `2026-05-02 18:16:48` | slogsolutions |  | Merge pull request #105 from slogsolutions/main |
| 106 | `c54f79d` | `2026-05-02 18:16:02` | slogsolutions |  | fix small error |
| 107 | `a9fbbbb` | `2026-05-02 18:01:48` | slogsolutions |  | Merge pull request #104 from slogsolutions/main |
| 108 | `9d39bcc` | `2026-05-02 18:00:48` | slogsolutions |  | fix small error |
| 109 | `ee27011` | `2026-05-02 15:49:40` | slogsolutions |  | Merge pull request #103 from slogsolutions/main |
| 110 | `4548dfe` | `2026-05-02 15:48:30` | slogsolutions |  | update delete option |
| 111 | `6162139` | `2026-05-02 15:00:38` | slogsolutions |  | Merge pull request #102 from slogsolutions/main |
| 112 | `c1192e8` | `2026-05-02 14:56:12` | slogsolutions |  | add support option |
| 113 | `387dc0a` | `2026-05-01 18:13:32` | slogsolutions |  | Merge pull request #101 from slogsolutions/main |
| 114 | `0a9ca96` | `2026-05-01 18:12:25` | slogsolutions |  | Add apple login and  delete account |
| 115 | `9b101b7` | `2026-05-01 15:24:25` | slogsolutions |  | Merge pull request #100 from slogsolutions/main |
| 116 | `968b5de` | `2026-05-01 15:21:19` | slogsolutions |  | re-design frontend |

</details>

<details>
<summary><strong>2026-04</strong> — 93 commits</summary>

| # | Commit | Date (IST) | Author | Refs | Message |
|---:|---|---|---|---|---|
| 1 | `007a283` | `2026-04-29 18:13:40` | slogsolutions |  | Merge pull request #99 from slogsolutions/main |
| 2 | `7b9ae31` | `2026-04-29 18:12:37` | slogsolutions |  | re-design invoice |
| 3 | `dcfa0d5` | `2026-04-29 13:22:12` | slogsolutions |  | Merge pull request #98 from slogsolutions/main |
| 4 | `bf9c4b7` | `2026-04-29 13:20:55` | slogsolutions |  | add verify payment it  get deleted |
| 5 | `5291f4e` | `2026-04-29 11:30:59` | slogsolutions |  | Merge pull request #97 from slogsolutions/main |
| 6 | `c62a4a5` | `2026-04-29 11:29:06` | slogsolutions |  | add kyc option |
| 7 | `dc0a143` | `2026-04-28 17:40:42` | slogsolutions |  | Merge pull request #96 from slogsolutions/main |
| 8 | `1261682` | `2026-04-28 17:39:52` | slogsolutions |  | fix  time issue for cash payment |
| 9 | `7b77c0c` | `2026-04-28 17:24:58` | slogsolutions |  | Merge pull request #95 from slogsolutions/main |
| 10 | `4291ff9` | `2026-04-28 17:21:15` | slogsolutions |  | fix  cash payment issue |
| 11 | `780c2f2` | `2026-04-28 17:05:12` | slogsolutions |  | Merge pull request #94 from slogsolutions/main |
| 12 | `ad92603` | `2026-04-28 17:03:28` | slogsolutions |  | add validation for add vehicle and add  delete vehicle option |
| 13 | `9d72a7f` | `2026-04-28 13:22:28` | slogsolutions |  | Merge pull request #93 from slogsolutions/main |
| 14 | `7d33368` | `2026-04-28 13:21:33` | slogsolutions |  | add invoice |
| 15 | `17632e9` | `2026-04-27 18:00:57` | shubham |  | add invoice |
| 16 | `3fdbc9c` | `2026-04-27 16:22:33` | slogsolutions |  | Merge pull request #92 from slogsolutions/main |
| 17 | `1130957` | `2026-04-27 16:18:53` | shubham |  | change checkin option for walking booking |
| 18 | `300f330` | `2026-04-27 14:34:11` | slogsolutions |  | Merge pull request #91 from slogsolutions/main |
| 19 | `8b4b505` | `2026-04-27 14:32:38` | shubham |  | change checkin option for walking booking |
| 20 | `c5634a9` | `2026-04-27 12:31:01` | slogsolutions |  | add toggale |
| 21 | `8e0f460` | `2026-04-24 13:34:02` | slogsolutions |  | Initial commit |
| 22 | `0abe83b` | `2026-04-17 13:01:40` | slogsolutions |  | Merge pull request #90 from slogsolutions/main |
| 23 | `7f09832` | `2026-04-17 13:00:13` | slogsolutions |  | smtp user and password |
| 24 | `5673fb0` | `2026-04-16 11:55:35` | slogsolutions |  | Merge pull request #89 from slogsolutions/main |
| 25 | `2f62edf` | `2026-04-16 11:49:03` | slogsolutions |  | add delete page |
| 26 | `0d777a6` | `2026-04-16 10:35:07` | slogsolutions |  | add seller option on web |
| 27 | `1019171` | `2026-04-15 12:40:57` | slogsolutions |  | change folder for captain |
| 28 | `e94c986` | `2026-04-15 12:23:23` | slogsolutions |  | change folder for captain |
| 29 | `c08c0c7` | `2026-04-15 11:51:23` | slogsolutions |  | Merge pull request #88 from slogsolutions/main |
| 30 | `6124640` | `2026-04-15 11:50:22` | slogsolutions |  | add vehical spot in update parking |
| 31 | `f343ab4` | `2026-04-15 10:09:55` | slogsolutions |  | Merge pull request #87 from slogsolutions/main |
| 32 | `27535d6` | `2026-04-15 10:07:53` | slogsolutions |  | fix vehicle type for seller booking |
| 33 | `60d37d7` | `2026-04-13 19:36:38` | slogsolutions |  | Merge pull request #86 from slogsolutions/main |
| 34 | `f6f978c` | `2026-04-13 19:35:11` | slogsolutions |  | add vehicle type |
| 35 | `9fcd834` | `2026-04-13 18:11:33` | slogsolutions |  | Merge pull request #85 from slogsolutions/main |
| 36 | `0583ad3` | `2026-04-13 18:10:46` | slogsolutions |  | add vehicle type |
| 37 | `c4615f7` | `2026-04-13 17:54:51` | slogsolutions |  | Merge pull request #84 from slogsolutions/main |
| 38 | `b4aeb60` | `2026-04-13 17:54:11` | slogsolutions |  | add vehicle type |
| 39 | `6395a0f` | `2026-04-13 16:27:47` | slogsolutions |  | Merge pull request #83 from slogsolutions/main |
| 40 | `73eab04` | `2026-04-13 16:26:57` | slogsolutions |  | add vehicle type |
| 41 | `562c6f3` | `2026-04-13 15:53:39` | slogsolutions |  | Merge pull request #82 from slogsolutions/main |
| 42 | `64f0a32` | `2026-04-13 15:52:25` | slogsolutions |  | add vehicle type |
| 43 | `a043046` | `2026-04-13 15:30:18` | slogsolutions |  | Merge pull request #81 from slogsolutions/main |
| 44 | `5567d6a` | `2026-04-13 15:29:06` | slogsolutions |  | add vehicle type |
| 45 | `70fbb02` | `2026-04-09 16:34:13` | slogsolutions |  | Merge pull request #80 from slogsolutions/main |
| 46 | `8558a34` | `2026-04-09 16:23:29` | slogsolutions |  | add slot/price override and captain hired option |
| 47 | `73e4d2c` | `2026-04-04 14:47:14` | slogsolutions |  | Merge pull request #79 from slogsolutions/main |
| 48 | `d5f83e3` | `2026-04-04 14:46:19` | slogsolutions |  | fix time vary |
| 49 | `730d707` | `2026-04-04 14:20:43` | slogsolutions |  | Merge pull request #78 from slogsolutions/main |
| 50 | `eac7c81` | `2026-04-04 14:17:42` | slogsolutions |  | Merge branch 'main' of https://github.com/slogsolutions/test_park |
| 51 | `8023b6b` | `2026-04-04 14:15:15` | slogsolutions |  | add notification like 10 minute grace time |
| 52 | `45a8af3` | `2026-04-04 12:34:42` | slogsolutions |  | Merge pull request #77 from slogsolutions/prod |
| 53 | `e67f51e` | `2026-04-04 12:26:22` | slogsolutions |  | added git pull |
| 54 | `bdb859a` | `2026-04-04 12:15:33` | slogsolutions |  | Merge pull request #76 from slogsolutions/main |
| 55 | `f057b13` | `2026-04-04 12:12:28` | slogsolutions |  | add notification and email |
| 56 | `ed71e44` | `2026-04-03 18:02:36` | slogsolutions |  | Merge pull request #75 from slogsolutions/main |
| 57 | `ae3cdfc` | `2026-04-03 18:01:11` | slogsolutions |  | Add onboarding rq and update email data |
| 58 | `c885999` | `2026-04-03 16:08:34` | slogsolutions |  | Merge pull request #74 from slogsolutions/main |
| 59 | `c2db0b2` | `2026-04-03 16:07:41` | slogsolutions |  | calculate discaount amount while booking |
| 60 | `4275503` | `2026-04-03 13:51:15` | slogsolutions |  | Merge pull request #73 from slogsolutions/main |
| 61 | `e63ce4a` | `2026-04-03 13:50:36` | slogsolutions |  | fix issue ovedue slot problem |
| 62 | `0f5813c` | `2026-04-03 13:27:01` | slogsolutions |  | Merge pull request #72 from slogsolutions/main |
| 63 | `3772227` | `2026-04-03 13:26:12` | slogsolutions |  | fix issue ovedue slot problem |
| 64 | `69cabdd` | `2026-04-03 12:23:51` | slogsolutions |  | Merge pull request #71 from slogsolutions/main |
| 65 | `694f3c5` | `2026-04-03 12:22:53` | slogsolutions |  | fix overdue slot issue |
| 66 | `aa85473` | `2026-04-03 10:39:11` | slogsolutions |  | Merge pull request #70 from slogsolutions/main |
| 67 | `4b1db9a` | `2026-04-03 10:31:45` | slogsolutions |  | update rugister parking that allow amities |
| 68 | `0d0f0bc` | `2026-04-02 19:23:10` | slogsolutions |  | Merge pull request #69 from slogsolutions/main |
| 69 | `b21acec` | `2026-04-02 19:21:39` | slogsolutions |  | fis small issue |
| 70 | `0048495` | `2026-04-02 18:15:57` | slogsolutions |  | Merge pull request #68 from slogsolutions/main |
| 71 | `8e4ad3b` | `2026-04-02 18:14:38` | slogsolutions |  | update walking booking |
| 72 | `2587d47` | `2026-04-02 17:57:11` | slogsolutions |  | Merge pull request #67 from slogsolutions/main |
| 73 | `11f56ae` | `2026-04-02 17:55:01` | slogsolutions |  | add payment status on seller side for pass |
| 74 | `107b74c` | `2026-04-02 17:31:21` | slogsolutions |  | Merge pull request #66 from slogsolutions/main |
| 75 | `b072a5a` | `2026-04-02 17:30:03` | slogsolutions |  | add socket for get real time data for pass |
| 76 | `a57204d` | `2026-04-02 16:14:38` | slogsolutions |  | Merge pull request #65 from slogsolutions/main |
| 77 | `bf936a9` | `2026-04-02 16:13:20` | slogsolutions |  | add payment details in pass |
| 78 | `491b2de` | `2026-04-02 15:43:30` | slogsolutions |  | Merge pull request #64 from slogsolutions/main |
| 79 | `faf4eae` | `2026-04-02 15:41:53` | slogsolutions |  | add for seller checkin and seller checkout for  pass booking |
| 80 | `9c42a35` | `2026-04-02 12:20:32` | slogsolutions |  | Merge pull request #63 from slogsolutions/main |
| 81 | `324507a` | `2026-04-02 12:19:39` | slogsolutions |  | update price breakdaown |
| 82 | `6a5a145` | `2026-04-02 11:40:27` | slogsolutions |  | Merge pull request #62 from slogsolutions/main |
| 83 | `2d672dd` | `2026-04-02 11:35:31` | slogsolutions |  | add validation while booking if price not added for vehical |
| 84 | `b25a288` | `2026-04-01 18:39:21` | slogsolutions |  | Merge pull request #61 from slogsolutions/main |
| 85 | `0319d39` | `2026-04-01 18:38:21` | slogsolutions |  | add adhar number option for buyer |
| 86 | `5ec0a89` | `2026-04-01 17:27:03` | slogsolutions |  | Merge pull request #60 from slogsolutions/main |
| 87 | `ca7dbbf` | `2026-04-01 17:25:21` | slogsolutions |  | update craete booking that support hourly, vehicle type price |
| 88 | `8873983` | `2026-04-01 16:04:47` | slogsolutions |  | Merge pull request #59 from slogsolutions/main |
| 89 | `d36ad15` | `2026-04-01 16:03:26` | slogsolutions |  | fix issue and add register parking with more field |
| 90 | `89fd9b2` | `2026-04-01 10:46:03` | slogsolutions |  | Merge pull request #58 from slogsolutions/main |
| 91 | `af1f85c` | `2026-04-01 10:43:49` | slogsolutions |  | try to solve overdue issue |
| 92 | `2252933` | `2026-04-01 00:29:35` | slogsolutions |  | Merge pull request #57 from slogsolutions/main |
| 93 | `7c80ba9` | `2026-04-01 00:28:44` | slogsolutions |  | try to solve overdue status issue |

</details>

<details>
<summary><strong>2026-03</strong> — 130 commits</summary>

| # | Commit | Date (IST) | Author | Refs | Message |
|---:|---|---|---|---|---|
| 1 | `639cd89` | `2026-03-31 22:44:00` | slogsolutions |  | Merge pull request #56 from slogsolutions/main |
| 2 | `99503b0` | `2026-03-31 22:42:32` | slogsolutions |  | fix payment issue |
| 3 | `022424b` | `2026-03-31 22:19:34` | slogsolutions |  | Merge pull request #55 from slogsolutions/main |
| 4 | `b3ac429` | `2026-03-31 22:18:35` | slogsolutions |  | fix payment issue |
| 5 | `379f885` | `2026-03-31 21:53:32` | slogsolutions |  | Merge pull request #54 from slogsolutions/main |
| 6 | `8215d38` | `2026-03-31 21:51:48` | slogsolutions |  | fix payment issue |
| 7 | `70d98f7` | `2026-03-31 21:07:17` | slogsolutions |  | Merge pull request #53 from slogsolutions/main |
| 8 | `1adb783` | `2026-03-31 21:05:24` | slogsolutions |  | fix payment issue |
| 9 | `0c42802` | `2026-03-31 20:46:18` | slogsolutions |  | Merge pull request #52 from slogsolutions/main |
| 10 | `5c7ed5a` | `2026-03-31 20:45:00` | slogsolutions |  | fix payment issue |
| 11 | `ddb0c8a` | `2026-03-31 20:26:40` | slogsolutions |  | Merge pull request #51 from slogsolutions/main |
| 12 | `378c646` | `2026-03-31 20:25:42` | slogsolutions |  | fix payment issue |
| 13 | `1d66e6c` | `2026-03-31 20:14:15` | slogsolutions |  | Merge pull request #50 from slogsolutions/main |
| 14 | `bdd8a08` | `2026-03-31 20:12:09` | slogsolutions |  | fix overdue issue |
| 15 | `0bb3690` | `2026-03-31 19:50:35` | slogsolutions |  | Merge pull request #49 from slogsolutions/main |
| 16 | `2ac4f73` | `2026-03-31 19:48:33` | slogsolutions |  | fix overdue issue |
| 17 | `70f1b27` | `2026-03-31 19:32:52` | slogsolutions |  | Merge pull request #48 from slogsolutions/main |
| 18 | `8d2aacc` | `2026-03-31 19:31:58` | slogsolutions |  | fix overdue issue |
| 19 | `5abe4ed` | `2026-03-31 19:06:45` | slogsolutions |  | Merge pull request #47 from slogsolutions/main |
| 20 | `f37fee7` | `2026-03-31 19:05:33` | slogsolutions |  | fix overdue issue |
| 21 | `52ab410` | `2026-03-31 18:40:17` | slogsolutions |  | Merge pull request #46 from slogsolutions/main |
| 22 | `b51ea3c` | `2026-03-31 18:39:13` | slogsolutions |  | fix overdue issue |
| 23 | `f4c0f5f` | `2026-03-31 18:33:10` | slogsolutions |  | Merge pull request #45 from slogsolutions/main |
| 24 | `6c9428b` | `2026-03-31 18:31:58` | slogsolutions |  | fix overdue issue |
| 25 | `9f94ba2` | `2026-03-31 17:35:16` | slogsolutions |  | Merge pull request #44 from slogsolutions/main |
| 26 | `38b870d` | `2026-03-31 17:34:16` | slogsolutions |  | fix payment issue |
| 27 | `577f802` | `2026-03-31 16:24:02` | slogsolutions |  | Merge pull request #43 from slogsolutions/main |
| 28 | `8b6ac81` | `2026-03-31 16:22:15` | slogsolutions |  | fix for slot issue 31 march |
| 29 | `1a45994` | `2026-03-31 15:57:48` | slogsolutions |  | Merge pull request #42 from slogsolutions/main |
| 30 | `a6f54e8` | `2026-03-31 15:56:31` | slogsolutions |  | fix for slot issue 31 march |
| 31 | `b05089f` | `2026-03-31 14:26:44` | slogsolutions |  | Merge pull request #41 from slogsolutions/main |
| 32 | `7a8ccbb` | `2026-03-31 14:25:29` | slogsolutions |  | add aggrement for seller and user |
| 33 | `aec2147` | `2026-03-31 12:21:42` | slogsolutions |  | Merge pull request #40 from slogsolutions/main |
| 34 | `03108bd` | `2026-03-31 12:20:19` | slogsolutions |  | fix status for disable |
| 35 | `3b75116` | `2026-03-31 11:16:34` | slogsolutions |  | Merge pull request #39 from slogsolutions/main |
| 36 | `4253b63` | `2026-03-31 11:15:12` | slogsolutions |  | update issue like status for user agrement 31 march |
| 37 | `168b872` | `2026-03-30 14:59:18` | slogsolutions |  | Merge pull request #38 from slogsolutions/main |
| 38 | `90551dc` | `2026-03-30 14:40:14` | er-shubham-singh |  | add charges and option to create charges by super admin |
| 39 | `019b7b6` | `2026-03-28 16:12:33` | slogsolutions |  | Merge pull request #37 from slogsolutions/main |
| 40 | `7b4cfc3` | `2026-03-28 16:10:27` | slogsolutions |  | add slot issue while show when booken not on checkin |
| 41 | `5a541c7` | `2026-03-28 13:29:30` | slogsolutions |  | Merge pull request #36 from slogsolutions/main |
| 42 | `b04fde0` | `2026-03-28 13:28:26` | slogsolutions |  | fix total price issue handling fee |
| 43 | `6b95557` | `2026-03-27 13:18:59` | slogsolutions |  | Merge pull request #35 from slogsolutions/main |
| 44 | `819ed69` | `2026-03-27 13:18:01` | slogsolutions |  | add coupon validation on qr payment and add payment detail for super admin 27 march Friday |
| 45 | `0d2d3f6` | `2026-03-26 17:04:17` | slogsolutions |  | Merge pull request #34 from slogsolutions/main |
| 46 | `d6797f7` | `2026-03-26 17:03:15` | slogsolutions |  | add banner option from backend 26 march |
| 47 | `ccf81b8` | `2026-03-26 16:37:48` | slogsolutions |  | Merge pull request #33 from slogsolutions/main |
| 48 | `e22373b` | `2026-03-26 16:36:39` | slogsolutions |  | update available coupon logic |
| 49 | `b59d45c` | `2026-03-26 16:09:23` | slogsolutions |  | Merge pull request #32 from slogsolutions/main |
| 50 | `02214e6` | `2026-03-26 16:06:00` | slogsolutions |  | add coupon on base of vehical number and add stats |
| 51 | `05d4d91` | `2026-03-26 14:39:05` | slogsolutions |  | Merge pull request #31 from slogsolutions/main |
| 52 | `77b2f16` | `2026-03-26 14:37:38` | slogsolutions |  | add user address option and coupon from admin |
| 53 | `d05b2f8` | `2026-03-25 15:10:05` | slogsolutions |  | Merge pull request #30 from slogsolutions/main |
| 54 | `07cbcf0` | `2026-03-25 15:06:21` | slogsolutions |  | add filter option from backend in getparkingspace 25 March |
| 55 | `10a7c21` | `2026-03-25 13:14:21` | slogsolutions |  | Merge pull request #29 from slogsolutions/main |
| 56 | `1226a70` | `2026-03-25 13:11:44` | slogsolutions |  | add onboarding status in response |
| 57 | `d90985b` | `2026-03-25 12:29:08` | slogsolutions |  | Merge pull request #28 from slogsolutions/main |
| 58 | `db319fe` | `2026-03-25 12:26:42` | slogsolutions |  | add onboarding form |
| 59 | `c6620f4` | `2026-03-24 15:13:51` | slogsolutions |  | Merge pull request #27 from slogsolutions/main |
| 60 | `52c363d` | `2026-03-24 15:12:23` | slogsolutions |  | add webhook for refund |
| 61 | `3070afb` | `2026-03-24 13:31:09` | slogsolutions |  | Merge pull request #26 from slogsolutions/main |
| 62 | `8eb03dc` | `2026-03-24 13:28:47` | slogsolutions |  | add extra charges like handling fee, late fee, convinience fee |
| 63 | `bf75383` | `2026-03-24 12:27:17` | er-shubham-singh |  | add convinence fee |
| 64 | `5161790` | `2026-03-24 11:39:35` | slogsolutions |  | Merge pull request #25 from slogsolutions/main |
| 65 | `b8a3244` | `2026-03-24 11:38:22` | er-shubham-singh |  | add login through otp 25 march |
| 66 | `a1713a6` | `2026-03-23 18:43:01` | slogsolutions |  | Merge pull request #24 from slogsolutions/main |
| 67 | `7a6fd16` | `2026-03-23 18:41:24` | slogsolutions |  | fix some issue of add refund function on 23 march monday |
| 68 | `9bcf2ce` | `2026-03-23 18:05:36` | slogsolutions |  | Merge pull request #23 from slogsolutions/main |
| 69 | `92ba25e` | `2026-03-23 18:04:15` | slogsolutions |  | fix some issue of add refund function on 23 march monday |
| 70 | `83a0746` | `2026-03-23 17:39:18` | slogsolutions |  | Merge pull request #22 from slogsolutions/main |
| 71 | `469598e` | `2026-03-23 17:38:06` | slogsolutions |  | add refund function on 23 march monday |
| 72 | `9358c15` | `2026-03-23 15:08:44` | slogsolutions |  | Merge pull request #21 from slogsolutions/main |
| 73 | `b40293a` | `2026-03-23 15:07:10` | slogsolutions |  | add nodemailer |
| 74 | `e60752b` | `2026-03-23 12:20:49` | slogsolutions |  | Merge pull request #20 from slogsolutions/main |
| 75 | `b5b3b5b` | `2026-03-23 12:19:11` | slogsolutions |  | fix socket call when pay by qr day  maonday 23 march |
| 76 | `4c85f22` | `2026-03-23 10:35:23` | slogsolutions |  | Merge pull request #19 from slogsolutions/main |
| 77 | `f26ad8f` | `2026-03-23 10:34:02` | slogsolutions |  | add fine payment by qr monday 23 march |
| 78 | `f391064` | `2026-03-21 16:19:11` | slogsolutions |  | Merge pull request #18 from slogsolutions/main |
| 79 | `a4fb2a5` | `2026-03-21 16:18:11` | slogsolutions |  | fix fine payment issue by qr |
| 80 | `d2e6ebe` | `2026-03-21 11:45:21` | slogsolutions |  | Merge pull request #17 from slogsolutions/main |
| 81 | `8cd3124` | `2026-03-21 11:43:10` | slogsolutions |  | add qr for fine and make  super admin dashboard also |
| 82 | `a57318b` | `2026-03-20 11:37:40` | slogsolutions |  | Merge pull request #16 from slogsolutions/main |
| 83 | `ae1802f` | `2026-03-20 11:36:51` | slogsolutions |  | fix opt repeatedly generated issue |
| 84 | `cf93685` | `2026-03-19 18:58:35` | slogsolutions |  | Merge pull request #15 from slogsolutions/main |
| 85 | `96a3c1f` | `2026-03-19 18:57:33` | slogsolutions |  | fix status and remove otp expire time option |
| 86 | `b1a28c0` | `2026-03-19 11:35:46` | slogsolutions |  | Merge pull request #14 from slogsolutions/main |
| 87 | `34519a1` | `2026-03-19 11:34:41` | slogsolutions |  | fix overdue issue |
| 88 | `cb63654` | `2026-03-19 10:24:08` | slogsolutions |  | Merge pull request #13 from slogsolutions/main |
| 89 | `03f0178` | `2026-03-19 10:20:42` | slogsolutions |  | rollback |
| 90 | `7dac0bc` | `2026-03-18 18:29:00` | slogsolutions |  | Merge pull request #12 from slogsolutions/main |
| 91 | `e8ba2e4` | `2026-03-18 18:27:25` | slogsolutions |  | fix slot issue |
| 92 | `c113805` | `2026-03-18 17:42:05` | slogsolutions |  | Merge pull request #11 from slogsolutions/main |
| 93 | `d149751` | `2026-03-18 17:38:36` | slogsolutions |  | fix overdue issue and coupon issue |
| 94 | `b23c3a2` | `2026-03-18 15:22:09` | slogsolutions |  | Merge pull request #10 from slogsolutions/main |
| 95 | `85ce56a` | `2026-03-18 15:20:17` | slogsolutions |  | Add coupon option some more notification |
| 96 | `7901008` | `2026-03-17 18:03:20` | slogsolutions |  | Merge pull request #9 from slogsolutions/main |
| 97 | `9a3f2dc` | `2026-03-17 15:57:04` | er-shubham-singh |  | add one more route to fetch payment details |
| 98 | `a35a0a2` | `2026-03-16 18:48:49` | slogsolutions |  | Merge pull request #8 from slogsolutions/prod |
| 99 | `9fbba00` | `2026-03-16 18:46:44` | slogsolutions |  | Merge pull request #7 from slogsolutions/main |
| 100 | `77aabf7` | `2026-03-16 18:44:43` | slogsolutions |  | add send notification for checkin checkout as reminder |
| 101 | `1356e5e` | `2026-03-16 18:36:41` | slogsolutions |  | Merge pull request #6 from slogsolutions/main |
| 102 | `594166e` | `2026-03-16 18:07:48` | slogsolutions |  | update  code to work for fine paid |
| 103 | `fedf533` | `2026-03-16 15:28:06` | slogsolutions |  | Merge pull request #5 from slogsolutions/main |
| 104 | `5dacc3c` | `2026-03-16 15:14:13` | slogsolutions |  | fix payment status when fine is paid |
| 105 | `11dcec4` | `2026-03-14 17:01:52` | slogsolutions |  | Add GitHub Actions workflow for EC2 deployment |
| 106 | `4b36b8c` | `2026-03-14 16:59:37` | slogsolutions |  | Add GitHub Actions workflow for EC2 deployment |
| 107 | `afccdb2` | `2026-03-13 15:45:23` | er-shubham-singh |  | fix ration issue |
| 108 | `1cf3de5` | `2026-03-13 12:01:53` | er-shubham-singh |  | add rating controller for seller |
| 109 | `4f332ed` | `2026-03-12 15:16:14` | er-shubham-singh |  | add provider-booking socket |
| 110 | `eeebb93` | `2026-03-12 12:56:59` | er-shubham-singh |  | add cancled booking after time cross but not paid |
| 111 | `d5bd524` | `2026-03-11 17:19:16` | er-shubham-singh |  | add qr generation option |
| 112 | `e10d327` | `2026-03-11 11:41:55` | er-shubham-singh |  | add booking type for filtering data |
| 113 | `710d712` | `2026-03-10 18:04:52` | er-shubham-singh |  | fix issue for online payment booking status |
| 114 | `ee558f9` | `2026-03-10 16:53:47` | er-shubham-singh |  | fix issue without payment it not show accepted |
| 115 | `21cdcd8` | `2026-03-10 16:33:47` | er-shubham-singh |  | fix availabale spot issue  while register |
| 116 | `4d5f94c` | `2026-03-10 15:45:43` | er-shubham-singh |  | fix for slot cash increase/decrease |
| 117 | `59c1fec` | `2026-03-10 15:21:49` | er-shubham-singh |  | fix for slot cash increase/decrease |
| 118 | `861b408` | `2026-03-10 12:51:36` | er-shubham-singh |  | add firbase login in backend |
| 119 | `dc331df` | `2026-03-10 12:41:07` | er-shubham-singh |  | add firbase login in backend |
| 120 | `6712962` | `2026-03-09 16:28:34` | er-shubham-singh |  | add cash option |
| 121 | `457d6e3` | `2026-03-09 15:02:46` | slogsolutions |  | Merge pull request #3 from slogsolutions/shubham |
| 122 | `1067c79` | `2026-03-09 14:58:43` | er-shubham-singh | `origin/shubham` | fix payment issue for walk in |
| 123 | `19f2dca` | `2026-03-05 16:41:54` | slogsolutions |  | Update parking.service.ts |
| 124 | `adb9be4` | `2026-03-05 16:31:59` | slogsolutions |  | Update parking.service.ts |
| 125 | `5db19ee` | `2026-03-05 16:21:43` | slogsolutions |  | Fix typos and enhance README content |
| 126 | `2e2a9e0` | `2026-03-05 16:20:48` | slogsolutions |  | final changes |
| 127 | `018add5` | `2026-03-05 16:16:32` | slogsolutions |  | pulling |
| 128 | `d66fe00` | `2026-03-05 16:11:23` | slogsolutions |  | Update README.md |
| 129 | `627e0f7` | `2026-03-05 16:09:16` | slogsolutions |  | Merge local and remote main histories |
| 130 | `f35ee73` | `2026-03-05 16:03:05` | slogsolutions |  | working code with apis integration |

</details>

<details>
<summary><strong>2025-12</strong> — 6 commits</summary>

| # | Commit | Date (IST) | Author | Refs | Message |
|---:|---|---|---|---|---|
| 1 | `5407755` | `2025-12-05 12:35:39` | slogsolutions |  | Update README.md |
| 2 | `54524f7` | `2025-12-05 12:32:14` | Abhishek Rawat |  | chatbot fixing |
| 3 | `f5660e9` | `2025-12-05 11:30:59` | slogsolutions |  | Add chatbot feature to README |
| 4 | `187a61d` | `2025-12-05 11:29:11` | Abhishek Rawat |  | chatbot created |
| 5 | `03a9205` | `2025-12-02 10:34:37` | slogsolutions |  | Add slot changing feature to README |
| 6 | `d8fde53` | `2025-12-02 10:33:15` | Abhishek Rawat |  | make changes in slot |

</details>

<details>
<summary><strong>2025-11</strong> — 20 commits</summary>

| # | Commit | Date (IST) | Author | Refs | Message |
|---:|---|---|---|---|---|
| 1 | `fa33114` | `2025-11-12 15:45:07` | slogsolutions |  | Fix typo and add note in README |
| 2 | `05b7fa1` | `2025-11-12 15:38:14` | Abhishek Rawat |  | fixing glitch |
| 3 | `de4fe25` | `2025-11-11 17:58:47` | slogsolutions |  | fixing it normal |
| 4 | `2c30d8e` | `2025-11-11 17:56:18` | Abhishek Rawat |  | fixed everthing to normal |
| 5 | `0371550` | `2025-11-11 17:55:01` | Abhishek Rawat |  | fix  the bug and back to norma code 17:54 |
| 6 | `ac33205` | `2025-11-08 15:41:03` | slogsolutions |  | Update README with new feature description |
| 7 | `39f496c` | `2025-11-08 15:40:28` | Abhishek Rawat |  | ui fix  in parking popup |
| 8 | `6571bb7` | `2025-11-08 15:39:18` | Abhishek Rawat |  | ui fix off parking pop-up |
| 9 | `883d077` | `2025-11-07 15:46:45` | slogsolutions |  | Add feature description to README |
| 10 | `f83cee5` | `2025-11-07 15:45:03` | Abhishek Rawat |  | seller to buyer rating  feature |
| 11 | `f968585` | `2025-11-02 10:11:51` | slogsolutions |  | Add name 'abhishek' to README.md |
| 12 | `d7a1d0b` | `2025-11-02 10:10:41` | Abhishek Rawat |  | admin pannel and glicth fix |
| 13 | `c8f75d5` | `2025-11-01 18:15:08` | slogsolutions |  | Update README.md |
| 14 | `862d4e7` | `2025-11-01 18:14:35` | Cocogoat28 |  | dashboard |
| 15 | `571e193` | `2025-11-01 18:13:57` | Cocogoat28 |  | dashbaord |
| 16 | `20c3257` | `2025-11-01 16:35:23` | slogsolutions |  | Update README with latest commits and testing info |
| 17 | `5854373` | `2025-11-01 16:31:01` | Cocogoat28 |  | dark theme |
| 18 | `a72c9bc` | `2025-11-01 16:30:32` | Cocogoat28 |  | pulling |
| 19 | `144b6ad` | `2025-11-01 15:05:47` | slogsolutions |  | Loading |
| 20 | `2fd49a9` | `2025-11-01 15:04:49` | Abhishek Rawat |  | loding anmaition improve |

</details>

<details>
<summary><strong>2025-10</strong> — 110 commits</summary>

| # | Commit | Date (IST) | Author | Refs | Message |
|---:|---|---|---|---|---|
| 1 | `ebdd48c` | `2025-10-31 14:17:44` | slogsolutions |  | Fix formatting in README.md |
| 2 | `1881e70` | `2025-10-31 14:15:23` | Abhishek Rawat |  | fixing popup glitch |
| 3 | `9cce30a` | `2025-10-30 17:23:38` | slogsolutions |  | Update README.md |
| 4 | `604c9ea` | `2025-10-30 17:22:47` | Cocogoat28 |  | push |
| 5 | `f8fd69e` | `2025-10-30 17:20:36` | Cocogoat28 |  | push |
| 6 | `ad85b38` | `2025-10-30 11:11:46` | slogsolutions |  | Tracking |
| 7 | `8c8b54e` | `2025-10-29 18:27:43` | slogsolutions |  | Remove unnecessary characters from README.md |
| 8 | `c13d1d4` | `2025-10-29 18:25:56` | Abhishek Rawat |  | ratings done |
| 9 | `c6b12f8` | `2025-10-29 18:24:40` | Abhishek Rawat |  | ratings done |
| 10 | `c1bb263` | `2025-10-27 14:17:50` | slogsolutions |  | Fix README formatting and remove unnecessary line |
| 11 | `11d1851` | `2025-10-27 14:10:06` | Abhishek Rawat |  | readme fix by hero |
| 12 | `449e58e` | `2025-10-25 12:52:09` | slogsolutions |  | Update README.md |
| 13 | `3ac0116` | `2025-10-25 12:14:35` | Abhishek Rawat |  | hero pushing at 12:14 |
| 14 | `88661f1` | `2025-10-25 11:00:35` | slogsolutions |  | hero pushing |
| 15 | `f973874` | `2025-10-25 10:59:15` | Abhishek Rawat |  | hero pushing 25 October |
| 16 | `e039c47` | `2025-10-24 16:55:12` | slogsolutions |  | Fix formatting issue in README.md |
| 17 | `1ecfd14` | `2025-10-24 16:40:58` | Abhishek Rawat |  | hero pushing |
| 18 | `86e1bff` | `2025-10-23 17:17:41` | slogsolutions |  | glitchhhhhh |
| 19 | `d2811e5` | `2025-10-23 17:05:03` | slogsolutions |  | removed glitch |
| 20 | `432357c` | `2025-10-23 15:35:51` | slogsolutions |  | Remove unnecessary line from README.md |
| 21 | `fb86c1d` | `2025-10-23 14:43:41` | Cocogoat28 |  | changes |
| 22 | `3652528` | `2025-10-23 14:41:58` | Cocogoat28 |  | pulling |
| 23 | `058b5ce` | `2025-10-23 13:31:16` | slogsolutions |  | Update AllowedOrigin URL for production |
| 24 | `9dbfc0d` | `2025-10-23 13:23:16` | slogsolutions |  | 1:23 |
| 25 | `1241fa6` | `2025-10-23 12:42:29` | slogsolutions |  | full working |
| 26 | `2eb323c` | `2025-10-13 12:42:02` | Cocogoat28 |  | 12:41 |
| 27 | `514033b` | `2025-10-13 12:41:24` | Cocogoat28 |  | 12:41 |
| 28 | `24b802a` | `2025-10-13 11:55:28` | slogsolutions |  | Update README.md |
| 29 | `689ec60` | `2025-10-13 11:54:33` | Vansh Gupta |  | Update README.md |
| 30 | `5d66697` | `2025-10-13 11:53:29` | Cocogoat28 |  | 11:52 |
| 31 | `00dca32` | `2025-10-13 11:52:25` | Cocogoat28 |  | 11:52 |
| 32 | `d3320d2` | `2025-10-11 18:31:34` | slogsolutions |  | otp |
| 33 | `ad7eaa2` | `2025-10-11 17:58:36` | Cocogoat28 |  | otp |
| 34 | `0d8812e` | `2025-10-11 17:58:14` | Cocogoat28 |  | otp |
| 35 | `acdaf37` | `2025-10-11 15:16:46` | slogsolutions |  | Update index.js |
| 36 | `05116e8` | `2025-10-11 13:16:33` | Cocogoat28 |  | razorpay |
| 37 | `499c1f8` | `2025-10-11 13:14:44` | slogsolutions |  | 1:14 |
| 38 | `eb56ee8` | `2025-10-11 11:23:00` | Cocogoat28 |  | pulling |
| 39 | `d70a390` | `2025-10-10 13:09:36` | slogsolutions |  | payment integration |
| 40 | `c398219` | `2025-10-09 18:43:24` | slogsolutions |  | 6:43 |
| 41 | `d16312f` | `2025-10-09 16:19:02` | slogsolutions |  | 4:18 |
| 42 | `a653a77` | `2025-10-09 15:45:42` | sarthakaggarwal19032001 |  | 03:45 |
| 43 | `c8e6af1` | `2025-10-08 11:50:04` | Cocogoat28 |  | pull |
| 44 | `4820ba5` | `2025-10-07 13:36:12` | sarthakaggarwal19032001 |  | filters |
| 45 | `3f5f403` | `2025-10-07 12:57:15` | sarthakaggarwal19032001 |  | 12:57 |
| 46 | `5d47e44` | `2025-10-07 12:32:37` | sarthakaggarwal19032001 |  | 12:32 |
| 47 | `c16eab2` | `2025-10-07 12:32:07` | sarthakaggarwal19032001 |  | 12:32 |
| 48 | `a402bad` | `2025-10-07 11:01:06` | Cocogoat28 |  | ui fixed |
| 49 | `1126923` | `2025-10-07 10:59:56` | Cocogoat28 |  | ui |
| 50 | `de7c9be` | `2025-10-07 10:58:26` | Cocogoat28 |  | pull |
| 51 | `5b7272c` | `2025-10-07 01:11:49` | sarthakaggarwal19032001 |  | Slots Available Booking |
| 52 | `56ad09e` | `2025-10-07 00:51:16` | sarthakaggarwal19032001 |  | available spots done |
| 53 | `d7f6aa5` | `2025-10-06 19:04:20` | Abhishek Rawat |  | hero pulling |
| 54 | `e5cd583` | `2025-10-06 12:03:36` | Abhishek Rawat |  | hero pusing |
| 55 | `f6e62d2` | `2025-10-06 12:02:52` | Abhishek Rawat |  | hero pulling |
| 56 | `eb58c8d` | `2025-10-06 11:57:44` | lakshrajkumar26 |  | fixed booking problem but check all other features |
| 57 | `0a1c425` | `2025-10-06 11:30:07` | lakshrajkumar26 |  | after backend fixed to latest wkoring |
| 58 | `20bc301` | `2025-10-04 17:42:13` | lakshrajkumar26 |  | resolve confilct |
| 59 | `11b7139` | `2025-10-04 17:39:23` | lakshrajkumar26 |  | added notification on cancel and delete or updatestatus controller and also cronjob |
| 60 | `b4b4e0b` | `2025-10-04 14:38:57` | Cocogoat28 |  | spaces coming submiited blah blah sarhak sir bunaglow |
| 61 | `1a68f77` | `2025-10-04 14:38:04` | Cocogoat28 |  | push |
| 62 | `5f1cf92` | `2025-10-04 13:35:23` | sarthakaggarwal19032001 |  | Terms and Conditions Refund |
| 63 | `abfd29d` | `2025-10-04 13:35:00` | sarthakaggarwal19032001 |  | Terms and Conditions Refund |
| 64 | `077a873` | `2025-10-04 13:33:47` | Cocogoat28 |  | captain |
| 65 | `574add3` | `2025-10-04 13:33:10` | Cocogoat28 |  | pulling |
| 66 | `6d7296f` | `2025-10-04 12:59:35` | sarthakaggarwal19032001 |  | Full Cancellation Working |
| 67 | `a126319` | `2025-10-04 12:59:00` | sarthakaggarwal19032001 |  | Full Cancellation Working |
| 68 | `6d9f5be` | `2025-10-04 12:35:10` | Cocogoat28 |  | captain fully working |
| 69 | `da34240` | `2025-10-04 12:23:25` | Cocogoat28 |  | captain |
| 70 | `77f76b2` | `2025-10-04 11:22:38` | Cocogoat28 |  | push |
| 71 | `dcc8123` | `2025-10-04 11:21:53` | Cocogoat28 |  | otp |
| 72 | `7d5c774` | `2025-10-04 10:27:01` | lakshrajkumar26 |  | added backend for dynamic parking but not working jsut for backend commit |
| 73 | `b012044` | `2025-10-04 03:04:54` | sarthakaggarwal19032001 |  | Latest 3:04 AM |
| 74 | `7459499` | `2025-10-04 03:04:28` | sarthakaggarwal19032001 |  | Latest 3:04 AM |
| 75 | `584d699` | `2025-10-04 02:33:57` | Cocogoat28 |  | push |
| 76 | `b6d0642` | `2025-10-04 02:24:43` | Cocogoat28 |  | cap |
| 77 | `699b368` | `2025-10-04 02:13:28` | Cocogoat28 |  | captain |
| 78 | `ae51702` | `2025-10-04 01:42:02` | Cocogoat28 |  | push |
| 79 | `6648ef9` | `2025-10-03 22:45:06` | Cocogoat28 |  | phone verify |
| 80 | `c32cb91` | `2025-10-03 22:44:18` | Cocogoat28 |  | pull |
| 81 | `191ded7` | `2025-10-03 22:26:54` | sarthakaggarwal19032001 |  | IN OUT FINE/EXTEND HOURS WORKING |
| 82 | `2b0549a` | `2025-10-03 21:26:39` | Cocogoat28 |  | parking popups |
| 83 | `74bee6b` | `2025-10-03 20:59:36` | Cocogoat28 |  | map zoom fixed |
| 84 | `0b5daf6` | `2025-10-03 20:46:47` | Cocogoat28 |  | calendar |
| 85 | `b5c54e1` | `2025-10-03 20:45:42` | Cocogoat28 |  | push |
| 86 | `f8ac365` | `2025-10-03 20:41:50` | lakshrajkumar26 |  | removed isverfied reqiured for login |
| 87 | `62566d3` | `2025-10-03 20:36:01` | lakshrajkumar26 |  | removed registraton verification |
| 88 | `2409348` | `2025-10-03 19:53:26` | lakshrajkumar26 |  | removed path for env and did direct |
| 89 | `b75525b` | `2025-10-03 19:42:31` | lakshrajkumar26 |  | testing register with degub log |
| 90 | `b3ca25f` | `2025-10-03 19:10:30` | lakshrajkumar26 |  | added hard coded ccredentials in utils for register debug |
| 91 | `9009b13` | `2025-10-03 19:09:56` | lakshrajkumar26 |  | added hard coded ccredentials in utils for register debug |
| 92 | `1e0914a` | `2025-10-03 18:38:18` | Cocogoat28 |  | photos |
| 93 | `03dc4dc` | `2025-10-03 18:16:01` | Cocogoat28 |  | offline-online status working |
| 94 | `8be69de` | `2025-10-03 18:14:47` | Cocogoat28 |  | offline-online status |
| 95 | `21aacbb` | `2025-10-03 18:08:28` | lakshrajkumar26 |  | debugging email test-email.js for register.js |
| 96 | `b6e07a9` | `2025-10-03 18:05:03` | lakshrajkumar26 |  | before pull and debugging register with test-email.js working |
| 97 | `2d15552` | `2025-10-03 17:39:54` | Cocogoat28 |  | pushing |
| 98 | `fde821d` | `2025-10-03 17:37:35` | Cocogoat28 |  | push |
| 99 | `9525587` | `2025-10-03 17:35:14` | Cocogoat28 |  | pulling |
| 100 | `caf97fb` | `2025-10-03 17:12:08` | sarthakaggarwal19032001 |  | parking status working |
| 101 | `e01992a` | `2025-10-03 17:10:32` | sarthakaggarwal19032001 |  | parking status working |
| 102 | `d776641` | `2025-10-03 17:02:48` | lakshrajkumar26 |  | debug logs for register |
| 103 | `2600fbf` | `2025-10-03 16:18:11` | lakshrajkumar26 |  | added & tested Cancel feature from Parking provider side |
| 104 | `8e1879f` | `2025-10-03 16:02:55` | Cocogoat28 |  | pull |
| 105 | `6c9f898` | `2025-10-03 16:00:50` | sarthakaggarwal19032001 |  | Full Working Payments |
| 106 | `2dc809f` | `2025-10-03 15:59:11` | sarthakaggarwal19032001 |  | Working Payments |
| 107 | `8d0b131` | `2025-10-03 14:09:10` | Cocogoat28 |  | phone otp |
| 108 | `3c67715` | `2025-10-03 12:38:24` | lakshrajkumar26 |  | latest |
| 109 | `c4c4fde` | `2025-10-03 12:36:35` | lakshrajkumar26 |  | latest |
| 110 | `e7b099f` | `2025-10-03 12:12:20` | sarthakaggarwal19032001 |  | 12:12 10/03/2025 |

</details>

<details>
<summary><strong>2025-09</strong> — 112 commits</summary>

| # | Commit | Date (IST) | Author | Refs | Message |
|---:|---|---|---|---|---|
| 1 | `454c706` | `2025-09-30 14:07:46` | Cocogoat28 |  | ui |
| 2 | `6d6af09` | `2025-09-30 13:40:32` | Cocogoat28 |  | push |
| 3 | `0504e4a` | `2025-09-30 13:39:57` | Cocogoat28 |  | slot |
| 4 | `d90b256` | `2025-09-30 13:08:23` | lakshrajkumar26 |  | fixed hook calling on root level App.tsx |
| 5 | `663e2e4` | `2025-09-30 13:06:35` | lakshrajkumar26 |  | fixed hook calling on root level App.tsx |
| 6 | `3ed64f4` | `2025-09-30 12:42:44` | Cocogoat28 |  | pushing |
| 7 | `62f705b` | `2025-09-30 12:41:37` | Cocogoat28 |  | pulling |
| 8 | `60bf5c1` | `2025-09-30 10:53:59` | lakshrajkumar26 |  | added corrected delete-token route to back and frontt  AuthContent.tsx |
| 9 | `2b835fe` | `2025-09-30 10:50:23` | lakshrajkumar26 |  | added logout with /delete-token in AuthContent.tsx |
| 10 | `b670d12` | `2025-09-30 10:39:45` | lakshrajkumar26 |  | added remove-token backend |
| 11 | `eaa797a` | `2025-09-29 18:22:51` | lakshrajkumar26 |  | after pull vansh & Changed backend removed Protect from UserTokenRoutes.js |
| 12 | `6e5db69` | `2025-09-29 18:13:00` | Cocogoat28 |  | fixed blank screen and radius issue |
| 13 | `e82b3f6` | `2025-09-29 12:14:03` | lakshrajkumar26 |  | added AuthContext to send user Data to WebVIEW app |
| 14 | `51a8986` | `2025-09-28 20:07:44` | sarthakaggarwal19032001 |  | In out fully working |
| 15 | `96f46d9` | `2025-09-28 15:59:41` | sarthakaggarwal19032001 |  | In out completed |
| 16 | `217a1d1` | `2025-09-27 18:34:35` | lakshrajkumar26 |  | Merge branch 'main' of https://github.com/slogsolutions/test_park |
| 17 | `c873421` | `2025-09-27 18:34:12` | lakshrajkumar26 |  | added notification on booking but no cleanup function for previous tokens |
| 18 | `32e38e5` | `2025-09-27 18:10:48` | Abhishek Rawat |  | hero pushing |
| 19 | `1805b05` | `2025-09-27 17:51:27` | Abhishek Rawat |  | hero pulling |
| 20 | `262c41f` | `2025-09-27 17:51:04` | Abhishek Rawat |  | hero pulling |
| 21 | `47461c2` | `2025-09-27 16:34:49` | Abhishek Rawat |  | 16:34 |
| 22 | `4039e22` | `2025-09-27 16:33:19` | Abhishek Rawat |  | hero pulling |
| 23 | `1f23fa8` | `2025-09-27 15:57:59` | sarthakaggarwal19032001 |  | 3:57 |
| 24 | `e614583` | `2025-09-27 15:27:44` | sarthakaggarwal19032001 |  | 03:27 |
| 25 | `13a2388` | `2025-09-27 15:27:16` | sarthakaggarwal19032001 |  | 03:27 |
| 26 | `ce29f33` | `2025-09-27 13:55:15` | slogsolutions |  | Update index.js |
| 27 | `c6d60c3` | `2025-09-27 12:27:39` | sarthakaggarwal19032001 |  | 12:27 |
| 28 | `4af201c` | `2025-09-26 18:58:46` | sarthakaggarwal19032001 |  | terms & conditions |
| 29 | `322874b` | `2025-09-26 18:58:16` | sarthakaggarwal19032001 |  | terms & condidtions |
| 30 | `a8110f2` | `2025-09-26 18:41:26` | Cocogoat28 |  | push |
| 31 | `7cabedd` | `2025-09-26 18:40:03` | Cocogoat28 |  | discount |
| 32 | `63e23de` | `2025-09-26 18:13:52` | sarthakaggarwal19032001 |  | fgfg |
| 33 | `ffbd2d9` | `2025-09-26 17:25:13` | lakshrajkumar26 |  | Create DeviceToken.js |
| 34 | `0950f87` | `2025-09-26 17:09:46` | lakshrajkumar26 |  | Update admin.js at 17:09 for Android |
| 35 | `dfb31b4` | `2025-09-26 15:04:25` | Cocogoat28 |  | push |
| 36 | `d5354a5` | `2025-09-26 14:54:31` | sarthakaggarwal19032001 |  | 2:53 |
| 37 | `a51794a` | `2025-09-26 13:42:46` | Cocogoat28 |  | push |
| 38 | `5111f20` | `2025-09-26 13:16:36` | Cocogoat28 |  | pull |
| 39 | `3436876` | `2025-09-26 11:32:24` | sarthakaggarwal19032001 |  | jhjh |
| 40 | `0d12786` | `2025-09-26 11:29:50` | sarthakaggarwal19032001 |  | jhjh |
| 41 | `7c0d0ae` | `2025-09-26 11:26:53` | Cocogoat28 |  | hohohophohhpu |
| 42 | `67b64a1` | `2025-09-26 11:26:02` | Cocogoat28 |  | hoho |
| 43 | `828047d` | `2025-09-26 11:03:47` | Abhishek Rawat |  | Latest Integrated code |
| 44 | `fb99010` | `2025-09-25 22:44:17` | Abhishek Rawat |  | wipro |
| 45 | `3c8b597` | `2025-09-25 22:25:20` | Abhishek Rawat |  | wipro |
| 46 | `64bed15` | `2025-09-25 22:15:25` | Abhishek Rawat |  | hero pulling |
| 47 | `c0eca12` | `2025-09-25 22:10:00` | Abhishek Rawat |  | hero pulling |
| 48 | `0832493` | `2025-09-25 18:19:33` | Cocogoat28 |  | resolve |
| 49 | `73a646c` | `2025-09-25 18:13:54` | Cocogoat28 |  | push |
| 50 | `039ad56` | `2025-09-25 18:11:47` | Cocogoat28 |  | push |
| 51 | `fe800f8` | `2025-09-25 15:08:13` | Abhishek Rawat |  | hero 15:08 |
| 52 | `2810553` | `2025-09-25 15:05:22` | Abhishek Rawat |  | hero |
| 53 | `0c2da1c` | `2025-09-25 15:01:51` | Abhishek Rawat |  | hero pulling |
| 54 | `4231706` | `2025-09-25 14:57:56` | sarthakaggarwal19032001 |  | 2:57 working |
| 55 | `2e18c9d` | `2025-09-25 14:55:22` | sarthakaggarwal19032001 |  | 2:55 working |
| 56 | `09093d6` | `2025-09-25 14:44:05` | Cocogoat28 |  | profile |
| 57 | `baecf29` | `2025-09-25 14:43:35` | Cocogoat28 |  | pulling |
| 58 | `aca61b5` | `2025-09-25 14:24:39` | lakshrajkumar26 |  | Merge branch 'main' of https://github.com/slogsolutions/test_park merge required . |
| 59 | `e98cfdc` | `2025-09-25 14:24:04` | lakshrajkumar26 |  | fixed infinite bug |
| 60 | `9e2c884` | `2025-09-25 14:10:30` | Cocogoat28 |  | push |
| 61 | `29fc692` | `2025-09-25 12:58:18` | sarthakaggarwal19032001 |  | 12:58 |
| 62 | `94eff17` | `2025-09-24 18:51:23` | sarthakaggarwal19032001 |  | 06:51 |
| 63 | `d1c3d12` | `2025-09-24 18:50:28` | sarthakaggarwal19032001 |  | 06:50 |
| 64 | `b14d9f0` | `2025-09-24 18:15:36` | Cocogoat28 |  | final |
| 65 | `b62602e` | `2025-09-24 18:14:52` | Cocogoat28 |  | push |
| 66 | `13415da` | `2025-09-24 17:55:56` | lakshrajkumar26 |  | v12 fixes hook |
| 67 | `1762d3c` | `2025-09-24 17:46:10` | lakshrajkumar26 |  | v12 fixes infinite calls |
| 68 | `114c290` | `2025-09-24 17:45:11` | lakshrajkumar26 |  | v12 fixes infinite calls |
| 69 | `8208466` | `2025-09-24 17:26:16` | Cocogoat28 |  | push |
| 70 | `a2bbf26` | `2025-09-24 17:19:23` | Cocogoat28 |  | pulling |
| 71 | `f236755` | `2025-09-24 15:56:25` | lakshrajkumar26 |  | v11 fixes bugs removed isVerifed and chaecking user |
| 72 | `b2447de` | `2025-09-24 15:52:36` | lakshrajkumar26 |  | v10 fixes bugs and push fixes working notify all User |
| 73 | `2bd079c` | `2025-09-24 14:54:22` | lakshrajkumar26 |  | v10 fixes bugs and push fixes working notify all User |
| 74 | `a048a49` | `2025-09-24 14:53:05` | lakshrajkumar26 |  | v10  fixes bugs |
| 75 | `58edeea` | `2025-09-24 13:27:08` | Cocogoat28 |  | push |
| 76 | `f1051a5` | `2025-09-24 13:06:37` | Cocogoat28 |  | push |
| 77 | `a7b83da` | `2025-09-24 13:05:02` | Cocogoat28 |  | reject |
| 78 | `7396083` | `2025-09-24 12:55:16` | lakshrajkumar26 |  | v10 fixes the bug Notification |
| 79 | `dfd79a6` | `2025-09-24 12:54:06` | lakshrajkumar26 |  | v9 before push |
| 80 | `26cdd9d` | `2025-09-24 12:50:32` | Cocogoat28 |  | toggle |
| 81 | `3c8abc0` | `2025-09-24 12:49:11` | Cocogoat28 |  | toggle |
| 82 | `c36e1f7` | `2025-09-24 12:22:10` | sarthakaggarwal19032001 |  | 12:22 |
| 83 | `e19196a` | `2025-09-24 12:21:21` | sarthakaggarwal19032001 |  | 12:21 |
| 84 | `401b357` | `2025-09-24 12:20:42` | Cocogoat28 |  | kyc |
| 85 | `5c0ba0e` | `2025-09-24 12:04:36` | Cocogoat28 |  | push |
| 86 | `50561a1` | `2025-09-24 12:03:35` | Cocogoat28 |  | push |
| 87 | `09cc925` | `2025-09-24 11:45:19` | lakshrajkumar26 |  | Merge branch 'main' of https://github.com/slogsolutions/test_park  merge needed |
| 88 | `596d331` | `2025-09-24 11:45:05` | lakshrajkumar26 |  | v7 added mass and multiple user notification |
| 89 | `2bcd6ee` | `2025-09-24 11:04:51` | sarthakaggarwal19032001 |  | 11:04 |
| 90 | `83b0f24` | `2025-09-23 23:25:41` | sarthakaggarwal19032001 |  | 11:25 |
| 91 | `36c5898` | `2025-09-23 18:32:12` | sarthakaggarwal19032001 |  | 6:32 |
| 92 | `afe893f` | `2025-09-23 17:34:40` | sarthakaggarwal19032001 |  | 5:34 |
| 93 | `cf27599` | `2025-09-23 17:33:44` | sarthakaggarwal19032001 |  | 5:33 |
| 94 | `372e3e1` | `2025-09-23 16:42:31` | lakshrajkumar26 |  | Remove Firebase service account from repo |
| 95 | `7abc13a` | `2025-09-23 16:40:27` | lakshrajkumar26 |  | v6 added Notification in admin panel |
| 96 | `f8c5cb4` | `2025-09-23 16:16:47` | lakshrajkumar26 |  | v6 added admin Notification |
| 97 | `42b8879` | `2025-09-23 16:08:33` | Cocogoat28 |  | abhishek ki mkc |
| 98 | `c26ab16` | `2025-09-23 15:10:51` | Cocogoat28 |  | final |
| 99 | `039acd2` | `2025-09-23 15:03:21` | Cocogoat28 |  | push |
| 100 | `a9d454e` | `2025-09-23 15:01:31` | Cocogoat28 |  | push |
| 101 | `f4e9cde` | `2025-09-23 13:37:00` | slogsolutions |  | Update vercel.json |
| 102 | `e8799f7` | `2025-09-23 13:36:33` | slogsolutions |  | Update vercel.json |
| 103 | `f6cecd5` | `2025-09-23 13:33:44` | slogsolutions |  | Update README.md |
| 104 | `a79897c` | `2025-09-23 13:33:33` | slogsolutions |  | Update vercel.json |
| 105 | `0ab0cb1` | `2025-09-23 12:14:31` | lakshrajkumar26 |  | v3 before pull |
| 106 | `bd7b001` | `2025-09-23 12:11:49` | lakshrajkumar26 |  | before push |
| 107 | `f0c4343` | `2025-09-23 11:31:00` | Cocogoat28 |  | ui change |
| 108 | `f53ad8b` | `2025-09-23 10:24:24` | slogsolutions |  | Update index.js |
| 109 | `59b8a8e` | `2025-09-23 10:18:44` | slogsolutions |  | Update index.js |
| 110 | `d20f7f3` | `2025-09-23 08:26:14` | Abhishek Rawat |  | Convert frontend submodule into regular folder — add frontend files |
| 111 | `d3dd9fe` | `2025-09-22 22:30:09` | slogsolutions |  | Create README.md |
| 112 | `5b47c2a` | `2025-09-22 22:25:01` | Abhishek Rawat |  | Initial commit — prepare for deployment (ignore envs, add start script) |

</details>

---

## 7. Unmerged Commits on Other Remote Branches (`--all --not HEAD` — 53 Commits)

These commits exist on remote tracking branches (`origin/hand`, `origin/dev`, `origin/ui`, `origin/Mohit`, `origin/android`, `origin/laksh-to-dev`, etc.) and have not been merged into `kunal`:

<details>
<summary>View all 53 commits outside <code>kunal</code></summary>

| # | Commit | Date (IST) | Author | Refs | Message |
|---:|---|---|---|---|---|
| 1 | `38ba0f5` | `2026-11-11 16:12:04` | Laksh Raj Kumar | `origin/hand` | chore(nginx): disable caching on index.html so deploys bust old bundles |
| 2 | `51fb755` | `2026-11-11 16:03:30` | Laksh Raj Kumar |  | ci: run ci.yml only on dev/prod PRs and deploy workflow_call |
| 3 | `5ae45f8` | `2026-11-11 15:53:33` | Laksh Raj Kumar |  | feat(superadmin): add reconciler & refund audit console and fix dev same-origin build |
| 4 | `e3342c8` | `2026-11-11 15:11:13` | Laksh Raj Kumar | `origin/dev` | Merge pull request #250 from Slog-Solutions/hand |
| 5 | `04dc5b6` | `2026-11-11 15:07:17` | Laksh Raj Kumar |  | fix(docker): include runtime-imported backend/scripts modules and surface dev deploy logs |
| 6 | `06f523e` | `2026-11-11 12:45:10` | Laksh Raj Kumar |  | ci: harden VPS deploy path resolution in deploy workflows |
| 7 | `8d9713a` | `2026-11-11 12:33:03` | Laksh Raj Kumar |  | Merge pull request #249 from Slog-Solutions/hand |
| 8 | `0be6a04` | `2026-11-11 12:24:44` | Laksh Raj Kumar |  | ci: upgrade CI and Dockerfiles to Node 24 (npm 11) and optimize E2E build |
| 9 | `ab76a90` | `2026-11-10 18:56:52` | Laksh Raj Kumar |  | ci: fix deploy retry guard, parallelize test runners, and stabilize e2e |
| 10 | `a7a738b` | `2026-10-28 12:45:47` | Rajiv pathak | `origin/rajiv` | Fix customer support calling , agent profile and AI preset questions controlled and managed by super admin |
| 11 | `6bc8f0a` | `2026-10-26 13:16:16` | Laksh Raj Kumar | `origin/prod` | Merge pull request #248 from Slog-Solutions/hand |
| 12 | `fc3a8ab` | `2026-10-21 14:29:29` | Laksh Raj Kumar |  | Merge pull request #246 from Slog-Solutions/hand |
| 13 | `8fe6f01` | `2026-10-21 12:31:17` | Laksh Raj Kumar |  | Merge pull request #245 from Slog-Solutions/hand |
| 14 | `5d03179` | `2026-09-22 10:54:16` | lakshrajkumar26 |  | Merge pull request #237 from Slog-Solutions/hand |
| 15 | `deba0ed` | `2026-09-12 15:11:58` | Laksh Raj Kumar |  | Fix dev frontend build: bump lucide-react to include MapPinSearch |
| 16 | `190c6dd` | `2026-09-12 14:48:08` | lakshrajkumar26 |  | Merge pull request #234 from Slog-Solutions/ARyan |
| 17 | `ae7e299` | `2026-08-25 20:03:38` | lakshrajkumar26 | `origin/laksh-to-dev` | Merge pull request #208 from Slog-Solutions/hand |
| 18 | `f3a67ef` | `2026-07-31 12:31:25` | Rajiv pathak | `origin/ui` | merged fastag feature and posthog |
| 19 | `9608d27` | `2026-07-30 18:37:36` | Rajiv pathak |  | posthog improved |
| 20 | `aef0482` | `2026-07-30 16:38:57` | Rajiv pathak |  | zod enhancement |
| 21 | `6746efb` | `2026-07-29 18:39:13` | Rajiv pathak |  | Merge branch zod into ui - resolving conflicts |
| 22 | `7a163b7` | `2026-07-29 17:43:57` | Rajiv pathak |  | Relocate dashboard components to features/dashboard, support-chat, booking-chat, and ticket |
| 23 | `ac2fda4` | `2026-07-29 17:18:33` | Rajiv pathak | `tag: frontend-architecture-stable` | Archive 3d module, rename typo files, and generate final architecture reports |
| 24 | `fa8b82e` | `2026-07-29 17:16:35` | Rajiv pathak |  | Fix old path reference in comment inside bookingChatSocket |
| 25 | `9d8d87c` | `2026-07-29 17:05:42` | Rajiv pathak |  | Refactor frontend structure to feature-based architecture with path aliases and barrel exports |
| 26 | `465642d` | `2026-07-29 16:57:16` | Rajiv pathak |  | Configure ESLint rules for restructuring |
| 27 | `a35a414` | `2026-07-29 16:55:49` | Rajiv pathak |  | Pre-refactor architecture checkpoint |
| 28 | `e766856` | `2026-07-27 17:53:59` | Rajiv pathak |  | fastag parking feature added |
| 29 | `6aa6333` | `2026-07-27 11:01:28` | Rajiv pathak |  | Merge remote-tracking branch 'origin/prod' into rajiv |
| 30 | `2b015bf` | `2026-07-27 11:00:14` | Rajiv pathak |  | new commitr |
| 31 | `38d1339` | `2026-07-25 14:50:17` | Montysingh07 | `origin/Mohit` | fix otp |
| 32 | `c015d54` | `2026-07-25 13:44:36` | Montysingh07 |  | Fix duplicate default export in WalkInList and backend search |
| 33 | `763ba5c` | `2026-07-25 11:46:00` | Montysingh07 |  | Merge devops branch into Mohit and resolve conflicts while preserving all features |
| 34 | `259f7d9` | `2026-07-25 03:11:48` | Montysingh07 |  | fix route |
| 35 | `1f18ca8` | `2026-07-25 02:55:53` | Montysingh07 |  | fix all featiures of support and walkin, dashboard |
| 36 | `8ae8c3b` | `2026-07-24 23:44:32` | Montysingh07 |  | merge confilit with devops |
| 37 | `be6559b` | `2026-07-24 22:57:21` | Montysingh07 |  | Merge branch and resolve all local conflicts |
| 38 | `1d15ce1` | `2026-07-24 22:24:53` | Montysingh07 |  | Save chat fixes and AI features |
| 39 | `2e5ee0e` | `2025-10-16 17:45:53` | slogsolutions | `origin/android` | Update README.md |
| 40 | `d24d89f` | `2025-10-16 16:53:34` | lakshrajkumar26 |  | fixed multiple and match the main |
| 41 | `942ddb4` | `2025-10-16 16:48:13` | lakshrajkumar26 |  | fixed multiple and match the main |
| 42 | `85ae7ff` | `2025-10-15 15:36:15` | slogsolutions |  | Update README.md |
| 43 | `108da20` | `2025-10-15 14:04:39` | Montysingh07 |  | merge main branch chnages |
| 44 | `b20ed2e` | `2025-10-14 16:44:00` | Montysingh07 |  | Merge remote-tracking branch 'other/main' into android |
| 45 | `9576aea` | `2025-10-13 12:43:22` | slogsolutions |  | Update README.md |
| 46 | `ef9255b` | `2025-10-08 11:21:19` | Montysingh07 |  | test |
| 47 | `0ef2fc2` | `2025-10-08 10:56:03` | Montysingh07 |  | no changes only test |
| 48 | `093ea81` | `2025-10-08 10:27:53` | Montysingh07 |  | merge all changes of main |
| 49 | `2f6a75a` | `2025-10-07 13:56:34` | Montysingh07 |  | Merge origin/main into android — accept origin/main for conflicted files |
| 50 | `7183a14` | `2025-10-03 18:07:21` | Montysingh07 |  | fix toggal |
| 51 | `6eaaaae` | `2025-10-03 18:00:33` | Montysingh07 |  | add mybooking |
| 52 | `a02185d` | `2025-10-03 17:44:51` | Montysingh07 |  | fix bottomnav |
| 53 | `0331f78` | `2025-10-03 14:53:28` | Montysingh07 |  | splash |

</details>
