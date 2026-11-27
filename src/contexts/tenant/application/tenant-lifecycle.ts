import {
  SessionStatusPort,
  requireActiveSession,
} from '../../identity-access/contracts/session-status';
import {
  AuthorizationError,
  BusinessRuleError,
  InfrastructureError,
  ValidationError,
} from '../../../shared/application/errors/error-hierarchy';
import {
  AuthorizationPort,
  RequestContext,
  requireAuthorization,
  snapshotRequestContext,
} from '../../../shared/application/security/request-context';
import { requireNonBlank } from '../../../shared/application/validation/request-validation';
import {
  changeTenantStatus,
  Tenant,
  TenantStatus,
  validateTenantNameAndSlug,
} from '../domain/tenant';
import { PlatformPersistenceScope } from './ports/tenant-repository';

export interface TenantProvisioningCommand {
  readonly scope: PlatformPersistenceScope;
  readonly name: string;
  readonly slug: string;
  readonly parentTenantId: string | null;
  readonly idempotencyKey: string;
  readonly actorId: string;
  readonly correlationId: string;
}

export type ProvisioningResult =
  | { readonly outcome: 'created'; readonly tenant: Tenant }
  | {
      readonly outcome:
        'slug_conflict' | 'parent_not_found' | 'idempotency_conflict';
    };

export interface TenantProvisioningPort {
  /** Provision an isolated tenant with attributable audit and atomic slug and replay rules. */
  provision(command: TenantProvisioningCommand): Promise<ProvisioningResult>;
}

export interface TenantLifecyclePort {
  find(
    scope: PlatformPersistenceScope,
    tenantId: string,
  ): Promise<{ readonly tenant: Tenant; readonly version: string } | null>;
  /** Save with attributable audit; a stale version has no effect. */
  save(command: {
    readonly scope: PlatformPersistenceScope;
    readonly tenant: Tenant;
    readonly expectedVersion: string;
    readonly actorId: string;
    readonly correlationId: string;
  }): Promise<{ readonly outcome: 'updated' | 'version_conflict' }>;
}

export interface TenantLifecycleDependencies {
  readonly authorization: AuthorizationPort;
  readonly sessions: SessionStatusPort;
  readonly clock: { now(): string };
  readonly provisioning: TenantProvisioningPort;
  readonly lifecycle: TenantLifecyclePort;
}

async function requirePlatformAuthority(
  context: RequestContext,
  action: string,
  dependencies: TenantLifecycleDependencies,
): Promise<RequestContext & { readonly scope: PlatformPersistenceScope }> {
  const snapshot = snapshotRequestContext(context);
  if (snapshot.scope.kind !== 'platform') {
    throw new AuthorizationError('This operation requires platform authority.');
  }
  await requireAuthorization(dependencies.authorization, snapshot, action);
  await requireActiveSession(
    dependencies.sessions,
    snapshot.principal.sessionId,
    snapshot.principal.principalId,
  );
  return { ...snapshot, scope: snapshot.scope };
}

