import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { certifyModuleEvolution } from '../../../src/contexts/governance/application/module-evolution-certification';

describe('T153 bounded Core source-change certification', () => {
  it('accepts compliant evolution without Core source edits and rejects incompatible fixtures', () => {
    expect(certifyModuleEvolution({
      moduleId: 'module-a',
      declaredStandardsVersion: '2.0.0',
      compatible: true,
      coreSourceModified: false,
      foreignPersistenceDependency: false,
      secretMarker: null,
    })).toBe('accepted');
    expect(certifyModuleEvolution({
      moduleId: 'module-b',
      declaredStandardsVersion: '2.0.0',
      compatible: false,
      coreSourceModified: false,
      foreignPersistenceDependency: false,
      secretMarker: null,
    })).toBe('rejected');
  });

  it('detects forbidden hard-coded allowlist or Core source mutation evidence', () => {
    const catalog = readFileSync(
      'src/contexts/module-catalog/application/catalog-queries.ts',
      'utf8',
    );
    expect(catalog).not.toContain('moduleAllowlist');
  });
});
