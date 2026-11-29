import { ValidationError } from '../../../shared/application/errors/error-hierarchy';
import { InboxPort } from './ports/inbox';
import { OutboxPort } from './ports/outbox';
import { EventBusPort } from './ports/event-bus';
import {
  EventDelivery,
  validateEventDeliveryContext,
} from './validate-event-context';

export async function deliverIntegrationEvent(
  delivery: EventDelivery,
  payloadTenantId: string,
  inbox: InboxPort,
  processedAt: string,
): Promise<'delivered' | 'duplicate'> {
  const validated = validateEventDeliveryContext(
    delivery.tenantId,
    payloadTenantId,
    delivery.tenantId,
    delivery,
  );
  if (
    await inbox.hasProcessed(
      validated.subscriptionId,
      validated.eventId,
      validated.tenantId,
    )
  ) {
    return 'duplicate';
  }
  const result = await inbox.recordProcessed({
    subscriptionId: validated.subscriptionId,
    subscriberModuleId: validated.subscriberModuleId,
    eventId: validated.eventId,
    tenantId: validated.tenantId,
    processedAt,
    effectReference: null,
  });
  if (result !== 'recorded') return 'duplicate';
  if (!Number.isFinite(Date.parse(processedAt))) {
    throw new ValidationError('Processed timestamp is invalid.');
  }
  return 'delivered';
}

export async function relayCommittedOutbox(
  outbox: OutboxPort,
  bus: EventBusPort,
  publishedAt: string | (() => string),
): Promise<'published' | 'empty'> {
  const entry = await outbox.claimNextPending();
  if (entry === null) return 'empty';
  if (entry.payload === undefined || typeof entry.payload !== 'object') {
    await outbox.markFailure(entry.id);
    throw new ValidationError('Outbox entry payload is missing.');
  }
  await bus.publish(entry.payload);
  await outbox.markPublished(
    entry.id,
    typeof publishedAt === 'string' ? publishedAt : publishedAt(),
  );
  return 'published';
}
