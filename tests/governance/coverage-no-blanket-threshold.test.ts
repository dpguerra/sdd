import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');
const manifestPath = join(root, 'scripts/coverage-scopes.manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const testTypes = [
  'unit',
  'integration',
  'e2e',
  'contract',
  'architecture',
  'security',
  'authorization',
  'notification',
  'module-certification',
  'recovery',
  'migration',
];

function thresholdByTestType(path: string) {
  const text = readFileSync(path, 'utf8');
  const findings: string[] = [];
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    const normalized = line.toLowerCase();
    const hasPercentage =
      /\b(?:60|70|85|95)\s*%/.test(normalized) ||
      /threshold\s*[:=]\s*(?:60|70|85|95)\b/.test(normalized);
    if (
      hasPercentage &&
      testTypes.some((type) =>
        new RegExp(`\\b${type.replaceAll('-', '[- ]')}\\b`).test(normalized),
      )
    ) {
      findings.push(`${basename(path)}:${index + 1}: ${line.trim()}`);
    }
  }
  return findings;
}

function coverageConfigurationFiles(directory = root) {
  return [
    join(directory, 'package.json'),
    join(directory, 'scripts/check-coverage-thresholds.mjs'),
    join(directory, 'scripts/write-real-coverage-report.mjs'),
    join(directory, 'scripts/run-coverage-tests.ps1'),
    join(directory, 'scripts/coverage-scopes.manifest.json'),
  ];
}

describe('coverage threshold scope constraints', () => {
  it('C82 defines no 95% scope matching security paths outside critical scopes', () => {
    const gating95 = manifest.contextScopes.filter(
      (scope: { gating: boolean; threshold: number }) =>
        scope.gating === true && scope.threshold === 95,
    );
    expect(
      gating95.every((scope: { path: string }) =>
        scope.path.startsWith('src/contexts/'),
      ),
    ).toBe(true);
    expect(manifest.sharedScopes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'shared:application',
          gating: false,
        }),
      ]),
    );
    expect(
      gating95.filter(
        (scope: { classification: string }) =>
          scope.classification !== 'critical',
      ),
    ).toEqual([]);
  });

  it('C89 defines no threshold keyed by test suite type in versioned coverage configuration', () => {
    const findings = coverageConfigurationFiles().flatMap(
      thresholdByTestType,
    );
    expect(findings).toEqual([]);

    const directory = join(tmpdir(), `r6e-suite-threshold-${crypto.randomUUID()}`);
    mkdirSync(join(directory, 'scripts'), { recursive: true });
    for (const path of coverageConfigurationFiles()) {
      const relative = path.slice(root.length + 1).replaceAll('\\', '/');
      const target = join(directory, relative);
      mkdirSync(resolve(target, '..'), { recursive: true });
      cpSync(path, target);
    }
    const manifestCopy = join(
      directory,
      'scripts/coverage-scopes.manifest.json',
    );
    const original = JSON.parse(readFileSync(manifestCopy, 'utf8'));
    original.integrationCoverageThreshold = 95;
    writeFileSync(manifestCopy, JSON.stringify(original));
    expect(
      coverageConfigurationFiles(directory).flatMap(thresholdByTestType),
    ).toContainEqual(
      expect.stringMatching(/integrationCoverageThreshold.*95/),
    );
  });
});
