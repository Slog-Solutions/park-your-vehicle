const autocannon = require('autocannon');
const fs = require('fs');
const path = require('path');

const BASE_URL = process.env.TARGET_URL || 'http://localhost:5000';
const PARKING_ID = '6a68ee5622f9d78832def21e';

const endpoints = [
  { name: 'Health', url: `${BASE_URL}/api/health` },
  { name: 'ParkingSearch', url: `${BASE_URL}/api/parking?page=1&limit=20` },
  { name: 'ParkingDetail', url: `${BASE_URL}/api/parking/${PARKING_ID}` }
];

const loadLevels = [
  { connections: 1, duration: 10, name: 'Baseline' },
  { connections: 5, duration: 10, name: 'Light' },
  { connections: 10, duration: 10, name: 'Normal' },
  { connections: 25, duration: 10, name: 'Medium' },
  { connections: 50, duration: 10, name: 'Heavy' },
  { connections: 100, duration: 10, name: 'Stress' }
];

async function runBenchmark(url, connections, duration) {
  return new Promise((resolve, reject) => {
    const instance = autocannon({
      url,
      connections,
      duration,
      workers: 1 // Single worker for predictable overhead
    }, (err, result) => {
      if (err) return reject(err);
      resolve(result);
    });

    autocannon.track(instance, { renderProgressBar: true });
  });
}

async function start() {
  const results = [];
  
  console.log(`Starting Benchmark Suite against ${BASE_URL}\n`);

  for (const endpoint of endpoints) {
    console.log(`\n===========================================`);
    console.log(`Testing Endpoint: ${endpoint.name} (${endpoint.url})`);
    console.log(`===========================================\n`);

    for (const level of loadLevels) {
      console.log(`Running ${level.name} load: ${level.connections} connections for ${level.duration}s...`);
      
      try {
        const result = await runBenchmark(endpoint.url, level.connections, level.duration);
        
        const summary = {
          Endpoint: endpoint.name,
          Load: level.name,
          Connections: level.connections,
          Duration: level.duration,
          Requests: result.requests.total,
          RPS: result.requests.average,
          p50: result.latency.p50,
          p95: result.latency.p95,
          p99: result.latency.p99,
          Errors: result.errors,
          Timeouts: result.timeouts,
          TotalBytes: result.throughput.total
        };

        results.push(summary);
        
        console.log(`-> RPS: ${summary.RPS.toFixed(2)} | p95 Latency: ${summary.p95}ms | Errors: ${summary.Errors}\n`);

        // Abort scaling for this endpoint if it's struggling massively
        if (summary.Errors > result.requests.total * 0.1 || summary.p95 > 5000) {
          console.log(`[!] Stopping load increase for ${endpoint.name} due to high errors or latency > 5s.`);
          break;
        }

      } catch (err) {
        console.error(`Benchmark failed for ${endpoint.name} at ${level.connections}c:`, err);
        break;
      }
      
      // Cooldown between runs
      await new Promise(r => setTimeout(r, 2000));
    }
  }

  const resultPath = path.join(__dirname, '..', 'results', 'benchmark-results.json');
  fs.mkdirSync(path.dirname(resultPath), { recursive: true });
  fs.writeFileSync(resultPath, JSON.stringify(results, null, 2));

  console.log(`\nBenchmark complete. Results saved to ${resultPath}`);
  
  // Generate Markdown Table
  console.log('\n### Benchmark Matrix\n');
  console.log('| Endpoint | Conns | Dur | RPS | p50 | p95 | p99 | Errors |');
  console.log('|----------|------:|----:|----:|----:|----:|----:|-------:|');
  for (const r of results) {
    console.log(`| ${r.Endpoint} | ${r.Connections} | ${r.Duration}s | ${r.RPS.toFixed(1)} | ${r.p50}ms | ${r.p95}ms | ${r.p99}ms | ${r.Errors} |`);
  }
}

start().catch(console.error);
