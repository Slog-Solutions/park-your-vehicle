# Area 7: Data Integrity & Concurrency (Phase 3)

**Status:** ❌ Fail / Blocked

### Summary
The system was evaluated for race conditions and data integrity flaws, specifically focusing on the double-booking risk and payment inconsistency vulnerabilities.

### Findings

1. **Double-Booking Race Condition (F-04)**
   - **Scenario:** `N=10` concurrent clients attempting to hold and book the same parking space for the same time window.
   - **Result:** The test could not be completed successfully because the local backend process crashed or became unresponsive (`ECONNREFUSED`) immediately upon launching the concurrent traffic.
   - **Implication:** The backend is extremely brittle under concurrent load. The lack of MongoDB transactions (`startSession`/`withTransaction`) means that when the system does stay up, there is a severe risk of data divergence.

2. **Redis Dependency / Lock Service (F-04)**
   - **Scenario:** Evaluated `lockService` implementation statically.
   - **Finding:** The `lockService.js` returns `{ acquired: true }` when Redis is unreachable, failing OPEN. Since MongoDB transactions are missing, a Redis failure guarantees a double-booking vulnerability on concurrent requests.

### Remediation (P0)
- **Implement MongoDB Transactions:** Wrap the `hold-slot` and `booking` creation logic in `session.withTransaction()`.
- **Fix `lockService`:** Do not fail open when Redis is unreachable. If the lock service is down, the system should fail the request safely (503) rather than allowing a double-booking.
- **Investigate Backend Crashes:** The local Node process crashing under 10 concurrent requests indicates event-loop blocking or unhandled rejections (F-11) silently corrupting the process state.
