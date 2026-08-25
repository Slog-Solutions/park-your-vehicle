# 0. Scope, Methodology & Limitations

**Fed by:** Phase 0 of [00-PLAN.md](../00-PLAN.md)

**Status:** ⬜ not started

---

## Environment spec (fill in from Phase 0)

| | Localhost | Production |
|---|---|---|
| CPU / RAM | | 2× EC2 (instance type: t3.large) |
| MongoDB | local / Atlas test tier: _atlas Free Tier right now __ | Atlas tier: _till stift to M10__ |
| Redis | local container | separate EC2 Redis(Free tier)|
| Network | loopback | ALB, multi-AZ: _ECR for storing build with ALB connected to 2 EC2 __ |
| Node version | | |
| Test date range | | |

## Dataset

| Collection | Seeded count |
|---|---|
| Users | |
| Parking spaces | |
| Bookings (historical) | |

## What this report is, and is not

- Load numbers (Areas 3, 4, 17) are **measured on localhost** and **extrapolated** to the
  2-instance production topology with explicit assumptions — they are not a direct
  production measurement.
- Chaos/fault-injection (Area 8) and data-integrity race testing (Area 7) were run
  **exclusively on localhost** — production was never deliberately degraded.
- Production was touched **read-only**: health checks, TLS/header inspection, and a
  light latency sample capped at 5 concurrent connections / 10 seconds (see
  [00-PLAN.md section 2](../00-PLAN.md#2-the-two-tracks)). No production row was created,
  modified, or deleted by this assessment.
- Security testing (Area 6) was active only on localhost; production got a passive
  header/dependency review.

## Tooling versions used

| Tool | Version |
|---|---|
| k6 | |
| autocannon | |
| mongosh | |
| Node | |
