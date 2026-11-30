import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { vi, describe, expect, it } from 'vitest';
import type { ChannelModel, ConfirmChannel } from 'amqplib';
import { OutboxRelay } from '../../../src/contexts/event-bus/infrastructure/adapters/outbox-relay';
import { RabbitMqEventBusAdapter } from '../../../src/contexts/event-bus/infrastructure/adapters/rabbitmq-event-bus-adapter';
import { PostgresOutboxAdapter } from '../../../src/contexts/event-bus/infrastructure/persistence/outbox-inbox-adapters';
import { OutboxLeaseTestDatabase, createOutboxLeaseTestDatabase, testEventDeliveryPolicy } from '../../support/event-bus/outbox-lease-test-support';

const mocks = vi.hoisted(() => ({ connect: vi.fn() }));
vi.mock('amqplib', () => ({ default: { connect: mocks.connect } }));

function fakeChannel(): ConfirmChannel {
  return {
    on: vi.fn(),
    assertExchange: vi.fn().mockResolvedValue(undefined),
    assertQueue: vi.fn().mockResolvedValue(undefined),
    bindQueue: vi.fn().mockResolvedValue(undefined),
    publish: vi.fn().mockReturnValue(true),
    waitForConfirms: vi.fn(() => new Promise<void>(() => {})),
    close: vi.fn().mockResolvedValue(undefined),
  } as unknown as ConfirmChannel;
}

describe('PostgreSQL Outbox broker confirmation timeout', () => {
  it('records a fenced failure, releases the lease, and lets relay stop finish', async () => {
    const channel = fakeChannel();
    mocks.connect.mockImplementation((_url: string, options?: { signal?: AbortSignal }) => {
      const connection = new EventEmitter() as EventEmitter & Partial<ChannelModel>;
      connection.createConfirmChannel = vi.fn().mockResolvedValue(channel);
      connection.close = vi.fn(async () => { connection.emit('close'); });
      options?.signal?.addEventListener('abort', () => connection.emit('close'), { once: true });
      return Promise.resolve(connection as ChannelModel);
    });
    const database: OutboxLeaseTestDatabase = await createOutboxLeaseTestDatabase();
    const entryId = randomUUID();
    const outbox = new PostgresOutboxAdapter(database.prisma);
    const policy = { ...testEventDeliveryPolicy(1), confirmationTimeoutMs: 25 };
    const relay = new OutboxRelay(outbox, new RabbitMqEventBusAdapter('amqp://fake', {
      exchange: 'events', deadLetterExchange: 'events.dlq', subscribers: [],
    }, policy), policy);
    try {
      await outbox.append({
        id: entryId,
        eventId: `event-${entryId}`,
        tenantId: `tenant-${entryId}`,
        createdAt: new Date().toISOString(),
        status: 'pending',
        attemptCount: 0,
        publishedAt: null,
        publisherModuleId: 'platform.tenant',
        payload: { eventType: 'platform.TenantCreated', eventId: `event-${entryId}`, tenantId: `tenant-${entryId}`, correlationId: randomUUID() },
      });
      relay.start();
      const deadline = Date.now() + 2000;
      let row: Record<string, unknown> | undefined;
      while (Date.now() < deadline) {
        const result = await database.client.query(
          'SELECT status, attempt_count, terminal_reason, claim_token, claimed_by, lease_expires_at FROM event_bus.outbox_entries WHERE id = $1',
          [entryId],
        );
        row = result.rows[0] as Record<string, unknown> | undefined;
        if (row?.status === 'failed') break;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      expect(row).toMatchObject({
        status: 'failed',
        attempt_count: 1,
        terminal_reason: 'publish_failure',
        claim_token: null,
        claimed_by: null,
        lease_expires_at: null,
      });
      const stopStarted = Date.now();
      await relay.stop();
      expect(Date.now() - stopStarted).toBeLessThan(250);
      expect(channel.waitForConfirms).toHaveBeenCalledOnce();
    } finally {
      await relay.stop();
      await database.close();
    }
  }, 5000);
});
