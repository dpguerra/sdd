export interface ProcessedEvent {
  readonly subscriptionId: string;
  readonly subscriberModuleId: string;
  readonly eventId: string;
  readonly tenantId: string;
  readonly processedAt: string;
  readonly effectReference: string | null;
}

export interface InboxPort {
  hasProcessed(
    subscriptionId: string,
    eventId: string,
    tenantId: string,
  ): Promise<boolean>;
  recordProcessed(event: ProcessedEvent): Promise<'recorded' | 'duplicate'>;
}
