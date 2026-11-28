import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface PersistenceDeclaration {
  readonly ownerModuleId: string;
  readonly logicalBoundary: string;
  readonly migrationOwner: string;
  readonly runtimeRole: string;
  readonly crossModuleDependencies: readonly string[];
  readonly sharedAuthoritativeTables: readonly string[];
  readonly publishedContracts: readonly {
    readonly previousVersion: string;
    readonly version: string;
    readonly previousContent: string;
    readonly content: string;
  }[];
}

export interface PersistenceCertificationFinding {
  readonly boundary: 'private-persistence';
  readonly source: string;
  readonly remediation: string;
}

export interface PersistenceBoundaryEvidence {
  readonly ownerModuleId: string;
  readonly migrationOwner: string;
  readonly runtimeRole: string;
  readonly migrationRole: string;
  readonly tenantScoped: boolean;
  readonly crossModuleAccessAttempts: readonly string[];
  readonly persistedCopies: readonly {
    readonly kind:
      | 'primary'
      | 'projection'
      | 'migration'
      | 'backup'
      | 'restore'
      | 'export'
      | 'archive'
      | 'analytics'
      | 'dead-letter';
    readonly tenantScoped: boolean;
    readonly classification:
      'public' | 'internal' | 'confidential' | 'restricted';
    readonly aes256Protection: 'present' | 'missing';
    readonly retentionGoverned: boolean;
    readonly accessControlled: boolean;
  }[];
  readonly copyProtectionGate: 'G-PERSIST-005' | 'closed';
}

export function certifyPersistenceEvidence(
  evidence: PersistenceBoundaryEvidence,
): readonly PersistenceCertificationFinding[] {
  const findings: PersistenceCertificationFinding[] = [];
  if (
    evidence.ownerModuleId !== evidence.migrationOwner ||
    evidence.ownerModuleId !== evidence.runtimeRole
  ) {
    findings.push({
      boundary: 'private-persistence',
      source: evidence.ownerModuleId,
      remediation:
        'Migration and normal runtime identities must remain attributable to the owning module.',
    });
  }
  if (evidence.migrationRole === evidence.runtimeRole) {
    findings.push({
      boundary: 'private-persistence',
      source: evidence.ownerModuleId,
      remediation:
        'Elevated migration identity must be separate from normal runtime identity.',
    });
  }
  if (evidence.crossModuleAccessAttempts.length > 0) {
    findings.push({
      boundary: 'private-persistence',
      source: evidence.ownerModuleId,
      remediation:
        'Reject and remediate all cross-module persistence access attempts.',
    });
  }
  if (!evidence.tenantScoped) {
    findings.push({
      boundary: 'private-persistence',
      source: evidence.ownerModuleId,
      remediation:
        'Declare and enforce tenant scope for tenant-owned persistence and copies.',
    });
  }
  if (evidence.persistedCopies.length === 0) {
    findings.push({
      boundary: 'private-persistence',
      source: evidence.ownerModuleId,
      remediation: 'Provide applicable persisted-copy protection evidence.',
    });
  }
  for (const copy of evidence.persistedCopies) {
    if (
      evidence.copyProtectionGate === 'G-PERSIST-005' &&
      copy.classification !== 'public'
    ) {
      findings.push({
        boundary: 'private-persistence',
        source: `${evidence.ownerModuleId}/${copy.kind}`,
        remediation:
          'Sensitive persisted copies remain blocked until G-PERSIST-005 evidence is closed.',
      });
    }
    if (
      copy.tenantScoped !== evidence.tenantScoped ||
      copy.aes256Protection !== 'present'
    ) {
      findings.push({
        boundary: 'private-persistence',
        source: `${evidence.ownerModuleId}/${copy.kind}`,
        remediation:
          'Preserve tenant scope and documented AES-256 at-rest protection evidence for persisted copies.',
      });
    }
    if (copy.retentionGoverned !== true || copy.accessControlled !== true) {
      findings.push({
        boundary: 'private-persistence',
        source: `${evidence.ownerModuleId}/${copy.kind}`,
        remediation:
          'Provide retention and access-control evidence for each persisted copy.',
      });
    }
  }
  if (evidence.copyProtectionGate === 'G-PERSIST-005') {
    findings.push({
      boundary: 'private-persistence',
      source: evidence.ownerModuleId,
      remediation:
        'AES-256 and key-management evidence is blocked until G-PERSIST-005 closes.',
    });
  }
  return Object.freeze(findings);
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
  if (!Array.isArray(declaration.publishedContracts)) {
    findings.push({
      boundary: 'private-persistence',
      source: declaration.logicalBoundary,
      remediation: 'Provide published contract change and version evidence.',
    });
  } else if (declaration.publishedContracts.some((contract) =>
    typeof contract.previousVersion !== 'string' ||
    typeof contract.version !== 'string' ||
    typeof contract.previousContent !== 'string' ||
    typeof contract.content !== 'string' ||
    !contract.previousVersion.trim() ||
    !contract.version.trim() ||
    (contract.previousContent !== contract.content &&
      contract.previousVersion === contract.version),
  )) {
    findings.push({
      boundary: 'private-persistence',
      source: declaration.logicalBoundary,
      remediation: 'A changed published contract requires a version change.',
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
