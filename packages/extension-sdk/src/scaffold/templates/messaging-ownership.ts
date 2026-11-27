export interface PublisherOwnedOutboxDeclaration {
  readonly ownerModuleId: string;
  readonly eventId: string;
  readonly tenantId: string;
  readonly status: 'pending' | 'published' | 'failed';
}

export interface ConsumerOwnedInboxDeclaration {
  readonly ownerModuleId: string;
  readonly subscriptionId: string;
  readonly eventId: string;
  readonly tenantId: string;
  readonly processedAt: string;
}

export function messagingOwnership(
  publisherModuleId: string,
  consumerModuleId: string,
): Readonly<{
  outboxOwner: string;
  inboxOwner: string;
}> {
  if (!publisherModuleId || !consumerModuleId) {
    throw new Error('Publisher and consumer owners are required.');
  }
  return Object.freeze({
    outboxOwner: publisherModuleId,
    inboxOwner: consumerModuleId,
  });
}
