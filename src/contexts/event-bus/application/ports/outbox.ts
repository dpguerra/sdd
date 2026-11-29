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

export interface OutboxPort {
  append(entry: NewOutboxEntry): Promise<void>;
  claimNextPending(): Promise<OutboxEntry | null>;
  markPublished(entryId: string, publishedAt: string): Promise<void>;
  markFailure(entryId: string): Promise<void>;
}

export interface RelayOutboxPort extends OutboxPort {
  recordFailure(entryId: string, maxAttempts: number): Promise<{
    readonly status: 'pending' | 'failed';
    readonly attemptCount: number;
  }>;
}
