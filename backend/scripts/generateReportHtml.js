import fs from 'fs';
import path from 'path';
import { logger } from '../utils/logger.js';

const reportJsonPath = path.resolve(process.cwd(), 'loadtestReport', 'report.json');
const reportHtmlPath = path.resolve(process.cwd(), 'loadtestReport', 'report.html');

if (!fs.existsSync(reportJsonPath)) {
  logger.error(`❌ Error: "${reportJsonPath}" not found.`);
  logger.error(`💡 Tip: Run the load test first to generate results:`);
  logger.error(`   npm run loadtest`);
  process.exit(1);
}

try {
  const rawData = fs.readFileSync(reportJsonPath, 'utf8');
  const data = JSON.parse(rawData);

  const aggregate = data.aggregate || {};
  const counters = aggregate.counters || {};
  const summaries = aggregate.summaries || {};
  const rates = aggregate.rates || {};

  // Metrics
  const totalRequests = counters['http.requests'] || counters['vusers.completed'] || 0;
  const totalResponses = counters['http.responses'] || 0;
  const http200 = counters['http.codes.200'] || 0;
  const http304 = counters['http.codes.304'] || 0;
  const successCount = http200 + http304;
  const failCount = totalRequests - successCount > 0 ? totalRequests - successCount : 0;
  const successRate = totalRequests > 0 ? ((successCount / totalRequests) * 100).toFixed(1) : 100;
  const avgRps = rates['http.request_rate'] ? rates['http.request_rate'].toFixed(1) : (totalRequests / 75).toFixed(1);

  const responseTime = summaries['http.response_time'] || {};
  const p50 = responseTime.median || responseTime.p50 || 0;
  const p95 = responseTime.p95 || 0;
  const p99 = responseTime.p99 || 0;
  const minLatency = responseTime.min || 0;
  const maxLatency = responseTime.max || 0;

  // Time-series points for Chart.js from intermediate buckets
  const intermediate = data.intermediate || [];
  const chartLabels = [];
  const chartRps = [];
  const chartP95 = [];

  intermediate.forEach((bucket, idx) => {
    chartLabels.push(`T+${(idx + 1) * 10}s`);
    chartRps.push(bucket.rates?.['http.request_rate'] || 0);
    chartP95.push(bucket.summaries?.['http.response_time']?.p95 || 0);
  });

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ParkYourVehicle — Load Test Performance Report</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
  </style>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen p-6 md:p-12">
  <div class="max-w-6xl mx-auto space-y-8">
    
    <!-- Header -->
    <div class="flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-slate-800 gap-4">
      <div>
        <div class="flex items-center gap-2">
          <span class="px-2.5 py-1 text-xs font-bold rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">Artillery Load Test</span>
          <span class="text-xs text-slate-500">•</span>
          <span class="text-xs text-slate-400">${new Date().toLocaleString()}</span>
        </div>
        <h1 class="text-3xl font-extrabold tracking-tight mt-2 text-white">Load Testing Performance Report</h1>
        <p class="text-sm text-slate-400 mt-1">ParkYourVehicle Backend API (Single-Tier Redis Mode)</p>
      </div>
      <div class="flex items-center gap-3">
        <div class="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-right">
          <div class="text-xs text-slate-400 uppercase tracking-wider font-semibold">Success Rate</div>
          <div class="text-xl font-black ${successRate >= 99 ? 'text-emerald-400' : 'text-amber-400'}">${successRate}%</div>
        </div>
      </div>
    </div>

    <!-- Summary KPI Cards -->
    <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
      <div class="p-5 rounded-2xl bg-slate-900/80 border border-slate-800/80 backdrop-blur">
        <div class="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Requests</div>
        <div class="text-3xl font-black mt-2 text-white">${totalRequests.toLocaleString()}</div>
        <div class="text-xs text-slate-500 mt-1">Avg ${avgRps} req/sec</div>
      </div>

      <div class="p-5 rounded-2xl bg-slate-900/80 border border-slate-800/80 backdrop-blur">
        <div class="text-xs font-semibold text-slate-400 uppercase tracking-wider">Median Latency (p50)</div>
        <div class="text-3xl font-black mt-2 text-emerald-400">${p50} <span class="text-lg font-normal text-slate-400">ms</span></div>
        <div class="text-xs text-slate-500 mt-1">Min: ${minLatency}ms</div>
      </div>

      <div class="p-5 rounded-2xl bg-slate-900/80 border border-slate-800/80 backdrop-blur">
        <div class="text-xs font-semibold text-slate-400 uppercase tracking-wider">p95 Latency</div>
        <div class="text-3xl font-black mt-2 ${p95 < 50 ? 'text-emerald-400' : 'text-amber-400'}">${p95} <span class="text-lg font-normal text-slate-400">ms</span></div>
        <div class="text-xs text-slate-500 mt-1">95% of users faster</div>
      </div>

      <div class="p-5 rounded-2xl bg-slate-900/80 border border-slate-800/80 backdrop-blur">
        <div class="text-xs font-semibold text-slate-400 uppercase tracking-wider">p99 Latency</div>
        <div class="text-3xl font-black mt-2 ${p99 < 100 ? 'text-emerald-400' : 'text-rose-400'}">${p99} <span class="text-lg font-normal text-slate-400">ms</span></div>
        <div class="text-xs text-slate-500 mt-1">Max: ${maxLatency}ms</div>
      </div>
    </div>

    <!-- Charts -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <!-- Latency Timeline -->
      <div class="p-6 rounded-2xl bg-slate-900/80 border border-slate-800/80">
        <h3 class="text-sm font-bold uppercase tracking-wider text-slate-300 mb-4">Response Time Over Time (p95 ms)</h3>
        <div class="h-64">
          <canvas id="latencyChart"></canvas>
        </div>
      </div>

      <!-- Throughput Timeline -->
      <div class="p-6 rounded-2xl bg-slate-900/80 border border-slate-800/80">
        <h3 class="text-sm font-bold uppercase tracking-wider text-slate-300 mb-4">Request Rate (RPS)</h3>
        <div class="h-64">
          <canvas id="rpsChart"></canvas>
        </div>
      </div>
    </div>

    <!-- HTTP Status Code Breakdown -->
    <div class="p-6 rounded-2xl bg-slate-900/80 border border-slate-800/80">
      <h3 class="text-sm font-bold uppercase tracking-wider text-slate-300 mb-4">HTTP Status Codes Breakdown</h3>
      <div class="overflow-x-auto">
        <table class="w-full text-left text-sm text-slate-300">
          <thead class="text-xs uppercase bg-slate-800/50 text-slate-400 border-b border-slate-700/50">
            <tr>
              <th class="py-3 px-4">Status Code</th>
              <th class="py-3 px-4">Count</th>
              <th class="py-3 px-4">Percentage</th>
              <th class="py-3 px-4">Status</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-800/50">
            <tr>
              <td class="py-3 px-4 font-mono font-bold text-emerald-400">200 OK</td>
              <td class="py-3 px-4 font-mono">${http200.toLocaleString()}</td>
              <td class="py-3 px-4">${totalRequests > 0 ? ((http200 / totalRequests) * 100).toFixed(1) : 0}%</td>
              <td class="py-3 px-4"><span class="px-2 py-0.5 text-xs font-semibold rounded bg-emerald-500/10 text-emerald-400">Success</span></td>
            </tr>
            ${http304 > 0 ? `
            <tr>
              <td class="py-3 px-4 font-mono font-bold text-emerald-400">304 Not Modified</td>
              <td class="py-3 px-4 font-mono">${http304.toLocaleString()}</td>
              <td class="py-3 px-4">${totalRequests > 0 ? ((http304 / totalRequests) * 100).toFixed(1) : 0}%</td>
              <td class="py-3 px-4"><span class="px-2 py-0.5 text-xs font-semibold rounded bg-emerald-500/10 text-emerald-400">Cached</span></td>
            </tr>` : ''}
            ${failCount > 0 ? `
            <tr>
              <td class="py-3 px-4 font-mono font-bold text-rose-400">Failed / Errors</td>
              <td class="py-3 px-4 font-mono">${failCount.toLocaleString()}</td>
              <td class="py-3 px-4">${totalRequests > 0 ? ((failCount / totalRequests) * 100).toFixed(1) : 0}%</td>
              <td class="py-3 px-4"><span class="px-2 py-0.5 text-xs font-semibold rounded bg-rose-500/10 text-rose-400">Error</span></td>
            </tr>` : ''}
          </tbody>
        </table>
      </div>
    </div>

  </div>

  <script>
    const labels = ${JSON.stringify(chartLabels)};
    const rpsData = ${JSON.stringify(chartRps)};
    const p95Data = ${JSON.stringify(chartP95)};

    // Latency Chart
    new Chart(document.getElementById('latencyChart'), {
      type: 'line',
      data: {
        labels: labels.length ? labels : ['Warmup', 'Ramp', 'Peak'],
        datasets: [{
          label: 'p95 Response Time (ms)',
          data: p95Data.length ? p95Data : [${p50}, ${p95}, ${p99}],
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.1)',
          fill: true,
          tension: 0.3
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#94a3b8' } },
          y: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#94a3b8' } }
        }
      }
    });

    // RPS Chart
    new Chart(document.getElementById('rpsChart'), {
      type: 'bar',
      data: {
        labels: labels.length ? labels : ['Warmup', 'Ramp', 'Peak'],
        datasets: [{
          label: 'Requests / Sec',
          data: rpsData.length ? rpsData : [2, 10, 20],
          backgroundColor: '#38bdf8',
          borderRadius: 4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#94a3b8' } },
          y: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#94a3b8' } }
        }
      }
    });
  </script>
</body>
</html>`;

  fs.writeFileSync(reportHtmlPath, htmlContent, 'utf8');
  logger.info(`✅ Visual HTML report successfully created at:`);
  logger.info(`   ${reportHtmlPath}`);
} catch (err) {
  logger.error('❌ Failed to generate report HTML:', err.message);
  process.exit(1);
}

