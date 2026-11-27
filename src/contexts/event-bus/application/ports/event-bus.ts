export interface EventSubscription {
  readonly id: string;
  readonly subscriberModuleId: string;
  readonly eventType: string;
  readonly handlerId: string;
  readonly tenantId: string;
  readonly schemaVersion: string;
  readonly status: 'active' | 'revoked';
}

export interface PublishResult {
  readonly outcome: 'accepted';
  readonly eventId: string;
  readonly tenantId: string;
  readonly correlationId: string;
}

export interface EventBusPort {
  publish(event: unknown): Promise<PublishResult>;
  subscribe(
    subscription: EventSubscription,
  ): Promise<'registered' | 'duplicate'>;
  revoke(subscriptionId: string): Promise<'revoked' | 'not_found'>;
}
