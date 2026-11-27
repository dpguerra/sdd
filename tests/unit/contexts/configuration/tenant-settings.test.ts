import { describe, expect, it } from 'vitest';
import {
  ConfigurationCandidate,
  resolveEffectiveTenantValue,
} from '../../../../src/contexts/configuration/application/tenant-settings';

const scope = { kind: 'tenant', tenantId: 'tenant-a' } as const;
const candidate: ConfigurationCandidate = {
  key: 'theme',
  source: 'database',
  scope: { kind: 'global' },
  content: { kind: 'value', value: 'global' },
};

describe('effective tenant configuration', () => {
  it('applies source priority before scope specificity', () => {
    const result = resolveEffectiveTenantValue(scope, 'theme', 'module-a', [
      { ...candidate, source: 'environment' },
      {
        ...candidate,
        scope: { kind: 'module', tenantId: 'tenant-a', moduleId: 'module-a' },
        content: { kind: 'value', value: 'module' },
      },
    ]);
    expect(result?.content).toEqual({ kind: 'value', value: 'global' });
  });

  it('selects the most specific applicable scope without leaking another tenant', () => {
    const result = resolveEffectiveTenantValue(scope, 'theme', 'module-a', [
      candidate,
      {
        ...candidate,
        scope: { kind: 'tenant', tenantId: 'tenant-a' },
        content: { kind: 'value', value: 'tenant' },
      },
      {
        ...candidate,
        scope: { kind: 'module', tenantId: 'tenant-b', moduleId: 'module-a' },
        content: { kind: 'value', value: 'other-tenant' },
      },
    ]);
    expect(result?.content).toEqual({ kind: 'value', value: 'tenant' });
    expect(
      resolveEffectiveTenantValue(scope, 'missing', null, [candidate]),
    ).toBeNull();
  });

  it('fails closed on ambiguous effective candidates', () => {
    expect(() =>
      resolveEffectiveTenantValue(scope, 'theme', null, [
        candidate,
        { ...candidate, content: { kind: 'value', value: 'duplicate' } },
      ]),
    ).toThrow(/ambiguous/i);
  });

  it('does not make the result depend on duplicate lower-priority values', () => {
    const higher = { ...candidate, source: 'environment' } as const;
    for (const entries of [
      [candidate, candidate, higher],
      [higher, candidate, candidate],
    ]) {
      expect(
        resolveEffectiveTenantValue(scope, 'theme', null, entries),
      ).toEqual(higher);
    }
  });

  it('rejects candidates with an unrecognized source', () => {
    expect(() =>
      Reflect.apply(resolveEffectiveTenantValue, undefined, [
        scope,
        'theme',
        null,
        [{ ...candidate, source: 'untrusted' }],
      ]),
    ).toThrow(/invalid effective configuration/i);
  });
});
