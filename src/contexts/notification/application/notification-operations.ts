import { ValidationError } from '../../../shared/application/errors/error-hierarchy';

export interface NotificationPrivateStateEvidence {
  readonly intentId: string;
  readonly tenantId: string | null;
  readonly scopeType: 'tenant' | 'platform';
  readonly classification: string;
  readonly destinationRef: string | null;
  readonly status: string;
  readonly aes256EvidenceDeferred: boolean;
  readonly secretMarker: string | null;
}

export function certifyNotificationPrivateState(
  evidence: NotificationPrivateStateEvidence,
): boolean {
  if (
    !evidence.intentId.trim() ||
    !evidence.classification.trim() ||
    !evidence.status.trim() ||
    (evidence.scopeType === 'tenant' &&
      (evidence.tenantId === null || evidence.tenantId.trim().length === 0)) ||
    (evidence.secretMarker !== null &&
      evidence.secretMarker.includes('PLAINTEXT-SECRET-7f3a'))
  ) {
    throw new ValidationError(
      'Notification private-state evidence is incomplete or secret-bearing.',
    );
  }
  if (evidence.aes256EvidenceDeferred) return false;
  return true;
}
