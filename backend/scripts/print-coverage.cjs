const fs = require('fs');
const path = require('path');

const backendRoot = path.resolve(__dirname, '..');
const coverageDir = path.resolve(backendRoot, 'coverage');
const summaryJsonPath = path.join(coverageDir, 'coverage-summary.json');

function formatMetric(metric) {
  if (!metric) return '0% (0/0)';
  const pct = typeof metric.pct === 'number' ? `${metric.pct}%` : '0%';
  return `${pct} (${metric.covered}/${metric.total})`;
}

function addStats(target, metric) {
  for (const key of ['statements', 'branches', 'functions', 'lines']) {
    target[key].total += metric[key]?.total || 0;
    target[key].covered += metric[key]?.covered || 0;
  }
}

function finalizeStats(stats) {
  const out = {};
  for (const key of ['statements', 'branches', 'functions', 'lines']) {
    const { total, covered } = stats[key];
    const pct = total === 0 ? 100 : Number(((covered / total) * 100).toFixed(2));
    out[key] = { total, covered, pct };
  }
  return out;
}

function emptyStats() {
  return {
    statements: { total: 0, covered: 0 },
    branches: { total: 0, covered: 0 },
    functions: { total: 0, covered: 0 },
    lines: { total: 0, covered: 0 },
  };
}

if (!fs.existsSync(summaryJsonPath)) {
  console.error(`Coverage summary not found at ${summaryJsonPath}. Run "npm run test:coverage" first.`);
  process.exit(1);
}

const summary = JSON.parse(fs.readFileSync(summaryJsonPath, 'utf8'));
const byDir = new Map();

for (const [absPath, metrics] of Object.entries(summary)) {
  if (absPath === 'total') continue;
  const rel = path.relative(backendRoot, absPath).replace(/\\/g, '/');
  const topDir = rel.includes('/') ? rel.split('/')[0] : '(root)';
  if (!byDir.has(topDir)) {
    byDir.set(topDir, { stats: emptyStats(), files: [] });
  }
  const bucket = byDir.get(topDir);
  addStats(bucket.stats, metrics);
  bucket.files.push({ rel, metrics });
}

console.log('========================================================================================');
console.log('                        BACKEND CODEBASE TEST COVERAGE REPORT                           ');
console.log('========================================================================================\n');

if (summary.total) {
  console.log(
    `TOTAL COVERAGE: Statements ${formatMetric(summary.total.statements)} | ` +
      `Branches ${formatMetric(summary.total.branches)} | ` +
      `Functions ${formatMetric(summary.total.functions)} | ` +
      `Lines ${formatMetric(summary.total.lines)}\n`
  );
}

console.log('OVERALL DIRECTORY BREAKDOWN:');
console.log('----------------------------------------------------------------------------------------');
console.log(
  'Directory'.padEnd(25) +
    'Statements'.padEnd(18) +
    'Branches'.padEnd(18) +
    'Functions'.padEnd(18) +
    'Lines'.padEnd(18)
);
console.log('----------------------------------------------------------------------------------------');

for (const [dir, data] of [...byDir.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  const s = finalizeStats(data.stats);
  console.log(
    dir.padEnd(25) +
      formatMetric(s.statements).padEnd(18) +
      formatMetric(s.branches).padEnd(18) +
      formatMetric(s.functions).padEnd(18) +
      formatMetric(s.lines).padEnd(18)
  );
}
console.log('----------------------------------------------------------------------------------------\n');

for (const [dir, data] of [...byDir.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  console.log(`\n========================================================================================`);
  console.log(`  ${dir.toUpperCase()} (backend/${dir})`);
  console.log(`========================================================================================`);
  console.log(
    'File / Component'.padEnd(36) +
      'Statements'.padEnd(18) +
      'Branches'.padEnd(18) +
      'Functions'.padEnd(18) +
      'Lines'.padEnd(18)
  );
  console.log('----------------------------------------------------------------------------------------');
  for (const { rel, metrics } of data.files.sort((a, b) => a.rel.localeCompare(b.rel))) {
    const shortName = rel.replace(`${dir}/`, '');
    console.log(
      shortName.padEnd(36) +
        formatMetric(metrics.statements).padEnd(18) +
        formatMetric(metrics.branches).padEnd(18) +
        formatMetric(metrics.functions).padEnd(18) +
        formatMetric(metrics.lines).padEnd(18)
    );
  }
}
