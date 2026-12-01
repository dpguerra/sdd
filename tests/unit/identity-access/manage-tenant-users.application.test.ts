import { describe, expect, it } from 'vitest';
import {
  assignTenantRole, createUser, deactivateTenantUser, reactivateTenantUser, replaceRoles,
  ManageTenantUsersDependencies,
} from '../../../src/contexts/identity-access/application/commands/manage-tenant-users';
import { createTenantUser } from '../../../src/contexts/identity-access/domain/user-role';
import { RequestContext } from '../../../src/shared/application/security/request-context';

const context: RequestContext = { principal: { principalId: 'admin-a', sessionId: 'session-a' }, scope: { kind: 'tenant', tenantId: 'tenant-a' }, correlationId: 'corr-a' };
const user = createTenantUser({ id: 'user-a', tenantId: 'tenant-a', email: 'user@example.com', displayName: 'User', passwordHash: 'hash', now: '2026-11-30T00:00:00Z' });
function dependencies(): ManageTenantUsersDependencies {
  return {
    sessions: { getStatus: async () => ({ status: 'active', principalId: 'admin-a' }) },
    authorization: { authorize: async () => ({ allowed: true }) },
    repository: {
      createTenantUser: async (_tenant, candidate) => ({ outcome: 'created', user: candidate }),
      findTenantUser: async () => user,
      findUserById: async () => user,
      replaceRoles: async () => 'updated',
      saveUser: async () => 'updated',
      assignRole: async () => 'updated',
    },
    clock: { now: () => '2026-11-30T01:00:00Z' },
    passwordHasher: { hash: async () => 'hashed-password', verify: async () => true },
    identity: { newUserId: () => 'created-user' },
  };
}

describe('manage tenant users application', () => {
  it('creates a user with role/idempotency options and handles creation conflicts', async () => {
    const deps = dependencies();
    await expect(createUser({ ...context, scope: { kind: 'platform' } }, { tenantId: 'tenant-a', email: 'user@example.com', displayName: 'User', password: 'secret' }, deps)).rejects.toThrow('Tenant identity operations require tenant authority.');
    let captured: Parameters<ManageTenantUsersDependencies['repository']['createTenantUser']>[2];
    deps.repository.createTenantUser = async (_tenant, candidate, options) => { captured = options; return { outcome: 'created', user: candidate }; };
    await expect(createUser(context, { tenantId: 'tenant-a', email: 'user@example.com', displayName: 'User', password: 'secret', roles: ['user'], idempotency: { key: 'key-a', fingerprint: 'fingerprint-a' } }, deps))
      .resolves.toMatchObject({ id: 'created-user', emailComparisonKey: 'user@example.com' });
    expect(captured).toMatchObject({ assignments: [{ roleId: 'user', tenantId: 'tenant-a' }], idempotency: { principalId: 'admin-a', key: 'key-a' } });
    deps.repository.createTenantUser = async () => ({ outcome: 'email_conflict' });
    await expect(createUser(context, { tenantId: 'tenant-a', email: 'user@example.com', displayName: 'User', password: 'secret' }, deps)).rejects.toMatchObject({ code: 'EMAIL_CONFLICT' });
    await expect(createUser(context, { tenantId: 'tenant-b', email: 'u@e.com', displayName: 'U', password: 'x' }, deps)).rejects.toThrow('Cross-tenant user creation is denied.');
  });

  it('replaces only catalog roles and reports conflicts', async () => {
    const deps = dependencies();
    await expect(replaceRoles(context, 'other-tenant', 'user-a', ['user'], 1, deps)).rejects.toThrow('Cross-tenant role assignment is denied.');
    await expect(replaceRoles(context, 'tenant-a', 'user-a', ['user', 'user'], 1, deps)).rejects.toThrow('Invalid tenant role catalog selection.');
    await expect(replaceRoles(context, 'tenant-a', 'user-a', ['not-a-role'], 1, deps)).rejects.toThrow('Invalid tenant role catalog selection.');
    deps.repository.replaceRoles = async () => 'conflict';
    await expect(replaceRoles(context, 'tenant-a', 'user-a', ['user'], 1, deps)).rejects.toMatchObject({ code: 'ROLE_CONFLICT' });
    deps.repository.replaceRoles = async () => 'not_found';
    await expect(replaceRoles(context, 'tenant-a', 'user-a', ['user'], 1, deps)).resolves.toBe('not_found');
  });

  it('assigns a role only for an existing user and successful repository write', async () => {
    const deps = dependencies();
    await expect(assignTenantRole(context, 'tenant-a', 'user-a', 'user', deps)).resolves.toMatchObject({ roleId: 'user', assignedBy: 'admin-a' });
    await expect(assignTenantRole(context, 'other-tenant', 'user-a', 'user', deps)).rejects.toThrow('Cross-tenant role assignment is denied.');
    deps.repository.findUserById = async () => null;
    await expect(assignTenantRole(context, 'tenant-a', 'missing', 'user', deps)).rejects.toMatchObject({ code: 'USER_NOT_FOUND' });
    deps.repository.findUserById = async () => user;
    deps.repository.assignRole = async () => 'conflict';
    await expect(assignTenantRole(context, 'tenant-a', 'user-a', 'user', deps)).rejects.toMatchObject({ code: 'ROLE_CONFLICT' });
  });

  it('deactivates and reactivates users with revocation and persistence checks', async () => {
    let revoked: string | undefined;
    const deps = { ...dependencies(), revoker: { revokeSession: async () => undefined, revokeAllForPrincipal: async (id: string) => { revoked = id; } } };
    await expect(deactivateTenantUser(context, 'tenant-a', 'user-a', deps)).resolves.toMatchObject({ status: 'deactivated' });
    expect(revoked).toBe('user-a');
    deps.repository.findUserById = async () => null;
    await expect(deactivateTenantUser(context, 'tenant-a', 'missing', deps)).rejects.toMatchObject({ code: 'USER_NOT_FOUND' });
    deps.repository.findUserById = async () => user;
    await expect(deactivateTenantUser(context, 'other-tenant', 'user-a', deps)).rejects.toThrow('Cross-tenant deactivation is denied.');
    deps.repository.saveUser = async () => 'conflict';
    await expect(deactivateTenantUser(context, 'tenant-a', 'user-a', deps)).rejects.toMatchObject({ code: 'USER_CONFLICT' });
    await expect(reactivateTenantUser(context, 'tenant-a', 'user-a', deps)).rejects.toMatchObject({ code: 'USER_CONFLICT' });
    deps.repository.findUserById = async () => null;
    await expect(reactivateTenantUser(context, 'tenant-a', 'missing', deps)).rejects.toMatchObject({ code: 'USER_NOT_FOUND' });
    await expect(reactivateTenantUser(context, 'other', 'user-a', deps)).rejects.toThrow('Cross-tenant reactivation is denied.');
  });
});
