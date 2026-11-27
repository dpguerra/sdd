import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const summaryPath = resolve('coverage', 'coverage-summary.json');
const summary = JSON.parse(readFileSync(summaryPath, 'utf8'));

function normalize(path) {
  return path.replaceAll('\\', '/');
}

const criticalContexts = [
  'identity-access',
  'tenant',
  'audit',
  'event-bus',
  'api-publication',
  'notification',
  'configuration',
];

function criticalContextPathMatch(path, layer) {
  const normalized = normalize(path);
  return criticalContexts.some((context) =>
    normalized.includes(`/src/contexts/${context}/${layer}/`)
  );
}

const scopes = [
  { name: 'Domain', threshold: 85, match: (path) => normalize(path).includes('/domain/') },
  { name: 'critical Domain', threshold: 95, match: (path) => criticalContextPathMatch(path, 'domain') },
  { name: 'Application', threshold: 85, match: (path) => normalize(path).includes('/application/') },
  { name: 'critical Application', threshold: 95, match: (path) => criticalContextPathMatch(path, 'application') },
  { name: 'Infrastructure', threshold: 70, match: (path) => normalize(path).includes('/infrastructure/') },
  { name: 'Presentation', threshold: 60, match: (path) => normalize(path).includes('/presentation/') || normalize(path).includes('/channels/') },
  { name: 'generated feature', threshold: 85, match: (path) => normalize(path).includes('/packages/extension-sdk/') || normalize(path).includes('fixture') },
];

const criticalContextFiles = Object.keys(summary)
  .filter((path) =>
    criticalContexts.some((context) => {
      const normalized = normalize(path);
      return (
        normalized.includes(`/src/contexts/${context}/domain/`) ||
        normalized.includes(`/src/contexts/${context}/application/`)
      );
    }),
  );

function aggregate(entries) {
  let lines = { covered: 0, total: 0 };
  let branches = { covered: 0, total: 0 };
  for (const entry of entries) {
    lines.covered += entry.lines?.covered ?? 0;
    lines.total += entry.lines?.total ?? 0;
    branches.covered += entry.branches?.covered ?? 0;
    branches.total += entry.branches?.total ?? 0;
  }
  return {
    line: lines.total === 0 ? 0 : (lines.covered / lines.total) * 100,
    branch: branches.total === 0 ? 0 : (branches.covered / branches.total) * 100,
  };
}

const layers = scopes.map((scope) => {
  const entries = Object.entries(summary)
    .filter(([path]) => path !== 'total' && scope.match(path))
    .map(([path, metrics]) => ({ path, ...metrics }));
  const totals = aggregate(entries);
  const measured = Math.min(totals.line, totals.branch);
  const uncoveredProductionFiles = entries
    .filter((entry) =>
      (entry.lines?.pct ?? 100) < scope.threshold ||
      (entry.branches?.pct ?? 100) < scope.threshold,
    )
    .map((entry) => entry.path)
    .sort();
  return {
    layer: scope.name,
    threshold: scope.threshold,
    linePercent: totals.line,
    branchPercent: totals.branch,
    measuredPercent: measured,
    passed: measured >= scope.threshold,
    uncoveredProductionFiles,
  };
});

mkdirSync(resolve('evidence', 'reports'), { recursive: true });
writeFileSync(
  resolve('evidence', 'reports', 'coverage-report.json'),
  JSON.stringify({
    generatedBy: 'T137',
    provider: '@vitest/coverage-v8',
    providerVersion: '3.2.7',
    realLineBranchCoverage: true,
    crossLayerAveraging: false,
    criticalSubsetAuthority: 'scope decision, owner-approved',
    criticalContexts,
    criticalContextFiles,
    layers,
  }, null, 2),
);
