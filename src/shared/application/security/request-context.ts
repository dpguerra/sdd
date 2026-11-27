import { AuthorizationError, ValidationError } from '../errors/error-hierarchy';

export interface AuthenticatedPrincipal {
  readonly principalId: string;
  readonly sessionId: string;
}

export type RequestScope =
  | { readonly kind: 'tenant'; readonly tenantId: string }
  | { readonly kind: 'platform' };

export interface RequestContext {
  readonly principal: AuthenticatedPrincipal;
  readonly scope: RequestScope;
  readonly correlationId: string;
}

export type AuthorizationDecision =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly reason: string };

export interface AuthorizationPort {
  authorize(
    context: RequestContext,
    action: string,
  ): Promise<AuthorizationDecision>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonBlank(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function tenantScope(
  tenantId: string,
): Extract<RequestScope, { kind: 'tenant' }> {
  if (typeof tenantId !== 'string' || tenantId.trim().length === 0) {
    throw new ValidationError('Tenant scope requires a tenant identifier.');
  }
  return { kind: 'tenant', tenantId };
}

export function snapshotRequestContext(
  context: RequestContext,
): RequestContext {
  if (
    !isRecord(context) ||
    !isRecord(context.principal) ||
    !isRecord(context.scope) ||
    !isNonBlank(context.principal.principalId) ||
    !isNonBlank(context.principal.sessionId) ||
    !isNonBlank(context.correlationId) ||
    (context.scope.kind !== 'platform' &&
      !(context.scope.kind === 'tenant' && isNonBlank(context.scope.tenantId)))
  ) {
    throw new AuthorizationError(
      'Valid principal, scope, and correlation are required.',
    );
  }
  const scope =
    context.scope.kind === 'platform'
      ? Object.freeze({ kind: 'platform' as const })
      : Object.freeze({
          kind: 'tenant' as const,
          tenantId: context.scope.tenantId,
        });
  return Object.freeze({
    principal: Object.freeze({
      principalId: context.principal.principalId,
      sessionId: context.principal.sessionId,
    }),
    scope,
    correlationId: context.correlationId,
  });
}

export async function requireAuthorization(
  policy: AuthorizationPort,
  context: RequestContext,
  action: string,
): Promise<void> {
  const snapshot = snapshotRequestContext(context);
  if (!isNonBlank(action)) {
    throw new AuthorizationError('A valid action is required.');
  }
  const decision = await policy.authorize(snapshot, action);
  if (!isRecord(decision) || decision.allowed !== true) {
    throw new AuthorizationError('The requested action is not authorized.');
  }
}
