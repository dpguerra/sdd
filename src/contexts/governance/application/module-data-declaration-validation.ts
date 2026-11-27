import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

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
    evidenceReferences: Object.freeze([...evidenceReferences]),
    copyProtectionGate:
      declaration.backupRestore.length > 0 ? 'G-PERSIST-006' : null,
  });
}
