import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface PersistenceDeclaration {
  readonly ownerModuleId: string;
  readonly logicalBoundary: string;
  readonly migrationOwner: string;
  readonly runtimeRole: string;
  readonly crossModuleDependencies: readonly string[];
  readonly sharedAuthoritativeTables: readonly string[];
}

export interface PersistenceCertificationFinding {
  readonly boundary: 'private-persistence';
  readonly source: string;
  readonly remediation: string;
}

export function certifyPersistenceDeclaration(
  declaration: PersistenceDeclaration,
): readonly PersistenceCertificationFinding[] {
  const findings: PersistenceCertificationFinding[] = [];
  if (
    !declaration.ownerModuleId.trim() ||
    !declaration.logicalBoundary.trim() ||
    declaration.migrationOwner !== declaration.ownerModuleId ||
    declaration.runtimeRole !== declaration.ownerModuleId
  ) {
    findings.push({
      boundary: 'private-persistence',
      source: declaration.logicalBoundary,
      remediation:
        'Declare one owning module for state, migrations and the normal runtime role.',
    });
  }
  if (
    declaration.crossModuleDependencies.length > 0 ||
    declaration.sharedAuthoritativeTables.length > 0
  ) {
    findings.push({
      boundary: 'private-persistence',
      source: declaration.logicalBoundary,
      remediation:
        'Remove cross-module SQL, repositories, migration access and shared authoritative tables.',
    });
  }
  return Object.freeze(findings);
}

export function rejectForbiddenPersistenceReference(
  source: string,
  reference: string,
): never {
  if (!source.trim() || !reference.trim()) {
    throw new ValidationError('Persistence source and reference are required.');
  }
  throw new ValidationError(
    `Cross-module persistence access rejected at ${source}: ${reference}`,
  );
}
