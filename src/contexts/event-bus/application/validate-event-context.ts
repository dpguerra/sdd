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

export interface EventAuthorizationPolicy {
  authorize(
    delivery: EventDelivery,
  ): Promise<
    | { readonly allowed: true }
    | { readonly allowed: false; readonly reason: string }
  >;
}

export interface EventAuditEvidence {
  readonly eventId: string;
  readonly tenantId: string;
  readonly subscriberModuleId: string;
  readonly outcome: 'accepted' | 'denied';
  readonly correlationId: string;
}

export async function authorizeEventDelivery(
  delivery: EventDelivery,
  payloadTenantId: string,
  policy: EventAuthorizationPolicy,
  audit: (evidence: EventAuditEvidence) => Promise<void>,
  correlationId: string,
): Promise<EventDelivery> {
  const validated = validateEventDeliveryContext(
    delivery.tenantId,
    payloadTenantId,
    delivery.tenantId,
    delivery,
  );
  const decision = await policy.authorize(validated);
  await audit({
    eventId: validated.eventId,
    tenantId: validated.tenantId,
    subscriberModuleId: validated.subscriberModuleId,
    outcome: decision.allowed ? 'accepted' : 'denied',
    correlationId,
  });
  if (!decision.allowed) {
    throw new AuthorizationError(decision.reason);
  }
  return validated;
}
