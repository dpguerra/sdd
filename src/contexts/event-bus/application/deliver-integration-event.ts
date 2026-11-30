import { ValidationError } from '../../../shared/application/errors/error-hierarchy';
import { InboxPort } from './ports/inbox';
import { OutboxClaim, OutboxPort } from './ports/outbox';
import { EventDeliveryPolicy } from './delivery-policy';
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
  policy: Pick<EventDeliveryPolicy, 'leaseDurationMs' | 'maxAttempts'>,
  options?: {
    readonly signal: AbortSignal;
    readonly onPublishFailure: (claim: OutboxClaim, error: unknown) => Promise<void>;
  },
): Promise<'published' | 'empty' | 'cancelled'> {
  const claim = await outbox.claimNextPending(policy);
  if (claim === null) return 'empty';
  const { entry } = claim;
  if (options?.signal.aborted) return 'cancelled';
  if (entry.payload === undefined || typeof entry.payload !== 'object') {
    await outbox.markTerminalFailure(entry.id, claim.claimToken, 'invalid_payload');
    throw new ValidationError('Outbox entry payload is missing.');
  }
  let removeAbortListener: (() => void) | undefined;
  try {
    const publish = bus.publish(entry.payload).then(() => 'published' as const);
    const result = options === undefined ? await publish : await Promise.race([
      publish,
      new Promise<'cancelled'>((resolve) => {
        const abort = (): void => resolve('cancelled');
        options.signal.addEventListener('abort', abort, { once: true });
        removeAbortListener = () => options.signal.removeEventListener('abort', abort);
        if (options.signal.aborted) abort();
      }),
    ]);
    if (result === 'cancelled' || options?.signal.aborted) return 'cancelled';
  } catch (error: unknown) {
    if (options?.signal.aborted) return 'cancelled';
    await options?.onPublishFailure(claim, error);
    throw error;
  } finally {
    removeAbortListener?.();
  }
  await outbox.markPublished(
    entry.id,
    claim.claimToken,
    typeof publishedAt === 'string' ? publishedAt : publishedAt(),
  );
  return 'published';
}
