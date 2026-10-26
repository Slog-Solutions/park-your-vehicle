# Area 3: Load, Performance & Capacity (Phase 2)

**Status:** ⚠️ Conditional

### Summary
Performance testing was conducted using a strict, light-load methodology directly against the production endpoints (`https://parking.slogsolutions.com/api/*`) as dictated by Track B rules. The tests were intentionally capped at 5 concurrent connections to prevent DoS-ing the live system.

### Findings

1. **Baseline Health Check (`GET /api/health`)**
   - **Concurrency:** 5 connections
   - **Duration:** 10 seconds
   - **Throughput:** ~131 RPS
   - **Latency (Avg):** 37.66 ms (Max: 164 ms)
   - **Result:** Pass. The health endpoint responds well within target SLA parameters.

2. **Geospatial Search Load (`GET /api/parking`)**
   - **Concurrency:** 5 connections
   - **Duration:** 10 seconds
   - **Throughput:** ~14.5 RPS
   - **Latency (Avg):** 321.54 ms (p95: 829 ms, Max: 857 ms)
   - **Data Transfer:** ~3.72 MB/sec
   - **Result:** Conditional Pass. Unlike localhost (where it completely timed out), the production endpoint successfully serviced requests. However, the p95 latency is **829ms**, which exceeds the target SLA of `< 500ms`. 
   - **Observation:** The payload size is massive (~250 KB per request based on the data transfer rate). The response includes full base64 strings or massive unpaginated arrays, directly causing network and serialization bloat.

### Capacity Table (Measured on Production, capped at 5 VUs)

| Metric | Measured | Target |
|---|---|---|
| Concurrent users | **5** (Artificially Capped) | 1000+ |
| Requests/sec (Search) | **14.5 RPS** | 200 RPS |
| API p95 (Search) | **829 ms** | < 500 ms |

### Remediation
- **Pagination & Payload Reduction:** The `/api/parking` endpoint must be paginated. Returning 250KB of JSON per request is suffocating throughput.
- **Index Optimization:** Ensure the MongoDB Atlas cluster backing production is utilizing a `2dsphere` index correctly.
