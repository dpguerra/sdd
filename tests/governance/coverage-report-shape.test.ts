import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';

const root = resolve(__dirname, '../..');

it('C85 reports id, files, covered, total, metric, threshold and passed for every scope', () => {
  const directory = join(tmpdir(), `r6e-report-${crypto.randomUUID()}`);
  mkdirSync(join(directory, 'scripts'), { recursive: true });
  mkdirSync(join(directory, 'coverage'), { recursive: true });
  cpSync(
    join(root, 'scripts/write-real-coverage-report.mjs'),
    join(directory, 'scripts/write-real-coverage-report.mjs'),
  );
  cpSync(
    join(root, 'scripts/coverage-scopes.manifest.json'),
    join(directory, 'scripts/coverage-scopes.manifest.json'),
  );
  writeFileSync(
    join(directory, 'coverage/coverage-summary.json'),
    JSON.stringify({
      'D:\\repo\\src\\contexts\\tenant\\application\\tenant.ts': {
        lines: { covered: 95, total: 100 },
        branches: { covered: 90, total: 100 },
        functions: { covered: 10, total: 10 },
        statements: { covered: 95, total: 100 },
      },
    }),
  );
  execFileSync(
    process.execPath,
    ['scripts/write-real-coverage-report.mjs'],
    { cwd: directory, stdio: 'pipe' },
  );
  const report = JSON.parse(
    readFileSync(
      join(directory, 'evidence/reports/coverage-report.json'),
      'utf8',
    ),
  );
  expect(report.scopes.length).toBeGreaterThan(20);
  for (const scope of report.scopes) {
    expect(scope).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        files: expect.any(Array),
        covered: expect.any(Number),
        total: expect.any(Number),
        metric: 'lines (provisional)',
        passed: expect.any(Boolean),
      }),
    );
    expect(scope).toHaveProperty('threshold');
    expect(scope).toHaveProperty('classification');
    expect(scope).toHaveProperty('gating');
  }
  expect(report.criticalSubsetAuthority).toBe(
    'ADR-001-critical-scope (PROPOSED); no recorded owner approval',
  );
});
