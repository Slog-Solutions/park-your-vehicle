# 14. Database and Storage

**Question:** Can data infrastructure handle production?

**Fed by:** Phase 6 of [00-PLAN.md](../00-PLAN.md)

**Status:** ❌ Fail / Blocked

---

## Summary

The database infrastructure (`cluster0.ii34a.mongodb.net`) represents a significant performance and scalability bottleneck. While the schema defines 2dsphere and compound indexes, the application logic frequently issues unpaginated queries resulting in massive full collection scans or unbounded memory usage. Under real-world constraints, the current database design and indexing strategy cannot sustain scale.

## Evidence

- **Phase 1 Local Testing:** `$geoNear` search against seeded data took 17+ seconds locally.
- **Phase 2 Prod Testing:** The `GET /api/parking` production endpoint (unfiltered list) returned an array of 111 objects weighing approximately ~250KB total. As the database grows to thousands of records, this unpaginated response will cripple both the Node memory heap and the MongoDB cluster.

## Findings

| ID | Finding | Severity | Status |
|---|---|---|---|
| **F-03** | Zero MongoDB transactions used in booking/payment flow, relying entirely on application-level locks. | **Critical** | Open |
| **F-08** | `protect` middleware does a `User.findById` on every authenticated request (no Redis caching), directly driving linear DB load. | **High** | Open |
| **F-15** | `GET /api/parking` is entirely unpaginated. Returning the entire collection (currently 111 records) directly into memory causes severe latency (829ms p95 on production). | **Critical** | Open |

## Rating

| Metric | Verdict |
|---|---|
| **Transaction Integrity** | **Fail** |
| **Read Scalability** | **Fail** |
| **Write Reliability** | **Fail** |
