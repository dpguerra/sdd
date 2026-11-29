import { randomUUID } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import {
  EventAcceptance,
  EventPublicationUnitOfWork,
} from '../../application/publish-tenant-event';
import { InfrastructureError } from '../../../../shared/application/errors/error-hierarchy';
import { PostgresOutboxAdapter } from './outbox-inbox-adapters';

export class PostgresEventPublication implements EventPublicationUnitOfWork {
  constructor(private readonly prisma: PrismaClient) {}

  async accept(
    input: Parameters<EventPublicationUnitOfWork['accept']>[0],
  ): Promise<EventAcceptance | 'idempotency_conflict' | 'event_conflict'> {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const acceptedAt = new Date().toISOString();
        const inserted = await transaction.$queryRaw<
          Array<{ event_id: string }>
        >(Prisma.sql`
        INSERT INTO event_bus.publication_acceptances (
          tenant_id, principal_id, idempotency_key, request_fingerprint, event_id, accepted_at
        ) VALUES (
          ${input.tenantId}, ${input.principalId}, ${input.idempotencyKey},
          ${input.fingerprint}, ${input.eventId}, ${acceptedAt}::timestamptz
        )
        ON CONFLICT DO NOTHING
        RETURNING event_id
      `);
        if (inserted.length === 0) {
          const previous = await transaction.$queryRaw<
            Array<{
              request_fingerprint: string;
              event_id: string;
              accepted_at: Date;
            }>
          >(Prisma.sql`
          SELECT request_fingerprint, event_id, accepted_at
          FROM event_bus.publication_acceptances
          WHERE tenant_id = ${input.tenantId}
            AND principal_id = ${input.principalId}
            AND idempotency_key = ${input.idempotencyKey}
        `);
          const record = previous[0];
          if (record === undefined) return 'event_conflict';
          if (record.request_fingerprint !== input.fingerprint)
            return 'idempotency_conflict';
          return {
            eventId: record.event_id,
            status: 'accepted',
            acceptedAt: record.accepted_at.toISOString(),
          };
        }
        await new PostgresOutboxAdapter(transaction).append({
          id: randomUUID(),
          eventId: input.eventId,
          tenantId: input.tenantId,
          publisherModuleId: input.publisherModuleId,
          createdAt: acceptedAt,
          status: 'pending',
          attemptCount: 0,
          publishedAt: null,
          payload: input.payload,
        });
        return { eventId: input.eventId, status: 'accepted', acceptedAt };
      });
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError ||
        error instanceof Prisma.PrismaClientInitializationError
      ) {
        throw new InfrastructureError(
          'Event publication persistence failed.',
          'EVENT_PUBLICATION_PERSISTENCE_FAILED',
        );
      }
      throw error;
    }
  }
}
