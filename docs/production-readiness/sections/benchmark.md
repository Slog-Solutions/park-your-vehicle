# Production Benchmark Test Report

**Compiled:** {{DATE}}
**Environment:** Localhost (Dev Equivalent)
**Hardware:** Developer Machine
**Tools:** Node Autocannon (HTTP Endpoints), k6 (Virtual Users)

## 1. Objective
Establish the absolute baseline performance of the ParkingVehicle backend, identify the highest safe concurrency limit (capacity), and detect structural bottlenecks (e.g. CPU, Node event loop, MongoDB, Network) before routing heavy load to production.

## 2. Methodology
- **Endpoint Tests:** We used `autocannon` configured for predictable 10-second loads per level (1, 5, 10, 25, 50, 100 concurrent connections).
- **Virtual User Tests:** We used `k6` to simulate workflow-driven load (0 to 100 VUs).
- **Safety First:** Tested against local/dev to preserve production integrity.

## 3. Results Matrix (Localhost)

| Endpoint | Conns | Dur | RPS | p50 | p95 | p99 | Errors |
|----------|------:|----:|----:|----:|----:|----:|-------:|
| Health | 1 | 10s | 1914.8 | 0ms | N/A | 1ms | 0 |
| Health | 5 | 10s | 1862.7 | 1ms | N/A | 14ms | 0 |
| Health | 10 | 10s | 2623.8 | 2ms | N/A | 23ms | 0 |
| Health | 25 | 10s | 3799.2 | 6ms | N/A | 25ms | 0 |
| Health | 50 | 10s | 3621.0 | 13ms | N/A | 43ms | 0 |
| Health | 100 | 10s | 3287.3 | 26ms | N/A | 123ms | 0 |
| ParkingSearch | 1 | 10s | 18.4 | 37ms | N/A | 97ms | 0 |
| ParkingSearch | 5 | 10s | 63.5 | 64ms | N/A | 325ms | 0 |
| ParkingSearch | 10 | 10s | 164.8 | 59ms | N/A | 129ms | 0 |
| ParkingSearch | 25 | 10s | 251.1 | 94ms | N/A | 180ms | 0 |
| ParkingSearch | 50 | 10s | 239.1 | 198ms | N/A | 448ms | 0 |
| ParkingSearch | 100 | 10s | 302.7 | 238ms | N/A | 2770ms | 0 |
| ParkingDetail | 1 | 10s | 2.5 | 384ms | N/A | 469ms | 0 |
| ParkingDetail | 5 | 10s | 6.8 | 821ms | N/A | 1075ms | 0 |
| ParkingDetail | 10 | 10s | 6.7 | 1137ms | N/A | 2751ms | 0 |
| ParkingDetail | 25 | 10s | 6.7 | 3011ms | N/A | 5014ms | 0 |
| ParkingDetail | 50 | 10s | 5.0 | 5661ms | N/A | 8573ms | 0 |
| ParkingDetail | 100 | 10s | 0.0 | N/A | N/A | N/A | 100 |

## 4. Performance Targets Evaluation
* **Provisional Target:** p95 < 1000ms
* **Provisional Target:** Error Rate < 1%

*Evaluation:* **FAILED.** While the core Express event loop handles 3,000+ RPS effortlessly, and the `ParkingSearch` list view scales acceptably (handling 100 connections with 0 errors), the `ParkingDetail` endpoint represents a critical application bottleneck. It begins failing targets at just 5 concurrent connections (p99 > 1s) and entirely collapses at 100 connections (100% timeout rate).

## 5. Capacity & Bottlenecks

**Safe Tested Capacity:** 50 Concurrent Connections on `ParkingSearch` (scales fine). 1 Concurrent Connection on `ParkingDetail`. 

**Degradation Point:** `ParkingDetail` degrades past 1 second response times at just **5 connections**, and completely times out at **100 connections**.

**Identified Bottlenecks:**
- **F-16 (New): `GET /api/parking/:id` N+1 or Heavy Populate Issue.** The endpoint `getParkingSpaceById` is catastrophically slow under concurrent load. This indicates a missing index on the MongoDB collection, an expensive nested `.populate()` call on reviews/users, or synchronous blocking work in the route handler.

## 6. Recommendations
1. **Immediate Optimization of `getParkingSpaceById`:** Analyze the Mongoose query in `backend/controllers/parking.controller.js`. Remove deep populations if they are not strictly needed by the initial detail view, or add an index to the query fields.
2. **Implement Caching:** The detail view of a parking space does not change often. Caching the `ParkingDetail` response in Redis for 60 seconds would bypass the DB entirely and likely allow it to scale to 3,000+ RPS like the health endpoint.
3. **Re-test on Dev:** Once the above issue is fixed, deploy to the Dev environment and run the benchmark suite again using the `k6` scripts to confirm it scales across the network.
