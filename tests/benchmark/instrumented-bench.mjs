// Runs autocannon at each requested concurrency level against one endpoint,
// resetting the DEV performance collector before each level and pulling its
// aggregated report immediately after — so the autocannon numbers (client
// view) and the instrumentation numbers (server-internal: Mongo time, query
// count, event loop lag, pool wait) are captured for the exact same window.
import autocannon from 'autocannon';
import fs from 'fs';

const BASE = 'http://localhost:5000';
const OUT_DIR = process.argv[2] || '.';
const targetName = process.argv[3];
const targetUrl = process.argv[4];

const levels = [
  { connections: 1, workers: 1, duration: 20, name: 'c1' },
  { connections: 10, workers: 2, duration: 20, name: 'c10' },
  { connections: 25, workers: 2, duration: 20, name: 'c25' },
  { connections: 50, workers: 2, duration: 20, name: 'c50' },
];

async function resetCollector() {
  await fetch(`${BASE}/api/debug/performance/reset`, { method: 'POST' });
}

async function fetchJSON(path) {
  const r = await fetch(`${BASE}${path}`);
  return r.json();
}

async function runLevel(level) {
  await resetCollector();
  await new Promise((r) => setTimeout(r, 500));

  const acResult = await new Promise((resolve, reject) => {
    const inst = autocannon(
      { url: targetUrl, connections: level.connections, workers: level.workers, duration: level.duration },
      (err, result) => (err ? reject(err) : resolve(result))
    );
    autocannon.track(inst, { renderProgressBar: false });
  });

  // Give in-flight requests' async explain()/afterExec handlers a moment to settle.
  await new Promise((r) => setTimeout(r, 1500));

  const [endpoints, slowQueries, n1, system, largeResults] = await Promise.all([
    fetchJSON('/api/debug/performance/endpoints'),
    fetchJSON('/api/debug/performance/slow-queries'),
    fetchJSON('/api/debug/performance/n1'),
    fetchJSON('/api/debug/performance/system'),
    fetchJSON('/api/debug/performance/large-results'),
  ]);

  const record = {
    target: targetName,
    url: targetUrl,
    level: level.name,
    connections: level.connections,
    workers: level.workers,
    duration: level.duration,
    autocannon: {
      requests: acResult.requests,
      latency: acResult.latency,
      throughput: acResult.throughput,
      errors: acResult.errors,
      timeouts: acResult.timeouts,
      non2xx: acResult.non2xx,
      duration: acResult.duration,
    },
    instrumentation: { endpoints, slowQueries, n1, system, largeResults },
  };

  const outPath = `${OUT_DIR}/${targetName}-${level.name}.json`;
  fs.writeFileSync(outPath, JSON.stringify(record, null, 2));
  console.log(
    `[${targetName} @ ${level.name}] RPS=${acResult.requests.average.toFixed(1)} p50=${acResult.latency.p50}ms p95=${acResult.latency.p95}ms p99=${acResult.latency.p99}ms errors=${acResult.errors} timeouts=${acResult.timeouts} -> ${outPath}`
  );
  return record;
}

for (const level of levels) {
  await runLevel(level);
  await new Promise((r) => setTimeout(r, 2000)); // cooldown
}
console.log('DONE');
