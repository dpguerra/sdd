import { ValidationError } from '../../../shared/application/errors/error-hierarchy';
import {
  ModuleApprovalDecision,
  ModuleReviewDecision,
  ModuleSubmission,
  ModuleSubmissionStatus,
} from '../domain/module-catalog-models';

export interface ModuleSubmissionStore {
  get(id: string): Promise<ModuleSubmission | null>;
  save(submission: ModuleSubmission): Promise<void>;
}

export interface SubmissionEvidence {
  readonly review: ModuleReviewDecision | null;
  readonly approval: ModuleApprovalDecision | null;
}

export interface SubmissionAuditEvidence {
  readonly submissionId: string;
  readonly tenantId: string;
  readonly actor: string;
  readonly occurredAt: string;
  readonly previousStatus: ModuleSubmissionStatus | null;
  readonly newStatus: ModuleSubmissionStatus;
  readonly artifactDigest: string;
  readonly reason: string;
  readonly evidenceReference: string;
  readonly effectivePolicyVersion: string | null;
  readonly secretFree: true;
}

export interface SubmissionPreExposureEvidence {
  readonly exactDigestApproved: boolean;
  readonly certificationPassed: boolean;
  readonly preExposurePassed: boolean;
  readonly evidenceReferences: readonly string[];
}

export function validateSubmissionPreExposure(
  submission: ModuleSubmission,
  evidence: SubmissionPreExposureEvidence,
): void {
  if (submission.status !== 'approved' && submission.status !== 'published') {
    throw new ValidationError(
      'Only approved or published submissions may enter exposure evaluation.',
    );
  }
  if (
    !evidence.exactDigestApproved ||
    !evidence.certificationPassed ||
    !evidence.preExposurePassed ||
    evidence.evidenceReferences.length === 0
  ) {
    throw new ValidationError(
      'Mandatory certification and pre-exposure gates have not passed.',
    );
  }
}

export function createSubmissionAuditEvidence(input: {
  readonly submission: ModuleSubmission;
  readonly actor: string;
  readonly occurredAt: string;
  readonly previousStatus: ModuleSubmissionStatus | null;
  readonly reason: string;
  readonly evidenceReference: string;
  readonly effectivePolicyVersion: string | null;
}): SubmissionAuditEvidence {
  if (
    !input.actor.trim() ||
    !input.reason.trim() ||
    !input.evidenceReference.trim() ||
    !Number.isFinite(Date.parse(input.occurredAt))
  ) {
    throw new ValidationError('Submission audit evidence is incomplete.');
  }
  return Object.freeze({
    submissionId: input.submission.id,
    tenantId: input.submission.tenantId,
    actor: input.actor,
    occurredAt: input.occurredAt,
    previousStatus: input.previousStatus,
    newStatus: input.submission.status,
    artifactDigest: input.submission.artifactDigest,
    reason: input.reason,
    evidenceReference: input.evidenceReference,
    effectivePolicyVersion: input.effectivePolicyVersion,
    secretFree: true,
  });
}

export function transitionSubmission(
  submission: ModuleSubmission,
  target: ModuleSubmissionStatus,
  expectedVersion: number,
  evidence: SubmissionEvidence,
): ModuleSubmission {
  if (submission.version !== expectedVersion) {
    throw new ValidationError('Submission precondition version is stale.');
  }
  if (submission.status === 'rejected' || submission.status === 'revoked') {
    throw new ValidationError('Submission lifecycle is terminal.');
  }
  let allowed = false;
  if (
    submission.status === 'pending_review' &&
    target === 'approved' &&
    evidence.review?.result === 'positive' &&
    evidence.review.artifactDigest === submission.artifactDigest &&
    evidence.approval?.result === 'positive' &&
    evidence.approval.artifactDigest === submission.artifactDigest
  ) {
    allowed = true;
  }
  if (
    submission.status === 'pending_review' &&
    target === 'rejected' &&
    (evidence.review?.result === 'negative' ||
      evidence.approval?.result === 'negative')
  ) {
    allowed = true;
  }
  if (
    ['pending_review', 'approved', 'published'].includes(submission.status) &&
    target === 'revoked'
  ) {
    allowed = true;
  }
  if (submission.status === 'approved' && target === 'published') {
    allowed = true;
  }
  if (!allowed) {
    throw new ValidationError(
      'Submission lifecycle transition is not allowed.',
    );
  }
  return Object.freeze({
    ...submission,
    status: target,
    version: submission.version + 1,
  });
}
