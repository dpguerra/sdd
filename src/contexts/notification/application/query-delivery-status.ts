import {
  AuthorizationError,
  ValidationError,
} from '../../../shared/application/errors/error-hierarchy';
import {
  AuthorizationPort,
  RequestContext,
  requireAuthorization,
  snapshotRequestContext,
} from '../../../shared/application/security/request-context';
import { NotificationDelivery } from '../domain/notification-delivery';

export interface NotificationDeliveryQueryStore {
  get(
    scopeType: 'tenant' | 'platform',
    tenantId: string | null,
    deliveryId: string,
  ): Promise<NotificationDelivery | null>;
}

export interface RedactedNotificationDelivery {
  readonly deliveryId: string;
  readonly intentId: string;
  readonly scopeType: 'tenant' | 'platform';
  readonly tenantId: string | null;
  readonly channel: 'EMAIL';
  readonly status: NotificationDelivery['status'];
  readonly latestOutcome: string;
  readonly attemptCount: number;
  readonly correlationId: string;
  readonly traceContext: string | null;
  readonly evidenceRef: string | null;
}

export async function queryDeliveryStatus(
  context: RequestContext,
  scopeType: 'tenant' | 'platform',
  tenantId: string | null,
  deliveryId: string,
  authorization: AuthorizationPort,
  store: NotificationDeliveryQueryStore,
): Promise<RedactedNotificationDelivery | null> {
  const snapshot = snapshotRequestContext(context);
  await requireAuthorization(
    authorization,
    snapshot,
    'getNotificationDeliveryState',
  );
  if (!deliveryId.trim()) {
    throw new ValidationError('Delivery id is required.');
  }
  if (
    scopeType === 'tenant' &&
    (snapshot.scope.kind !== 'tenant' || snapshot.scope.tenantId !== tenantId)
  ) {
    throw new AuthorizationError(
      'Notification delivery scope mismatches trusted tenant.',
    );
  }
  if (scopeType === 'platform' && snapshot.scope.kind !== 'platform') {
    throw new AuthorizationError(
      'Notification platform status requires platform authority.',
    );
  }
  const delivery = await store.get(scopeType, tenantId, deliveryId);
  if (delivery === null) return null;
  if (delivery.scopeType !== scopeType || delivery.tenantId !== tenantId) {
    throw new AuthorizationError(
      'Notification delivery is outside the authorized scope.',
    );
  }
  return Object.freeze({
    deliveryId: delivery.deliveryId,
    intentId: delivery.intentId,
    scopeType: delivery.scopeType,
    tenantId: delivery.tenantId,
    channel: 'EMAIL',
    status: delivery.status,
    latestOutcome: delivery.latestOutcome,
    attemptCount: delivery.attemptCount,
    correlationId: delivery.correlationId,
    traceContext: delivery.traceContext,
    evidenceRef: delivery.evidenceRef,
  });
}
