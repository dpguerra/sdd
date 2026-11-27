import { describe, expect, it } from 'vitest';
import {
  deriveProjection,
  evaluateProjectionDelivery,
} from '../../../packages/extension-sdk/src/scaffold/templates/derived-projection';
import { messagingOwnership } from '../../../packages/extension-sdk/src/scaffold/templates/messaging-ownership';
import type {
  PrivatePersistencePort,
  PrivatePersistenceRepository,
} from '../../../packages/extension-sdk/src/scaffold/templates/private-persistence.port';
import { certifyCopyProtection } from '../../../src/contexts/governance/application/persistence-safety-certification';
import { PRIVATE_PERSISTENCE_ADAPTER_CONTRACT } from '../../../packages/extension-sdk/src/scaffold/templates/private-persistence.adapter';

describe('US14 projections and copy controls', () => {
  it('creates tenant-aware derived projections without authority transfer', () => {
    const projection = deriveProjection({
      ownerModuleId: 'module-a',
      sourceModuleId: 'module-b',
      subscriptionId: 'subscription-a',
      tenantId: 'tenant-a',
      eventId: 'event-a',
      authoritative: false,
      duplicateSafe: true,
    });
    expect(projection).toMatchObject({
      ownerModuleId: 'module-a',
      sourceModuleId: 'module-b',
      tenantId: 'tenant-a',
      authoritative: false,
      duplicateSafe: true,
    });
  });

  it('rejects same-owner source transfer and duplicate projection authority', () => {
    expect(() =>
      deriveProjection({
        ownerModuleId: 'module-b',
        sourceModuleId: 'module-b',
        subscriptionId: 'subscription-b',
        tenantId: 'tenant-a',
        eventId: 'event-b',
        authoritative: false,
        duplicateSafe: true,
      }),
    ).toThrow();
  });

  it('keeps publisher Outbox and consumer Inbox owners distinct', () => {
    expect(messagingOwnership('module-b', 'module-a')).toEqual({
      outboxOwner: 'module-b',
      inboxOwner: 'module-a',
    });
  });

  it('defines replay-safe stale, incomplete, rebuild and incompatible projection behavior', () => {
    const base = {
      tenantId: 'tenant-a',
      eventTenantId: 'tenant-a',
      eventId: 'event-a',
      eventVersion: '1.0.0',
      supportedVersion: '1.0.0',
      duplicate: false,
      stale: false,
      incomplete: false,
      rebuildRequired: false,
    };
    expect(evaluateProjectionDelivery(base)).toBe('applied');
    expect(evaluateProjectionDelivery({ ...base, duplicate: true })).toBe(
      'duplicate',
    );
    expect(evaluateProjectionDelivery({ ...base, eventVersion: '2.0.0' })).toBe(
      'incompatible-version',
    );
    expect(evaluateProjectionDelivery({ ...base, stale: true })).toBe('stale');
    expect(evaluateProjectionDelivery({ ...base, incomplete: true })).toBe(
      'incomplete',
    );
    expect(evaluateProjectionDelivery({ ...base, rebuildRequired: true })).toBe(
      'rebuild-required',
    );
  });

  it('preserves extraction-neutral ownership across private state and messaging templates', () => {
    const owner: PrivatePersistencePort = {
      ownerModuleId: 'module-a',
      logicalBoundary: 'module-a-private',
      tenantScoped: true,
    };
    const repository: PrivatePersistenceRepository = {
      owner,
      findById: async () => null,
      save: async () => undefined,
    };
    const projection = deriveProjection({
      ownerModuleId: 'module-a',
      sourceModuleId: 'module-b',
      subscriptionId: 'subscription-a',
      tenantId: 'tenant-a',
      eventId: 'event-a',
      authoritative: false,
      duplicateSafe: true,
    });
    expect(repository.owner.logicalBoundary).toBe('module-a-private');
    expect(projection).not.toHaveProperty('host');
    expect(projection).not.toHaveProperty('port');
    expect(messagingOwnership('module-b', 'module-a')).toMatchObject({
      outboxOwner: 'module-b',
      inboxOwner: 'module-a',
    });
    expect(PRIVATE_PERSISTENCE_ADAPTER_CONTRACT).toMatchObject({
      implementationBlockedUntil: 'G-PERSIST-001/002',
      ownerOnly: true,
      migrationOwnerRequired: true,
    });
  });

  it('blocks production copy protection until G-PERSIST-005 is closed', () => {
    expect(() =>
      certifyCopyProtection({
        atRestProtection: 'DEFERRED',
        tenantIsolation: true,
        accessControl: true,
        classified: true,
      }),
    ).toThrow(/G-PERSIST-005/);
  });
});
