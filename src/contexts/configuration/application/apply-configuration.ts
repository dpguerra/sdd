import {
  BusinessRuleError,
  ValidationError,
} from '../../../shared/application/errors/error-hierarchy';
import {
  ConfigurationValue,
  ConfigurationScopeType,
  ConfigurationSource,
} from '../domain/configuration-records';

export type ConfigurationCandidateRecord = ConfigurationValue;

export function resolveConfigurationEnvironment(
  environment: string,
  candidates: readonly ConfigurationCandidateRecord[],
  key: string,
  scopeType: ConfigurationScopeType,
  tenantId: string | null,
  moduleId: string | null,
): ConfigurationCandidateRecord | null {
  if (!environment.trim()) {
    throw new ValidationError('Configuration environment is required.');
  }
  const sourcePriority: Record<ConfigurationSource, number> = {
    environment: 3,
    file: 2,
    database: 1,
  };
  const scopePriority: Record<ConfigurationScopeType, number> = {
    global: 1,
    tenant: 2,
    module: 3,
  };
  let winner: ConfigurationCandidateRecord | null = null;
  for (const candidate of candidates) {
    if (
      candidate.key !== key ||
      candidate.environment !== environment ||
      candidate.scopeType !== scopeType ||
      (scopeType === 'tenant' && candidate.tenantId !== tenantId) ||
      (scopeType === 'module' &&
        (candidate.tenantId !== tenantId || candidate.moduleId !== moduleId))
    ) {
      continue;
    }
    if (winner === null) {
      winner = candidate;
      continue;
    }
    if (
      sourcePriority[candidate.source] > sourcePriority[winner.source] ||
      (sourcePriority[candidate.source] === sourcePriority[winner.source] &&
        scopePriority[candidate.scopeType] > scopePriority[winner.scopeType])
    ) {
      winner = candidate;
    }
  }
  return winner;
}

export interface ActiveConfigurationState {
  readonly activeValue: unknown | null;
  readonly stagedValue: unknown | null;
  readonly stagedDatabaseUrl: boolean;
  readonly version: number;
  readonly featureFlags: Readonly<Record<string, boolean>>;
}

export function applyConfigurationUpdate(input: {
  readonly state: ActiveConfigurationState;
  readonly key: string;
  readonly value: unknown | null;
  readonly secretReference: string | null;
  readonly activation: 'runtime' | 'restart';
  readonly validFrom: string;
  readonly version: number;
}): ActiveConfigurationState {
  if (
    input.key.toLowerCase().includes('password') ||
    input.key.toLowerCase().includes('secret') ||
    input.key.toLowerCase().includes('token') ||
    input.key.toLowerCase().includes('credential')
  ) {
    if (
      input.secretReference === null ||
      !/^secret:\/\/[^\s]+$/i.test(input.secretReference)
    ) {
      throw new ValidationError(
        'Secret settings require a valid secret reference.',
      );
    }
  }
  if (
    input.key === 'database.url' &&
    (typeof input.value !== 'string' ||
      !/^postgres(?:ql)?s?:\/\//i.test(input.value))
  ) {
    throw new BusinessRuleError(
      'Invalid database URL staged value.',
      'INVALID_DATABASE_URL',
    );
  }
  if (!Number.isFinite(Date.parse(input.validFrom))) {
    throw new ValidationError('Configuration validFrom is invalid.');
  }
  if (input.version !== input.state.version + 1) {
    throw new ValidationError('Configuration precondition version mismatch.');
  }
  if (input.activation === 'restart') {
    return {
      activeValue: input.state.activeValue,
      stagedValue:
        input.secretReference === null ? input.value : input.secretReference,
      stagedDatabaseUrl: input.key === 'database.url',
      version: input.version,
      featureFlags: input.state.featureFlags,
    };
  }
  const nextFeatureFlags =
    input.key.startsWith('feature.') && typeof input.value === 'boolean'
      ? {
          ...input.state.featureFlags,
          [input.key]: input.value,
        }
      : input.state.featureFlags;
  return {
    activeValue:
      input.secretReference === null ? input.value : input.secretReference,
    stagedValue: null,
    stagedDatabaseUrl: false,
    version: input.version,
    featureFlags: nextFeatureFlags,
  };
}
