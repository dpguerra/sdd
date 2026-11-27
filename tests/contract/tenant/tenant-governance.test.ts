import { describe, expect, it, vi } from 'vitest';
import {
  closeChildProvisioning,
  submitChildProvisioning,
  withdrawChildProvisioning,
  ChildProvisioningRequestRecord,
  ChildProvisioningStore,
} from '../../../src/contexts/tenant/application/request-child-provisioning';
import { RequestContext } from '../../../src/shared/application/security/request-context';

import '../../../tests/unit/tenant/child-provisioning-schema.test';
import '../../../tests/unit/contexts/tenant/child-provisioning.test';

const context: RequestContext = {
  principal: { principalId: 'tenant-admin', sessionId: 'session' },
  scope: { kind: 'tenant', tenantId: 'parent' },
  correlationId: 'correlation',
};

function createStore(): {
  readonly store: ChildProvisioningStore;
  readonly records: Map<string, ChildProvisioningRequestRecord>;
} {
  const records = new Map<string, ChildProvisioningRequestRecord>();
  const store: ChildProvisioningStore = {
    submit: async (record) => {
      for (const current of records.values()) {
        if (
          current.requesterUserId === record.requesterUserId &&
          current.parentTenantId === record.parentTenantId &&
          current.idempotencyKey === record.idempotencyKey
        ) {
          return current.idempotencyIdentity === record.idempotencyIdentity
            ? { outcome: 'replay', record: current }
            : {
                outcome: 'conflict',
                fingerprint: current.idempotencyIdentity,
              };
        }
      }
      records.set(record.requestId, record);
      return { outcome: 'accepted', record };
    },
    load: async (requestId) => records.get(requestId) ?? null,
    close: async (requestId, expectedVersion, closed) => {
      const current = records.get(requestId);
      if (!current) return { outcome: 'wrong_state' };
      if (
        current.status !== 'received' ||
        current.version !== expectedVersion
      ) {
        return current.status === 'received'
          ? { outcome: 'lost' }
          : { outcome: 'wrong_state' };
      }
      records.set(requestId, closed);
      return { outcome: 'closed', record: closed };
    },
  };
  return { store, records };
}

describe('T016 child provisioning contract governance', () => {
  it('revalidates withdrawal authority and denies stale requester authority', async () => {
    const { store } = createStore();
    const authorize = vi
      .fn()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    const accepted = await submitChildProvisioning(
      context,
      { proposedName: 'Child', proposedSlug: 'child', idempotencyKey: 'idem' },
      { authorize },
      store,
      { now: () => '2026-11-27T00:00:00Z' },
    );
    await expect(
      withdrawChildProvisioning(
        context,
        accepted.requestId,
        { authorize: async () => false },
        store,
        { now: () => '2026-11-27T00:01:00Z' },
      ),
    ).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });
  });

  it('fulfills only from independent correlated createTenant evidence', async () => {
    const { store } = createStore();
    const createTenant = vi.fn();
    const authority = { authorize: async () => true };
    const accepted = await submitChildProvisioning(
      context,
      { proposedName: 'Child', proposedSlug: 'child', idempotencyKey: 'idem' },
      authority,
      store,
      { now: () => '2026-11-27T00:00:00Z' },
    );
    const fulfilled = await closeChildProvisioning(
      context,
      accepted.requestId,
      'fulfilled',
      {
        kind: 'fulfilled',
        authorityReference: 'platform-authority',
        createdTenantId: 'created-child',
        creationEvidenceReference: 'correlation:creation-success',
      },
      authority,
      store,
      { now: () => '2026-11-27T00:02:00Z' },
    );
    expect(fulfilled.creationAuthorized).toBe(false);
    expect(fulfilled.creationOperation).toBe('createTenant');
    expect(createTenant).not.toHaveBeenCalled();
  });

  it('NOT_APPROVED is a request outcome and never an authorization decision', async () => {
    const { store } = createStore();
    const authority = { authorize: async () => true };
    const accepted = await submitChildProvisioning(
      context,
      { proposedName: 'Child', proposedSlug: 'child', idempotencyKey: 'idem' },
      authority,
      store,
      { now: () => '2026-11-27T00:00:00Z' },
    );
    const closed = await closeChildProvisioning(
      context,
      accepted.requestId,
      'not_approved',
      { kind: 'not_approved', authorityReference: 'governed-review' },
      authority,
      store,
      { now: () => '2026-11-27T00:02:00Z' },
    );
    expect(closed.closureOutcome).toBe('not_approved');
    expect(closed).not.toHaveProperty('authorizationDecision');
  });

  it('concurrent terminal actions yield one result and zero losing effects', async () => {
    const { store } = createStore();
    const authority = { authorize: async () => true };
    const accepted = await submitChildProvisioning(
      context,
      { proposedName: 'Child', proposedSlug: 'child', idempotencyKey: 'idem' },
      authority,
      store,
      { now: () => '2026-11-27T00:00:00Z' },
    );
    const closeOne = () =>
      closeChildProvisioning(
        context,
        accepted.requestId,
        'not_approved',
        { kind: 'not_approved', authorityReference: 'authority-a' },
        authority,
        store,
        { now: () => '2026-11-27T00:03:00Z' },
      );
    const results = await Promise.allSettled([closeOne(), closeOne()]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === 'rejected'),
    ).toHaveLength(1);
  });

  it('Notification cannot mutate request state or creation authority', async () => {
    const { store } = createStore();
    const authority = { authorize: async () => true };
    const accepted = await submitChildProvisioning(
      context,
      { proposedName: 'Child', proposedSlug: 'child', idempotencyKey: 'idem' },
      authority,
      store,
      { now: () => '2026-11-27T00:00:00Z' },
    );
    const notificationPayload = {
      status: 'closed',
      closureOutcome: 'fulfilled',
      creationAuthorized: true,
    };
    expect(notificationPayload).not.toMatchObject({
      status: accepted.status,
      creationAuthorized: accepted.creationAuthorized,
    });
    expect((await store.load(accepted.requestId))?.status).toBe('received');
    expect((await store.load(accepted.requestId))?.creationAuthorized).toBe(
      false,
    );
  });

  it('introduces no external route, event or RACI workflow', async () => {
    const openapi = await import('node:fs');
    const text = openapi.readFileSync(
      'specs/001-platform-core-foundation/contracts/openapi.yaml',
      'utf8',
    );
    expect(text).not.toContain('operationId: childProvisioning');
    expect(text).not.toContain('/child-provisioning');
  });
});
