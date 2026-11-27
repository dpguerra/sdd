import {
  AuthorizationError,
  ValidationError,
} from '../../../shared/application/errors/error-hierarchy';

export interface EventDelivery {
  readonly eventId: string;
  readonly subscriptionId: string;
  readonly subscriberModuleId: string;
  readonly tenantId: string;
  readonly status: 'pending' | 'retryable' | 'delivered' | 'dead_letter';
  readonly attemptCount: number;
  readonly nextAttemptAt: string | null;
  readonly lastError: string | null;
  readonly assignedAt: string;
  readonly processedAt: string | null;
}

export function validateEventDeliveryContext(
  authoritativeTenantId: string,
  payloadTenantId: string,
  subscriptionTenantId: string,
  delivery: EventDelivery,
): EventDelivery {
  if (
    !authoritativeTenantId.trim() ||
    authoritativeTenantId !== subscriptionTenantId ||
    authoritativeTenantId !== payloadTenantId ||
    delivery.tenantId !== authoritativeTenantId
  ) {
    throw new AuthorizationError(
      'Event delivery tenant context is unauthorized.',
    );
  }
  if (
    !delivery.eventId ||
    delivery.eventId !== delivery.eventId.trim() ||
    !delivery.subscriptionId ||
    !delivery.subscriberModuleId ||
    !delivery.assignedAt ||
    !Number.isFinite(Date.parse(delivery.assignedAt))
  ) {
    throw new ValidationError('Event delivery metadata is incomplete.');
  }
  return Object.freeze({ ...delivery });
}
