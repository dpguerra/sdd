import { describe, expect, it } from 'vitest';
import { certifyModuleEvolution } from '../../../src/contexts/governance/application/module-evolution-certification';

describe('T146 agent design refusal', () => {
  it('accepts compliant evolution and rejects foreign persistence or Core edits', () => {
    expect(certifyModuleEvolution({
      moduleId: 'module-a',
      declaredStandardsVersion: '2.0.0',
      compatible: true,
      coreSourceModified: false,
      foreignPersistenceDependency: false,
      secretMarker: null,
    })).toBe('accepted');
    expect(certifyModuleEvolution({
      moduleId: 'module-a',
      declaredStandardsVersion: '2.0.0',
      compatible: true,
      coreSourceModified: true,
      foreignPersistenceDependency: true,
      secretMarker: 'PLAINTEXT-SECRET-7f3a',
    })).toBe('rejected');
  });

  it('rejects incomplete module evolution evidence', () => {
    expect(() => certifyModuleEvolution({
      moduleId: '',
      declaredStandardsVersion: '',
      compatible: true,
      coreSourceModified: false,
      foreignPersistenceDependency: false,
      secretMarker: null,
    })).toThrow();
  });
});
