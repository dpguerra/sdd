export interface OutboxEntry {
  readonly id: string;
  readonly eventId: string;
  readonly tenantId: string;
  readonly createdAt: string;
  readonly status: 'pending' | 'published' | 'failed';
  readonly attemptCount: number;
  readonly publishedAt: string | null;
  readonly payload?: Readonly<Record<string, unknown>>;
}

export interface OutboxPort {
  append(entry: OutboxEntry): Promise<void>;
  claimNextPending(): Promise<OutboxEntry | null>;
  markPublished(entryId: string, publishedAt: string): Promise<void>;
  markFailure(entryId: string): Promise<void>;
}
