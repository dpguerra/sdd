import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const manifest = JSON.parse(
  readFileSync(
    resolve('scripts/coverage-scopes.manifest.json'),
    'utf8',
  ),
);

describe('coverage threshold scope constraints', () => {
  it('C82 defines no 95% scope matching security paths outside critical scopes', () => {
    const gating95 = manifest.contextScopes.filter(
      (scope: { gating: boolean; threshold: number }) =>
        scope.gating === true && scope.threshold === 95,
    );
    expect(gating95.every((scope: { path: string }) =>
      scope.path.startsWith('src/contexts/')
    )).toBe(true);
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

  it('C89 defines no threshold keyed by test type', () => {
    const entries = [
      ...manifest.generalScopes,
      ...manifest.contextScopes,
      ...manifest.sharedScopes,
    ];
    expect(entries.some((scope: { testType?: string }) =>
      'testType' in scope
    )).toBe(false);
  });
});
