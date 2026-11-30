import { randomUUID } from 'node:crypto';
import { createConnection, createServer, Socket } from 'node:net';
import { Prisma, PrismaClient } from '@prisma/client';
import { expect, it, vi } from 'vitest';
import { EventDeliveryPolicy } from '../../../src/contexts/event-bus/application/delivery-policy';
import { OutboxClaim, OutboxEntry, OutboxPort } from '../../../src/contexts/event-bus/application/ports/outbox';
import { PublishResult } from '../../../src/contexts/event-bus/application/ports/event-bus';
import { OutboxRelay } from '../../../src/contexts/event-bus/infrastructure/adapters/outbox-relay';
import { RabbitMqEventBusAdapter } from '../../../src/contexts/event-bus/infrastructure/adapters/rabbitmq-event-bus-adapter';
import { PostgresOutboxAdapter } from '../../../src/contexts/event-bus/infrastructure/persistence/outbox-inbox-adapters';

const policy: EventDeliveryPolicy = {
  maxAttempts: 2,
  initialBackoffMs: 1,
  maxBackoffMs: 2,
  reconciliationWindowMs: 1,
  deadLetterRetentionMs: 1,
  subscriberDeadLetterDestinations: { test: 'test.dead-letter' },
  leaseDurationMs: 60000,
  confirmationTimeoutMs: 5000,
  leaseMarginMs: 5000,
};

const accepted: PublishResult = {
  outcome: 'accepted', eventId: 'event-1', tenantId: 'tenant-1', correlationId: 'correlation-1',
};

class FakeOutbox implements OutboxPort {
  entry: OutboxEntry = {
    id: 'outbox-1', eventId: 'event-1', tenantId: 'tenant-1',
    createdAt: '2026-01-01T00:00:00.000Z', status: 'pending', attemptCount: 0,
    publishedAt: null, publisherModuleId: 'platform.tenant', payload: { event_id: 'event-1' },
  };
  published = 0;

  async append(): Promise<void> {
    throw new TypeError('Unexpected append.');
  }

  async claimNextPending(): Promise<OutboxClaim | null> {
    return this.entry.status === 'pending' ? { entry: this.entry, claimToken: 'fake-token' } : null;
  }

  async markPublished(_id: string, _token: string, publishedAt: string): Promise<void> {
    this.published++;
    this.entry = { ...this.entry, status: 'published', publishedAt };
  }

  async markTerminalFailure(): Promise<void> {
    this.entry = { ...this.entry, status: 'failed' };
  }

  async recordFailure(_id: string, _token: string, maxAttempts: number): Promise<{
    status: 'pending' | 'failed'; attemptCount: number;
  }> {
    const attemptCount = this.entry.attemptCount + 1;
    const status = attemptCount >= maxAttempts ? 'failed' : 'pending';
    this.entry = { ...this.entry, attemptCount, status };
    return { status, attemptCount };
  }
}

function fakeBroker(): RabbitMqEventBusAdapter {
  const broker = new RabbitMqEventBusAdapter('amqp://test', {
    exchange: 'test', deadLetterExchange: 'test.dead-letter', subscribers: [],
  }, policy);
  vi.spyOn(broker, 'isConnected').mockReturnValue(true);
  vi.spyOn(broker, 'connect').mockResolvedValue();
  vi.spyOn(broker, 'close').mockResolvedValue();
  return broker;
}

it('stops retrying an entry after exactly maxAttempts failed publishes', async () => {
  const outbox = new FakeOutbox();
  const broker = fakeBroker();
  const publish = vi.spyOn(broker, 'publish').mockRejectedValue(new TypeError('Publish failed.'));
  const errors = vi.spyOn(console, 'error');
  const relay = new OutboxRelay(outbox, broker, policy);
  relay.start();
  try {
    await vi.waitFor(() => {
      expect(outbox.entry.status === 'failed' || publish.mock.calls.length > policy.maxAttempts).toBe(true);
    }, { timeout: 2000, interval: 5 });
    expect(publish).toHaveBeenCalledTimes(policy.maxAttempts);
    expect(outbox.entry).toMatchObject({ status: 'failed', attemptCount: 2, publishedAt: null });
    expect(outbox.published).toBe(0);
    expect(errors).toHaveBeenCalledWith('Outbox entry failed permanently:', 'outbox-1', 'attempts:', 2);
  } finally {
    await relay.stop();
    vi.restoreAllMocks();
  }
});

it('publishes once after a transient failure', async () => {
  const outbox = new FakeOutbox();
  const broker = fakeBroker();
  const publish = vi.spyOn(broker, 'publish')
    .mockRejectedValueOnce(new TypeError('Transient failure.'))
    .mockResolvedValue(accepted);
  const relay = new OutboxRelay(outbox, broker, policy);
  relay.start();
  try {
    await vi.waitFor(() => expect(outbox.entry.status).toBe('published'), { timeout: 2000, interval: 5 });
    expect(publish).toHaveBeenCalledTimes(2);
    expect(outbox.entry.attemptCount).toBe(1);
    expect(outbox.published).toBe(1);
  } finally {
    await relay.stop();
    vi.restoreAllMocks();
  }
});

