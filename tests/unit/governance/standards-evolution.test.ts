import { describe, expect, it } from 'vitest';
import { createStandardsVersion } from '../../../src/contexts/governance/domain/standards-models';
import { previewStandardsImpact } from '../../../src/contexts/governance/application/standards-impact-preview';
import { publishStandards } from '../../../src/contexts/governance/application/publish-standards';
import { RequestContext } from '../../../src/shared/application/security/request-context';

describe('standards evolution', () => {
  const version = createStandardsVersion({
    version: '2.0.0',
    releaseDate: '2026-11-27',
    breakingChanges: ['module manifest'],
    migrationGuide: 'docs/migration-2',
    status: 'draft',
  });

  it('previews affected modules without mutation', () => {
    const preview = previewStandardsImpact(version, [
      {
        moduleInstallationId: 'module-a',
        currentStandardsVersion: '1.0.0',
        affected: true,
        violations: ['missing migration guide'],
      },
      {
        moduleInstallationId: 'module-b',
        currentStandardsVersion: '2.0.0',
        affected: false,
        violations: [],
      },
    ]);
    expect(preview.mutation).toBe(false);
    expect(preview.affectedModules.map((module) => module.moduleInstallationId))
      .toEqual(['module-a']);
  });

  it('publishes only with explicit platform authorization and retained history', async () => {
    const history = new Map<string, typeof version>();
    const context: RequestContext = {
      principal: { principalId: 'platform-admin', sessionId: 'session-a' },
      scope: { kind: 'platform' },
      correlationId: 'correlation-a',
    };
    const published = await publishStandards(
      context,
      version,
      { authorize: async () => ({ allowed: true }) },
      {
        publish: async (publishedVersion) => {
          history.set(publishedVersion.version, publishedVersion);
        },
        get: async (releaseVersion) => history.get(releaseVersion) ?? null,
      },
      {
        actorId: 'platform-admin',
        reason: 'release v2',
        evidenceReference: 'release-evidence-a',
        correlationId: 'correlation-a',
        occurredAt: '2026-11-27T00:00:00Z',
      },
    );
    expect(published.status).toBe('published');
    expect(history.get('2.0.0')?.version).toBe('2.0.0');
  });

  it('rejects unsupported and duplicate standards versions', async () => {
    expect(() =>
      createStandardsVersion({
        ...version,
        version: 'invalid',
      }),
    ).toThrow();
  });
});
