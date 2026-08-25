# Load test scripts (k6)

Companion to [docs/production-readiness/00-PLAN.md](../../docs/production-readiness/00-PLAN.md) Phase 2.
Read that file first — it defines the SLOs, the full test ladder (9 scripts), and the
production safety rules that `lib/config.js` enforces in code.

## Setup

1. Install k6: https://k6.io/docs/get-started/installation/ (Windows: `winget install k6 --source winget`)
2. `cp tests/.env.loadtest.example tests/.env.loadtest` and fill in test credentials
   (create them via `backend/scripts/seeder.js` on your **localhost** DB only)
3. Bring up the stack: `docker compose -f docker-compose.dev.yml up -d`
4. Seed realistic volume (Phase 0, step 3 of the plan) — thousands of parking spaces
   with spread-out geo coordinates, not a single clustered point

## Running a script

```bash
k6 run -e BASE_URL=http://localhost:5000 tests/load/01-smoke.js
```

Save a machine-readable summary for the report's evidence folder:

```bash
k6 run -e BASE_URL=http://localhost:5000 \
  --out json=docs/production-readiness/evidence/load/01-smoke.json \
  tests/load/01-smoke.js
```

## Status of the ladder

Scripts already written — copy their pattern for the rest:

| # | Script | Status |
|---|---|---|
| 1 | `01-smoke.js` | ✅ done — safe for prod too |
| 2 | baseline (autocannon, not k6) | see plan Phase 2, run per-endpoint by hand |
| 3 | `03-search-load.js` | ✅ done — localhost only |
| 4 | `04-auth-load.js` | not yet written — copy `03-search-load.js`'s stage shape, hit `lib/auth.js:login()` in a loop with a small pool of seeded users |
| 5 | `05-booking-journey.js` | not yet written — chain the Phase 1 E2E journey (register → login → search → hold-slot → booking → payment-test-mode) using `lib/auth.js` |
| 6 | `06-stress-rampup.js` | ✅ done — localhost only, ramps to 1000 VUs |
| 7 | `07-spike.js` | not yet written — same shape as `06` but `stages: [{duration:'10s',target:500},{duration:'3m',target:500},{duration:'10s',target:0}]` |
| 8 | `08-soak.js` | not yet written — `stages: [{duration:'2m',target:50},{duration:'90m',target:50},{duration:'2m',target:0}]`, watch for memory growth via `docker stats` sampled over the run |
| 9 | `09-websocket.js` | not yet written — use k6's `k6/ws` (or `k6/experimental/websockets`) module against Socket.IO's `/socket.io/` handshake; needed to prove/disprove F-02 (no Redis adapter) with two local backend instances |

## Production runs — read this before touching BASE_URL

`lib/config.js` throws if a script requests more than 5 VUs against a URL containing
`parking.slogsolutions.com`. That is a safety net, not a substitute for judgment —
still re-read plan section 2 before running anything against production, and never
run `04-auth-load.js` or `05-booking-journey.js` there at all (they write real data).
