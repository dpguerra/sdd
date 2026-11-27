import {
  AuthorizationError,
  ValidationError,
} from '../../../shared/application/errors/error-hierarchy';
import {
  AuthorizationPort,
  RequestContext,
  requireAuthorization,
  snapshotRequestContext,
} from '../../../shared/application/security/request-context';
import { ConfigurationChange } from '../domain/configuration-records';

export interface ConfigurationHistoryStore {
  save(change: ConfigurationChange): Promise<void>;
  getLastVersion(
    tenantId: string | null,
    moduleId: string | null,
    key: string,
  ): Promise<number>;
}

export async function applyAuthorizedConfigurationChange(input: {
  readonly context: RequestContext;
  readonly authorization: AuthorizationPort;
  readonly history: ConfigurationHistoryStore;
  readonly tenantId: string | null;
  readonly moduleId: string | null;
  readonly key: string;
  readonly secretReference: string | null;
  readonly beforeReference: string | null;
  readonly afterReference: string | null;
  readonly reason: string;
  readonly expectedVersion: number;
  readonly timestamp: string;
  readonly staged: boolean;
}): Promise<ConfigurationChange> {
  const context = snapshotRequestContext(input.context);
  await requireAuthorization(
    input.authorization,
    context,
    'putTenantConfiguration',
  );
  if (context.scope.kind !== 'tenant' && context.scope.kind !== 'platform') {
    throw new AuthorizationError('Configuration scope is not authorized.');
  }
  if (
    context.scope.kind === 'tenant' &&
    input.tenantId !== context.scope.tenantId
  ) {
    throw new AuthorizationError('Cross-tenant configuration change denied.');
  }
  if (!input.key.trim() || !input.reason.trim()) {
    throw new ValidationError(
      'Configuration key and audit reason are required.',
    );
  }
  if (/PLAINTEXT-SECRET-[A-Za-z0-9-]+/.test(input.reason)) {
    throw new ValidationError(
      'Audit reason must not contain plaintext secret material.',
    );
  }
  if (
    /password|secret|token|credential/i.test(input.key) &&
    (input.secretReference === null ||
      !/^secret:\/\/[^\s]+$/i.test(input.secretReference))
  ) {
    throw new ValidationError(
      'Secret settings require a valid secret reference.',
    );
  }
  if (!Number.isInteger(input.expectedVersion) || input.expectedVersion < 1) {
    throw new ValidationError(
      'A strong configuration precondition is required.',
    );
  }
  const lastVersion = await input.history.getLastVersion(
    input.tenantId,
    input.moduleId,
    input.key,
  );
  if (input.expectedVersion !== lastVersion + 1) {
    throw new ValidationError('Configuration precondition version mismatch.');
  }
  if (!Number.isFinite(Date.parse(input.timestamp))) {
    throw new ValidationError('Configuration audit timestamp is invalid.');
  }
  const change = Object.freeze({
    id: `configuration-change:${input.key}:${input.expectedVersion}`,
    key: input.key,
    scopeType:
      input.moduleId !== null
        ? ('module' as const)
        : input.tenantId !== null
          ? ('tenant' as const)
          : ('global' as const),
    tenantId: input.tenantId,
    moduleId: input.moduleId,
    actor: context.principal.principalId,
    reason: input.reason,
    timestamp: input.timestamp,
    validationResult: 'valid' as const,
    version: input.expectedVersion,
    beforeReference: input.beforeReference,
    afterReference: input.secretReference ?? input.afterReference,
    staged: input.staged,
  });
  await input.history.save(change);
  return change;
}
