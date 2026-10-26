# 6. Security

**Question:** Can unauthorized people compromise or misuse the system?

**Fed by:** Phase 5 of [00-PLAN.md](../00-PLAN.md)

**Status:** ✅ Completed

---

## Summary

The current security posture exhibits significant systemic vulnerabilities that must be addressed before the platform is considered fully production-ready. While the system implements role-based access control and JWT-based authentication, several severe flaws (Trust Proxy issues, open CORS configuration, unchecked JWT algorithms) open the door to IDOR, brute-forcing, and XSS attacks.

## Evidence

- **F-01 (Auth Rate Limiter Bypass):** The `trust proxy` is improperly configured, meaning the rate limiter tracks all requests as coming from a single IP, creating a global DoS condition or allowing spoofed X-Forwarded-For headers to bypass it.
- **F-08 (In-Memory Auth Lookup):** `protect` middleware does not cache database lookups, leading to unnecessary load on the database for every single authorized API request.
- **F-10 (CORS Open):** Socket.io CORS is fully open, and the Express CORS uses a dangerous `.includes` check (`origin.includes('slogsolution.com')`).
- **File Upload Limits:** `fileFilter` in `parking.routes.js` is commented out, allowing arbitrary non-image file uploads up to 5MB.
- **JWT Verification:** Algorithm is not explicitly enforced during `jwt.verify()`.

## Findings

| ID | Finding | Severity | Status |
|---|---|---|---|
| F-01 | Rate Limiter uses global counter due to trust proxy off-by-one | Critical | Open |
| F-05 | Unprotected Write Endpoints (No rate limit on Bookings) | High | Open |
| F-08 | `protect` middleware does not cache DB lookup | Medium | Open |
| F-10 | Socket.io CORS fully open, Express CORS uses unsafe `.includes` | High | Open |
| F-12 | File uploads lack `fileFilter`, permitting non-images | Medium | Open |
| F-20 | IAM Policies (Desk Review) | Low | Open (Good least-privilege split, verify ALB rules) |

## Rating

| | |
|---|---|
| Status | 🔴 |
| Risk | High |
| Notes | The global rate limiter bug and the dangerous CORS `.includes` check pose immediate threats to production availability and data security. The lack of file filtering is also a significant concern. |
