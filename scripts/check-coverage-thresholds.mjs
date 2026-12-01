import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const manifestPath = resolve('scripts', 'coverage-scopes.manifest.json');
const summaryPath = resolve('coverage', 'coverage-summary.json');

function loadJson(path, label) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    console.error(`Missing or invalid ${label}: ${path}`);
    console.error(error instanceof Error ? error.message : 'UnknownFailure');
    process.exit(1);
  }
}

const manifest = loadJson(manifestPath, 'coverage scope manifest');
const summary = loadJson(summaryPath, 'coverage summary');

function normalize(path) {
  return path.replaceAll('\\', '/');
}

function matches(path, patterns) {
  const normalized = normalize(path);
  return patterns.some((pattern) => normalized.includes(pattern));
}

function aggregate(entries) {
  const result = {};
  for (const metric of manifest.reportedMetrics) {
    let covered = 0;
    let total = 0;
    for (const entry of entries) {
      covered += entry.metrics[metric]?.covered ?? 0;
      total += entry.metrics[metric]?.total ?? 0;
    }
    result[metric] = {
      covered,
      total,
      percent: total === 0 ? 0 : (covered / total) * 100,
    };
  }
  return result;
}

const entries = Object.entries(summary)
  .filter(([path]) => path !== 'total')
  .map(([path, metrics]) => ({ path, metrics }));

let failed = false;
const reports = [];

function report(scope, selectedEntries) {
  const metrics = aggregate(selectedEntries);
  const gatingMetric = metrics[manifest.gatingMetric];
  const zeroDenominator = scope.gating && gatingMetric.total === 0;
  const passed =
    !zeroDenominator &&
    (!scope.gating || gatingMetric.percent >= scope.threshold);
  const item = {
    id: scope.id,
    classification: scope.classification,
    gating: scope.gating,
    files: selectedEntries.map((entry) => entry.path).sort(),
    covered: gatingMetric.covered,
    total: gatingMetric.total,
    metric: `${manifest.gatingMetric} (provisional)`,
    threshold: scope.threshold ?? null,
    passed,
  };
  reports.push(item);
  console.log(
    `${scope.id}: classification=${scope.classification} gating=${scope.gating} files=${item.files.length} line=${metrics.lines.percent.toFixed(2)}% branch=${metrics.branches.percent.toFixed(2)}% functions=${metrics.functions.percent.toFixed(2)}% statements=${metrics.statements.percent.toFixed(2)}% threshold=${item.threshold ?? 'n/a'} ${passed ? 'PASS' : 'FAIL'}`,
  );
  if (zeroDenominator) {
    console.error(`${scope.id}: zero denominator`);
  }
  if (!passed && scope.gating) failed = true;
}

for (const scope of manifest.generalScopes) {
  report(
    scope,
    entries.filter((entry) => matches(entry.path, scope.match)),
  );
}

const contextPairs = new Set();
for (const scope of manifest.contextScopes) {
  if (scope.classification === 'absent') {
    const unexpected = entries.filter((entry) =>
      matches(entry.path, [scope.path]),
    );
    if (unexpected.length > 0) {
      console.error(`${scope.id}: absent scope now has files`);
      failed = true;
    }
    report(scope, unexpected);
    continue;
  }
  contextPairs.add(`${scope.context}:${scope.layer}`);
  report(
    scope,
    entries.filter((entry) => matches(entry.path, [scope.path])),
  );
}

for (const entry of entries) {
  const match = normalize(entry.path).match(
    /\/src\/contexts\/([^/]+)\/(domain|application)\//,
  );
  if (match && !contextPairs.has(`${match[1]}:${match[2]}`)) {
    console.error(
      `Missing context scope for ${match[1]}:${match[2]}: ${entry.path}`,
    );
    failed = true;
  }
}

for (const pair of manifest.appliedCriticalBaseline) {
  const [context, layer] = pair.split(':');
  const baselineScope = manifest.contextScopes.find(
    (scope) => scope.context === context && scope.layer === layer,
  );
  if (
    baselineScope?.classification !== 'critical' ||
    baselineScope.gating !== true
  ) {
    console.error(`Applied critical baseline is not gating: ${pair}`);
    failed = true;
  }
}

for (const scope of manifest.sharedScopes) {
  report(
    scope,
    entries.filter((entry) => matches(entry.path, [scope.path])),
  );
}

const generated = manifest.generatedFeatureProvisional;
report(
  generated,
  entries.filter((entry) => matches(entry.path, generated.match)),
);

for (const entry of entries) {
  const inConstitutionalScope =
    manifest.generalScopes.some((scope) => matches(entry.path, scope.match)) ||
    manifest.sharedScopes.some((scope) => matches(entry.path, [scope.path])) ||
    manifest.contextScopes.some(
      (scope) =>
        scope.path && matches(entry.path, [scope.path]),
    ) ||
    matches(entry.path, generated.match);
  const listedUnmapped = manifest.unmappedFiles.some((scope) =>
    matches(entry.path, [scope.path]),
  );
  if (!inConstitutionalScope && !listedUnmapped) {
    console.error(`Unlisted unmapped measured file: ${entry.path}`);
    failed = true;
  }
}

for (const scope of [...manifest.generalScopes, ...manifest.contextScopes]) {
  const constitutionalMinimum = scope.classification === 'critical'
    ? 95
    : scope.layer === 'domain' || scope.layer === 'application'
      ? 85
      : scope.layer === 'infrastructure'
        ? 70
        : scope.layer === 'presentation'
          ? 60
          : 0;
  if (
    typeof scope.threshold === 'number' &&
    scope.threshold < constitutionalMinimum
  ) {
    console.error(`Threshold below constitutional value: ${scope.id}`);
    failed = true;
  }
}

process.exit(failed ? 1 : 0);
