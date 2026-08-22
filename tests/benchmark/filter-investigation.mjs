// Measurement-only investigation of the rating/price filter branch in
// parkingSearch.service.js (requiresJsFiltering). Does NOT change any code.
import autocannon from 'autocannon';

const BASE = 'http://localhost:5000';

const cases = [
  { name: 'no-filter', qs: 'page=1&limit=10' },
  { name: 'minPrice', qs: 'page=1&limit=10&minPrice=50' },
  { name: 'maxPrice', qs: 'page=1&limit=10&maxPrice=500' },
  { name: 'minPrice+maxPrice', qs: 'page=1&limit=10&minPrice=50&maxPrice=500' },
  { name: 'rating', qs: 'page=1&limit=10&rating=3' },
];

async function resetCollector() {
  await fetch(`${BASE}/api/debug/performance/reset`, { method: 'POST' });
}
async function fetchJSON(path) {
  return (await fetch(`${BASE}${path}`)).json();
}

for (const c of cases) {
  await resetCollector();
  await new Promise((r) => setTimeout(r, 300));
  const url = `${BASE}/api/parking?${c.qs}`;
  const result = await new Promise((resolve, reject) => {
    const inst = autocannon({ url, connections: 5, duration: 10 }, (err, res) => (err ? reject(err) : resolve(res)));
    autocannon.track(inst, { renderProgressBar: false });
  });
  await new Promise((r) => setTimeout(r, 800));
  const endpoints = await fetchJSON('/api/debug/performance/endpoints');
  const ep = endpoints.endpoints.find((e) => e.route === 'GET /api/parking');
  console.log(
    `[${c.name}] RPS=${result.requests.average.toFixed(1)} p50=${result.latency.p50}ms p99=${result.latency.p99}ms max=${result.latency.max}ms errors=${result.errors} ` +
    `| mongo queries/req=${ep?.mongo.queriesPerRequestAvg ?? 'n/a'} mongoAvgMs=${ep?.mongo.avgMs ?? 'n/a'} respBytesAvg=${ep?.responseBytes.avg ?? 'n/a'} requests=${ep?.requests ?? 0}`
  );
  await new Promise((r) => setTimeout(r, 500));
}
console.log('DONE');
