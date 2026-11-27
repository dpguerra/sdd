import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface NotificationAuthorityCase {
  readonly caseId: string;
  readonly allowed: boolean;
  readonly tenantMarker: string | null;
  readonly providerSelectedByCaller: boolean;
  readonly classificationDowngradeAttempt: boolean;
  readonly unsafeActionContext: boolean;
  readonly trackingSignal: boolean;
}

export function certifyNotificationAuthority(
  testCase: NotificationAuthorityCase,
): boolean {
  if (
    testCase.providerSelectedByCaller ||
    testCase.classificationDowngradeAttempt ||
    testCase.unsafeActionContext ||
    testCase.trackingSignal ||
    (testCase.tenantMarker !== null &&
      testCase.tenantMarker.includes('PLAINTEXT-SECRET-7f3a'))
  ) {
    if (testCase.allowed) {
      throw new ValidationError(
        'Notification authority case incorrectly allows a prohibited action.',
      );
    }
    return false;
  }
  return testCase.allowed;
}

export interface NotificationLifecycleEvidence {
  readonly accepted: boolean;
  readonly queued: boolean;
  readonly submitted: boolean;
  readonly acceptedByProvider: boolean;
  readonly delivered: boolean;
  readonly unknown: boolean;
  readonly humanReceiptClaim: boolean;
  readonly businessActionMutation: boolean;
}

export function certifyNotificationLifecycle(
  evidence: NotificationLifecycleEvidence,
): boolean {
  if (
    evidence.humanReceiptClaim ||
    evidence.businessActionMutation ||
    (evidence.delivered && evidence.acceptedByProvider === false)
  ) {
    throw new ValidationError(
      'Notification delivery evidence overstates authority or receipt.',
    );
  }
  if (evidence.unknown && evidence.delivered) {
    throw new ValidationError(
      'Unknown Notification state cannot be reported as delivered.',
    );
  }
  return evidence.accepted;
}
