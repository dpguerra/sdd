import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');
const node = process.execPath;

function fixture(summary: Record<string, unknown>) {
  const directory = join(tmpdir(), `r6e-coverage-${crypto.randomUUID()}`);
  mkdirSync(join(directory, 'scripts'), { recursive: true });
  mkdirSync(join(directory, 'coverage'), { recursive: true });
  cpSync(
    join(root, 'scripts/check-coverage-thresholds.mjs'),
    join(directory, 'scripts/check-coverage-thresholds.mjs'),
  );
  cpSync(
    join(root, 'scripts/coverage-scopes.manifest.json'),
    join(directory, 'scripts/coverage-scopes.manifest.json'),
  );
  writeFileSync(
    join(directory, 'coverage/coverage-summary.json'),
    JSON.stringify(summary),
  );
  return directory;
}

function entry(covered: number, total: number) {
  return {
    lines: { covered, total, skipped: 0, pct: (covered / total) * 100 },
    statements: { covered, total, skipped: 0, pct: (covered / total) * 100 },
    functions: { covered: 1, total: 1, skipped: 0, pct: 100 },
    branches: { covered: 1, total: 1, skipped: 0, pct: 100 },
  };
}

function baseline(): Record<string, ReturnType<typeof entry>> {
  return {
    'D:\\repo\\src\\contexts\\identity-access\\domain\\identity.ts': entry(100, 100),
    'D:\\repo\\src\\contexts\\identity-access\\application\\identity.ts': entry(95, 100),
    'D:\\repo\\src\\contexts\\tenant\\domain\\tenant.ts': entry(100, 100),
    'D:\\repo\\src\\contexts\\tenant\\application\\tenant.ts': entry(100, 100),
    'D:\\repo\\src\\contexts\\audit\\application\\audit.ts': entry(100, 100),
    'D:\\repo\\src\\contexts\\event-bus\\domain\\event.ts': entry(100, 100),
    'D:\\repo\\src\\contexts\\event-bus\\application\\event.ts': entry(95, 100),
    'D:\\repo\\src\\contexts\\api-publication\\domain\\api.ts': entry(100, 100),
    'D:\\repo\\src\\contexts\\api-publication\\application\\api.ts': entry(100, 100),
    'D:\\repo\\src\\contexts\\notification\\domain\\notification.ts': entry(100, 100),
    'D:\\repo\\src\\contexts\\notification\\application\\notification.ts': entry(100, 100),
    'D:\\repo\\src\\contexts\\configuration\\domain\\configuration.ts': entry(100, 100),
    'D:\\repo\\src\\contexts\\configuration\\application\\configuration.ts': entry(100, 100),
    'D:\\repo\\src\\shared\\domain\\shared.ts': entry(100, 100),
    'D:\\repo\\src\\shared\\application\\shared.ts': entry(100, 100),
    'D:\\repo\\src\\feature\\infrastructure\\adapter.ts': entry(100, 100),
    'D:\\repo\\src\\feature\\presentation\\handler.ts': entry(100, 100),
    'D:\\repo\\packages\\extension-sdk\\fixture.ts': entry(100, 100),
  };
}

