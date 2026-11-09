const fs = require('fs');
const path = require('path');

function parseTableFromHtml(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const content = fs.readFileSync(filePath, 'utf8');
  
  // match table rows
  const rowRegex = /<tr>\s*<td class="file [^"]*"[^>]*><a href="[^"]*">([^<]+)<\/a><\/td>\s*<td [^>]*class="pic[^"]*"[^>]*>.*?<\/td>\s*<td [^>]*class="pct [^"]*">([^<]+)<\/td>\s*<td [^>]*class="abs [^"]*">(\d+\/\d+)<\/td>\s*<td [^>]*class="pct [^"]*">([^<]+)<\/td>\s*<td [^>]*class="abs [^"]*">(\d+\/\d+)<\/td>\s*<td [^>]*class="pct [^"]*">([^<]+)<\/td>\s*<td [^>]*class="abs [^"]*">(\d+\/\d+)<\/td>\s*<td [^>]*class="pct [^"]*">([^<]+)<\/td>\s*<td [^>]*class="abs [^"]*">(\d+\/\d+)<\/td>/gs;

  const results = [];
  let match;
  while ((match = rowRegex.exec(content)) !== null) {
    results.push({
      file: match[1],
      stmtPct: match[2],
      stmts: match[3],
      branchPct: match[4],
      branches: match[5],
      funcPct: match[6],
      funcs: match[7],
      linePct: match[8],
      lines: match[9],
    });
  }
  return results;
}

const rootCoverageDir = path.resolve('F:/parkyourvehicle/test_park/backend/coverage');
const mainIndex = path.join(rootCoverageDir, 'index.html');

console.log('========================================================================================');
console.log('                        BACKEND CODEBASE TEST COVERAGE REPORT                           ');
console.log('========================================================================================\n');

const modules = parseTableFromHtml(mainIndex);
console.log('OVERALL DIRECTORY BREAKDOWN:');
console.log('----------------------------------------------------------------------------------------');
console.log(
  'Directory'.padEnd(25) +
  'Statements'.padEnd(16) +
  'Branches'.padEnd(16) +
  'Functions'.padEnd(16) +
  'Lines'.padEnd(16)
);
console.log('----------------------------------------------------------------------------------------');
modules.forEach(m => {
  console.log(
    m.file.padEnd(25) +
    `${m.stmtPct} (${m.stmts})`.padEnd(16) +
    `${m.branchPct} (${m.branches})`.padEnd(16) +
    `${m.funcPct} (${m.funcs})`.padEnd(16) +
    `${m.linePct} (${m.lines})`.padEnd(16)
  );
});
console.log('----------------------------------------------------------------------------------------\n');

// Specific sections: All directories
const sections = [
  { name: 'CONFIG (backend/config)', path: path.join(rootCoverageDir, 'backend/config/index.html') },
  { name: 'HELPERS (backend/helpers)', path: path.join(rootCoverageDir, 'backend/helpers/index.html') },
  { name: 'MIDDLEWARES (backend/middlewares)', path: path.join(rootCoverageDir, 'backend/middlewares/index.html') },
  { name: 'MODELS (backend/models)', path: path.join(rootCoverageDir, 'backend/models/index.html') },
  { name: 'JOBS (backend/jobs)', path: path.join(rootCoverageDir, 'backend/jobs/index.html') },
  { name: 'API ROUTES (backend/routes)', path: path.join(rootCoverageDir, 'backend/routes/index.html') },
  { name: 'CONTROLLERS (backend/controllers)', path: path.join(rootCoverageDir, 'backend/controllers/index.html') },
  { name: 'SERVICES (backend/services)', path: path.join(rootCoverageDir, 'backend/services/index.html') },
  { name: 'UTILS (backend/utils)', path: path.join(rootCoverageDir, 'backend/utils/index.html') },
];

sections.forEach(sec => {
  console.log(`\n========================================================================================`);
  console.log(`  ${sec.name}`);
  console.log(`========================================================================================`);
  const items = parseTableFromHtml(sec.path);
  if (items.length === 0) {
    console.log('No itemized coverage found or directory index empty.');
    return;
  }
  console.log(
    'File / Component'.padEnd(32) +
    'Statements'.padEnd(16) +
    'Branches'.padEnd(16) +
    'Functions'.padEnd(16) +
    'Lines'.padEnd(16)
  );
  console.log('----------------------------------------------------------------------------------------');
  items.forEach(it => {
    console.log(
      it.file.padEnd(32) +
      `${it.stmtPct} (${it.stmts})`.padEnd(16) +
      `${it.branchPct} (${it.branches})`.padEnd(16) +
      `${it.funcPct} (${it.funcs})`.padEnd(16) +
      `${it.linePct} (${it.lines})`.padEnd(16)
    );
  });
});
