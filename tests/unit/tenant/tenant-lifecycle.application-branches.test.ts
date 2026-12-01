import { describe, expect, it } from 'vitest';
import {
  provisionTenant, ProvisioningResult, setTenantStatus, TenantLifecycleDependencies,
} from '../../../src/contexts/tenant/application/tenant-lifecycle';
import { createTenant, Tenant } from '../../../src/contexts/tenant/domain/tenant';
import { RequestContext } from '../../../src/shared/application/security/request-context';

const context: RequestContext = { principal: { principalId: 'operator-a', sessionId: 'session-a' }, scope: { kind: 'platform' }, correlationId: 'corr-a' };
const tenant: Tenant = createTenant({ id: 'tenant-a', name: 'Tenant A', slug: 'tenant-a', parentTenantId: null, isolationRoot: 'root-a', createdAt: '2026-11-30T00:00:00Z' });
function dependencies(result: ProvisioningResult = { outcome: 'created', tenant }): TenantLifecycleDependencies {
  return {
    authorization: { authorize: async () => ({ allowed: true }) },
    sessions: { getStatus: async () => ({ status: 'active', principalId: 'operator-a' }) },
    clock: { now: () => '2026-11-30T01:00:00Z' },
    provisioning: { provision: async () => result },
    lifecycle: {
      find: async () => ({ tenant, version: '"1"' }),
      save: async () => ({ outcome: 'updated' }),
    },
  };
}

describe('tenant lifecycle application branch behavior', () => {
  it('rejects non-plain inputs, parent/idempotency errors, and inconsistent provisioning records', async () => {
    const deps = dependencies();
    const invalidInput = Object.assign(Object.create({ inherited: true }) as object, { name: 'Child', slug: 'child', parentTenantId: null });
    await expect(provisionTenant(context, invalidInput as never, 'key-a', deps)).rejects.toThrow('Invalid tenant provisioning input.');
    await expect(provisionTenant(context, { name: 'Child', slug: 'child', parentTenantId: ' ' }, 'key-a', deps)).rejects.toThrow('parentTenantId must be a non-empty string.');
    await expect(provisionTenant(context, { name: 'Child', slug: 'child', parentTenantId: null }, '', deps)).rejects.toThrow('Invalid idempotency key.');
    await expect(provisionTenant(context, { name: 'Child', slug: 'child', parentTenantId: null }, 'key-a', dependencies({ outcome: 'created', tenant: { ...tenant, name: 'Other' } }))).rejects.toThrow('Provisioning returned inconsistent tenant metadata.');
  });

  it.each([
    [{ outcome: 'slug_conflict' } as const, 'TENANT_SLUG_CONFLICT'],
    [{ outcome: 'parent_not_found' } as const, 'PARENT_TENANT_NOT_FOUND'],
    [{ outcome: 'idempotency_conflict' } as const, 'IDEMPOTENCY_KEY_REUSED'],
  ])('maps provisioning outcome %s to its business error', async (outcome, code) => {
    await expect(provisionTenant(context, { name: 'Child', slug: 'child', parentTenantId: null }, 'key-a', dependencies(outcome)))
      .rejects.toMatchObject({ code });
  });

  it('rejects unknown provisioning outcomes and returns consistent created tenants', async () => {
    await expect(provisionTenant(context, { name: 'Child', slug: 'child', parentTenantId: null }, 'key-a', dependencies({ outcome: 'other' } as never)))
      .rejects.toThrow('Provisioning returned an invalid result.');
    await expect(provisionTenant(context, { name: 'Tenant A', slug: 'tenant-a', parentTenantId: null }, 'key-a', dependencies()))
      .resolves.toMatchObject({ id: 'tenant-a', status: 'active' });
  });

  it('enforces status preconditions, no-op behavior, and repository outcomes', async () => {
    const deps = dependencies();
    await expect(setTenantStatus(context, ' ', 'suspended', '"1"', deps)).rejects.toThrow('tenantId must be a non-empty string.');
    await expect(setTenantStatus(context, 'tenant-a', 'suspended', 'weak', deps)).rejects.toThrow('A strong version precondition is required.');
    await expect(setTenantStatus(context, 'tenant-a', 'deleted' as 'active', '"1"', deps)).rejects.toThrow('Invalid tenant status.');
    deps.lifecycle.find = async () => null;
    await expect(setTenantStatus(context, 'tenant-a', 'suspended', '"1"', deps)).rejects.toMatchObject({ code: 'TENANT_NOT_FOUND' });
    deps.lifecycle.find = async () => ({ tenant, version: '"2"' });
    await expect(setTenantStatus(context, 'tenant-a', 'suspended', '"1"', deps)).rejects.toMatchObject({ code: 'TENANT_VERSION_CONFLICT' });
    deps.lifecycle.find = async () => ({ tenant: { ...tenant, id: 'other' }, version: '"1"' });
    await expect(setTenantStatus(context, 'tenant-a', 'suspended', '"1"', deps)).rejects.toMatchObject({ code: 'TENANT_NOT_FOUND' });
    deps.lifecycle.find = async () => ({ tenant, version: '"1"' });
    let saves = 0;
    deps.lifecycle.save = async () => { saves += 1; return { outcome: 'updated' }; };
    await expect(setTenantStatus(context, 'tenant-a', 'active', '"1"', deps)).resolves.toBe(tenant);
    expect(saves).toBe(0);
    deps.lifecycle.save = async () => ({ outcome: 'unexpected' } as never);
    await expect(setTenantStatus(context, 'tenant-a', 'suspended', '"1"', deps)).rejects.toThrow('Lifecycle repository returned an invalid result.');
  });
});
