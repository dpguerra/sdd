import { describe, expect, it } from 'vitest';
import {
  createApprovedInstallation,
  detectDependencyCycle,
  transitionModuleInstallation,
  validateModuleRemoval,
  validateEventUpgradeCompatibility,
  evaluateOptionalModuleFailure,
  reconcileRevokedSubmissionAvailability,
} from '../../../src/contexts/module-catalog/application/module-lifecycle';
import { enableTenantModule } from '../../../src/contexts/module-catalog/application/tenant-module-enablement';
import {
  extensionInfoCommand,
  extensionInstallCommand,
} from '../../../packages/cli/src/commands/extension/extension-commands';

describe('US5 install lifecycle', () => {
  const digest = 'a'.repeat(64);

  it('T103 computes installed status and CLI instructions without artifact download', () => {
    const entry = extensionInfoCommand({
      id: 'analytics',
      currentVersion: '2.1.0',
      description: 'Analytics',
      requirements: ['event-contract'],
      documentationReference: 'docs:analytics',
      status: 'installed',
      downloadInstructions: 'sdd-cli extension:download analytics@2.1.0',
    });
    expect(entry.status).toBe('installed');
    expect(entry.downloadInstructions).toBe(
      'sdd-cli extension:download analytics@2.1.0',
    );
    expect(entry.downloadInstructions).not.toContain('PLAINTEXT-SECRET-7f3a');
  });

  it('T103 rejects missing installation instructions for an advertised download', () => {
    expect(() =>
      extensionInfoCommand({
        id: 'analytics',
        currentVersion: '2.1.0',
        description: 'Analytics',
        requirements: [],
        documentationReference: 'docs:analytics',
        status: 'published',
        downloadInstructions: '',
      }),
    ).toThrow();
  });

  it('requires approved digest and resolved compatible dependencies', () => {
    const installation = createApprovedInstallation({
      id: 'installation-a',
      moduleId: 'analytics',
      approvedArtifactDigest: digest,
      now: '2026-11-27T00:00:00Z',
      dependencies: [],
    });
    expect(installation.status).toBe('pending');
    expect(
      extensionInstallCommand({
        entry: {
          id: 'analytics',
          currentVersion: '2.1.0',
          description: 'Analytics',
          requirements: [],
          documentationReference: 'docs:analytics',
        },
        approvedArtifactDigest: digest,
        dependenciesResolved: true,
      }).outcome,
    ).toBe('installed');
  });

  it('rejects dependency cycles and digest mismatch', () => {
    expect(
      detectDependencyCycle('analytics', [
        {
          moduleId: 'analytics',
          versionConstraint: '>=1',
          approvedArtifactDigest: digest,
        },
      ]),
    ).toBe(true);
    const installation = createApprovedInstallation({
      id: 'installation-a',
      moduleId: 'analytics',
      approvedArtifactDigest: digest,
      now: '2026-11-27T00:00:00Z',
      dependencies: [],
    });
    expect(() =>
      transitionModuleInstallation(
        installation,
        'active',
        '2026-11-27T00:01:00Z',
        'b'.repeat(64),
      ),
    ).toThrow();
  });

  it('contains failed modules and preserves tenant enablement isolation', () => {
    const installation = createApprovedInstallation({
      id: 'installation-a',
      moduleId: 'analytics',
      approvedArtifactDigest: digest,
      now: '2026-11-27T00:00:00Z',
      dependencies: [],
    });
    expect(
      transitionModuleInstallation(
        installation,
        'failed',
        '2026-11-27T00:01:00Z',
        digest,
        'startup validation failed',
      ).status,
    ).toBe('failed');
    expect(
      enableTenantModule({
        actorTenantId: 'tenant-a',
        targetTenantId: 'tenant-a',
        moduleInstallationId: 'installation-a',
        now: '2026-11-27T00:02:00Z',
      }).status,
    ).toBe('active');
    expect(() =>
      enableTenantModule({
        actorTenantId: 'tenant-a',
        targetTenantId: 'tenant-b',
        moduleInstallationId: 'installation-a',
        now: '2026-11-27T00:02:00Z',
      }),
    ).toThrow();
  });

  it('keeps removal pending until assigned deliveries are resolved', () => {
    expect(
      validateModuleRemoval([
        {
          eventId: 'event-a',
          subscriberModuleId: 'analytics',
          status: 'pending',
        },
      ]),
    ).toBe('pending');
    expect(validateModuleRemoval([])).toBe('removable');
  });

  it('rejects incompatible upgrades before activation', () => {
    expect(validateEventUpgradeCompatibility(['2.0.0'], ['1.0.0'], 1)).toBe(
      false,
    );
    expect(
      validateEventUpgradeCompatibility(['1.0.0', '2.0.0'], ['1.0.0'], 1),
    ).toBe(true);
  });

  it('unavailability contains the failed optional module and dependents', () => {
    const graph = {
      core: [],
      'optional-a': [],
      'dependent-b': ['optional-a'],
      'dependent-c': ['dependent-b'],
      unrelated: [],
    };
    expect(evaluateOptionalModuleFailure('optional-a', graph)).toEqual([
      'dependent-b',
      'dependent-c',
      'optional-a',
    ]);
    expect(evaluateOptionalModuleFailure('unrelated', graph)).toEqual([
      'unrelated',
    ]);
    expect(() => evaluateOptionalModuleFailure('unknown', graph)).toThrow(
      /Unknown failed module id/,
    );
  });

  it('revocation remains pending while governed deliveries require draining', () => {
    expect(
      reconcileRevokedSubmissionAvailability([
        {
          eventId: 'event-a',
          subscriberModuleId: 'analytics',
          status: 'pending',
        },
      ]),
    ).toBe('pending-drain');
    expect(reconcileRevokedSubmissionAvailability([])).toBe('withdrawn');
  });
});
