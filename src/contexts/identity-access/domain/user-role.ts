import { DomainError } from '../../../shared/domain/domain-error';

export class IdentityRuleError extends DomainError {
  constructor(message: string) {
    super(message, 'IDENTITY_RULE_VIOLATION');
  }
}

export type UserStatus = 'active' | 'deactivated';

export const tenantRoles: readonly string[] = Object.freeze([
  'tenant_admin',
  'user',
  'billing_manager',
  'developer',
  'governance_officer',
]);

export interface TenantUser {
  readonly id: string;
  readonly tenantId: string;
  readonly email: string;
  readonly emailComparisonKey: string;
  readonly passwordHash: string;
  readonly displayName: string;
  readonly status: UserStatus;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly lastLoginAt: string | null;
  readonly deactivatedAt: string | null;
}

export interface RoleAssignment {
  readonly userId: string;
  readonly roleId: string;
  readonly tenantId: string;
  readonly assignedAt: string;
  readonly assignedBy: string;
}

export function normalizeEmail(email: string): string {
  if (typeof email !== 'string') {
    throw new IdentityRuleError('Email must be a string.');
  }
  const normalized = email.trim().normalize('NFC').toLowerCase();
  if (!/^.{1,254}@[^@\s]+\.[^@\s]+$/.test(normalized)) {
    throw new IdentityRuleError('Email is invalid.');
  }
  return normalized;
}

export function createTenantUser(input: {
  readonly id: string;
  readonly tenantId: string;
  readonly email: string;
  readonly displayName: string;
  readonly passwordHash: string;
  readonly now: string;
}): TenantUser {
  if (
    !input.id.trim() ||
    !input.tenantId.trim() ||
    !input.displayName.trim() ||
    input.displayName.length > 200 ||
    !input.passwordHash.trim()
  ) {
    throw new IdentityRuleError('Tenant user identity is invalid.');
  }
  const timestamp = new Date(input.now);
  if (!Number.isFinite(timestamp.getTime())) {
    throw new IdentityRuleError('Timestamp is invalid.');
  }
  const iso = timestamp.toISOString();
  return Object.freeze({
    id: input.id,
    tenantId: input.tenantId,
    email: input.email,
    emailComparisonKey: normalizeEmail(input.email),
    passwordHash: input.passwordHash,
    displayName: input.displayName,
    status: 'active',
    createdAt: iso,
    updatedAt: iso,
    lastLoginAt: null,
    deactivatedAt: null,
  });
}

export function normalizeRoleAssignment(input: {
  readonly userId: string;
  readonly roleId: string;
  readonly tenantId: string;
  readonly assignedBy: string;
  readonly roleScope: 'tenant' | 'platform';
  readonly roleTenantId: string | null;
  readonly now: string;
}): RoleAssignment {
  if (
    !input.userId.trim() ||
    !input.roleId.trim() ||
    !input.tenantId.trim() ||
    !input.assignedBy.trim()
  ) {
    throw new IdentityRuleError('Role assignment identity is invalid.');
  }
  if (input.roleScope !== 'tenant' || input.roleTenantId !== input.tenantId) {
    throw new IdentityRuleError(
      'Cross-tenant or platform role assignment is not allowed.',
    );
  }
  const timestamp = new Date(input.now);
  if (!Number.isFinite(timestamp.getTime())) {
    throw new IdentityRuleError('Timestamp is invalid.');
  }
  return Object.freeze({
    userId: input.userId,
    roleId: input.roleId,
    tenantId: input.tenantId,
    assignedAt: timestamp.toISOString(),
    assignedBy: input.assignedBy,
  });
}

export function assignRole(input: {
  readonly user: TenantUser;
  readonly roleId: string;
  readonly tenantId: string;
  readonly assignedBy: string;
  readonly roleScope: 'tenant' | 'platform';
  readonly roleTenantId: string | null;
  readonly now: string;
}): RoleAssignment {
  if (input.user.tenantId !== input.tenantId) {
    throw new IdentityRuleError('User and role tenant must match.');
  }
  return normalizeRoleAssignment({
    userId: input.user.id,
    roleId: input.roleId,
    tenantId: input.tenantId,
    assignedBy: input.assignedBy,
    roleScope: input.roleScope,
    roleTenantId: input.roleTenantId,
    now: input.now,
  });
}

export function deactivateUser(user: TenantUser, now: string): TenantUser {
  const timestamp = new Date(now);
  if (!Number.isFinite(timestamp.getTime())) {
    throw new IdentityRuleError('Timestamp is invalid.');
  }
  return Object.freeze({
    ...user,
    status: 'deactivated',
    updatedAt: timestamp.toISOString(),
    deactivatedAt: timestamp.toISOString(),
  });
}

export function reactivateUser(user: TenantUser, now: string): TenantUser {
  const timestamp = new Date(now);
  if (!Number.isFinite(timestamp.getTime())) {
    throw new IdentityRuleError('Timestamp is invalid.');
  }
  return Object.freeze({
    ...user,
    status: 'active',
    updatedAt: timestamp.toISOString(),
    deactivatedAt: null,
  });
}
