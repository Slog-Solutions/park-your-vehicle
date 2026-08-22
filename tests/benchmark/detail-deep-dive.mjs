// GET /api/parking/:id deep dive — c=1/10/25/50/100, with the same
// cluster-health abort-guard as parking-deep-dive.mjs. No caching layer on
// this endpoint (confirmed in an earlier session), so no cache-busting is
// needed — cycling through a handful of real IDs for realism.
import autocannon from 'autocannon';
import fs from 'fs';

const BASE = 'http://localhost:5000';
const OUT_DIR = process.argv[2] || '.';
const IDS = process.argv.slice(3);
if (IDS.length === 0) throw new Error('pass at least one parking space id as an argument');

const requests = IDS.map((id) => ({ method: 'GET', path: `/api/parking/${id}` }));

const levels = [
  { connections: 1, duration: 12, name: 'c1' },
  { connections: 10, duration: 12, name: 'c10' },
  { connections: 25, duration: 12, name: 'c25' },
  { connections: 50, duration: 12, name: 'c50' },
  { connections: 100, duration: 12, name: 'c100' },
];

async function fetchJSON(path) {
  return (await fetch(`${BASE}${path}`)).json();
}
async function resetCollector() {
  await fetch(`${BASE}/api/debug/performance/reset`, { method: 'POST' });
}

const results = [];
for (const level of levels) {
  const sysBefore = await fetchJSON('/api/debug/performance/system');
  const poolWaitBefore = sysBefore.mongoPool.checkOutWaitMs.avg;
  console.log(`\n--- ${level.name}: pool checkout wait avg before = ${poolWaitBefore.toFixed(1)}ms ---`);
  if (poolWaitBefore > 800) {
    console.error(`ABORTING: pool wait ${poolWaitBefore.toFixed(1)}ms — cluster/pool already stressed. Stopping here.`);
    break;
  }

  await resetCollector();
  await new Promise((r) => setTimeout(r, 500));

  const acResult = await new Promise((resolve, reject) => {
    const inst = autocannon(
      { url: BASE, requests, connections: level.connections, duration: level.duration },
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
  const ep = endpoints.endpoints.find((e) => e.route === 'GET /api/parking/:id');

  const record = { level: level.name, connections: level.connections, autocannon: acResult, endpoint: ep, topSlowestShapes: shapes.topSlowest, systemAfter: system };
  results.push(record);
  fs.writeFileSync(`${OUT_DIR}/detail-deep-dive-${level.name}.json`, JSON.stringify(record, null, 2));

  console.log(
    `[${level.name}] RPS=${acResult.requests.average.toFixed(1)} p50=${acResult.latency.p50}ms p99=${acResult.latency.p99}ms max=${acResult.latency.max}ms errors=${acResult.errors} timeouts=${acResult.timeouts}\n` +
    `  total=${JSON.stringify(ep?.total)}\n` +
    `  mongo=${JSON.stringify(ep?.mongo.durationPerRequest)} queries/req=${ep?.mongo.queriesPerRequestAvg}\n` +
    `  applicationProcessing=${JSON.stringify(ep?.applicationProcessingTime)}\n` +
    `  poolWait=${JSON.stringify(ep?.poolWaitTime)}\n` +
    `  pool checkout wait AFTER: avg=${system.mongoPool.checkOutWaitMs.avg}ms p95=${system.mongoPool.checkOutWaitMs.p95}ms`
  );

  await new Promise((r) => setTimeout(r, 3000));
}

fs.writeFileSync(`${OUT_DIR}/detail-deep-dive-summary.json`, JSON.stringify(results, null, 2));
console.log('\nDONE');