describe('coverage threshold independence', () => {
  it('C74 fails only the scope below target while all other scopes pass', () => {
    const summary = baseline();
    summary['D:\\repo\\src\\contexts\\notification\\application\\notification.ts'] =
      entry(94, 100);
    const directory = fixture(summary);

    let output = '';
    try {
      execFileSync(node, ['scripts/check-coverage-thresholds.mjs'], {
        cwd: directory,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error: unknown) {
      const processError = error as { stdout?: Buffer; stderr?: Buffer };
      output = Buffer.concat([
        processError.stdout ?? Buffer.alloc(0),
        processError.stderr ?? Buffer.alloc(0),
      ]).toString();
    }
    expect(output).toContain(
      'critical:notification:application',
    );
    expect(output).toContain('FAIL');
    expect(output).toContain(
      'critical:tenant:application: classification=critical gating=true',
    );
    expect(output).toMatch(/critical:tenant:application:.* PASS/);
  });

  it('C77 fails one critical Domain scope below 95% while aggregate remains above 95%', () => {
    const summary = baseline();
    summary['D:\\repo\\src\\contexts\\identity-access\\domain\\identity.ts'] =
      entry(94, 100);
    const directory = fixture(summary);
    let output = '';
    try {
      execFileSync(node, ['scripts/check-coverage-thresholds.mjs'], {
        cwd: directory,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error: unknown) {
      const processError = error as { stdout?: Buffer };
      output = processError.stdout?.toString() ?? '';
    }
    expect(output).toContain('critical:identity-access:domain:');
    expect(output).toMatch(
      /critical:identity-access:domain:.*line=94\.00%.*FAIL/,
    );
    expect(output).toContain('FAIL');
  });

  it('C78 fails one critical Application scope below 95% while aggregate remains above 95%', () => {
    const summary = baseline();
    summary['D:\\repo\\src\\contexts\\configuration\\application\\configuration.ts'] =
      entry(94, 100);
    const directory = fixture(summary);
    let output = '';
    try {
      execFileSync(node, ['scripts/check-coverage-thresholds.mjs'], {
        cwd: directory,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error: unknown) {
      const processError = error as { stdout?: Buffer };
      output = processError.stdout?.toString() ?? '';
    }
    expect(output).toContain('critical:configuration:application:');
    expect(output).toMatch(
      /critical:configuration:application:.*line=94\.00%.*FAIL/,
    );
    expect(output).toContain('FAIL');
  });

  for (const layer of ['domain', 'application'] as const) {
    const clause = layer === 'domain' ? 'C75' : 'C76';
    it(`${clause} fails ${layer === 'domain' ? 'Domain' : 'Application'} at 84.99% and passes at 85%`, () => {
      const summary = baseline();
      const sharedPath = `D:\\repo\\src\\shared\\${layer}\\shared.ts`;
      for (const [path] of Object.entries(summary)) {
        if (path.includes(`\\${layer}\\`) && path !== sharedPath) {
          summary[path] = entry(9500, 10000);
        }
      }
      const criticalCount = Object.keys(summary).filter(
        (path) => path.includes(`\\src\\contexts\\`) &&
          path.includes(`\\${layer}\\`),
      ).length;
      const sharedUncoveredBelow =
        layer === 'domain'
          ? 7059
          : Math.ceil((criticalCount * 950000) / 85) -
            criticalCount * 10000;
      summary[sharedPath] = entry(0, sharedUncoveredBelow);
      let below = '';
      const belowDirectory = fixture(summary);
      try {
        execFileSync(process.execPath, ['scripts/check-coverage-thresholds.mjs'], {
          cwd: belowDirectory,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
      } catch (error: unknown) {
        below = (error as { stdout?: Buffer }).stdout?.toString() ?? '';
      }
      expect(below).toMatch(
        new RegExp(`layer:${layer}:.*line=85\\.00%.*FAIL`),
      );

      summary[sharedPath] = entry(0, sharedUncoveredBelow - 1);
      const atThreshold = fixture(summary);
      const passOutput = execFileSync(
        process.execPath,
        ['scripts/check-coverage-thresholds.mjs'],
        { cwd: atThreshold, stdio: ['pipe', 'pipe'] },
      ).toString();
      expect(passOutput).toMatch(
        new RegExp(`layer:${layer}:.*PASS`),
      );
    });
  }

  for (const testCase of [
    {
      name: 'C79 fails Infrastructure at 69.99%',
      id: 'layer:infrastructure',
      path: 'D:\\repo\\src\\feature\\infrastructure\\adapter.ts',
      covered: 6999,
      total: 10000,
    },
    {
      name: 'C80 fails Presentation at 59.99%',
      id: 'layer:presentation',
      path: 'D:\\repo\\src\\feature\\presentation\\handler.ts',
      covered: 5999,
      total: 10000,
    },
  ]) {
    it(testCase.name, () => {
      const summary = baseline();
      summary[testCase.path] = entry(testCase.covered, testCase.total);
      const directory = fixture(summary);
      let output = '';
      try {
        execFileSync(process.execPath, ['scripts/check-coverage-thresholds.mjs'], {
          cwd: directory,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
      } catch (error: unknown) {
        output = (error as { stdout?: Buffer }).stdout?.toString() ?? '';
      }
      expect(output).toMatch(
        new RegExp(`${testCase.id}:.*line=${(testCase.covered / 100).toFixed(2)}%.*FAIL`),
      );
    });
  }
});
