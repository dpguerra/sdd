import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');
const manifestPath = join(root, 'scripts/coverage-scopes.manifest.json');

function fixture() {
  const directory = join(tmpdir(), `r6e-manifest-${crypto.randomUUID()}`);
  mkdirSync(join(directory, 'scripts'), { recursive: true });
  mkdirSync(join(directory, 'coverage'), { recursive: true });
  cpSync(
    join(root, 'scripts/check-coverage-thresholds.mjs'),
    join(directory, 'scripts/check-coverage-thresholds.mjs'),
  );
  cpSync(manifestPath, join(directory, 'scripts/coverage-scopes.manifest.json'));
  writeFileSync(
    join(directory, 'coverage/coverage-summary.json'),
    JSON.stringify({}),
  );
  return directory;
}

function run(directory: string) {
  try {
    execFileSync(process.execPath, ['scripts/check-coverage-thresholds.mjs'], {
      cwd: directory,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, output: '' };
  } catch (error: unknown) {
    const processError = error as {
      status: number;
      stdout?: Buffer;
      stderr?: Buffer;
    };
    return {
      status: processError.status,
      output: Buffer.concat([
        processError.stdout ?? Buffer.alloc(0),
        processError.stderr ?? Buffer.alloc(0),
      ]).toString(),
    };
  }
}

function entry(covered: number, total: number) {
  return {
    lines: { covered, total, skipped: 0, pct: (covered / total) * 100 },
    branches: { covered: 1, total: 1, skipped: 0, pct: 100 },
    functions: { covered: 1, total: 1, skipped: 0, pct: 100 },
    statements: { covered, total, skipped: 0, pct: (covered / total) * 100 },
  };
}

function completeSummary() {
  const summary: Record<string, ReturnType<typeof entry>> = {};
  const criticalScopes = [
    ['identity-access', 'domain'],
    ['identity-access', 'application'],
    ['tenant', 'domain'],
    ['tenant', 'application'],
    ['audit', 'application'],
    ['event-bus', 'domain'],
    ['event-bus', 'application'],
    ['api-publication', 'domain'],
    ['api-publication', 'application'],
    ['notification', 'domain'],
    ['notification', 'application'],
    ['configuration', 'domain'],
    ['configuration', 'application'],
  ];
  for (const [context, layer] of criticalScopes) {
    summary[`D:\\repo\\src\\contexts\\${context}\\${layer}\\index.ts`] =
      entry(
        context === 'identity-access' && layer === 'application' ? 95 : 100,
        100,
      );
  }
  summary['D:\\repo\\src\\contexts\\governance\\domain\\index.ts'] =
    entry(50, 100);
  summary['D:\\repo\\src\\contexts\\governance\\application\\index.ts'] =
    entry(50, 100);
  summary['D:\\repo\\src\\contexts\\module-catalog\\domain\\index.ts'] =
    entry(50, 100);
  summary['D:\\repo\\src\\contexts\\module-catalog\\application\\index.ts'] =
    entry(50, 100);
  summary['D:\\repo\\src\\shared\\domain\\index.ts'] = entry(100, 100);
  summary['D:\\repo\\src\\shared\\application\\index.ts'] = entry(100, 100);
  summary['D:\\repo\\src\\unclassified\\infrastructure\\index.ts'] =
    entry(100, 100);
  summary['D:\\repo\\src\\unclassified\\presentation\\index.ts'] =
    entry(100, 100);
  summary['D:\\repo\\packages\\extension-sdk\\fixture.ts'] = entry(100, 100);
  return summary;
}

describe('coverage scope manifest', () => {
  it('C81 includes identity-access security files in critical denominators', () => {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    expect(manifest.appliedCriticalBaseline).toContain(
      'identity-access:application',
    );
    expect(manifest.contextScopes).toContainEqual(
      expect.objectContaining({
        id: 'critical:identity-access:application',
        classification: 'critical',
        gating: true,
        threshold: 95,
      }),
    );
    const directory = fixture();
    const fixtureManifest = JSON.parse(
      readFileSync(
        join(directory, 'scripts/coverage-scopes.manifest.json'),
        'utf8',
      ),
    );
    fixtureManifest.contextScopes = fixtureManifest.contextScopes.filter(
      (scope: { id: string }) =>
        scope.id !== 'critical:identity-access:application',
    );
    writeFileSync(
      join(directory, 'scripts/coverage-scopes.manifest.json'),
      JSON.stringify(fixtureManifest),
    );
    expect(run(directory).output).toContain(
      'Applied critical baseline is not gating: identity-access:application',
    );

    const belowThreshold = fixture();
    const belowSummary = completeSummary();
    belowSummary[
      'D:\\repo\\src\\contexts\\identity-access\\application\\security\\session-token.ts'
    ] = entry(94, 100);
    belowSummary[
      'D:\\repo\\src\\contexts\\identity-access\\application\\index.ts'
    ] = entry(95, 100);
    writeFileSync(
      join(belowThreshold, 'coverage/coverage-summary.json'),
      JSON.stringify(belowSummary),
    );
    const below = run(belowThreshold);
    expect(below.status).not.toBe(0);
    expect(below.output).toMatch(
      /critical:identity-access:application:.*FAIL/,
    );

    const atThreshold = fixture();
    const passingSummary = completeSummary();
    passingSummary[
      'D:\\repo\\src\\contexts\\identity-access\\application\\security\\session-token.ts'
    ] = entry(95, 100);
    writeFileSync(
      join(atThreshold, 'coverage/coverage-summary.json'),
      JSON.stringify(passingSummary),
    );
    expect(run(atThreshold).status).toBe(0);
  });

  it('fails closed for a missing scope, a zero-denominator critical scope and a missing summary file', () => {
    const missingScope = fixture();
    const manifest = JSON.parse(
      readFileSync(
        join(missingScope, 'scripts/coverage-scopes.manifest.json'),
        'utf8',
      ),
    );
    manifest.contextScopes = manifest.contextScopes.filter(
      (scope: { id: string }) => scope.id !== 'critical:tenant:application',
    );
    writeFileSync(
      join(missingScope, 'scripts/coverage-scopes.manifest.json'),
      JSON.stringify(manifest),
    );
    expect(run(missingScope).status).not.toBe(0);

    const zero = fixture();
    expect(run(zero).output).toContain('zero denominator');

    const missingSummary = fixture();
    unlinkSync(join(missingSummary, 'coverage/coverage-summary.json'));
    expect(run(missingSummary).status).not.toBe(0);
  });

  it('rejects a threshold below the constitutional value', () => {
    const directory = fixture();
    const manifest = JSON.parse(
      readFileSync(
        join(directory, 'scripts/coverage-scopes.manifest.json'),
        'utf8',
      ),
    );
    manifest.contextScopes.find(
      (scope: { id: string }) =>
        scope.id === 'critical:tenant:application',
    ).threshold = 94.99;
    writeFileSync(
      join(directory, 'scripts/coverage-scopes.manifest.json'),
      JSON.stringify(manifest),
    );
    expect(run(directory).output).toContain(
      'Threshold below constitutional value: critical:tenant:application',
    );
  });

  it('rejects threshold lowering even when the critical id is renamed', () => {
    const directory = fixture();
    const manifest = JSON.parse(
      readFileSync(
        join(directory, 'scripts/coverage-scopes.manifest.json'),
        'utf8',
      ),
    );
    const scope = manifest.contextScopes.find(
      (candidate: { id: string }) =>
        candidate.id === 'critical:tenant:application',
    );
    scope.id = 'renamed:tenant:application';
    scope.threshold = 85;
    writeFileSync(
      join(directory, 'scripts/coverage-scopes.manifest.json'),
      JSON.stringify(manifest),
    );
    expect(run(directory).output).toContain(
      'Threshold below constitutional value: renamed:tenant:application',
    );
  });

  it('reports fail-closed manifest defects explicitly while remote CI remains blocked', () => {
    const missingScope = fixture();
    const missingManifest = JSON.parse(
      readFileSync(
        join(missingScope, 'scripts/coverage-scopes.manifest.json'),
        'utf8',
      ),
    );
    missingManifest.contextScopes = missingManifest.contextScopes.filter(
      (scope: { id: string }) =>
        scope.id !== 'critical:tenant:application',
    );
    writeFileSync(
      join(missingScope, 'scripts/coverage-scopes.manifest.json'),
      JSON.stringify(missingManifest),
    );
    expect(run(missingScope).output).toContain(
      'Applied critical baseline is not gating: tenant:application',
    );

    const absentWithFile = fixture();
    const summary = completeSummary();
    summary['D:\\repo\\src\\contexts\\audit\\domain\\unexpected.ts'] =
      entry(100, 100);
    writeFileSync(
      join(absentWithFile, 'coverage/coverage-summary.json'),
      JSON.stringify(summary),
    );
    expect(run(absentWithFile).output).toContain(
      'absent:audit:domain: absent scope now has files',
    );

    const reclassified = fixture();
    const reclassifiedManifest = JSON.parse(
      readFileSync(
        join(reclassified, 'scripts/coverage-scopes.manifest.json'),
        'utf8',
      ),
    );
    const baseline = reclassifiedManifest.contextScopes.find(
      (scope: { id: string }) =>
        scope.id === 'critical:tenant:application',
    );
    baseline.classification = 'pending-human';
    baseline.gating = false;
    writeFileSync(
      join(reclassified, 'scripts/coverage-scopes.manifest.json'),
      JSON.stringify(reclassifiedManifest),
    );
    expect(run(reclassified).output).toContain(
      'Applied critical baseline is not gating: tenant:application',
    );
  });

  it('rejects an unmapped measured file not listed in unmappedFiles', () => {
    const directory = fixture();
    writeFileSync(
      join(directory, 'coverage/coverage-summary.json'),
      JSON.stringify({
        'D:\\repo\\unknown\\orphan.ts': {
          lines: { covered: 1, total: 1 },
          branches: { covered: 1, total: 1 },
          functions: { covered: 1, total: 1 },
          statements: { covered: 1, total: 1 },
        },
      }),
    );
    expect(run(directory).output).toContain(
      'Unlisted unmapped measured file',
    );
  });

  it('keeps the thirteen-pair appliedCriticalBaseline critical and gating', () => {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    expect(manifest.appliedCriticalBaseline).toHaveLength(13);
    for (const pair of manifest.appliedCriticalBaseline) {
      const [context, layer] = pair.split(':');
      expect(manifest.contextScopes).toContainEqual(
        expect.objectContaining({
          id: `critical:${context}:${layer}`,
          classification: 'critical',
          gating: true,
        }),
      );
    }
  });
});