export async function provisionTenant(
  context: RequestContext,
  input: {
    readonly name: string;
    readonly slug: string;
    readonly parentTenantId: string | null;
  },
  idempotencyKey: string,
  dependencies: TenantLifecycleDependencies,
): Promise<Tenant> {
  const authority = await requirePlatformAuthority(
    context,
    'createTenant',
    dependencies,
  );
  if (
    typeof input !== 'object' ||
    input === null ||
    Array.isArray(input) ||
    (Object.getPrototypeOf(input) !== Object.prototype &&
      Object.getPrototypeOf(input) !== null) ||
    !Object.hasOwn(input, 'name') ||
    !Object.hasOwn(input, 'slug') ||
    !Object.hasOwn(input, 'parentTenantId') ||
    Reflect.ownKeys(input).some(
      (key) => key !== 'name' && key !== 'slug' && key !== 'parentTenantId',
    )
  ) {
    throw new ValidationError('Invalid tenant provisioning input.');
  }
  validateTenantNameAndSlug(input.name, input.slug);
  if (input.parentTenantId !== null) {
    requireNonBlank(input.parentTenantId, 'parentTenantId');
  }
  if (
    typeof idempotencyKey !== 'string' ||
    idempotencyKey.length < 1 ||
    idempotencyKey.length > 255
  ) {
    throw new ValidationError('Invalid idempotency key.');
  }
  const command: TenantProvisioningCommand = Object.freeze({
    scope: authority.scope,
    name: input.name,
    slug: input.slug,
    parentTenantId: input.parentTenantId,
    idempotencyKey,
    actorId: authority.principal.principalId,
    correlationId: authority.correlationId,
  });
  const result = await dependencies.provisioning.provision(command);
  switch (result?.outcome) {
    case 'created':
      if (
        !result.tenant ||
        typeof result.tenant.id !== 'string' ||
        !result.tenant.id.trim() ||
        typeof result.tenant.isolationRoot !== 'string' ||
        !result.tenant.isolationRoot.trim() ||
        result.tenant.id === result.tenant.parentTenantId ||
        result.tenant.name !== command.name ||
        result.tenant.slug !== command.slug ||
        result.tenant.parentTenantId !== command.parentTenantId ||
        result.tenant.status !== 'active'
      ) {
        throw new InfrastructureError(
          'Provisioning returned inconsistent tenant metadata.',
        );
      }
      return result.tenant;
    case 'slug_conflict':
      throw new BusinessRuleError(
        'Tenant slug is already in use.',
        'TENANT_SLUG_CONFLICT',
      );
    case 'parent_not_found':
      throw new BusinessRuleError(
        'Parent tenant was not found.',
        'PARENT_TENANT_NOT_FOUND',
      );
    case 'idempotency_conflict':
      throw new BusinessRuleError(
        'The idempotency key was reused for a different request.',
        'IDEMPOTENCY_KEY_REUSED',
      );
    default:
      throw new InfrastructureError('Provisioning returned an invalid result.');
  }
}

export async function setTenantStatus(
  context: RequestContext,
  tenantId: string,
  status: TenantStatus,
  expectedVersion: string,
  dependencies: TenantLifecycleDependencies,
): Promise<Tenant> {
  const authority = await requirePlatformAuthority(
    context,
    'setTenantSuspension',
    dependencies,
  );
  requireNonBlank(tenantId, 'tenantId');
  if (
    typeof expectedVersion !== 'string' ||
    !/^"[\x21\x23-\x7e\x80-\xff]*"$/.test(expectedVersion)
  ) {
    throw new ValidationError('A strong version precondition is required.');
  }
  if (status !== 'active' && status !== 'suspended') {
    throw new ValidationError('Invalid tenant status.');
  }
  const current = await dependencies.lifecycle.find(authority.scope, tenantId);
  if (!current || current.tenant.id !== tenantId) {
    throw new BusinessRuleError('Tenant was not found.', 'TENANT_NOT_FOUND');
  }
  if (current.version !== expectedVersion) {
    throw new BusinessRuleError(
      'Tenant version does not match.',
      'TENANT_VERSION_CONFLICT',
    );
  }
  if (current.tenant.status === status) {
    return current.tenant;
  }
  const tenant = changeTenantStatus(
    current.tenant,
    status,
    dependencies.clock.now(),
  );
  const result = await dependencies.lifecycle.save({
    scope: authority.scope,
    tenant,
    expectedVersion,
    actorId: authority.principal.principalId,
    correlationId: authority.correlationId,
  });
  if (result?.outcome === 'version_conflict') {
    throw new BusinessRuleError(
      'Tenant version does not match.',
      'TENANT_VERSION_CONFLICT',
    );
  }
  if (result?.outcome !== 'updated') {
    throw new InfrastructureError(
      'Lifecycle repository returned an invalid result.',
    );
  }
  return tenant;
}
