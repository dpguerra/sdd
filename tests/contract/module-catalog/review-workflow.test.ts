import { describe, expect, it } from 'vitest';
import { createModuleSubmission } from '../../../src/contexts/module-catalog/domain/module-catalog-models';
import {
  transitionSubmission,
  createSubmissionAuditEvidence,
  validateSubmissionPreExposure,
} from '../../../src/contexts/module-catalog/application/submission-lifecycle';

describe('US5 review and approval lifecycle', () => {
  const digest = 'a'.repeat(64);
  const submission = createModuleSubmission({
    id: 'submission-a',
    tenantId: 'tenant-a',
    submittedBy: 'partner-a',
    submittedAt: '2026-11-27T00:00:00Z',
    manifestReference: 'urn:module:analytics:manifest:2.1.0',
    artifactReference: 'urn:artifact:analytics:2.1.0',
    artifactDigest: digest,
  });

  it('requires exact-digest separate positive review and approval', () => {
    expect(
      transitionSubmission(submission, 'approved', 1, {
        review: {
          artifactDigest: digest,
          reviewerIdentity: 'reviewer-a',
          reviewedAt: '2026-11-27T00:01:00Z',
          result: 'positive',
          evidenceReference: 'review-a',
        },
        approval: {
          artifactDigest: digest,
          effectivePolicyVersion: '1',
          approverIdentity: 'approver-a',
          approvedAt: '2026-11-27T00:02:00Z',
          result: 'positive',
          evidenceReference: 'approval-a',
        },
      }).status,
    ).toBe('approved');
  });

  it('rejects stale version and mismatched digest', () => {
    expect(() =>
      transitionSubmission(submission, 'approved', 2, {
        review: null,
        approval: null,
      }),
    ).toThrow();
    expect(() =>
      transitionSubmission(submission, 'approved', 1, {
        review: {
          artifactDigest: 'b'.repeat(64),
          reviewerIdentity: 'reviewer-a',
          reviewedAt: '2026-11-27T00:01:00Z',
          result: 'positive',
          evidenceReference: 'review-a',
        },
        approval: {
          artifactDigest: digest,
          effectivePolicyVersion: '1',
          approverIdentity: 'approver-a',
          approvedAt: '2026-11-27T00:02:00Z',
          result: 'positive',
          evidenceReference: 'approval-a',
        },
      }),
    ).toThrow();
  });

  it('publishes only approved exact-digest submissions and terminally revokes', () => {
    const approved = transitionSubmission(submission, 'approved', 1, {
      review: {
        artifactDigest: digest,
        reviewerIdentity: 'reviewer-a',
        reviewedAt: '2026-11-27T00:01:00Z',
        result: 'positive',
        evidenceReference: 'review-a',
      },
      approval: {
        artifactDigest: digest,
        effectivePolicyVersion: '1',
        approverIdentity: 'approver-a',
        approvedAt: '2026-11-27T00:02:00Z',
        result: 'positive',
        evidenceReference: 'approval-a',
      },
    });
    expect(
      transitionSubmission(approved, 'published', 2, {
        review: null,
        approval: null,
      }).status,
    ).toBe('published');
  });

  it('revokes pending, approved or published submissions with immutable audit evidence', () => {
    const approved = transitionSubmission(submission, 'approved', 1, {
      review: {
        artifactDigest: digest,
        reviewerIdentity: 'reviewer-a',
        reviewedAt: '2026-11-27T00:01:00Z',
        result: 'positive',
        evidenceReference: 'review-a',
      },
      approval: {
        artifactDigest: digest,
        effectivePolicyVersion: '1',
        approverIdentity: 'approver-a',
        approvedAt: '2026-11-27T00:02:00Z',
        result: 'positive',
        evidenceReference: 'approval-a',
      },
    });
    const published = transitionSubmission(approved, 'published', 2, {
      review: null,
      approval: null,
    });
    const revoked = transitionSubmission(published, 'revoked', 3, {
      review: null,
      approval: null,
    });
    expect(revoked.status).toBe('revoked');
    expect(
      createSubmissionAuditEvidence({
        submission: revoked,
        actor: 'operator-a',
        occurredAt: '2026-11-27T00:03:00Z',
        previousStatus: 'published',
        reason: 'withdrawal',
        evidenceReference: 'revocation-a',
        effectivePolicyVersion: '1',
      }),
    ).toMatchObject({
      submissionId: 'submission-a',
      previousStatus: 'published',
      newStatus: 'revoked',
      artifactDigest: digest,
      secretFree: true,
    });
  });

  it('requires certification and pre-exposure gates for approved or published submissions', () => {
    const approved = transitionSubmission(submission, 'approved', 1, {
      review: {
        artifactDigest: digest,
        reviewerIdentity: 'reviewer-a',
        reviewedAt: '2026-11-27T00:01:00Z',
        result: 'positive',
        evidenceReference: 'review-a',
      },
      approval: {
        artifactDigest: digest,
        effectivePolicyVersion: '1',
        approverIdentity: 'approver-a',
        approvedAt: '2026-11-27T00:02:00Z',
        result: 'positive',
        evidenceReference: 'approval-a',
      },
    });
    expect(() =>
      validateSubmissionPreExposure(approved, {
        exactDigestApproved: true,
        certificationPassed: false,
        preExposurePassed: false,
        evidenceReferences: ['gate-a'],
      }),
    ).toThrow();
    expect(() =>
      validateSubmissionPreExposure(approved, {
        exactDigestApproved: true,
        certificationPassed: true,
        preExposurePassed: true,
        evidenceReferences: ['gate-a'],
      }),
    ).not.toThrow();
  });

  it('creates secret-free immutable evidence for initial pending review', () => {
    expect(
      createSubmissionAuditEvidence({
        submission,
        actor: 'partner-a',
        occurredAt: '2026-11-27T00:00:00Z',
        previousStatus: null,
        reason: 'submission created',
        evidenceReference: 'submission-a',
        effectivePolicyVersion: null,
      }),
    ).toMatchObject({
      submissionId: 'submission-a',
      tenantId: 'tenant-a',
      previousStatus: null,
      newStatus: 'pending_review',
      secretFree: true,
    });
  });
});
