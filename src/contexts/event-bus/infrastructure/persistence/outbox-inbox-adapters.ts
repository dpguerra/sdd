import { Prisma, PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { NewOutboxEntry, OutboxClaim, OutboxTerminalReason, RelayOutboxPort } from '../../application/ports/outbox';
import { EventDeliveryPolicy } from '../../application/delivery-policy';
import { InboxPort, ProcessedEvent } from '../../application/ports/inbox';
import { ValidationError } from '../../../../shared/application/errors/error-hierarchy';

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

  async claimNextPending(
    policy: Pick<EventDeliveryPolicy, 'leaseDurationMs' | 'maxAttempts'>,
  ): Promise<OutboxClaim | null> {
    const claimToken = randomUUID();
    const claimedBy = process.env.HOSTNAME ?? 'outbox-relay';
    const rows = await this.prisma.$queryRaw<Array<{
      id: string;
      event_id: string;
      tenant_id: string;
      created_at: Date;
      status: 'pending' | 'published' | 'failed';
      attempt_count: number;
      published_at: Date | null;
      publisher_module_id: string | null;
      payload: Record<string, unknown> | null;
      claim_token: string;
    }>>(Prisma.sql`
      WITH expired_budget AS (
        UPDATE event_bus.outbox_entries
        SET status = 'failed', terminal_reason = 'lease_expired_budget_exhausted',
            claim_token = NULL, claimed_by = NULL, lease_expires_at = NULL
        WHERE status = 'pending' AND (lease_expires_at IS NULL OR lease_expires_at <= now())
          AND attempt_count >= ${policy.maxAttempts}
        RETURNING id
      ), candidate AS (
        SELECT id
        FROM event_bus.outbox_entries
        WHERE status = 'pending'
          AND (lease_expires_at IS NULL OR lease_expires_at <= now())
          AND attempt_count < ${policy.maxAttempts}
        ORDER BY created_at, id
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      )
      UPDATE event_bus.outbox_entries AS entry
      SET claim_token = ${claimToken}, claimed_by = ${claimedBy},
          lease_expires_at = now() + (${policy.leaseDurationMs} * interval '1 millisecond'),
          attempt_count = entry.attempt_count + 1
      FROM candidate
      WHERE entry.id = candidate.id
      RETURNING entry.id, entry.event_id, entry.tenant_id, entry.created_at,
                entry.status, entry.attempt_count, entry.published_at,
                entry.publisher_module_id, entry.payload, entry.claim_token
    `);
    const row = rows[0];
    return row
      ? { claimToken: row.claim_token, entry: {
          id: row.id,
          eventId: row.event_id,
          tenantId: row.tenant_id,
          createdAt: row.created_at.toISOString(),
          status: row.status,
          attemptCount: row.attempt_count,
          publishedAt: row.published_at?.toISOString() ?? null,
          publisherModuleId: row.publisher_module_id,
          ...(row.payload === null ? {} : { payload: row.payload }),
        }}
      : null;
  }

  async markPublished(entryId: string, claimToken: string, publishedAt: string): Promise<void> {
    await this.prisma.$executeRaw(Prisma.sql`
      UPDATE event_bus.outbox_entries
      SET status = 'published', published_at = ${publishedAt}::timestamptz,
          claim_token = NULL, claimed_by = NULL, lease_expires_at = NULL
      WHERE id = ${entryId} AND claim_token = ${claimToken} AND status = 'pending'
    `);
  }

  async markTerminalFailure(entryId: string, claimToken: string, reason: OutboxTerminalReason): Promise<void> {
    await this.prisma.$executeRaw(Prisma.sql`
      UPDATE event_bus.outbox_entries
      SET status = 'failed', terminal_reason = ${reason},
          claim_token = NULL, claimed_by = NULL, lease_expires_at = NULL
      WHERE id = ${entryId} AND claim_token = ${claimToken} AND status = 'pending'
    `);
  }

  async recordFailure(entryId: string, claimToken: string, maxAttempts: number): Promise<{
    status: 'pending' | 'failed';
    attemptCount: number;
  } | null> {
    const rows = await this.prisma.$queryRaw<Array<{ status: 'pending' | 'failed'; attempt_count: number }>>(Prisma.sql`
      UPDATE event_bus.outbox_entries
      SET terminal_reason = CASE WHEN attempt_count >= ${maxAttempts} THEN 'publish_failure' ELSE NULL END,
          status = CASE WHEN attempt_count >= ${maxAttempts} THEN 'failed' ELSE 'pending' END,
          claim_token = NULL, claimed_by = NULL, lease_expires_at = NULL
      WHERE id = ${entryId} AND status = 'pending' AND claim_token = ${claimToken}
      RETURNING status, attempt_count
    `);
    const row = rows[0];
    if (row === undefined) return null;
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
