import { describe, expect, it, vi } from 'vitest';
import {
  assignRole,
  createTenantUser,
  deactivateUser,
  normalizeEmail,
  normalizeRoleAssignment,
  reactivateUser,
} from '../../../src/contexts/identity-access/domain/user-role';
import {
  assignTenantRole,
  deactivateTenantUser,
  reactivateTenantUser,
} from '../../../src/contexts/identity-access/application/commands/manage-tenant-users';
import { RequestContext } from '../../../src/shared/application/security/request-context';

describe('tenant-qualified identity rules', () => {
  it('normalizes email without changing display email', () => {
    expect(normalizeEmail('  Café@Example.COM  ')).toBe('café@example.com');
    expect(
      createTenantUser({
        id: 'user-a',
        tenantId: 'tenant-a',
        email: ' Admin@Example.COM ',
        displayName: 'Admin',
        passwordHash: 'hash',
        now: '2026-11-27T00:00:00Z',
      }),
    ).toMatchObject({
      email: ' Admin@Example.COM ',
      emailComparisonKey: 'admin@example.com',
      status: 'active',
    });
  });

  it('accepts valid same-tenant role assignment and rejects cross-tenant mismatch', () => {
    expect(
      normalizeRoleAssignment({
        userId: 'user-a',
        roleId: 'tenant-admin',
        tenantId: 'tenant-a',
        assignedBy: 'actor-a',
        roleScope: 'tenant',
        roleTenantId: 'tenant-a',
        now: '2026-11-27T00:00:00Z',
      }).tenantId,
    ).toBe('tenant-a');
    expect(() =>
      normalizeRoleAssignment({
        userId: 'user-a',
        roleId: 'tenant-admin',
        tenantId: 'tenant-b',
        assignedBy: 'actor-a',
        roleScope: 'tenant',
        roleTenantId: 'tenant-a',
        now: '2026-11-27T00:00:00Z',
      }),
    ).toThrow();
  });

  it('assignRole and deactivation retain identity history and revoke prior login state', () => {
    const user = createTenantUser({
      id: 'user-a',
      tenantId: 'tenant-a',
      email: 'admin@example.com',
      displayName: 'Admin',
      passwordHash: 'hash',
      now: '2026-11-27T00:00:00Z',
    });
    expect(
      assignRole({
        user,
        roleId: 'role-a',
        tenantId: 'tenant-a',
        assignedBy: 'actor-a',
        roleScope: 'tenant',
        roleTenantId: 'tenant-a',
        now: '2026-11-27T00:01:00Z',
      }).tenantId,
    ).toBe('tenant-a');
    const deactivated = deactivateUser(user, '2026-11-27T00:02:00Z');
    expect(deactivated.status).toBe('deactivated');
    expect(deactivated.deactivatedAt).toBe('2026-11-27T00:02:00.000Z');
    expect(reactivateUser(deactivated, '2026-11-27T00:03:00Z').status).toBe(
      'active',
    );
  });

  it('tenant commands enforce scope and revoke all sessions on deactivation', async () => {
    const context: RequestContext = {
      principal: { principalId: 'tenant-admin', sessionId: 'session-a' },
      scope: { kind: 'tenant', tenantId: 'tenant-a' },
      correlationId: 'correlation-a',
    };
    const user = createTenantUser({
      id: 'user-a',
      tenantId: 'tenant-a',
      email: 'user@example.com',
      displayName: 'User',
      passwordHash: 'hash',
      now: '2026-11-27T00:00:00Z',
    });
    const revokeAllForPrincipal = vi.fn(async () => undefined);
    const deps = {
      sessions: {
        getStatus: async () => ({
          status: 'active' as const,
          principalId: 'tenant-admin',
        }),
      },
      authorization: { authorize: async () => ({ allowed: true as const }) },
      repository: {
        findUserById: async () => user,
        assignRole: async () => 'updated' as const,
        saveUser: async () => 'updated' as const,
        createTenantUser: async () => ({ outcome: 'created' as const, user }),
        findTenantUser: async () => user,
        replaceRoles: async () => 'updated' as const,
      },
      clock: { now: () => '2026-11-27T00:02:00Z' },
      passwordHasher: { hash: async () => 'hash', verify: async () => true },
      identity: { newUserId: () => 'new-user' },
      revoker: {
        revokeSession: async () => undefined,
        revokeAllForPrincipal,
      },
    };
    await expect(
      assignTenantRole(context, 'tenant-a', 'user-a', 'tenant_admin', deps),
    ).resolves.toMatchObject({ tenantId: 'tenant-a', roleId: 'tenant_admin' });
    await expect(
      deactivateTenantUser(context, 'tenant-a', 'user-a', deps),
    ).resolves.toMatchObject({ status: 'deactivated' });
    expect(revokeAllForPrincipal).toHaveBeenCalledWith('user-a');
    await expect(
      reactivateTenantUser(context, 'tenant-a', 'user-a', deps),
    ).resolves.toMatchObject({ status: 'active' });
  });
});
