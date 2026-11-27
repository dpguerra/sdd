import { ValidationError } from '../../../shared/application/errors/error-hierarchy';
import { ModuleInstallation } from '../domain/module-catalog-models';

export interface ModuleDependency {
  readonly moduleId: string;
  readonly versionConstraint: string;
  readonly approvedArtifactDigest: string;
}

export interface ModuleLifecycleStore {
  get(id: string): Promise<ModuleInstallation | null>;
  save(installation: ModuleInstallation): Promise<void>;
}

export interface ModuleDependencyCatalog {
  resolve(
    moduleId: string,
    versionConstraint: string,
  ): Promise<ModuleInstallation | null>;
}

export interface PendingModuleDeliveryObligation {
  readonly eventId: string;
  readonly subscriberModuleId: string;
  readonly status: 'pending' | 'retryable';
}

export function validateModuleRemoval(
  pendingObligations: readonly PendingModuleDeliveryObligation[],
): 'pending' | 'removable' {
  return pendingObligations.some(
    (obligation) =>
      obligation.status === 'pending' || obligation.status === 'retryable',
  )
    ? 'pending'
    : 'removable';
}

export function validateEventUpgradeCompatibility(
  supportedEventSchemaVersions: readonly string[],
  requiredEventSchemaVersions: readonly string[],
  pendingDeliveryCount: number,
): boolean {
  return (
    pendingDeliveryCount === 0 ||
    requiredEventSchemaVersions.every((version) =>
      supportedEventSchemaVersions.includes(version),
    )
  );
}

export function evaluateOptionalModuleFailure(
  failedModuleId: string,
  dependencyGraph: Readonly<Record<string, readonly string[]>>,
): readonly string[] {
  if (!failedModuleId.trim()) {
    throw new ValidationError('Failed module id is required.');
  }
  if (
    !(failedModuleId in dependencyGraph) &&
    !Object.values(dependencyGraph).some((dependencies) =>
      dependencies.includes(failedModuleId),
    )
  ) {
    throw new ValidationError('Unknown failed module id.');
  }
  const unavailable = new Set<string>([failedModuleId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const [moduleId, dependencies] of Object.entries(dependencyGraph)) {
      if (
        !unavailable.has(moduleId) &&
        dependencies.some((dependency) => unavailable.has(dependency))
      ) {
        unavailable.add(moduleId);
        changed = true;
      }
    }
  }
  return Object.freeze(
    [...unavailable].filter((moduleId) => moduleId !== 'core').sort(),
  );
}

export function reconcileRevokedSubmissionAvailability(
  pendingObligations: readonly PendingModuleDeliveryObligation[],
): 'withdrawn' | 'pending-drain' {
  return validateModuleRemoval(pendingObligations) === 'pending'
    ? 'pending-drain'
    : 'withdrawn';
}

export function detectDependencyCycle(
  moduleId: string,
  dependencies: readonly ModuleDependency[],
): boolean {
  return dependencies.some(
    (dependency) =>
      dependency.moduleId === moduleId ||
      dependency.versionConstraint.includes(moduleId),
  );
}

export function createApprovedInstallation(input: {
  readonly id: string;
  readonly moduleId: string;
  readonly approvedArtifactDigest: string;
  readonly now: string;
  readonly dependencies: readonly ModuleDependency[];
}): ModuleInstallation {
  if (detectDependencyCycle(input.moduleId, input.dependencies)) {
    throw new ValidationError('Module dependency cycle is not allowed.');
  }
  if (
    !input.approvedArtifactDigest ||
    !/^[a-fA-F0-9]{64}$/.test(input.approvedArtifactDigest)
  ) {
    throw new ValidationError(
      'Approved module artifact must use an immutable SHA-256 digest.',
    );
  }
  return Object.freeze({
    id: input.id,
    moduleId: input.moduleId,
    approvedArtifactDigest: input.approvedArtifactDigest,
    status: 'pending',
    installedAt: input.now,
    updatedAt: input.now,
    failureReason: null,
    standardsGraceId: null,
  });
}

export function transitionModuleInstallation(
  installation: ModuleInstallation,
  target:
    | 'installing'
    | 'active'
    | 'degraded'
    | 'stopped'
    | 'upgrading'
    | 'uninstalling'
    | 'uninstalled'
    | 'failed',
  now: string,
  approvedArtifactDigest: string,
  failureReason: string | null = null,
): ModuleInstallation {
  if (installation.approvedArtifactDigest !== approvedArtifactDigest) {
    throw new ValidationError('Module installation approval digest mismatch.');
  }
  if (!Number.isFinite(Date.parse(now))) {
    throw new ValidationError('Module installation timestamp is invalid.');
  }
  return Object.freeze({
    ...installation,
    status: target,
    updatedAt: now,
    failureReason,
  });
}
