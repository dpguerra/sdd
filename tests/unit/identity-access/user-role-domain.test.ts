import { describe, expect, it } from 'vitest';
import {
  assignRole, createTenantUser, deactivateUser, IdentityRuleError,
  normalizeEmail, normalizeRoleAssignment, reactivateUser,
} from '../../../src/contexts/identity-access/domain/user-role';

const userInput = { id: 'user-a', tenantId: 'tenant-a', email: ' User@Example.com ', displayName: 'User', passwordHash: 'hash', now: '2026-11-30T00:00:00Z' };
const role = { userId: 'user-a', roleId: 'reader', tenantId: 'tenant-a', assignedBy: 'admin', roleScope: 'tenant' as const, roleTenantId: 'tenant-a', now: '2026-11-30T00:00:00Z' };

describe('identity user and role domain', () => {
  it('normalizes email and reports invalid email inputs', () => {
    expect(normalizeEmail(' User@Example.com ')).toBe('user@example.com');
    expect(() => normalizeEmail('invalid')).toThrow('Email is invalid.');
    expect(() => normalizeEmail(null as unknown as string)).toThrow('Email must be a string.');
  });

  it('rejects incomplete users and invalid timestamps', () => {
    expect(() => createTenantUser({ ...userInput, displayName: ' ' })).toThrow('Tenant user identity is invalid.');
    expect(() => createTenantUser({ ...userInput, now: 'bad' })).toThrow('Timestamp is invalid.');
    expect(createTenantUser(userInput).emailComparisonKey).toBe('user@example.com');
  });

  it('enforces tenant-only role assignment and valid identity/timestamp', () => {
    expect(() => normalizeRoleAssignment({ ...role, roleScope: 'platform', roleTenantId: null }))
      .toThrow('Cross-tenant or platform role assignment is not allowed.');
    expect(() => normalizeRoleAssignment({ ...role, userId: ' ' }))
      .toThrow('Role assignment identity is invalid.');
    expect(() => normalizeRoleAssignment({ ...role, now: 'bad' })).toThrow('Timestamp is invalid.');
    expect(() => assignRole({ user: createTenantUser(userInput), ...role, tenantId: 'tenant-b' }))
      .toThrow('User and role tenant must match.');
    expect(assignRole({ user: createTenantUser(userInput), ...role })).toMatchObject({ roleId: 'reader', tenantId: 'tenant-a' });
  });

  it('deactivates and reactivates users while rejecting invalid timestamps', () => {
    const user = createTenantUser(userInput);
    const deactivated = deactivateUser(user, '2026-11-30T01:00:00Z');
    expect(deactivated).toMatchObject({ status: 'deactivated', deactivatedAt: '2026-11-30T01:00:00.000Z' });
    expect(reactivateUser(deactivated, '2026-11-30T02:00:00Z')).toMatchObject({ status: 'active', deactivatedAt: null });
    expect(() => deactivateUser(user, 'bad')).toThrow('Timestamp is invalid.');
    expect(() => reactivateUser(user, 'bad')).toThrow('Timestamp is invalid.');
    expect(new IdentityRuleError('x').code).toBe('IDENTITY_RULE_VIOLATION');
  });
});
