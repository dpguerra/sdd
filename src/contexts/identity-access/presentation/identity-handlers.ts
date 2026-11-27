import {
  AuthenticationError,
  AuthorizationError,
} from '../../../shared/application/errors/error-hierarchy';
import { RequestContext } from '../../../shared/application/security/request-context';

export type IdentityOperation =
  | 'createTenantUser'
  | 'replaceTenantUserRoles'
  | 'updateTenantUser'
  | 'signIn'
  | 'refresh'
  | 'logout';

export function resolveIdentityOperation(
  operationId: string,
): IdentityOperation {
  const allowed: readonly IdentityOperation[] = [
    'createTenantUser',
    'replaceTenantUserRoles',
    'updateTenantUser',
    'signIn',
    'refresh',
    'logout',
  ];
  if (!allowed.some((operation) => operation === operationId)) {
    throw new AuthorizationError('Identity operation is not contracted.');
  }
  return operationId as IdentityOperation;
}

export function requireIdentityContext(
  context: RequestContext,
  operation: IdentityOperation,
): RequestContext {
  if (
    !context.principal.principalId.trim() ||
    !context.principal.sessionId.trim() ||
    !context.correlationId.trim()
  ) {
    throw new AuthenticationError('Identity request context is incomplete.');
  }
  if (operation === 'signIn' || operation === 'refresh') {
    if (context.scope.kind !== 'tenant') {
      throw new AuthenticationError(
        'Identity sign-in requires explicit tenant context.',
      );
    }
  }
  return Object.freeze({
    principal: Object.freeze({ ...context.principal }),
    scope:
      context.scope.kind === 'tenant'
        ? Object.freeze({
            kind: 'tenant' as const,
            tenantId: context.scope.tenantId,
          })
        : Object.freeze({ kind: 'platform' as const }),
    correlationId: context.correlationId,
  });
}
