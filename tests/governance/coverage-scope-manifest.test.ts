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
  });

  it('C86 exits non-zero for a missing scope, a zero-denominator critical scope and a missing summary file', () => {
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
