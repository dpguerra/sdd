import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const criticalContexts = [
  'identity-access',
  'tenant',
  'audit',
  'event-bus',
  'api-publication',
  'notification',
  'configuration',
];

const summaryPath = resolve('coverage', 'coverage-summary.json');
const summary = JSON.parse(readFileSync(summaryPath, 'utf8'));

function normalize(path) {
  return path.replaceAll('\\', '/');
}

function criticalMatch(path, layer) {
  const normalized = normalize(path);
  return criticalContexts.some((context) =>
    normalized.includes(`/src/contexts/${context}/${layer}/`)
  );
}

const scopes = [
  { name: 'Domain', threshold: 85, match: (path) => normalize(path).includes('/domain/') },
  { name: 'critical Domain', threshold: 95, match: (path) => criticalMatch(path, 'domain') },
  { name: 'Application', threshold: 85, match: (path) => normalize(path).includes('/application/') },
  { name: 'critical Application', threshold: 95, match: (path) => criticalMatch(path, 'application') },
  { name: 'Infrastructure', threshold: 70, match: (path) => normalize(path).includes('/infrastructure/') },
  { name: 'Presentation', threshold: 60, match: (path) => normalize(path).includes('/presentation/') || normalize(path).includes('/channels/') },
  { name: 'generated feature', threshold: 85, match: (path) => normalize(path).includes('/packages/extension-sdk/') || normalize(path).includes('fixture') },
];

function aggregate(entries) {
  let linesCovered = 0;
  let linesTotal = 0;
  let branchesCovered = 0;
  let branchesTotal = 0;
  for (const entry of entries) {
    linesCovered += entry.lines?.covered ?? 0;
    linesTotal += entry.lines?.total ?? 0;
    branchesCovered += entry.branches?.covered ?? 0;
    branchesTotal += entry.branches?.total ?? 0;
  }
  return {
    line: linesTotal === 0 ? 0 : (linesCovered / linesTotal) * 100,
    branch: branchesTotal === 0 ? 0 : (branchesCovered / branchesTotal) * 100,
  };
}

let failed = false;
console.log('Per-layer coverage enforcement');
for (const scope of scopes) {
  const entries = Object.entries(summary)
    .filter(([path]) => path !== 'total' && scope.match(path))
    .map(([, metrics]) => metrics);
  const totals = aggregate(entries);
  const measured = Math.min(totals.line, totals.branch);
  const passed = measured >= scope.threshold;
  console.log(
    `${scope.name}: tests=${entries.length} line=${totals.line.toFixed(2)}% branch=${totals.branch.toFixed(2)}% measured=${measured.toFixed(2)}% threshold=${scope.threshold}% ${passed ? 'PASS' : 'FAIL'}`,
  );
  if (!passed) failed = true;
}
process.exit(failed ? 1 : 0);
