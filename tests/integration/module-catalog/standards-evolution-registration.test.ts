import { describe, expect, it } from 'vitest';
import { certifyModuleEvolution } from '../../../src/contexts/governance/application/module-evolution-certification';

describe('T147 functional standards evolution', () => {
  it('keeps representative compliant modules usable and rejects incompatible evolution', () => {
    for (let index = 1; index <= 10; index += 1) {
      expect(certifyModuleEvolution({
        moduleId: `module-${index}`,
        declaredStandardsVersion: '2.0.0',
        compatible: true,
        coreSourceModified: false,
        foreignPersistenceDependency: false,
        secretMarker: null,
      })).toBe('accepted');
    }
    expect(certifyModuleEvolution({
      moduleId: 'incompatible-module',
      declaredStandardsVersion: '2.0.0',
      compatible: false,
      coreSourceModified: false,
      foreignPersistenceDependency: false,
      secretMarker: null,
    })).toBe('rejected');
  });

  it('rejects evolution with foreign persistence or secret marker evidence', () => {
    expect(certifyModuleEvolution({
      moduleId: 'module-b',
      declaredStandardsVersion: '2.0.0',
      compatible: true,
      coreSourceModified: false,
      foreignPersistenceDependency: true,
      secretMarker: null,
    })).toBe('rejected');
  });
});
