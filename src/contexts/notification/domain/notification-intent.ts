import { DomainError } from '../../../shared/domain/domain-error';

export class NotificationIntentError extends DomainError {
  constructor(message: string) {
    super(message, 'NOTIFICATION_INTENT_VIOLATION');
  }
}

export interface NotificationIntentInput {
  readonly intentId: string;
  readonly idempotencyIdentity: string;
  readonly sourceContext: string;
  readonly sourceModule: string | null;
  readonly sourceCapability: string;
  readonly requestingPrincipalRef: string;
  readonly scopeType: 'tenant' | 'platform';
  readonly tenantId: string | null;
  readonly logicalRecipientRef: string;
  readonly purpose: string;
  readonly notificationType: string;
  readonly requestedChannel: 'EMAIL';
  readonly templateId: string;
  readonly templateVersion: string;
  readonly locale: string;
  readonly validatedParameters: Readonly<Record<string, unknown>>;
  readonly classification: string;
  readonly actionContext: Readonly<Record<string, unknown>> | null;
  readonly correlationId: string;
  readonly traceContext: string | null;
  readonly createdAt: string;
  readonly importance: string | null;
  readonly semanticCategory: string;
}

export interface NotificationIntent extends NotificationIntentInput {
  readonly status: 'accepted' | 'rejected';
}

export function createNotificationIntent(
  input: NotificationIntentInput,
): NotificationIntent {
  for (const [field, value] of [
    ['intentId', input.intentId],
    ['idempotencyIdentity', input.idempotencyIdentity],
    ['sourceContext', input.sourceContext],
    ['sourceCapability', input.sourceCapability],
    ['requestingPrincipalRef', input.requestingPrincipalRef],
    ['logicalRecipientRef', input.logicalRecipientRef],
    ['purpose', input.purpose],
    ['notificationType', input.notificationType],
    ['templateId', input.templateId],
    ['templateVersion', input.templateVersion],
    ['locale', input.locale],
    ['classification', input.classification],
    ['correlationId', input.correlationId],
    ['semanticCategory', input.semanticCategory],
  ] as const) {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new NotificationIntentError(
        `NotificationIntent.${field} is required.`,
      );
    }
  }
  if (
    input.requestedChannel !== 'EMAIL' ||
    (input.scopeType === 'tenant' &&
      (input.tenantId === null || input.tenantId.trim().length === 0)) ||
    (input.scopeType === 'platform' && input.tenantId !== null)
  ) {
    throw new NotificationIntentError(
      'NotificationIntent scope or channel is invalid.',
    );
  }
  if (!Number.isFinite(Date.parse(input.createdAt))) {
    throw new NotificationIntentError(
      'NotificationIntent createdAt is invalid.',
    );
  }
  return Object.freeze({
    ...input,
    validatedParameters: Object.freeze({ ...input.validatedParameters }),
    actionContext:
      input.actionContext === null
        ? null
        : Object.freeze({ ...input.actionContext }),
    status: 'accepted',
  });
}
