import {
  SessionStatusPort,
  requireActiveSession,
} from '../../identity-access/contracts/session-status';
import { AuthorizationError } from '../../../shared/application/errors/error-hierarchy';
import {
  RequestContext,
  snapshotRequestContext,
  tenantScope,
} from '../../../shared/application/security/request-context';
import { Tenant } from '../domain/tenant';

export const DELEGABLE_OPERATIONS = [
  'getTenant',
  'updateTenant',
  'listTenantUsers',
  'createTenantUser',
  'getTenantUser',
  'updateTenantUser',
  'replaceTenantUserRoles',
  'listApiCredentials',
  'issueApiCredential',
  'getApiCredential',
  'revokeApiCredential',
  'listTenantEvents',
  'publishTenantEvent',
  'listEventSubscriptions',
  'createEventSubscription',
  'getEventSubscription',
  'updateEventSubscription',
  'deleteEventSubscription',
  'listSubscriptionFailures',
  'replayFailedDelivery',
  'submitModuleRelease',
  'getTenantModuleSubmission',
  'listInstalledModules',
  'getInstalledModule',
  'installModule',
  'transitionModuleLifecycle',
  'uninstallModule',
  'getTenantLifecycleOperation',
  'listTenantConfigurations',
  'getTenantConfiguration',
  'putTenantConfiguration',
  'listTenantAuditRecords',
  'listComplianceReports',
  'createComplianceReport',
] as const;

export interface DelegatedAdministrationGrant {
  readonly id: string;
  readonly childTenantId: string;
  readonly parentTenantId: string;
  readonly allowedOperations: readonly string[];
  readonly status: 'active' | 'revoked';
  readonly createdBy: string;
  readonly createdAt: string;
  readonly revokedBy: string | null;
  readonly revokedAt: string | null;
  readonly revocationReason: string | null;
}

export interface DelegationSnapshot {
  readonly grant: DelegatedAdministrationGrant;
  readonly parent: Tenant;
  readonly child: Tenant;
}

export interface DelegationReader {
  loadForValidation(
    childTenantId: string,
    grantId: string,
  ): Promise<DelegationSnapshot | null>;
}

export interface ParentAdministrationPolicy {
  /** Revalidate parent membership, Tenant Admin authority, and non-delegable rules. */
  isAllowed(
    context: RequestContext,
    childTenantId: string,
    operation: string,
  ): Promise<boolean>;
}

export interface DelegatedRequestContext extends RequestContext {
  readonly delegation: {
    readonly parentTenantId: string;
    readonly parentActorId: string;
    readonly grantId: string;
  };
}

export interface DelegatedGrantStore {
  create(
    grant: DelegatedAdministrationGrant,
  ): Promise<DelegatedAdministrationGrant>;
  revoke(
    childTenantId: string,
    grantId: string,
    revocation: {
      readonly revokedBy: string;
      readonly revokedAt: string;
      readonly revocationReason: string;
    },
  ): Promise<DelegatedAdministrationGrant | null>;
}

export async function requireDelegatedAdministration(
  context: RequestContext,
  childTenantId: string,
  grantId: string,
  operation: string,
  dependencies: {
    readonly sessions: SessionStatusPort;
    readonly policy: ParentAdministrationPolicy;
    readonly reader: DelegationReader;
  },
): Promise<DelegatedRequestContext> {
  const authority = snapshotRequestContext(context);
  if (
    authority.scope.kind !== 'tenant' ||
    typeof childTenantId !== 'string' ||
    !childTenantId.trim() ||
    typeof grantId !== 'string' ||
    !grantId.trim() ||
    !DELEGABLE_OPERATIONS.some((candidate) => candidate === operation)
  ) {
    throw new AuthorizationError('Delegated administration is not authorized.');
  }

  await requireActiveSession(
    dependencies.sessions,
    authority.principal.sessionId,
    authority.principal.principalId,
  );
  if (
    (await dependencies.policy.isAllowed(
      authority,
      childTenantId,
      operation,
    )) !== true
  ) {
    throw new AuthorizationError('Delegated administration is not authorized.');
  }

  const snapshot = await dependencies.reader.loadForValidation(
    childTenantId,
    grantId,
  );
  if (
    !snapshot ||
    snapshot.grant.id !== grantId ||
    snapshot.grant.status !== 'active' ||
    snapshot.grant.childTenantId !== childTenantId ||
    snapshot.child.id !== childTenantId ||
    snapshot.parent.id !== authority.scope.tenantId ||
    snapshot.parent.status !== 'active' ||
    snapshot.child.status !== 'active' ||
    snapshot.parent.id === snapshot.child.id ||
    snapshot.child.parentTenantId !== snapshot.parent.id ||
    snapshot.grant.parentTenantId !== snapshot.parent.id ||
    snapshot.grant.revokedBy !== null ||
    snapshot.grant.revokedAt !== null ||
    snapshot.grant.revocationReason !== null ||
    !Array.isArray(snapshot.grant.allowedOperations) ||
    !snapshot.grant.allowedOperations.includes(operation)
  ) {
    throw new AuthorizationError('Delegated administration is not authorized.');
  }

  return {
    principal: authority.principal,
    correlationId: authority.correlationId,
    scope: tenantScope(childTenantId),
    delegation: {
      parentTenantId: snapshot.parent.id,
      parentActorId: authority.principal.principalId,
      grantId: snapshot.grant.id,
    },
  };
}
