// Deep-dive: GET /api/parking ONLY, at c=1/50/75/100, per the c=75->c=100
// investigation. Captures the full fine-grained breakdown (total, Mongo,
// availabilityService span, app processing, response send, pool wait, query
// count) plus top-10 slowest query shapes at the end.
//
// Checks /api/debug/performance/system's mongoPool.checkOutWaitMs BEFORE each
// level and aborts if it looks like the cluster is already struggling
// (avg > 800ms), rather than piling more load onto an already-stressed
// cluster the way the previous session accidentally did.
import autocannon from 'autocannon';
import fs from 'fs';

const BASE = 'http://localhost:5000';
const OUT_DIR = process.argv[2] || '.';

// A fixed URL collapses onto ONE Redis cache key after the first request —
// autocannon would then be measuring "the cache", not "the endpoint", which
// doesn't match the DB-touching traffic your own instrumentation numbers
// (Mongo checkout wait at c=75) imply you were seeing. `setupRequest` appends
// a unique, otherwise-inert `_bench=<counter>` param to every single request.
// parkingSearch.service.js never reads that key, so the query actually
// executed is identical every time (same page, same filters, same result) —
// but parkingCacheService's cache key is a hash of the WHOLE query object, so
// this forces a genuine cache miss on every request without changing what's
// queried or returned. This is the one deliberate difference from "real"
// traffic: real users get real cache hits on popular pages. This test
// isolates the endpoint's own DB-bound cost specifically, which is what was
// asked for — see the report for this caveat stated plainly.
const PAGES = [1, 2, 3, 4, 5, 6];
let counter = 0;
const requests = PAGES.map((p) => ({
  method: 'GET',
  path: `/api/parking?page=${p}&limit=10`,
  setupRequest: (request) => {
    counter += 1;
    request.path = `/api/parking?page=${p}&limit=10&_bench=${counter}`;
    return request;
  },
}));

// No `workers` here (single-threaded autocannon client) — `setupRequest` is a
// closure, and autocannon's worker-thread mode has to structured-clone the
// config across the worker boundary, which cannot carry a function. At these
// connection counts a single-threaded client isn't the bottleneck (autocannon
// easily drives >1000 req/s single-threaded); confirmed by comparing against
// the earlier workers:2 runs' RPS ceiling in the same range.
const levels = [
  { connections: 1, duration: 15, name: 'c1' },
  { connections: 50, duration: 15, name: 'c50' },
  { connections: 75, duration: 15, name: 'c75' },
  { connections: 100, duration: 15, name: 'c100' },
];

async function fetchJSON(path) {
  return (await fetch(`${BASE}${path}`)).json();
}
async function resetCollector() {
  await fetch(`${BASE}/api/debug/performance/reset`, { method: 'POST' });
}
async function checkClusterHealth() {
  const sys = await fetchJSON('/api/debug/performance/system');
  return sys.mongoPool.checkOutWaitMs.avg;
}

const results = [];

for (const level of levels) {
  const poolWaitBefore = await checkClusterHealth();
  console.log(`\n--- ${level.name}: pool checkout wait avg before = ${poolWaitBefore.toFixed(1)}ms ---`);
  if (poolWaitBefore > 800) {
    console.error(`ABORTING remaining levels: pool wait ${poolWaitBefore.toFixed(1)}ms suggests the cluster is already stressed. Let it rest before continuing.`);
    break;
  }

  await resetCollector();
  await new Promise((r) => setTimeout(r, 500));

  const acResult = await new Promise((resolve, reject) => {
    const inst = autocannon(
      { url: BASE, requests, connections: level.connections, workers: level.workers, duration: level.duration },
      (err, result) => (err ? reject(err) : resolve(result))
    );
    autocannon.track(inst, { renderProgressBar: false });
  });

  await new Promise((r) => setTimeout(r, 1500));

  const [endpoints, shapes, system] = await Promise.all([
    fetchJSON('/api/debug/performance/endpoints'),
    fetchJSON('/api/debug/performance/query-shapes?limit=10'),
    fetchJSON('/api/debug/performance/system'),
  ]);
  const ep = endpoints.endpoints.find((e) => e.route === 'GET /api/parking');

  const record = { level: level.name, connections: level.connections, autocannon: acResult, endpoint: ep, topSlowestShapes: shapes.topSlowest, systemAfter: system };
  results.push(record);
  fs.writeFileSync(`${OUT_DIR}/deep-dive-${level.name}.json`, JSON.stringify(record, null, 2));

  console.log(
    `[${level.name}] RPS=${acResult.requests.average.toFixed(1)} p50=${acResult.latency.p50}ms p99=${acResult.latency.p99}ms errors=${acResult.errors} timeouts=${acResult.timeouts}\n` +
    `  total(avg/p50/p95/p99/max)=${JSON.stringify(ep?.total)}\n` +
    `  mongo(avg/p50/p95/p99/max)=${JSON.stringify(ep?.mongo.durationPerRequest)} queries/req=${ep?.mongo.queriesPerRequestAvg}\n` +
    `  availabilityService span=${JSON.stringify(ep?.spans?.availabilityService)}\n` +
    `  applicationProcessing=${JSON.stringify(ep?.applicationProcessingTime)}\n` +
    `  responseSend=${JSON.stringify(ep?.responseSendTime)} poolWait=${JSON.stringify(ep?.poolWaitTime)}\n` +
    `  pool checkout wait AFTER: avg=${system.mongoPool.checkOutWaitMs.avg}ms p95=${system.mongoPool.checkOutWaitMs.p95}ms`
  );

  await new Promise((r) => setTimeout(r, 3000)); // cooldown between levels
}

fs.writeFileSync(`${OUT_DIR}/deep-dive-summary.json`, JSON.stringify(results, null, 2));
console.log('\nDONE');
