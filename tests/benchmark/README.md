# Benchmark Testing Suite

This directory contains formal benchmark tests for the ParkingVehicle backend. 
It establishes the performance and capacity baselines for the application.

## Structure
- `autocannon/`: HTTP Endpoint load tests to measure raw RPS, latency and connection limits.
- `k6/`: Virtual User load tests simulating real-world browser-like traffic.

## Running Tests

### 1. Autocannon Tests
Autocannon is used for raw endpoint benchmarking. Ensure you have Node.js and `autocannon` installed.

```bash
node tests/benchmark/autocannon/run-all.js
```
This script will test baseline (1 conn) up to stress (100 conns) for health, search, and detail endpoints.

### 2. k6 Tests
k6 is used for workflow-based testing. You can run k6 via docker if it is not natively installed.

```bash
docker run --rm -i grafana/k6 run - < tests/benchmark/k6/smoke.js
docker run --rm -i grafana/k6 run - < tests/benchmark/k6/stress.js
```

## Safety Restrictions
- **Do NOT run these tests against production.** The scripts are configured to run against `http://localhost:5000` by default.
- If testing against `dev`, override the target URL but observe AWS limits.
- Never test state-mutating endpoints (e.g., booking creation, payments) in this suite unless running against a disposable database.
