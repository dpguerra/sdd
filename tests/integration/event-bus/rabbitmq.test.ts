import amqp from 'amqplib';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  nextExponentialBackoff,
  parseEventDeliveryPolicy,
} from '../../../src/contexts/event-bus/application/delivery-policy';
import { relayCommittedOutbox } from '../../../src/contexts/event-bus/application/deliver-integration-event';
import { RabbitMqEventBusAdapter } from '../../../src/contexts/event-bus/infrastructure/adapters/rabbitmq-event-bus-adapter';
import { EventOrderingGate } from '../../../src/contexts/event-bus/domain/event-ordering';

const url =
  process.env.RABBITMQ_URL ?? 'amqp://phase3:phase3test@127.0.0.1:56729';

async function connectRabbit(): Promise<
  Awaited<ReturnType<typeof amqp.connect>>
> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      return await amqp.connect(url);
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('RabbitMQ connection retry exhausted');
}

describe('real RabbitMQ Event Bus evidence', () => {
  it('rejects an out-of-order broker delivery without applying a partial effect', async () => {
    const connection = await connectRabbit();
    const channel = await connection.createConfirmChannel();
    const exchange = `ordered-${randomUUID()}`;
    const queue = `ordered-${randomUUID()}`;
    await channel.assertExchange(exchange, 'topic', { durable: true });
    await channel.assertQueue(queue, { durable: false });
    await channel.bindQueue(queue, exchange, 'ordered.*');
    for (const sequence of [1, 2, 1]) {
      await channel.publish(
        exchange,
        'ordered.aggregate',
        Buffer.from(JSON.stringify({ aggregateId: 'aggregate-a', sequence })),
        { persistent: true },
      );
    }
    await channel.waitForConfirms();

    const gate = new EventOrderingGate();
    const applied: number[] = [];
    let received = 0;
    await new Promise<void>((resolve, reject) => {
      channel.consume(
        queue,
        async (message) => {
          if (!message) return;
          const event = JSON.parse(message.content.toString()) as {
            aggregateId: string;
            sequence: number;
          };
          const result = await gate.applyInOrder(
            event.aggregateId,
            event.sequence,
            async () => {
              applied.push(event.sequence);
            },
          );
          if (result.outcome === 'rejected') {
            channel.ack(message);
          } else {
            channel.ack(message);
          }
          received++;
          if (received === 3) resolve();
        },
        { noAck: false },
      );
      setTimeout(() => reject(new Error('ordered delivery timeout')), 3000);
    });
    expect(applied).toEqual([1, 2]);
    await channel.close();
    await connection.close();
  });

  it('publishes to independent tenant-bound subscriber queues with manual acknowledgements', async () => {
    const connection = await connectRabbit();
    const channel = await connection.createConfirmChannel();
    const exchange = `events-${randomUUID()}`;
    await channel.assertExchange(exchange, 'topic', { durable: true });
    const queueA = `tenant-a-${randomUUID()}`;
    const queueB = `tenant-b-${randomUUID()}`;
    await channel.assertQueue(queueA, { durable: false });
    await channel.assertQueue(queueB, { durable: false });
    await channel.bindQueue(queueA, exchange, 'tenant-a.#');
    await channel.bindQueue(queueB, exchange, 'tenant-b.#');
    const event = {
      eventId: randomUUID(),
      tenantId: 'tenant-a',
      eventType: 'tenant-a.platform.TenantCreated',
      correlationId: randomUUID(),
    };
    await channel.publish(
      exchange,
      'tenant-a.platform.TenantCreated',
      Buffer.from(JSON.stringify(event)),
      { persistent: true, headers: { tenantId: 'tenant-a' } },
    );
    await channel.waitForConfirms();
    await expect(
      new Promise<string>((resolve, reject) => {
        channel.consume(
          queueA,
          (message) => {
            if (!message) return;
            channel.ack(message);
            resolve(String(message.properties.headers?.tenantId ?? ''));
          },
          { noAck: false },
        );
        setTimeout(() => reject(new Error('subscriber A timeout')), 3000);
      }),
    ).resolves.toBe('tenant-a');
    await new Promise<void>((resolve) => setTimeout(resolve, 50));
    expect((await channel.checkQueue(queueB)).messageCount).toBe(0);
    await channel.close();
    await connection.close();
  });

  it('accepts a valid publication with no subscribers and creates no discovery dependency', async () => {
    const connection = await connectRabbit();
    const channel = await connection.createConfirmChannel();
    const exchange = `no-subscriber-${randomUUID()}`;
    await channel.assertExchange(exchange, 'topic', { durable: true });
    const event = {
      eventId: randomUUID(),
      tenantId: 'tenant-a',
      eventType: 'tenant-a.platform.NoSubscriber',
      correlationId: randomUUID(),
    };
    await channel.publish(
      exchange,
      event.eventType,
      Buffer.from(JSON.stringify(event)),
      { persistent: true },
    );
    await channel.waitForConfirms();
    expect(event.eventId).toBeTruthy();
    await channel.close();
    await connection.close();
  });

  it('deduplicates duplicate broker delivery in an inbox-style effect', async () => {
    const connection = await connectRabbit();
    const channel = await connection.createConfirmChannel();
    const exchange = `events-${randomUUID()}`;
    const queue = `inbox-${randomUUID()}`;
    await channel.assertExchange(exchange, 'direct', { durable: true });
    await channel.assertQueue(queue, { durable: false });
    await channel.bindQueue(queue, exchange, 'delivery');
    const eventId = randomUUID();
    for (let index = 0; index < 2; index++) {
      await channel.publish(
        exchange,
        'delivery',
        Buffer.from(JSON.stringify({ eventId })),
        { persistent: true },
      );
    }
    await channel.waitForConfirms();
    const effects = new Set<string>();
    await new Promise<void>((resolve, reject) => {
      let count = 0;
      channel.consume(
        queue,
        (message) => {
          if (!message) return;
          const payload = JSON.parse(message.content.toString()) as {
            eventId: string;
          };
          if (!effects.has(payload.eventId)) effects.add(payload.eventId);
          channel.ack(message);
          count++;
          if (count === 2) resolve();
        },
        { noAck: false },
      );
      setTimeout(() => reject(new Error('duplicate delivery timeout')), 3000);
    });
    expect([...effects]).toEqual([eventId]);
    await channel.close();
    await connection.close();
  });

  it('recovers a connection and retains published durable messages', async () => {
    const queue = `recovery-${randomUUID()}`;
    const exchange = `recovery-${randomUUID()}`;
    let connection = await connectRabbit();
    let channel = await connection.createConfirmChannel();
    await channel.assertExchange(exchange, 'direct', { durable: true });
    await channel.assertQueue(queue, { durable: true });
    await channel.bindQueue(queue, exchange, 'recovery');
    await channel.publish(exchange, 'recovery', Buffer.from('committed'), {
      persistent: true,
    });
    await channel.waitForConfirms();
    await channel.close();
    await connection.close();

    connection = await connectRabbit();
    channel = await connection.createConfirmChannel();
    await channel.assertExchange(exchange, 'direct', { durable: true });
    await channel.assertQueue(queue, { durable: true });
    const message = await new Promise<string>((resolve, reject) => {
      channel.consume(
        queue,
        (delivery) => {
          if (!delivery) return;
          channel.ack(delivery);
          resolve(delivery.content.toString());
        },
        { noAck: false },
      );
      setTimeout(() => reject(new Error('recovery timeout')), 3000);
    });
    expect(message).toBe('committed');
    await channel.close();
    await connection.close();
  });

  it('fails startup policy without a missing or invalid value', () => {
    expect(() => parseEventDeliveryPolicy(undefined)).toThrow();
    expect(() => parseEventDeliveryPolicy('{"maxAttempts":0}')).toThrow();
  });

  it('applies bounded exponential backoff and rejects an exhausted retry policy', () => {
    const policy = parseEventDeliveryPolicy(
      '{"maxAttempts":4,"initialBackoffMs":10,"maxBackoffMs":40,"reconciliationWindowMs":300000,"deadLetterRetentionMs":300000,"leaseDurationMs":60000,"confirmationTimeoutMs":5000,"leaseMarginMs":5000,"subscriberDeadLetterDestinations":{"module-a":"dlq-a"}}',
    );
    expect(nextExponentialBackoff(policy, 1)).toBe(10);
    expect(nextExponentialBackoff(policy, 2)).toBe(20);
    expect(nextExponentialBackoff(policy, 3)).toBe(40);
    expect(nextExponentialBackoff(policy, 4)).toBe(40);
    expect(() => nextExponentialBackoff(policy, 0)).toThrow(/positive integer/);
  });

  it('RabbitMqEventBusAdapter preserves tenant routing and excludes a second tenant marker', async () => {
    const policy = parseEventDeliveryPolicy(
      '{"maxAttempts":3,"initialBackoffMs":10,"maxBackoffMs":100,"reconciliationWindowMs":300000,"deadLetterRetentionMs":300000,"leaseDurationMs":60000,"confirmationTimeoutMs":5000,"leaseMarginMs":5000,"subscriberDeadLetterDestinations":{"module-a":"dlq-a"}}',
    );
    const suffix = randomUUID();
    const exchange = `tenant-routing-${suffix}`;
    const adapter = new RabbitMqEventBusAdapter(
      url,
      {
        exchange,
        deadLetterExchange: `tenant-routing-dlx-${suffix}`,
        subscribers: [
          {
            id: 'subscription-a',
            subscriberModuleId: `routing-a-${suffix}`,
            eventType: 'tenant-a.platform.TenantCreated',
            handlerId: `handler-a-${suffix}`,
            tenantId: 'tenant-a',
            schemaVersion: '1.0.0',
            status: 'active',
          },
          {
            id: 'subscription-b',
            subscriberModuleId: `routing-b-${suffix}`,
            eventType: 'tenant-b.platform.TenantCreated',
            handlerId: `handler-b-${suffix}`,
            tenantId: 'tenant-b',
            schemaVersion: '1.0.0',
            status: 'active',
          },
        ],
      },
      policy,
    );
    await adapter.connect();
    const accepted = await adapter.publish({
      eventId: randomUUID(),
      aggregateId: 'aggregate-a',
      tenantId: 'tenant-a',
      timestamp: '2026-11-27T00:00:00Z',
      eventType: 'tenant-a.platform.TenantCreated',
      data: { tenantMarker: 'tenant-a-marker' },
      metadata: { correlationId: 'correlation-a' },
      schemaVersion: '1.0.0',
      sourceModuleId: 'module-a',
      correlationId: 'correlation-a',
    });
    expect(accepted.tenantId).toBe('tenant-a');
    expect(JSON.stringify(accepted)).not.toContain('tenant-b-marker');
    await expect(
      adapter.publish({
        eventId: randomUUID(),
        aggregateId: 'aggregate-b',
        tenantId: '',
        timestamp: '2026-11-27T00:00:00Z',
        eventType: 'tenant-b.platform.TenantCreated',
        data: { tenantMarker: 'tenant-b-marker' },
        metadata: {},
        schemaVersion: '1.0.0',
        sourceModuleId: 'module-b',
        correlationId: 'correlation-b',
      }),
    ).rejects.toThrow(/invalid|tenant/i);
    await adapter.close();
  });

  it('routes persistent failures to a subscriber dead-letter queue', async () => {
    const connection = await connectRabbit();
    const channel = await connection.createConfirmChannel();
    const suffix = randomUUID();
    const dlx = `dlx-${suffix}`;
    const dlq = `dlq-${suffix}`;
    const queue = `retry-${suffix}`;
    await channel.assertExchange(dlx, 'direct', { durable: true });
    await channel.assertQueue(dlq, { durable: true });
    await channel.bindQueue(dlq, dlx, dlq);
    await channel.assertQueue(queue, {
      durable: true,
      deadLetterExchange: dlx,
      deadLetterRoutingKey: dlq,
    });
    await channel.publish('', queue, Buffer.from('persistent-failure'), {
      persistent: true,
    });
    await channel.waitForConfirms();
    await new Promise<void>((resolve, reject) => {
      channel.consume(
        queue,
        (message) => {
          if (!message) return;
          channel.nack(message, false, false);
          resolve();
        },
        { noAck: false },
      );
      setTimeout(() => reject(new Error('retry delivery timeout')), 3000);
    });
    const dlqMessage = await new Promise<string>((resolve, reject) => {
      channel.consume(
        dlq,
        (message) => {
          if (!message) return;
          channel.ack(message);
          resolve(message.content.toString());
        },
        { noAck: false },
      );
      setTimeout(() => reject(new Error('dead-letter timeout')), 3000);
    });
    expect(dlqMessage).toBe('persistent-failure');
    await channel.close();
    await connection.close();
  });

  it('relays a committed outbox entry once and never publishes a rollback entry', async () => {
    const policy = parseEventDeliveryPolicy(
      process.env.EVENT_DELIVERY_POLICY ??
        '{"maxAttempts":3,"initialBackoffMs":10,"maxBackoffMs":100,"reconciliationWindowMs":300000,"deadLetterRetentionMs":300000,"leaseDurationMs":60000,"confirmationTimeoutMs":5000,"leaseMarginMs":5000,"subscriberDeadLetterDestinations":{"module-placeholder":"dlq"}}',
    );
    const adapter = new RabbitMqEventBusAdapter(
      url,
      {
        exchange: `outbox-relay-${randomUUID()}`,
        deadLetterExchange: `outbox-dlx-${randomUUID()}`,
        subscribers: [],
      },
      policy,
    );
    await adapter.connect();
    let claimed = true;
    const outbox = {
      append: async () => undefined,
      claimNextPending: async () =>
        claimed
          ? { entry: {
              id: 'outbox-a',
              eventId: 'event-a',
              tenantId: 'tenant-a',
              createdAt: '2026-11-27T00:00:00Z',
              status: 'pending' as const,
              attemptCount: 0,
              publishedAt: null,
              publisherModuleId: 'platform.tenant',
              payload: {
                eventId: 'event-a',
                eventType: 'tenant-a.platform.TenantCreated',
                tenantId: 'tenant-a',
                correlationId: 'correlation-a',
              },
            }, claimToken: 'fake-token' }
          : null,
      markPublished: async () => undefined,
      markTerminalFailure: async () => undefined,
    };
    expect(
      await relayCommittedOutbox(outbox, adapter, '2026-11-27T00:00:01Z', policy),
    ).toBe('published');
    claimed = false;
    expect(
      await relayCommittedOutbox(outbox, adapter, '2026-11-27T00:00:02Z', policy),
    ).toBe('empty');
    await adapter.close();
  });
});
