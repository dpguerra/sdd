import type { EventDeliveryPolicy } from '../delivery-policy';

export interface OutboxEntry {
  readonly id: string;
  readonly eventId: string;
  readonly tenantId: string;
  readonly createdAt: string;
  readonly status: 'pending' | 'published' | 'failed';
  readonly attemptCount: number;
  readonly publishedAt: string | null;
  readonly publisherModuleId: string | null;
  readonly payload?: Readonly<Record<string, unknown>>;
}

export type NewOutboxEntry = Omit<OutboxEntry, 'publisherModuleId'> & {
  readonly publisherModuleId: string;
};

export type OutboxTerminalReason =
  | 'publish_failure'
  | 'lease_expired_budget_exhausted'
  | 'invalid_payload';

export interface OutboxClaim {
  readonly entry: OutboxEntry;
  readonly claimToken: string;
}

export interface OutboxPort {
  append(entry: NewOutboxEntry): Promise<void>;
  claimNextPending(policy: Pick<EventDeliveryPolicy, 'leaseDurationMs' | 'maxAttempts'>): Promise<OutboxClaim | null>;
  markPublished(entryId: string, claimToken: string, publishedAt: string): Promise<void>;
  markTerminalFailure(entryId: string, claimToken: string, reason: OutboxTerminalReason): Promise<void>;
}

export interface RelayOutboxPort extends OutboxPort {
  recordFailure(entryId: string, claimToken: string, maxAttempts: number): Promise<{
    readonly status: 'pending' | 'failed';
    readonly attemptCount: number;
  } | null>;
}
