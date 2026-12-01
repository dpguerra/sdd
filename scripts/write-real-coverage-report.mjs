import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const summaryPath = resolve('coverage', 'coverage-summary.json');
const manifestPath = resolve('scripts', 'coverage-scopes.manifest.json');
const summary = JSON.parse(readFileSync(summaryPath, 'utf8'));
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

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

function scopeReport(scope, selectedEntries) {
  const metrics = aggregate(selectedEntries);
  const selected = metrics[manifest.gatingMetric];
  const passed =
    scope.classification === 'absent'
      ? false
      : !scope.gating || (selected.total > 0 && selected.percent >= scope.threshold);
  return {
    id: scope.id,
    classification: scope.classification,
    gating: scope.gating,
    files: selectedEntries.map((entry) => entry.path).sort(),
    covered: selected.covered,
    total: selected.total,
    metric: `${manifest.gatingMetric} (provisional)`,
    threshold: scope.threshold ?? null,
    passed,
    metrics,
  };
}

const scopes = [];
for (const scope of manifest.generalScopes) {
  scopes.push(
    scopeReport(
      scope,
      entries.filter((entry) => matches(entry.path, scope.match)),
    ),
  );
}
for (const scope of manifest.contextScopes) {
  scopes.push(
    scopeReport(
      scope,
      entries.filter((entry) => matches(entry.path, [scope.path])),
    ),
  );
}
for (const scope of manifest.sharedScopes) {
  scopes.push(
    scopeReport(
      scope,
      entries.filter((entry) => matches(entry.path, [scope.path])),
    ),
  );
}
scopes.push(
  scopeReport(
    manifest.generatedFeatureProvisional,
    entries.filter((entry) =>
      matches(entry.path, manifest.generatedFeatureProvisional.match),
    ),
  ),
);

const unmapped = entries.filter(
  (entry) =>
    !manifest.unmappedFiles.some((scope) => matches(entry.path, [scope.path])) &&
    !manifest.generalScopes.some((scope) => matches(entry.path, scope.match)) &&
    !manifest.contextScopes.some((scope) =>
      matches(entry.path, [scope.path]),
    ) &&
    !manifest.sharedScopes.some((scope) => matches(entry.path, [scope.path])) &&
    !matches(entry.path, manifest.generatedFeatureProvisional.match),
).map((entry) => entry.path);

const compatibilityLayer = (name, scope, compatibilityEntries) => {
  const compatibility = aggregate(compatibilityEntries);
  return {
    layer: name,
    threshold: scope.threshold,
    linePercent: compatibility.lines.percent,
    branchPercent: compatibility.branches.percent,
    measuredPercent: compatibility.lines.percent,
    passed: scope.gating
      ? compatibility.lines.total > 0 &&
        compatibility.lines.percent >= scope.threshold
      : true,
    uncoveredProductionFiles: compatibilityEntries
      .filter(
        (entry) =>
          (entry.metrics.lines?.pct ?? 100) < scope.threshold,
      )
      .map((entry) => entry.path)
      .sort(),
    compatibilityOnly: true,
    gating: false,
    note: 'Legacy aggregate; not an independent denominator or gate evidence.',
  };
};

const generalById = new Map(
  manifest.generalScopes.map((scope) => [
    scope.id,
    entries.filter((entry) => matches(entry.path, scope.match)),
  ]),
);
const criticalDomainEntries = entries.filter((entry) =>
  manifest.contextScopes.some(
    (scope) =>
      scope.classification === 'critical' &&
      scope.layer === 'domain' &&
      matches(entry.path, [scope.path]),
  ),
);
const criticalApplicationEntries = entries.filter((entry) =>
  manifest.contextScopes.some(
    (scope) =>
      scope.classification === 'critical' &&
      scope.layer === 'application' &&
      matches(entry.path, [scope.path]),
  ),
);
const generatedEntries = entries.filter((entry) =>
  matches(entry.path, manifest.generatedFeatureProvisional.match),
);
const layers = [
  compatibilityLayer(
    'Domain',
    manifest.generalScopes.find((scope) => scope.id === 'layer:domain'),
    generalById.get('layer:domain') ?? [],
  ),
  compatibilityLayer(
    'critical Domain',
    { threshold: 95, gating: true },
    criticalDomainEntries,
  ),
  compatibilityLayer(
    'Application',
    manifest.generalScopes.find((scope) => scope.id === 'layer:application'),
    generalById.get('layer:application') ?? [],
  ),
  compatibilityLayer(
    'critical Application',
    { threshold: 95, gating: true },
    criticalApplicationEntries,
  ),
  compatibilityLayer(
    'Infrastructure',
    manifest.generalScopes.find(
      (scope) => scope.id === 'layer:infrastructure',
    ),
    generalById.get('layer:infrastructure') ?? [],
  ),
  compatibilityLayer(
    'Presentation',
    manifest.generalScopes.find((scope) => scope.id === 'layer:presentation'),
    generalById.get('layer:presentation') ?? [],
  ),
  compatibilityLayer(
    'generated feature',
    manifest.generatedFeatureProvisional,
    generatedEntries,
  ),
];

mkdirSync(resolve('evidence', 'reports'), { recursive: true });
writeFileSync(
  resolve('evidence', 'reports', 'coverage-report.json'),
  JSON.stringify(
    {
      generatedBy: 'T137',
      provider: '@vitest/coverage-v8',
      providerVersion: '3.2.7',
      realLineBranchCoverage: true,
      crossLayerAveraging: false,
      criticalSubsetAuthority:
        'ADR-001-critical-scope (PROPOSED); no recorded owner approval',
      appliedCriticalBaseline: manifest.appliedCriticalBaseline,
      scopes,
      pendingHuman: manifest.contextScopes
        .filter((scope) => scope.classification === 'pending-human')
        .map((scope) => scope.id),
      sharedScopes: manifest.sharedScopes.map((scope) => scope.id),
      unmappedFiles: manifest.unmappedFiles,
      unlistedUnmappedFiles: unmapped,
      layers,
    },
    null,
    2,
  ),
);
