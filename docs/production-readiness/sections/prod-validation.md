# Production Black-Box Validation

**Fed by:** Phase 7 of [00-PLAN.md](../00-PLAN.md) — only run after sign-off on the
production testing rules in [section 2](../00-PLAN.md#2-the-two-tracks).

**Status:** ⬜ not started

---

## Sign-off

- [ ] Explicit approval received to probe production beyond `/api/health`
- [ ] Probe window scheduled outside business hours
- [ ] All commands below reviewed against the production testing rules before running

## Health / availability sample

| Timestamp (IST) | `/api/health` | `/api/health/ready` | Latency |
|---|---|---|---|
| 2026-08-19 ~10:26 (initial check) | 200, `mongoConnected:true`, `env:"development"` | not yet checked | 0.81s (cold) |

## Confirmed findings

- **F-06 live:** `GET https://parking.slogsolutions.com/api/health` returned
  `{"ok":true,"env":"development","mongoConnected":true,...}` on 2026-08-19. `NODE_ENV`
  is not set in production — cutover step 5 in `deploy/README.md` has not been applied.

## TLS / header inspection

_curl -I and testssl.sh output → link into evidence/prod/_

## Swagger exposure check

_Is /api-docs reachable unauthenticated on production? (index.js:210)_

## ALB distribution check

_Evidence that both EC2 instances are actually serving traffic (timing variance / headers)_

## Production vs localhost baseline comparison

| Endpoint | Localhost p95 | Production p95 (light sample) | Note |
|---|---|---|---|
| /api/health | | | |
| /api/parking | | | |
