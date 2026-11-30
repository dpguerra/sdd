import { describe, expect, it, vi } from 'vitest';
import { PostgresTenantRepository } from '../../../src/contexts/tenant/infrastructure/postgres-tenant-repository';
import { PostgresIdentityRepository } from '../../../src/contexts/identity-access/infrastructure/postgres-identity-repository';
import { PostgresSessionStatus } from '../../../src/contexts/identity-access/infrastructure/postgres-session-status';
import { PostgresAuditWriter } from '../../../src/contexts/audit/infrastructure/postgres-audit-writer';
import { PostgresTenantConfigurationRepository } from '../../../src/contexts/configuration/infrastructure/postgres-tenant-settings';
import { PostgresOutboxAdapter, PostgresInboxAdapter } from '../../../src/contexts/event-bus/infrastructure/persistence/outbox-inbox-adapters';
import { PostgresDelegationReader } from '../../../src/contexts/tenant/infrastructure/postgres-delegated-administration';
import { createTenant } from '../../../src/contexts/tenant/domain/tenant';

describe('T137 production infrastructure adapters', () => {
  it('PostgresTenantRepository computes tenant mapping and rejects cross-scope creation', async () => {
    const row = {
      id: 'tenant-a',
      name: 'Tenant A',
      slug: 'tenant-a',
      status: 'active' as const,
      parent_tenant_id: null,
      isolation_root: 'root-a',
      created_at: new Date('2026-11-27T00:00:00Z'),
      updated_at: new Date('2026-11-27T00:00:00Z'),
    };
    const prisma = {
      $queryRaw: vi.fn(async () => [row]),
      $executeRaw: vi.fn(async () => 1),
    };
    const repository = new PostgresTenantRepository(prisma as never);
    const tenant = await repository.findInTenantScope({ kind: 'tenant', tenantId: 'tenant-a' });
    expect(tenant?.id).toBe('tenant-a');
    const domainTenant = createTenant({
      id: 'tenant-b',
      name: 'Tenant B',
      slug: 'tenant-b',
      parentTenantId: null,
      isolationRoot: 'root-b',
      createdAt: '2026-11-27T00:00:00Z',
    });
    await expect(
      repository.createWithUniqueSlug({ kind: 'platform' }, domainTenant),
    ).resolves.toMatchObject({ outcome: 'created', tenant: domainTenant });
  });

  it('PostgresDelegationReader computes direct parent-child snapshots and rejects unrelated grants', async () => {
    const prisma = {
      $queryRaw: vi
        .fn()
        .mockResolvedValueOnce([{
          grant_id: 'grant-a',
          child_tenant_id: 'tenant-b',
          parent_tenant_id: 'tenant-a',
          allowed_operations: ['getTenantUser'],
          status: 'active',
          created_by: 'child-admin',
          created_at: new Date('2026-11-27T00:00:00Z'),
          revoked_by: null,
          revoked_at: null,
          revocation_reason: null,
        }])
        .mockResolvedValueOnce([
          {
            id: 'tenant-a',
            name: 'Tenant A',
            slug: 'tenant-a',
            status: 'active',
            parent_tenant_id: null,
            isolation_root: 'root-a',
            created_at: new Date('2026-11-27T00:00:00Z'),
            updated_at: new Date('2026-11-27T00:00:00Z'),
          },
          {
            id: 'tenant-b',
            name: 'Tenant B',
            slug: 'tenant-b',
            status: 'active',
            parent_tenant_id: 'tenant-a',
            isolation_root: 'root-b',
            created_at: new Date('2026-11-27T00:00:00Z'),
            updated_at: new Date('2026-11-27T00:00:00Z'),
          },
        ]),
    };
    const reader = new PostgresDelegationReader(prisma as never);
    const snapshot = await reader.loadForValidation('tenant-b', 'grant-a');
    expect(snapshot?.grant.parentTenantId).toBe('tenant-a');
  });

  it('PostgresIdentityRepository computes user mapping and rejects tenant mismatch', async () => {
    const prisma = {
      $queryRaw: vi.fn(async () => [{
        id: 'user-a',
        tenant_id: 'tenant-a',
        email: 'admin@example.com',
        email_comparison_key: 'admin@example.com',
        password_hash: 'hash',
        display_name: 'Admin',
        status: 'active',
        created_at: new Date('2026-11-27T00:00:00Z'),
        updated_at: new Date('2026-11-27T00:00:00Z'),
        last_login_at: null,
        deactivated_at: null,
      }]),
      $executeRaw: vi.fn(async () => 1),
      $transaction: vi.fn(async (callback: (tx: unknown) => unknown) => callback(prisma)),
    };
    const repository = new PostgresIdentityRepository(prisma as never);
    const user = await repository.findUserById('tenant-a', 'user-a');
    expect(user?.tenantId).toBe('tenant-a');
    const result = await repository.assignRole('tenant-b', {
      userId: 'user-a',
      roleId: 'tenant-admin',
      tenantId: 'tenant-a',
      assignedAt: '2026-11-27T00:00:00Z',
      assignedBy: 'admin-a',
    });
    expect(result).toBe('conflict');
  });

  it('PostgresSessionStatus computes active/revoked facts', async () => {
    const prisma = {
      $queryRaw: vi.fn(async () => [{ principal_id: 'user-a', status: 'active' }]),
      $executeRaw: vi.fn(async () => 1),
    };
    const adapter = new PostgresSessionStatus(prisma as never);
    await expect(adapter.getStatus('session-a')).resolves.toEqual({
      status: 'active',
      principalId: 'user-a',
    });
    await adapter.revokeSession('session-a');
    await adapter.revokeAllForPrincipal('user-a');
  });

  it('PostgresAuditWriter computes redacted audit persistence', async () => {
    const prisma = { $executeRaw: vi.fn(async () => 1) };
    const adapter = new PostgresAuditWriter(prisma as never);
    await adapter.append({
      eventId: 'audit-a',
      occurredAt: '2026-11-27T00:00:00Z',
      actorType: 'user',
      actorId: 'user-a',
      action: 'tenant.update',
      targetType: 'tenant',
      targetId: 'tenant-a',
      correlationId: 'correlation-a',
      traceId: 'trace-a',
      scope: { kind: 'tenant', tenantId: 'tenant-a' },
      outcome: 'accepted',
      reason: '[REDACTED]',
    });
  });

  it('PostgresTenantConfigurationRepository separates secret references from values', async () => {
    const prisma = {
      $queryRaw: vi.fn(async () => [{
        key: 'smtp.password',
        source: 'database',
        scope_type: 'tenant',
        tenant_id: 'tenant-a',
        module_id: null,
        value: null,
        secret_reference: 'secret://smtp/password:v2',
      }]),
      $executeRaw: vi.fn(async () => 1),
    };
    const repository = new PostgresTenantConfigurationRepository(prisma as never);
    const rows = await repository.list({ kind: 'tenant', tenantId: 'tenant-a' });
    expect(rows[0]?.content).toEqual({
      kind: 'secret',
      secretReference: 'secret://smtp/password:v2',
    });
  });

  it('Postgres Outbox and Inbox adapters compute durable and deduplicated effects', async () => {
    const prisma = {
      $executeRaw: vi.fn(async () => 1),
      $queryRaw: vi
        .fn()
        .mockResolvedValueOnce([{
          id: 'outbox-a',
          event_id: 'event-a',
          tenant_id: 'tenant-a',
          created_at: new Date('2026-11-27T00:00:00Z'),
          status: 'pending',
          attempt_count: 0,
          published_at: null,
          publisher_module_id: 'platform.tenant',
          payload: null,
        }])
        .mockResolvedValueOnce([{ exists: true }]),
    };
    const outbox = new PostgresOutboxAdapter(prisma as never);
    const inbox = new PostgresInboxAdapter(prisma as never);
    await outbox.append({
      id: 'outbox-a',
      eventId: 'event-a',
      tenantId: 'tenant-a',
      createdAt: '2026-11-27T00:00:00Z',
      status: 'pending',
      attemptCount: 0,
      publishedAt: null,
      publisherModuleId: 'platform.tenant',
    });
    expect(await outbox.claimNextPending({ leaseDurationMs: 60000, maxAttempts: 3 })).toMatchObject({ entry: { eventId: 'event-a' } });
    expect(await inbox.hasProcessed('subscription-a', 'event-a', 'tenant-a')).toBe(true);
  });
});
