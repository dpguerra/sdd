import { describe, expect, it } from 'vitest';
import {
  enforceStandardsGrace,
  validateNewInstallationAgainstStandards,
} from '../../../src/contexts/governance/application/standards-lifecycle';
import { StandardsGrace } from '../../../src/contexts/governance/domain/standards-models';

const grace: StandardsGrace = {
  id: 'grace-a',
  standardsVersion: '2.0.0',
  startedAt: '2026-11-27T00:00:00Z',
  expiresAt: '2026-12-27T00:00:00Z',
  coveredInstallationIds: ['module-a'],
};

describe('standards grace lifecycle', () => {
  it('does not enforce new standards against existing installations during grace', () => {
    expect(
      validateNewInstallationAgainstStandards(
        '2026-11-26T00:00:00Z',
        grace,
        false,
      ),
    ).toBe(true);
  });

  it('rejects non-compliant new installations during grace', () => {
    expect(
      validateNewInstallationAgainstStandards(
        '2026-11-28T00:00:00Z',
        grace,
        false,
      ),
    ).toBe(false);
  });

  it('disables expired non-compliant modules and dependents but not core or unaffected modules', () => {
    expect(
      enforceStandardsGrace(
        '2026-12-28T00:00:00Z',
        grace,
        [
          {
            moduleInstallationId: 'core',
            installedAt: '2026-01-01T00:00:00Z',
            status: 'active',
            isCore: true,
            standardsGraceId: null,
            violatesCurrentStandards: true,
            dependencyModuleIds: [],
          },
          {
            moduleInstallationId: 'module-a',
            installedAt: '2026-11-20T00:00:00Z',
            status: 'active',
            isCore: false,
            standardsGraceId: 'grace-a',
            violatesCurrentStandards: true,
            dependencyModuleIds: [],
          },
          {
            moduleInstallationId: 'dependent-b',
            installedAt: '2026-11-20T00:00:00Z',
            status: 'active',
            isCore: false,
            standardsGraceId: null,
            violatesCurrentStandards: false,
            dependencyModuleIds: ['module-a'],
          },
          {
            moduleInstallationId: 'unrelated-c',
            installedAt: '2026-11-20T00:00:00Z',
            status: 'active',
            isCore: false,
            standardsGraceId: null,
            violatesCurrentStandards: false,
            dependencyModuleIds: [],
          },
        ],
      ),
    ).toEqual(['dependent-b', 'module-a']);
  });
});
