import { describe, expect, it } from 'vitest';
import { deriveProjection } from '../../../packages/extension-sdk/src/scaffold/templates/derived-projection';
import { messagingOwnership } from '../../../packages/extension-sdk/src/scaffold/templates/messaging-ownership';
import { certifyCopyProtection } from '../../../src/contexts/governance/application/persistence-safety-certification';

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
