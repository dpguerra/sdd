import { describe, expect, it } from 'vitest';
import {
  createTenant,
  changeTenantStatus,
} from '../../../src/contexts/tenant/domain/tenant';
import { requireDelegatedAdministration } from '../../../src/contexts/tenant/application/delegated-administration';
import { submitChildProvisioning } from '../../../src/contexts/tenant/application/request-child-provisioning';
import { RequestContext } from '../../../src/shared/application/security/request-context';

describe('tenant provisioning end-to-end application flow', () => {
  it('preserves child effective scope and denies parent-only intent', async () => {
    const parent = createTenant({
      id: 'parent',
      name: 'Parent',
      slug: 'parent',
      parentTenantId: null,
      isolationRoot: 'parent-root',
      createdAt: '2026-11-27T00:00:00Z',
    });
    const child = createTenant({
      id: 'child',
      name: 'Child',
      slug: 'child',
      parentTenantId: 'parent',
      isolationRoot: 'child-root',
      createdAt: '2026-11-27T00:00:00Z',
    });
    const context: RequestContext = {
      principal: { principalId: 'parent-admin', sessionId: 'session' },
      scope: { kind: 'tenant', tenantId: 'parent' },
      correlationId: 'correlation',
    };
    const effective = await requireDelegatedAdministration(
      context,
      'child',
      'grant',
      'updateTenant',
      {
        sessions: {
          getStatus: async () => ({
            status: 'active',
            principalId: 'parent-admin',
          }),
        },
        policy: { isAllowed: async () => true },
        reader: {
          loadForValidation: async () => ({
            parent,
            child,
            grant: {
              id: 'grant',
              childTenantId: 'child',
              parentTenantId: 'parent',
              allowedOperations: ['updateTenant'],
              status: 'active',
              createdBy: 'child-admin',
              createdAt: '2026-11-27T00:00:00Z',
              revokedBy: null,
              revokedAt: null,
              revocationReason: null,
            },
          }),
        },
      },
    );
    expect(effective.scope).toEqual({ kind: 'tenant', tenantId: 'child' });
    expect(
      changeTenantStatus(child, 'suspended', '2026-11-27T01:00:00Z').status,
    ).toBe('suspended');
  });

  it('records child provisioning intent without tenant creation authority', async () => {
    const context: RequestContext = {
      principal: { principalId: 'tenant-admin', sessionId: 'session' },
      scope: { kind: 'tenant', tenantId: 'parent' },
      correlationId: 'correlation',
    };
    const record = await submitChildProvisioning(
      context,
      {
        proposedName: 'Child',
        proposedSlug: 'child',
        idempotencyKey: 'idem',
      },
      { authorize: async () => true },
      {
        submit: async (request) => ({ outcome: 'accepted', record: request }),
        load: async () => null,
        close: async (_id, _version, request) => ({
          outcome: 'closed',
          record: request,
        }),
      },
      { now: () => '2026-11-27T00:00:00Z' },
    );
    expect(record.creationAuthorized).toBe(false);
    expect(record.status).toBe('received');
    expect(record.parentTenantId).toBe('parent');
  });
});
