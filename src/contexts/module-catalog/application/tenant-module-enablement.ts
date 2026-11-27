import {
  AuthorizationError,
  ValidationError,
} from '../../../shared/application/errors/error-hierarchy';

export interface TenantModuleEnablement {
  readonly tenantId: string;
  readonly moduleInstallationId: string;
  readonly status: 'active' | 'unregistered';
  readonly version: number;
  readonly enabledAt: string;
  readonly updatedAt: string;
}

export function enableTenantModule(input: {
  readonly actorTenantId: string;
  readonly targetTenantId: string;
  readonly moduleInstallationId: string;
  readonly now: string;
}): TenantModuleEnablement {
  if (input.actorTenantId !== input.targetTenantId) {
    throw new AuthorizationError(
      'A tenant cannot mutate another tenant module installation.',
    );
  }
  if (!input.moduleInstallationId.trim()) {
    throw new ValidationError('Module installation id is required.');
  }
  if (!Number.isFinite(Date.parse(input.now))) {
    throw new ValidationError('Tenant module timestamp is invalid.');
  }
  return Object.freeze({
    tenantId: input.actorTenantId,
    moduleInstallationId: input.moduleInstallationId,
    status: 'active',
    version: 1,
    enabledAt: input.now,
    updatedAt: input.now,
  });
}
