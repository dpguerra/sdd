import {
  AuthorizationError,
  BusinessRuleError,
  ValidationError,
} from '../../../../shared/application/errors/error-hierarchy';
import {
  AuthorizationPort,
  RequestContext,
  requireAuthorization,
} from '../../../../shared/application/security/request-context';
import {
  requireActiveSession,
  SessionStatusPort,
} from '../ports/session-status';
import { IdentityRepository, RoleReplacementResult } from '../ports/identity-repository';
import {
  assignRole,
  createTenantUser,
  deactivateUser,
  normalizeRoleAssignment,
  reactivateUser,
  RoleAssignment,
  tenantRoles,
  TenantUser,
} from '../../domain/user-role';

export interface ManageTenantUsersDependencies {
  readonly sessions: SessionStatusPort;
  readonly authorization: AuthorizationPort;
  readonly repository: IdentityRepository;
  readonly clock: { now(): string };
  readonly passwordHasher: {
    hash(password: string): Promise<string>;
    verify(password: string, hash: string): Promise<boolean>;
  };
  readonly identity: { newUserId(): string };
  readonly revoker?: import('../ports/session-status').SessionRevocationPort;
}

async function requireTenantAdmin(
  context: RequestContext,
  action: string,
  dependencies: ManageTenantUsersDependencies,
): Promise<void> {
  if (context.scope.kind !== 'tenant') {
    throw new AuthorizationError(
      'Tenant identity operations require tenant authority.',
    );
  }
  await requireActiveSession(
    dependencies.sessions,
    context.principal.sessionId,
    context.principal.principalId,
  );
  await requireAuthorization(dependencies.authorization, context, action);
}

export async function createUser(
  context: RequestContext,
  input: {
    tenantId: string;
    email: string;
    displayName: string;
    password: string;
    roles?: readonly string[];
    idempotency?: { readonly key: string; readonly fingerprint: string };
  },
  dependencies: ManageTenantUsersDependencies,
): Promise<TenantUser> {
  await requireTenantAdmin(context, 'createTenantUser', dependencies);
  if (
    context.scope.kind !== 'tenant' ||
    input.tenantId !== context.scope.tenantId
  ) {
    throw new AuthorizationError('Cross-tenant user creation is denied.');
  }
  const user = createTenantUser({
    id: dependencies.identity.newUserId(),
    tenantId: input.tenantId,
    email: input.email,
    displayName: input.displayName,
    passwordHash: await dependencies.passwordHasher.hash(input.password),
    now: dependencies.clock.now(),
  });
  const options = input.roles !== undefined && input.idempotency !== undefined
    ? {
        assignments: input.roles.map((roleId) => normalizeRoleAssignment({
          userId: user.id,
          roleId,
          tenantId: input.tenantId,
          assignedBy: context.principal.principalId,
          roleScope: 'tenant',
          roleTenantId: input.tenantId,
          now: user.createdAt,
        })),
        idempotency: {
          principalId: context.principal.principalId,
          ...input.idempotency,
        },
      }
    : undefined;
  const result = await dependencies.repository.createTenantUser(input.tenantId, user, options);
  if (result.outcome === 'created') return result.user;
  throw new BusinessRuleError(
    'Tenant user creation was not permitted.',
    result.outcome.toUpperCase(),
  );
}

