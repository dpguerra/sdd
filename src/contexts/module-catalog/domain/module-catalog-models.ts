import { DomainError } from '../../../shared/domain/domain-error';

export class ModuleCatalogError extends DomainError {
  constructor(message: string) {
    super(message, 'MODULE_CATALOG_VIOLATION');
  }
}

export type ModuleSubmissionStatus =
  'pending_review' | 'approved' | 'rejected' | 'published' | 'revoked';

export interface ModuleSubmission {
  readonly id: string;
  readonly tenantId: string;
  readonly submittedBy: string;
  readonly submittedAt: string;
  readonly manifestReference: string;
  readonly artifactReference: string;
  readonly artifactDigest: string;
  readonly status: ModuleSubmissionStatus;
  readonly version: number;
}

export interface ModuleDefinition {
  readonly id: string;
  readonly description: string;
  readonly currentVersion: string;
  readonly manifestReference: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type ModuleInstallationStatus =
  | 'pending'
  | 'installing'
  | 'active'
  | 'degraded'
  | 'stopped'
  | 'upgrading'
  | 'uninstalling'
  | 'uninstalled'
  | 'failed';

export interface ModuleInstallation {
  readonly id: string;
  readonly moduleId: string;
  readonly approvedArtifactDigest: string;
  readonly status: ModuleInstallationStatus;
  readonly installedAt: string;
  readonly updatedAt: string;
  readonly failureReason: string | null;
  readonly standardsGraceId: string | null;
}

export interface ModuleReviewDecision {
  readonly artifactDigest: string;
  readonly reviewerIdentity: string;
  readonly reviewedAt: string;
  readonly result: 'positive' | 'negative';
  readonly evidenceReference: string;
}

export interface ModuleApprovalDecision {
  readonly artifactDigest: string;
  readonly effectivePolicyVersion: string;
  readonly approverIdentity: string;
  readonly approvedAt: string;
  readonly result: 'positive' | 'negative';
  readonly evidenceReference: string;
}

export function createModuleSubmission(input: {
  readonly id: string;
  readonly tenantId: string;
  readonly submittedBy: string;
  readonly submittedAt: string;
  readonly manifestReference: string;
  readonly artifactReference: string;
  readonly artifactDigest: string;
}): ModuleSubmission {
  for (const [field, value] of [
    ['id', input.id],
    ['tenantId', input.tenantId],
    ['submittedBy', input.submittedBy],
    ['manifestReference', input.manifestReference],
    ['artifactReference', input.artifactReference],
    ['artifactDigest', input.artifactDigest],
  ] as const) {
    if (!value.trim()) {
      throw new ModuleCatalogError(`ModuleSubmission.${field} is required.`);
    }
  }
  if (!Number.isFinite(Date.parse(input.submittedAt))) {
    throw new ModuleCatalogError('ModuleSubmission submittedAt is invalid.');
  }
  return Object.freeze({
    ...input,
    status: 'pending_review',
    version: 1,
  });
}
