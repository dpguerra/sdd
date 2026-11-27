import { DomainError } from '../../../shared/domain/domain-error';

export class ConfigurationRecordError extends DomainError {
  constructor(message: string) {
    super(message, 'CONFIGURATION_RECORD_VIOLATION');
  }
}

export type ConfigurationSource = 'environment' | 'file' | 'database';
export type ConfigurationScopeType = 'global' | 'tenant' | 'module';

export interface ConfigurationValue {
  readonly id: string;
  readonly key: string;
  readonly source: ConfigurationSource;
  readonly scopeType: ConfigurationScopeType;
  readonly tenantId: string | null;
  readonly moduleId: string | null;
  readonly environment: string;
  readonly version: number;
  readonly value: unknown | null;
  readonly secretReference: string | null;
  readonly secret: boolean;
  readonly validFrom: string;
  readonly updatedAt: string;
}

export interface ConfigurationChange {
  readonly id: string;
  readonly key: string;
  readonly scopeType: ConfigurationScopeType;
  readonly tenantId: string | null;
  readonly moduleId: string | null;
  readonly actor: string;
  readonly reason: string;
  readonly timestamp: string;
  readonly validationResult: 'valid' | 'invalid';
  readonly version: number;
  readonly beforeReference: string | null;
  readonly afterReference: string | null;
  readonly staged: boolean;
}

export function createConfigurationRecord(
  input: ConfigurationValue,
): ConfigurationValue {
  if (
    !input.id.trim() ||
    !input.key.trim() ||
    !input.environment.trim() ||
    !Number.isInteger(input.version) ||
    input.version < 1 ||
    !Number.isFinite(Date.parse(input.validFrom)) ||
    !Number.isFinite(Date.parse(input.updatedAt))
  ) {
    throw new ConfigurationRecordError('ConfigurationValue is incomplete.');
  }
  if (input.secret !== (input.secretReference !== null)) {
    throw new ConfigurationRecordError(
      'Secret configuration must use a secret reference.',
    );
  }
  if (input.secret && input.value !== null) {
    throw new ConfigurationRecordError(
      'Secret configuration cannot contain secret value material.',
    );
  }
  return Object.freeze({ ...input });
}