export async function replaceRoles(
  context: RequestContext,
  tenantId: string,
  userId: string,
  roles: readonly string[],
  expectedVersion: number,
  dependencies: ManageTenantUsersDependencies,
): Promise<RoleReplacementResult> {
  await requireTenantAdmin(context, 'replaceTenantUserRoles', dependencies);
  if (context.scope.kind !== 'tenant' || tenantId !== context.scope.tenantId) {
    throw new AuthorizationError('Cross-tenant role assignment is denied.');
  }
  if (
    roles.some((role) => !tenantRoles.includes(role)) ||
    new Set(roles).size !== roles.length
  ) {
    throw new ValidationError('Invalid tenant role catalog selection.');
  }
  const now = dependencies.clock.now();
  const assignments = roles.map((roleId) =>
    normalizeRoleAssignment({
      userId,
      roleId,
      tenantId,
      assignedBy: context.principal.principalId,
      roleScope: 'tenant',
      roleTenantId: tenantId,
      now,
    }),
  );
  const result = await dependencies.repository.replaceRoles(
    tenantId,
    userId,
    assignments,
    {
      expectedVersion,
      actorId: context.principal.principalId,
      sessionId: context.principal.sessionId,
      correlationId: context.correlationId,
      occurredAt: now,
    },
  );
  if (result === 'conflict') {
    throw new BusinessRuleError(
      'Role replacement was not permitted.',
      'ROLE_CONFLICT',
    );
  }
  return result;
}

export async function assignTenantRole(
  context: RequestContext,
  tenantId: string,
  userId: string,
  roleId: string,
  dependencies: ManageTenantUsersDependencies,
): Promise<RoleAssignment> {
  await requireTenantAdmin(context, 'updateTenantUser', dependencies);
  if (context.scope.kind !== 'tenant' || tenantId !== context.scope.tenantId) {
    throw new AuthorizationError('Cross-tenant role assignment is denied.');
  }
  const user = await dependencies.repository.findUserById(tenantId, userId);
  if (user === null) {
    throw new BusinessRuleError('User not found.', 'USER_NOT_FOUND');
  }
  const assignment = assignRole({
    user,
    roleId,
    tenantId,
    assignedBy: context.principal.principalId,
    roleScope: 'tenant',
    roleTenantId: tenantId,
    now: dependencies.clock.now(),
  });
  const result = await dependencies.repository.assignRole(tenantId, assignment);
  if (result !== 'updated') {
    throw new BusinessRuleError(
      'Role assignment was not permitted.',
      'ROLE_CONFLICT',
    );
  }
  return assignment;
}

export async function deactivateTenantUser(
  context: RequestContext,
  tenantId: string,
  userId: string,
  dependencies: ManageTenantUsersDependencies,
): Promise<TenantUser> {
  await requireTenantAdmin(context, 'updateTenantUser', dependencies);
  if (context.scope.kind !== 'tenant' || tenantId !== context.scope.tenantId) {
    throw new AuthorizationError('Cross-tenant deactivation is denied.');
  }
  const user = await dependencies.repository.findUserById(tenantId, userId);
  if (user === null)
    throw new BusinessRuleError('User not found.', 'USER_NOT_FOUND');
  const deactivated = deactivateUser(user, dependencies.clock.now());
  const result = await dependencies.repository.saveUser(tenantId, deactivated);
  if (result !== 'updated') {
    throw new BusinessRuleError(
      'Deactivation was not permitted.',
      'USER_CONFLICT',
    );
  }
  if (dependencies.revoker) {
    await dependencies.revoker.revokeAllForPrincipal(userId);
  }
  return deactivated;
}

export async function reactivateTenantUser(
  context: RequestContext,
  tenantId: string,
  userId: string,
  dependencies: ManageTenantUsersDependencies,
): Promise<TenantUser> {
  await requireTenantAdmin(context, 'updateTenantUser', dependencies);
  if (context.scope.kind !== 'tenant' || tenantId !== context.scope.tenantId) {
    throw new AuthorizationError('Cross-tenant reactivation is denied.');
  }
  const user = await dependencies.repository.findUserById(tenantId, userId);
  if (user === null) {
    throw new BusinessRuleError('User not found.', 'USER_NOT_FOUND');
  }
  const reactivated = reactivateUser(user, dependencies.clock.now());
  const result = await dependencies.repository.saveUser(tenantId, reactivated);
  if (result !== 'updated') {
    throw new BusinessRuleError(
      'Reactivation was not permitted.',
      'USER_CONFLICT',
    );
  }
  return reactivated;
}
