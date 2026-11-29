import { Prisma, PrismaClient } from '@prisma/client';
import { NewOutboxEntry, OutboxEntry, RelayOutboxPort } from '../../application/ports/outbox';
import { InboxPort, ProcessedEvent } from '../../application/ports/inbox';
import { InfrastructureError, ValidationError } from '../../../../shared/application/errors/error-hierarchy';

export class PostgresOutboxAdapter implements RelayOutboxPort {
  constructor(private readonly prisma: PrismaClient | Prisma.TransactionClient) {}

  async append(entry: NewOutboxEntry): Promise<void> {
    if (typeof entry.publisherModuleId !== 'string' || !entry.publisherModuleId.trim()) {
      throw new ValidationError('Outbox publisher module is required.');
    }
    await this.prisma.$executeRaw(Prisma.sql`
      INSERT INTO event_bus.outbox_entries (
        id, event_id, tenant_id, created_at, status, attempt_count, published_at, payload,
        publisher_module_id
      ) VALUES (
        ${entry.id}, ${entry.eventId}, ${entry.tenantId},
        ${entry.createdAt}::timestamptz, ${entry.status}, ${entry.attemptCount},
        ${entry.publishedAt}::timestamptz,
        ${entry.payload === undefined ? null : JSON.stringify(entry.payload)}::jsonb,
        ${entry.publisherModuleId}
      )
    `);
  }

  async claimNextPending(): Promise<OutboxEntry | null> {
    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        event_id: string;
        tenant_id: string;
        created_at: Date;
        status: 'pending' | 'published' | 'failed';
        attempt_count: number;
        published_at: Date | null;
        publisher_module_id: string | null;
        payload: Record<string, unknown> | null;
      }>
    >(Prisma.sql`
      SELECT id, event_id, tenant_id, created_at, status, attempt_count, published_at, payload,
             publisher_module_id
      FROM event_bus.outbox_entries
      WHERE status = 'pending'
      ORDER BY created_at
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    `);
    const row = rows[0];
    return row
      ? {
          id: row.id,
          eventId: row.event_id,
          tenantId: row.tenant_id,
          createdAt: row.created_at.toISOString(),
          status: row.status,
          attemptCount: row.attempt_count,
          publishedAt: row.published_at?.toISOString() ?? null,
          publisherModuleId: row.publisher_module_id,
          ...(row.payload === null ? {} : { payload: row.payload }),
        }
      : null;
  }

  async markPublished(entryId: string, publishedAt: string): Promise<void> {
    await this.prisma.$executeRaw(Prisma.sql`
      UPDATE event_bus.outbox_entries
      SET status = 'published', published_at = ${publishedAt}::timestamptz
      WHERE id = ${entryId}
    `);
  }

  async markFailure(entryId: string): Promise<void> {
    await this.prisma.$executeRaw(Prisma.sql`
      UPDATE event_bus.outbox_entries SET status = 'failed'
      WHERE id = ${entryId}
    `);
  }

  async recordFailure(entryId: string, maxAttempts: number): Promise<{
    status: 'pending' | 'failed';
    attemptCount: number;
  }> {
    const rows = await this.prisma.$queryRaw<Array<{ status: 'pending' | 'failed'; attempt_count: number }>>(Prisma.sql`
      UPDATE event_bus.outbox_entries
      SET attempt_count = attempt_count + 1,
          status = CASE WHEN attempt_count + 1 >= ${maxAttempts} THEN 'failed' ELSE 'pending' END
      WHERE id = ${entryId} AND status = 'pending'
      RETURNING status, attempt_count
    `);
    const row = rows[0];
    if (row === undefined) {
      throw new InfrastructureError('Pending outbox entry could not be updated.', 'OUTBOX_FAILURE_UPDATE_FAILED');
    }
    return { status: row.status, attemptCount: row.attempt_count };
  }
}

export class PostgresInboxAdapter implements InboxPort {
  constructor(private readonly prisma: PrismaClient | Prisma.TransactionClient) {}

  async hasProcessed(
    subscriptionId: string,
    eventId: string,
    tenantId: string,
  ): Promise<boolean> {
    const rows = await this.prisma.$queryRaw<
      Array<{ exists: boolean }>
    >(Prisma.sql`
      SELECT EXISTS(
        SELECT 1 FROM event_bus.processed_events
        WHERE subscription_id = ${subscriptionId}
          AND event_id = ${eventId}
          AND tenant_id = ${tenantId}
      ) AS exists
    `);
    return rows[0]?.exists ?? false;
  }

  async recordProcessed(
    event: ProcessedEvent,
  ): Promise<'recorded' | 'duplicate'> {
    const count = await this.prisma.$executeRaw(Prisma.sql`
      INSERT INTO event_bus.processed_events (
        subscription_id, subscriber_module_id, event_id, tenant_id,
        processed_at, effect_reference
      ) VALUES (
        ${event.subscriptionId}, ${event.subscriberModuleId}, ${event.eventId},
        ${event.tenantId}, ${event.processedAt}::timestamptz,
        ${event.effectReference}
      )
      ON CONFLICT (subscription_id, event_id, tenant_id) DO NOTHING
    `);
    return count === 1 ? 'recorded' : 'duplicate';
  }
}
