import { BusinessRuleError } from '../../../shared/application/errors/error-hierarchy';
import { TenantPersistenceScope } from '../../../shared/application/persistence/persistence-ports';

export type ConfigurationSource = 'environment' | 'file' | 'database';
export type ConfigurationScope =
  | { readonly kind: 'global' }
  | { readonly kind: 'tenant'; readonly tenantId: string }
  | {
      readonly kind: 'module';
      readonly tenantId: string;
      readonly moduleId: string;
    };
export type ConfigurationContent =
  | { readonly kind: 'value'; readonly value: unknown }
  | { readonly kind: 'secret'; readonly secretReference: string };

export interface ConfigurationCandidate {
  readonly key: string;
  readonly source: ConfigurationSource;
  readonly scope: ConfigurationScope;
  readonly content: ConfigurationContent;
}

export interface TenantConfigurationRepository {
  list(
    scope: TenantPersistenceScope,
  ): Promise<readonly ConfigurationCandidate[]>;
  upsert(
    scope: TenantPersistenceScope,
    candidate: ConfigurationCandidate,
  ): Promise<ConfigurationCandidate>;
}

const sourcePriority: Record<ConfigurationSource, number> = {
  environment: 3,
  file: 2,
  database: 1,
};
const scopePriority: Record<ConfigurationScope['kind'], number> = {
  global: 1,
  tenant: 2,
  module: 3,
};

/** Candidates must already be validated, active, and read under authorized tenant scope. */
export function resolveEffectiveTenantValue(
  tenantScope: TenantPersistenceScope,
  key: string,
  moduleId: string | null,
  candidates: readonly ConfigurationCandidate[],
): ConfigurationCandidate | null {
  let winner: ConfigurationCandidate | null = null;
  let ambiguous = false;
  for (const candidate of candidates) {
    if (
      !candidate ||
      !candidate.scope ||
      !Object.hasOwn(sourcePriority, candidate.source) ||
      !Object.hasOwn(scopePriority, candidate.scope.kind)
    ) {
      throw new BusinessRuleError('Invalid effective configuration candidate.');
    }
    if (
      candidate.key !== key ||
      (candidate.scope.kind !== 'global' &&
        candidate.scope.tenantId !== tenantScope.tenantId) ||
      (candidate.scope.kind === 'module' &&
        candidate.scope.moduleId !== moduleId)
    ) {
      continue;
    }

    if (winner === null) {
      winner = candidate;
      continue;
    }
    const sourceDifference =
      sourcePriority[candidate.source] - sourcePriority[winner.source];
    const scopeDifference =
      scopePriority[candidate.scope.kind] - scopePriority[winner.scope.kind];
    if (sourceDifference === 0 && scopeDifference === 0) {
      ambiguous = true;
    } else if (
      sourceDifference > 0 ||
      (sourceDifference === 0 && scopeDifference > 0)
    ) {
      winner = candidate;
      ambiguous = false;
    }
  }
  if (ambiguous) {
    throw new BusinessRuleError(
      'Ambiguous effective configuration candidates.',
    );
  }
  return winner;
}