it('stops during an unresolved confirmation without publishing the entry', async () => {
  const outbox = new FakeOutbox();
  const broker = fakeBroker();
  let release: ((result: PublishResult) => void) | undefined;
  const publish = vi.spyOn(broker, 'publish').mockImplementation(() =>
    new Promise<PublishResult>((resolve) => { release = resolve; }),
  );
  const relay = new OutboxRelay(outbox, broker, policy);
  relay.start();
  try {
    await vi.waitFor(() => expect(publish).toHaveBeenCalledOnce(), { timeout: 2000, interval: 5 });
    const stopped = await Promise.race([
      relay.stop().then(() => true),
      new Promise<false>((resolve) => setTimeout(() => resolve(false), 250)),
    ]);
    expect(stopped).toBe(true);
    expect(broker.close).toHaveBeenCalled();
    expect(outbox.entry).toMatchObject({ status: 'pending', attemptCount: 0, publishedAt: null });
    release?.(accepted);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(outbox.entry.status).toBe('pending');
    expect(outbox.published).toBe(0);
  } finally {
    release?.(accepted);
    await relay.stop();
    vi.restoreAllMocks();
  }
});

it.skipIf(!process.env.PHASE3_DATABASE_URL)('persists and bounds failures per outbox entry', async () => {
  const url = process.env.PHASE3_DATABASE_URL;
  if (!url) throw new TypeError('PostgreSQL URL is required.');
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  const outbox = new PostgresOutboxAdapter(prisma);
  const id = randomUUID();
  try {
    await outbox.append({
      id, eventId: randomUUID(), tenantId: randomUUID(),
      createdAt: '2000-01-01T00:00:00.000Z', status: 'pending', attemptCount: 0,
      publishedAt: null, publisherModuleId: 'platform.tenant', payload: {},
    });
    const firstClaim = await outbox.claimNextPending({ leaseDurationMs: 60000, maxAttempts: 2 });
    expect(firstClaim).not.toBeNull();
    expect(await outbox.recordFailure(id, firstClaim!.claimToken, 2)).toEqual({ status: 'pending', attemptCount: 1 });
    const secondClaim = await outbox.claimNextPending({ leaseDurationMs: 60000, maxAttempts: 2 });
    expect(secondClaim).not.toBeNull();
    expect(await outbox.recordFailure(id, secondClaim!.claimToken, 2)).toEqual({ status: 'failed', attemptCount: 2 });
    const rows = await prisma.$queryRaw<Array<{ status: string; attempt_count: number; published_at: Date | null }>>(Prisma.sql`
      SELECT status, attempt_count, published_at FROM event_bus.outbox_entries WHERE id = ${id}
    `);
    expect(rows).toEqual([{ status: 'failed', attempt_count: 2, published_at: null }]);
  } finally {
    await prisma.$executeRaw(Prisma.sql`DELETE FROM event_bus.outbox_entries WHERE id = ${id}`);
    await prisma.$disconnect();
  }
});

it.skipIf(!process.env.RABBITMQ_URL)('closes a real broker connection when confirmation is withheld', async () => {
  const url = process.env.RABBITMQ_URL;
  if (!url) throw new TypeError('RabbitMQ URL is required.');
  const target = new URL(url);
  const sockets = new Set<Socket>();
  let upstream: Socket | undefined;
  const proxy = createServer((client) => {
    const remote = createConnection({ host: target.hostname, port: Number(target.port || '5672') });
    upstream = remote;
    sockets.add(client);
    sockets.add(remote);
    client.on('close', () => { sockets.delete(client); remote.destroy(); });
    remote.on('close', () => { sockets.delete(remote); client.destroy(); });
    client.on('error', (error) => console.error('Test proxy client failed:', error.message));
    remote.on('error', (error) => console.error('Test proxy broker failed:', error.message));
    client.pipe(remote);
    remote.pipe(client);
  });
  await new Promise<void>((resolve, reject) => {
    proxy.once('error', reject);
    proxy.listen(0, '127.0.0.1', resolve);
  });
  const address = proxy.address();
  if (address === null || typeof address === 'string') throw new TypeError('Proxy port unavailable.');
  const proxyUrl = new URL(url);
  proxyUrl.hostname = '127.0.0.1';
  proxyUrl.port = String(address.port);
  const broker = new RabbitMqEventBusAdapter(proxyUrl.toString(), {
    exchange: 'platform.integration-events', deadLetterExchange: 'platform.integration-events.dead-letter', subscribers: [],
  }, policy);
  const outbox = new FakeOutbox();
  outbox.entry = {
    ...outbox.entry,
    payload: { eventType: 'platform.TenantCreated', eventId: 'event-1', tenantId: 'tenant-1', correlationId: 'correlation-1' },
  };
  const relay = new OutboxRelay(outbox, broker, policy);
  try {
    await broker.connect();
    if (upstream === undefined) throw new TypeError('Proxy upstream unavailable.');
    upstream.pause();
    const publish = vi.spyOn(broker, 'publish');
    relay.start();
    await vi.waitFor(() => expect(publish).toHaveBeenCalledOnce(), { timeout: 2000, interval: 5 });
    const stopped = await Promise.race([
      relay.stop().then(() => true),
      new Promise<false>((resolve) => setTimeout(() => resolve(false), 500)),
    ]);
    expect(stopped).toBe(true);
    expect(outbox.entry).toMatchObject({ status: 'pending', attemptCount: 0, publishedAt: null });
    expect(broker.isConnected()).toBe(false);
  } finally {
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve, reject) => proxy.close((error) => error ? reject(error) : resolve()));
    await relay.stop();
    vi.restoreAllMocks();
  }
}, 10000);
