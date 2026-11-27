import {
  AuthorizationError,
  BusinessRuleError,
  ValidationError,
} from '../../../shared/application/errors/error-hierarchy';
import {
  AuthorizationPort,
  RequestContext,
  requireAuthorization,
  snapshotRequestContext,
} from '../../../shared/application/security/request-context';
import {
  createNotificationIntent,
  NotificationIntent,
} from '../domain/notification-intent';
import {
  createNotificationDelivery,
  NotificationDelivery,
} from '../domain/notification-delivery';

export interface NotificationSubmissionInput {
  readonly intentId: string;
  readonly idempotencyKey: string;
  readonly sourceContext: string;
  readonly sourceModule: string | null;
  readonly sourceCapability: string;
  readonly scopeType: 'tenant' | 'platform';
  readonly tenantId: string | null;
  readonly logicalRecipientRef: string;
  readonly purpose: string;
  readonly notificationType: string;
  readonly channel: 'EMAIL';
  readonly templateId: string;
  readonly templateVersion: string;
  readonly locale: string;
  readonly parameters: Readonly<Record<string, unknown>>;
  readonly classification: string;
  readonly actionTarget: string | null;
  readonly actionContext: Readonly<Record<string, unknown>> | null;
  readonly importance: string | null;
  readonly semanticCategory: string;
  readonly now: string;
}

export interface NotificationIntentStore {
  find(
    principalId: string,
    scopeType: 'tenant' | 'platform',
    tenantId: string | null,
    operation: 'submit-notification',
    idempotencyKey: string,
  ): Promise<NotificationIntentRecord | null>;
  save(record: NotificationIntentRecord): Promise<void>;
}

export interface NotificationIntentRecord {
  readonly intent: NotificationIntent;
  readonly delivery: NotificationDelivery;
  readonly fingerprint: string;
  readonly status: 'accepted';
}

function canonicalFingerprint(input: NotificationSubmissionInput): string {
  return JSON.stringify({
    sourceContext: input.sourceContext,
    sourceModule: input.sourceModule,
    sourceCapability: input.sourceCapability,
    scopeType: input.scopeType,
    tenantId: input.tenantId,
    logicalRecipientRef: input.logicalRecipientRef,
    purpose: input.purpose,
    notificationType: input.notificationType,
    channel: input.channel,
    templateId: input.templateId,
    templateVersion: input.templateVersion,
    locale: input.locale,
    parameters: input.parameters,
    classification: input.classification,
    actionTarget: input.actionTarget,
    actionContext: input.actionContext,
    importance: input.importance,
    semanticCategory: input.semanticCategory,
  });
}

export async function submitNotificationIntent(
  context: RequestContext,
  input: NotificationSubmissionInput,
  authorization: AuthorizationPort,
  store: NotificationIntentStore,
): Promise<NotificationIntentRecord> {
  const snapshot = snapshotRequestContext(context);
  await requireAuthorization(
    authorization,
    snapshot,
    'submitNotificationIntent',
  );
  if (
    input.scopeType === 'tenant' &&
    (snapshot.scope.kind !== 'tenant' ||
      snapshot.scope.tenantId !== input.tenantId)
  ) {
    throw new AuthorizationError(
      'Notification tenant scope mismatches trusted context.',
    );
  }
  if (input.scopeType === 'platform' && snapshot.scope.kind !== 'platform') {
    throw new AuthorizationError(
      'Notification platform scope requires platform authority.',
    );
  }
  if (input.channel !== 'EMAIL') {
    throw new ValidationError(
      'Only the EMAIL channel is available in this release.',
    );
  }
  if (!input.idempotencyKey.trim()) {
    throw new ValidationError(
      'Notification intent idempotency identity is required.',
    );
  }
  const fingerprint = canonicalFingerprint(input);
  const principalId = snapshot.principal.principalId;
  const tenantId =
    snapshot.scope.kind === 'tenant' ? snapshot.scope.tenantId : null;
  const existing = await store.find(
    principalId,
    input.scopeType,
    tenantId,
    'submit-notification',
    input.idempotencyKey,
  );
  if (existing !== null) {
    if (existing.fingerprint !== fingerprint) {
      throw new BusinessRuleError(
        'Notification idempotency key was reused with changed fields.',
        'IDEMPOTENCY_KEY_REUSED',
      );
    }
    return existing;
  }
  const intent = createNotificationIntent({
    intentId: input.intentId,
    idempotencyIdentity: input.idempotencyKey,
    sourceContext: input.sourceContext,
    sourceModule: input.sourceModule,
    sourceCapability: input.sourceCapability,
    requestingPrincipalRef: principalId,
    scopeType: input.scopeType,
    tenantId,
    logicalRecipientRef: input.logicalRecipientRef,
    purpose: input.purpose,
    notificationType: input.notificationType,
    requestedChannel: 'EMAIL',
    templateId: input.templateId,
    templateVersion: input.templateVersion,
    locale: input.locale,
    validatedParameters: input.parameters,
    classification: input.classification,
    actionContext: input.actionContext,
    correlationId: snapshot.correlationId,
    traceContext: null,
    createdAt: input.now,
    importance: input.importance,
    semanticCategory: input.semanticCategory,
  });
  const delivery = createNotificationDelivery({
    deliveryId: `delivery:${input.intentId}`,
    intentId: intent.intentId,
    scopeType: intent.scopeType,
    tenantId: intent.tenantId,
    logicalRecipientRef: intent.logicalRecipientRef,
    templateId: intent.templateId,
    templateVersion: intent.templateVersion,
    classification: intent.classification,
    correlationId: intent.correlationId,
    traceContext: intent.traceContext,
    createdAt: intent.createdAt,
  });
  const record: NotificationIntentRecord = Object.freeze({
    intent,
    delivery,
    fingerprint,
    status: 'accepted',
  });
  await store.save(record);
  return record;
}
