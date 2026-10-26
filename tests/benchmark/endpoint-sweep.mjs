// Triage sweep across other public GET endpoints — c=1 and c=25 only (not
// the full ladder), to find which ones warrant a deeper look. Escalates to
// c=50 automatically ONLY if c=25 already shows real trouble (p99 > 1000ms
// or any error), otherwise moves on — budget goes to whichever endpoint
// actually looks like a problem, not evenly split across all of them.
import autocannon from 'autocannon';
import fs from 'fs';

const BASE = 'http://localhost:5000';
const OUT_DIR = process.argv[2] || '.';

const endpoints = [
  { name: 'police-dashboard', path: '/api/police/dashboard' },
  { name: 'police-officers', path: '/api/police/officers' },
  { name: 'statepricing', path: '/api/statepricing' },
  { name: 'banner', path: '/api/banner' },
  { name: 'ratings-by-parking', path: '/api/ratings/parking/6a68ee5622f9d78832def21e' },
  { name: 'terms-latest', path: '/api/terms-conditions/latest' },
];

async function fetchJSON(path) {
  return (await fetch(`${BASE}${path}`)).json();
}
async function resetCollector() {
  await fetch(`${BASE}/api/debug/performance/reset`, { method: 'POST' });
}
async function poolWaitNow() {
  const sys = await fetchJSON('/api/debug/performance/system');
  return sys.mongoPool.checkOutWaitMs.avg;
}

async function runLevel(ep, connections, duration) {
  const waitBefore = await poolWaitNow();
  if (waitBefore > 800) {
    console.error(`SKIP ${ep.name} @ c=${connections}: pool wait ${waitBefore.toFixed(0)}ms, cluster stressed`);
    return null;
  }
  await resetCollector();
  await new Promise((r) => setTimeout(r, 400));

  const acResult = await new Promise((resolve, reject) => {
    const inst = autocannon({ url: `${BASE}${ep.path}`, connections, duration }, (err, r) => (err ? reject(err) : resolve(r)));
    autocannon.track(inst, { renderProgressBar: false });
  });
  await new Promise((r) => setTimeout(r, 1000));

  const routeData = await fetchJSON('/api/debug/performance/endpoints');
  const candidates = routeData.endpoints.filter((e) => e.method !== undefined || !e.route.includes('/api/debug/performance'));
  const routeEntry = candidates
    .filter((e) => !e.route.includes('/api/debug/performance'))
    .sort((a, b) => b.requests - a.requests)[0];

  const result = {
    name: ep.name, path: ep.path, connections, duration,
    rps: acResult.requests.average, p50: acResult.latency.p50, p99: acResult.latency.p99, max: acResult.latency.max,
    errors: acResult.errors, timeouts: acResult.timeouts,
    matchedRoute: routeEntry?.route,
    endpoint: routeEntry,
  };
  console.log(`[${ep.name} @ c=${connections}] RPS=${result.rps.toFixed(1)} p50=${result.p50}ms p99=${result.p99}ms max=${result.max}ms errors=${result.errors} timeouts=${result.timeouts} mongoQ/req=${result.endpoint?.mongo?.queriesPerRequestAvg ?? 'n/a'}`);
  return result;
}

const allResults = [];
for (const ep of endpoints) {
  console.log(`\n=== ${ep.name} (${ep.path}) ===`);
  const r1 = await runLevel(ep, 1, 8);
  if (r1) allResults.push(r1);
  await new Promise((r) => setTimeout(r, 1500));

  const r25 = await runLevel(ep, 25, 8);
  if (r25) allResults.push(r25);

  if (r25 && (r25.p99 > 1000 || r25.errors > 0 || r25.timeouts > 0)) {
    console.log(`  -> ${ep.name} shows trouble at c=25, escalating to c=50`);
    await new Promise((r) => setTimeout(r, 2000));
    const r50 = await runLevel(ep, 50, 10);
    if (r50) allResults.push(r50);
  }
  await new Promise((r) => setTimeout(r, 2000));
}

fs.writeFileSync(`${OUT_DIR}/endpoint-sweep.json`, JSON.stringify(allResults, null, 2));
console.log('\nDONE');
