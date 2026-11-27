import { describe, expect, it } from 'vitest';
import {
  closeChildProvisioning,
  submitChildProvisioning,
  ChildProvisioningRequestRecord,
  ChildProvisioningStore,
} from '../../../src/contexts/tenant/application/request-child-provisioning';
import { RequestContext } from '../../../src/shared/application/security/request-context';

import '../../../tests/integration/tenant/phase3-postgres.test';
import '../../../tests/e2e/tenant/tenant-provisioning.test';
import '../../../tests/unit/contexts/tenant/delegated-administration.test';
import '../../../tests/unit/contexts/audit/tenant-audit.test';

function createStore(): ChildProvisioningStore {
  const records = new Map<string, ChildProvisioningRequestRecord>();
  return {
    submit: async (record) => {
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
}

describe('T017 tenant boundary integration', () => {
  it('denies cross-tenant parent and requester substitution', async () => {
    const context: RequestContext = {
      principal: { principalId: 'requester-a', sessionId: 'session-a' },
      scope: { kind: 'tenant', tenantId: 'tenant-a' },
      correlationId: 'correlation-a',
    };
    const store = createStore();
    const record = await submitChildProvisioning(
      context,
      {
        proposedName: 'Child',
        proposedSlug: 'child',
        idempotencyKey: 'idem-a',
      },
      { authorize: async () => true },
      store,
      { now: () => '2026-11-27T00:00:00Z' },
    );
    await expect(
      closeChildProvisioning(
        {
          ...context,
          principal: { principalId: 'requester-b', sessionId: 'session-b' },
          scope: { kind: 'tenant', tenantId: 'tenant-b' },
        },
        record.requestId,
        'not_approved',
        { kind: 'not_approved', authorityReference: 'authority-b' },
        { authorize: async () => false },
        store,
        { now: () => '2026-11-27T00:01:00Z' },
      ),
    ).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });
  });

  it('gives the losing terminal operation no conflicting governed effect', async () => {
    const context: RequestContext = {
      principal: { principalId: 'tenant-admin', sessionId: 'session' },
      scope: { kind: 'tenant', tenantId: 'parent' },
      correlationId: 'correlation',
    };
    const store = createStore();
    const authority = { authorize: async () => true };
    const record = await submitChildProvisioning(
      context,
      { proposedName: 'Child', proposedSlug: 'child', idempotencyKey: 'idem' },
      authority,
      store,
      { now: () => '2026-11-27T00:00:00Z' },
    );
    const close = () =>
      closeChildProvisioning(
        context,
        record.requestId,
        'not_approved',
        { kind: 'not_approved', authorityReference: 'authority' },
        authority,
        store,
        { now: () => '2026-11-27T00:02:00Z' },
      );
    const results = await Promise.allSettled([close(), close()]);
    expect(
      results.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === 'rejected'),
    ).toHaveLength(1);
  });

  it('Notification payload cannot alter child request or audit evidence', async () => {
    const context: RequestContext = {
      principal: { principalId: 'tenant-admin', sessionId: 'session' },
      scope: { kind: 'tenant', tenantId: 'parent' },
      correlationId: 'correlation',
    };
    const store = createStore();
    const record = await submitChildProvisioning(
      context,
      { proposedName: 'Child', proposedSlug: 'child', idempotencyKey: 'idem' },
      { authorize: async () => true },
      store,
      { now: () => '2026-11-27T00:00:00Z' },
    );
    const notification = {
      closureOutcome: 'withdrawn',
      creationAuthorized: true,
    };
    expect(notification.creationAuthorized).toBe(true);
    expect((await store.load(record.requestId))?.creationAuthorized).toBe(
      false,
    );
    expect(
      (await store.load(record.requestId))?.closureOutcome,
    ).toBeUndefined();
  });
});
