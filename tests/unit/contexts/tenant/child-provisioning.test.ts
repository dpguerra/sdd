import { describe, expect, it } from 'vitest';
import {
  ChildProvisioningRequestRecord,
  ChildProvisioningStore,
  closeChildProvisioning,
  submitChildProvisioning,
  withdrawChildProvisioning,
} from '../../../../src/contexts/tenant/application/request-child-provisioning';
import { RequestContext } from '../../../../src/shared/application/security/request-context';

const context: RequestContext = {
  principal: { principalId: 'tenant-admin', sessionId: 'session' },
  scope: { kind: 'tenant', tenantId: 'parent' },
  correlationId: 'correlation',
};

function store(): ChildProvisioningStore {
  const records = new Map<string, ChildProvisioningRequestRecord>();
  return {
    submit: async (record) => {
      for (const current of records.values()) {
        if (
          current.requesterUserId === record.requesterUserId &&
          current.parentTenantId === record.parentTenantId &&
          current.idempotencyKey === record.idempotencyKey
        ) {
          return current.idempotencyIdentity === record.idempotencyIdentity
            ? { outcome: 'replay', record: current }
            : { outcome: 'conflict', fingerprint: current.idempotencyIdentity };
        }
      }
      records.set(record.requestId, record);
      return { outcome: 'accepted', record };
    },
    load: async (requestId) => records.get(requestId) ?? null,
    close: async (requestId, expectedVersion, closed) => {
      const current = records.get(requestId);
      if (current === undefined) return { outcome: 'wrong_state' };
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
}

describe('ChildProvisioningRequest application capability', () => {
  it('records intent without tenant creation authority and exact-replays it', async () => {
    const persistence = store();
    const authority = { authorize: async () => true };
    const intent = {
      proposedName: 'Child',
      proposedSlug: 'child',
      idempotencyKey: 'idem',
    };
    const accepted = await submitChildProvisioning(
      context,
      intent,
      authority,
      persistence,
      { now: () => '2026-11-27T00:00:00Z' },
    );
    const replay = await submitChildProvisioning(
      context,
      intent,
      authority,
      persistence,
      { now: () => '2026-11-27T00:01:00Z' },
    );
    expect(replay.requestId).toBe(accepted.requestId);
    expect(replay.creationAuthorized).toBe(false);
  });

  it('conflicts on materially different idempotency reuse', async () => {
    const persistence = store();
    const authority = { authorize: async () => true };
    await submitChildProvisioning(
      context,
      { proposedName: 'Child', proposedSlug: 'child', idempotencyKey: 'idem' },
      authority,
      persistence,
      { now: () => '2026-11-27T00:00:00Z' },
    );
    await expect(
      submitChildProvisioning(
        context,
        {
          proposedName: 'Other',
          proposedSlug: 'other',
          idempotencyKey: 'idem',
        },
        authority,
        persistence,
        { now: () => '2026-11-27T00:01:00Z' },
      ),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
  });

  it('allows withdrawal only with current requester authority', async () => {
    const persistence = store();
    const authority = { authorize: async () => true };
    const accepted = await submitChildProvisioning(
      context,
      { proposedName: 'Child', proposedSlug: 'child', idempotencyKey: 'idem' },
      authority,
      persistence,
      { now: () => '2026-11-27T00:00:00Z' },
    );
    const withdrawn = await withdrawChildProvisioning(
      context,
      accepted.requestId,
      authority,
      persistence,
      { now: () => '2026-11-27T00:02:00Z' },
    );
    expect(withdrawn.status).toBe('closed');
    expect(withdrawn.closureOutcome).toBe('withdrawn');
  });

  it('requires evidence for fulfilled and yields one terminal outcome', async () => {
    const persistence = store();
    const authority = { authorize: async () => true };
    const accepted = await submitChildProvisioning(
      context,
      { proposedName: 'Child', proposedSlug: 'child', idempotencyKey: 'idem' },
      authority,
      persistence,
      { now: () => '2026-11-27T00:00:00Z' },
    );
    await expect(
      closeChildProvisioning(
        context,
        accepted.requestId,
        'fulfilled',
        {
          kind: 'not_approved',
          authorityReference: 'wrong-evidence',
        },
        authority,
        persistence,
        { now: () => '2026-11-27T00:03:00Z' },
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await expect(
      closeChildProvisioning(
        context,
        accepted.requestId,
        'not_approved',
        { kind: 'not_approved', authorityReference: 'authority' },
        authority,
        persistence,
        { now: () => '2026-11-27T00:03:00Z' },
      ),
    ).resolves.toMatchObject({
      status: 'closed',
      closureOutcome: 'not_approved',
    });
  });
});
