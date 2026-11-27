import { DomainError } from '../../../shared/domain/domain-error';

export class NotificationDeliveryError extends DomainError {
  constructor(message: string) {
    super(message, 'NOTIFICATION_DELIVERY_VIOLATION');
  }
}

export type NotificationDeliveryStatus =
  | 'accepted_by_platform_notification'
  | 'queued'
  | 'submitted_to_provider'
  | 'accepted_by_provider'
  | 'delivered'
  | 'retryable_failure'
  | 'terminal_failure'
  | 'unknown';

export interface NotificationDelivery {
  readonly deliveryId: string;
  readonly intentId: string;
  readonly scopeType: 'tenant' | 'platform';
  readonly tenantId: string | null;
  readonly logicalRecipientRef: string;
  readonly resolvedChannel: 'EMAIL';
  readonly destinationRef: string | null;
  readonly templateId: string;
  readonly templateVersion: string;
  readonly classification: string;
  readonly status: NotificationDeliveryStatus;
  readonly latestOutcome: string;
  readonly attemptCount: number;
  readonly createdAt: string;
  readonly acceptedAt: string | null;
  readonly queuedAt: string | null;
  readonly submittedAt: string | null;
  readonly providerAcceptedAt: string | null;
  readonly deliveredAt: string | null;
  readonly latestOutcomeAt: string | null;
  readonly correlationId: string;
  readonly traceContext: string | null;
  readonly evidenceRef: string | null;
}

export interface NotificationProviderResult {
  readonly status:
    | 'queued'
    | 'submitted'
    | 'accepted'
    | 'delivered'
    | 'retryable_failure'
    | 'terminal_failure'
    | 'unknown';
  readonly evidenceRef: string;
  readonly normalizedOutcome: string;
  readonly at?: string;
}

export function createNotificationDelivery(input: {
  readonly deliveryId: string;
  readonly intentId: string;
  readonly scopeType: 'tenant' | 'platform';
  readonly tenantId: string | null;
  readonly logicalRecipientRef: string;
  readonly templateId: string;
  readonly templateVersion: string;
  readonly classification: string;
  readonly correlationId: string;
  readonly traceContext: string | null;
  readonly createdAt: string;
}): NotificationDelivery {
  for (const [field, value] of [
    ['deliveryId', input.deliveryId],
    ['intentId', input.intentId],
    ['logicalRecipientRef', input.logicalRecipientRef],
    ['templateId', input.templateId],
    ['templateVersion', input.templateVersion],
    ['classification', input.classification],
    ['correlationId', input.correlationId],
  ] as const) {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new NotificationDeliveryError(
        `NotificationDelivery.${field} is required.`,
      );
    }
  }
  if (
    (input.scopeType === 'tenant' &&
      (input.tenantId === null || input.tenantId.trim().length === 0)) ||
    (input.scopeType === 'platform' && input.tenantId !== null)
  ) {
    throw new NotificationDeliveryError(
      'NotificationDelivery scope is invalid.',
    );
  }
  if (!Number.isFinite(Date.parse(input.createdAt))) {
    throw new NotificationDeliveryError(
      'NotificationDelivery createdAt is invalid.',
    );
  }
  return Object.freeze({
    ...input,
    resolvedChannel: 'EMAIL',
    destinationRef: null,
    status: 'accepted_by_platform_notification',
    latestOutcome: 'accepted',
    attemptCount: 0,
    acceptedAt: input.createdAt,
    queuedAt: null,
    submittedAt: null,
    providerAcceptedAt: null,
    deliveredAt: null,
    latestOutcomeAt: input.createdAt,
    evidenceRef: null,
  });
}

export function applyNotificationProviderResult(
  delivery: NotificationDelivery,
  result: NotificationProviderResult,
  now: string,
): NotificationDelivery {
  if (!result.evidenceRef.trim()) {
    throw new NotificationDeliveryError('Provider outcome requires evidence.');
  }
  if (!result.normalizedOutcome.trim()) {
    throw new NotificationDeliveryError(
      'Provider outcome requires normalized evidence.',
    );
  }
  if (!Number.isFinite(Date.parse(now))) {
    throw new NotificationDeliveryError(
      'Notification delivery outcome timestamp is invalid.',
    );
  }
  let status: NotificationDeliveryStatus;
  switch (result.status) {
    case 'queued':
      status = 'queued';
      break;
    case 'submitted':
      status = 'submitted_to_provider';
      break;
    case 'accepted':
      status = 'accepted_by_provider';
      break;
    case 'delivered':
      status = 'delivered';
      break;
    case 'retryable_failure':
      status = 'retryable_failure';
      break;
    case 'terminal_failure':
      status = 'terminal_failure';
      break;
    case 'unknown':
      status = 'unknown';
      break;
  }
  return Object.freeze({
    ...delivery,
    status,
    latestOutcome: result.normalizedOutcome,
    attemptCount: delivery.attemptCount + 1,
    queuedAt: result.status === 'queued' ? now : delivery.queuedAt,
    submittedAt: result.status === 'submitted' ? now : delivery.submittedAt,
    providerAcceptedAt:
      result.status === 'accepted' ? now : delivery.providerAcceptedAt,
    deliveredAt: result.status === 'delivered' ? now : delivery.deliveredAt,
    latestOutcomeAt: now,
    evidenceRef: result.evidenceRef,
  });
}
