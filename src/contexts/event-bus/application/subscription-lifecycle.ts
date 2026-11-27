import {
  AuthorizationError,
  ValidationError,
} from '../../../shared/application/errors/error-hierarchy';
import { EventSubscription } from './ports/event-bus';

export interface SubscriptionRegistry {
  findDuplicates(
    subscription: EventSubscription,
  ): Promise<readonly EventSubscription[]>;
  register(
    subscription: EventSubscription,
  ): Promise<'registered' | 'duplicate'>;
  revoke(subscriptionId: string): Promise<'revoked' | 'not_found'>;
}

export function matchSubscriptions(
  tenantId: string,
  eventType: string,
  schemaVersion: string,
  subscriptions: readonly EventSubscription[],
): readonly EventSubscription[] {
  if (!tenantId.trim() || !eventType.trim() || !schemaVersion.trim()) {
    throw new ValidationError('Subscription routing criteria are required.');
  }
  return Object.freeze(
    subscriptions.filter(
      (subscription) =>
        subscription.status === 'active' &&
        subscription.tenantId === tenantId &&
        subscription.eventType === eventType &&
        subscription.schemaVersion === schemaVersion,
    ),
  );
}

export async function registerSubscription(
  subscription: EventSubscription,
  registry: SubscriptionRegistry,
): Promise<'registered' | 'duplicate'> {
  if (
    !subscription.id ||
    !subscription.subscriberModuleId ||
    !subscription.eventType ||
    !subscription.handlerId ||
    !subscription.tenantId ||
    !subscription.schemaVersion
  ) {
    throw new AuthorizationError('Subscription identity is incomplete.');
  }
  if ((await registry.findDuplicates(subscription)).length > 0) {
    return 'duplicate';
  }
  return registry.register(subscription);
}
