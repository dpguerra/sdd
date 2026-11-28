import { ValidationError } from '../../../shared/application/errors/error-hierarchy';
import { createHash } from 'node:crypto';

const lifecycleOperations = [
  'backup', 'restore', 'retention', 'export', 'archive', 'deletion',
  'upgrade', 'uninstall', 'disaster recovery',
] as const;

export interface ModuleDataDeclaration {
  readonly moduleId: string;
  readonly manifestReference: string;
  readonly logicalBoundary: string;
  readonly migrationOwner: string;
  readonly runtimeRole: string;
  readonly projectionSources: readonly string[];
  readonly lifecycle: readonly string[];
  readonly backupRestore: readonly string[];
  readonly capabilityMetadata: readonly string[];
  readonly tenantScoped: boolean;
}

export interface ModuleDataBoundaryCertificationResult {
  readonly certified: boolean;
  readonly missing: readonly string[];
  readonly evidenceReferences: readonly string[];
  readonly copyProtectionGate: 'G-PERSIST-005' | 'G-PERSIST-006' | null;
}

export function validateModuleDataDeclaration(
  declaration: ModuleDataDeclaration,
): void {
  for (const [name, value] of [
    ['moduleId', declaration.moduleId],
    ['manifestReference', declaration.manifestReference],
    ['logicalBoundary', declaration.logicalBoundary],
    ['migrationOwner', declaration.migrationOwner],
    ['runtimeRole', declaration.runtimeRole],
  ] as const) {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new ValidationError(`Module data declaration ${name} is required.`);
    }
  }
  if (declaration.migrationOwner !== declaration.moduleId) {
    throw new ValidationError(
      'Only the owning module may own migration authority.',
    );
  }
  if (declaration.runtimeRole !== declaration.moduleId) {
    throw new ValidationError(
      'Normal runtime identity must be limited to the owning module.',
    );
  }
  if (
    !Array.isArray(declaration.projectionSources) ||
    !Array.isArray(declaration.lifecycle) ||
    !Array.isArray(declaration.backupRestore) ||
    !Array.isArray(declaration.capabilityMetadata)
  ) {
    throw new ValidationError(
      'Module data declaration metadata lists are required.',
    );
  }
  const declared = new Set<string>();
  for (const entry of declaration.lifecycle) {
    if (typeof entry !== 'string') {
      throw new ValidationError('Invalid lifecycle responsibility.');
    }
    const [operation, status, ...reason] = entry.split(':');
    if (
      operation === undefined ||
      !lifecycleOperations.some((name) => name === operation) ||
      declared.has(operation) ||
      (status !== undefined &&
        (status !== 'not-applicable' || !reason.join(':').trim())) ||
      (status === undefined && reason.length > 0)
    ) {
      throw new ValidationError('Invalid lifecycle responsibility or not-applicable reason.');
    }
    declared.add(operation);
  }
  if (lifecycleOperations.some((operation) => !declared.has(operation))) {
    throw new ValidationError('Each lifecycle responsibility must be declared.');
  }
  if (typeof declaration.tenantScoped !== 'boolean') {
    throw new ValidationError(
      'Module data declaration tenant scope is required.',
    );
  }
}

export function certifyModuleDataBoundary(
  declaration: ModuleDataDeclaration,
  evidenceReferences: readonly string[],
): ModuleDataBoundaryCertificationResult {
  validateModuleDataDeclaration(declaration);
  const missing: string[] = [];
  if (declaration.lifecycle.length === 0) missing.push('lifecycle');
  if (declaration.backupRestore.length === 0) missing.push('backupRestore');
  if (declaration.capabilityMetadata.length === 0)
    missing.push('capabilityMetadata');
  if (evidenceReferences.length === 0) missing.push('evidenceReferences');
  return Object.freeze({
    certified: missing.length === 0,
    missing: Object.freeze(missing),
    evidenceReferences: Object.freeze(evidenceReferences.map((reference) =>
      `sha256:${createHash('sha256').update(reference).digest('hex')}`,
    )),
    copyProtectionGate:
      declaration.backupRestore.length > 0 ? 'G-PERSIST-006' : null,
  });
}
