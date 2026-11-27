import {
  EventBusPort,
  EventSubscription,
  PublishResult,
} from '../../application/ports/event-bus';
import { ValidationError } from '../../../../shared/application/errors/error-hierarchy';

export interface EventBusAdapterResult {
  readonly outcome: 'accepted' | 'rejected';
  readonly eventId?: string;
  readonly code?: string;
}

export interface ProviderNeutralEventBusAdapter {
  publish(event: unknown): Promise<EventBusAdapterResult>;
  subscribe(
    subscription: EventSubscription,
  ): Promise<'registered' | 'duplicate'>;
  revoke(subscriptionId: string): Promise<'revoked' | 'not_found'>;
}

export class InMemoryEventBusAdapter implements EventBusPort {
  private readonly subscriptions = new Map<string, EventSubscription>();

  async publish(event: unknown): Promise<PublishResult> {
    if (
      typeof event !== 'object' ||
      event === null ||
      !('eventId' in event) ||
      !('tenantId' in event) ||
      !('correlationId' in event)
    ) {
      throw new ValidationError('Event envelope is invalid.');
    }
    return {
      outcome: 'accepted',
      eventId: String(event.eventId),
      tenantId: String(event.tenantId),
      correlationId: String(event.correlationId),
    };
  }

  async subscribe(
    subscription: EventSubscription,
  ): Promise<'registered' | 'duplicate'> {
    if (this.subscriptions.has(subscription.id)) return 'duplicate';
    this.subscriptions.set(subscription.id, Object.freeze({ ...subscription }));
    return 'registered';
  }

  async revoke(subscriptionId: string): Promise<'revoked' | 'not_found'> {
    return this.subscriptions.delete(subscriptionId) ? 'revoked' : 'not_found';
  }
}
