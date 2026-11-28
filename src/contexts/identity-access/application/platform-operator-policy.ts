import {
  AuthenticatedPrincipal,
  AuthorizationPort,
} from '../../../shared/application/security/request-context';

export function createPlatformOperatorAuthorization(
  principal: AuthenticatedPrincipal,
): AuthorizationPort {
  return {
    async authorize(context, action) {
      return context.scope.kind === 'platform' &&
        context.principal.principalId === principal.principalId &&
        context.principal.sessionId === principal.sessionId &&
        (action === 'createTenant' || action === 'bootstrapTenantAdministrator')
        ? { allowed: true }
        : { allowed: false, reason: 'Platform operator authority is required.' };
    },
  };
}
