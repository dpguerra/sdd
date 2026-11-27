import { describe, expect, it, vi } from 'vitest';
import { createTenant } from '../../../../src/contexts/tenant/domain/tenant';
import {
  provisionTenant,
  setTenantStatus,
} from '../../../../src/contexts/tenant/application/tenant-lifecycle';
import { RequestContext } from '../../../../src/shared/application/security/request-context';

const context: RequestContext = {
  principal: { principalId: 'operator', sessionId: 'session' },
  scope: { kind: 'platform' },
  correlationId: 'correlation',
};
const tenant = createTenant({
  id: 'tenant',
  name: 'Tenant',
  slug: 'tenant',
  parentTenantId: null,
  isolationRoot: 'boundary',
  createdAt: '2026-11-27T00:00:00Z',
});

function dependencies() {
  return {
    authorization: { authorize: vi.fn().mockResolvedValue({ allowed: true }) },
    sessions: {
      getStatus: vi
        .fn()
        .mockResolvedValue({ status: 'active', principalId: 'operator' }),
    },
    clock: { now: vi.fn().mockReturnValue('2026-11-27T01:00:00Z') },
    provisioning: {
      provision: vi.fn().mockResolvedValue({ outcome: 'created', tenant }),
    },
    lifecycle: {
      find: vi.fn().mockResolvedValue({ tenant, version: '"1"' }),
      save: vi.fn().mockResolvedValue({ outcome: 'updated' }),
    },
  };
}

describe('platform tenant lifecycle', () => {
  it('passes root and child intent through independent platform authority', async () => {
    const deps = dependencies();
    const child = createTenant({
      ...tenant,
      id: 'child',
      parentTenantId: 'parent',
    });
    deps.provisioning.provision.mockResolvedValueOnce({
      outcome: 'created',
      tenant,
    });
    deps.provisioning.provision.mockResolvedValueOnce({
      outcome: 'created',
      tenant: child,
    });
    await provisionTenant(
      context,
      { name: 'Tenant', slug: 'tenant', parentTenantId: null },
      'key',
      deps,
    );
    await provisionTenant(
      context,
      { name: 'Tenant', slug: 'tenant', parentTenantId: 'parent' },
      'key-2',
      deps,
    );
    expect(deps.authorization.authorize).toHaveBeenCalledWith(
      context,
      'createTenant',
    );
    expect(deps.provisioning.provision).toHaveBeenCalledWith(
      expect.objectContaining({
        parentTenantId: 'parent',
        actorId: 'operator',
        correlationId: 'correlation',
      }),
    );
  });

  it('denies tenant-scoped actors and slug conflicts', async () => {
    const deps = dependencies();
    const tenantContext: RequestContext = {
      ...context,
      scope: { kind: 'tenant', tenantId: 'tenant' },
    };
    const input = { name: 'Tenant', slug: 'tenant', parentTenantId: null };
    await expect(
      provisionTenant(tenantContext, input, 'key', deps),
    ).rejects.toMatchObject({ code: 'AUTHORIZATION_DENIED' });
    expect(deps.provisioning.provision).not.toHaveBeenCalled();
    deps.provisioning.provision.mockResolvedValueOnce({
      outcome: 'slug_conflict',
    });

    await expect(
      provisionTenant(context, input, 'key', deps),
    ).rejects.toMatchObject({ code: 'TENANT_SLUG_CONFLICT' });
  });

  it('rejects caller-selected identity or isolation data before provisioning', async () => {
    const deps = dependencies();
    const input = {
      name: 'Tenant',
      slug: 'tenant',
      parentTenantId: null,
      id: 'attacker-selected',
      isolationRoot: 'foreign-boundary',
    };
    await expect(
      provisionTenant(context, input, 'key', deps),
    ).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
    });
    expect(deps.provisioning.provision).not.toHaveBeenCalled();
  });

  it('suspends with a strong precondition and rejects stale versions without saving', async () => {
    const deps = dependencies();
    await expect(
      setTenantStatus(context, 'tenant', 'suspended', '"1"', deps),
    ).resolves.toMatchObject({ status: 'suspended' });
    expect(deps.lifecycle.save).toHaveBeenCalledWith(
      expect.objectContaining({
        tenant: expect.objectContaining({ id: 'tenant', status: 'suspended' }),
        expectedVersion: '"1"',
      }),
    );
    deps.lifecycle.save.mockClear();
    await expect(
      setTenantStatus(context, 'tenant', 'active', '"stale"', deps),
    ).rejects.toMatchObject({ code: 'TENANT_VERSION_CONFLICT' });
    expect(deps.lifecycle.save).not.toHaveBeenCalled();
  });

  it('rejects a race lost at the persistence boundary', async () => {
    const deps = dependencies();
    deps.lifecycle.save.mockResolvedValueOnce({ outcome: 'version_conflict' });
    await expect(
      setTenantStatus(context, 'tenant', 'suspended', '"1"', deps),
    ).rejects.toMatchObject({ code: 'TENANT_VERSION_CONFLICT' });
  });
});
