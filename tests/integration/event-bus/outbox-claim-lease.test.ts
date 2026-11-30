import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OutboxRelay } from '../../../src/contexts/event-bus/infrastructure/adapters/outbox-relay';
import { PostgresOutboxAdapter } from '../../../src/contexts/event-bus/infrastructure/persistence/outbox-inbox-adapters';
import { OutboxLeaseTestDatabase, createOutboxLeaseTestDatabase, testEventDeliveryPolicy } from '../../support/event-bus/outbox-lease-test-support';

function deferred<T>(): { promise: Promise<T>; resolve(value: T): void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

async function appendPending(
  adapter: PostgresOutboxAdapter,
  id: string,
  payload: Readonly<Record<string, unknown>> | null = { eventId: id },
): Promise<void> {
  await adapter.append({
    id,
    eventId: `event-${id}`,
    tenantId: `tenant-${id}`,
    createdAt: new Date().toISOString(),
    status: 'pending',
    attemptCount: 0,
    publishedAt: null,
    publisherModuleId: 'platform.tenant',
    ...(payload === null ? {} : { payload }),
  });
}

async function outboxRow(database: OutboxLeaseTestDatabase, id: string) {
  return database.client.query(
    `SELECT id, status, attempt_count, published_at, claim_token, claimed_by,
            lease_expires_at, terminal_reason
     FROM event_bus.outbox_entries WHERE id = $1`,
    [id],
  );
}

class ControlledPublisher {
  publishCalls = 0;
  private initialCalls = 0;
  private initialGate = deferred<void>();
  private initialClaimCount = 0;

  configureInitialClaims(claimCount: number): void {
    this.initialClaimCount = claimCount;
    if (claimCount === 0) this.initialGate.resolve();
  }

  async publish(): Promise<never> {
    this.publishCalls += 1;
    if (this.initialCalls < this.initialClaimCount) {
      this.initialCalls += 1;
      if (this.initialCalls === this.initialClaimCount) this.initialGate.resolve();
      await this.initialGate.promise;
    }
    throw new Error('controlled publisher rejection');
  }

  isConnected(): boolean { return true; }
  async connect(): Promise<void> {}
  async close(): Promise<void> {}
  abort(): void {}
}

describe('PostgreSQL Outbox claim lease', () => {
  let database: OutboxLeaseTestDatabase;

  beforeEach(async () => {
    database = await createOutboxLeaseTestDatabase();
  });

  afterEach(async () => {
    await database.close();
  });

  it.each([1, 3])('bounds concurrent relays by maxAttempts=%i', async (maxAttempts) => {
    const entryId = randomUUID();
    const relayCount = 4;
    const policy = testEventDeliveryPolicy(maxAttempts);
    const publisher = new ControlledPublisher();
    const claimBarrier = deferred<void>();
    const terminalFailure = deferred<void>();
    let firstClaimsArrived = 0;
    let firstClaimedEntries = 0;
    let totalClaims = 0;
    const prismaClients: PrismaClient[] = [];
    const relays: OutboxRelay[] = [];
    await appendPending(new PostgresOutboxAdapter(database.prisma), entryId);

    try {
      for (let index = 0; index < relayCount; index += 1) {
        const prisma = new PrismaClient({ datasources: { db: { url: database.url } } });
        prismaClients.push(prisma);
        const adapter = new PostgresOutboxAdapter(prisma);
        const claim = adapter.claimNextPending.bind(adapter);
        let firstCall = true;
        adapter.claimNextPending = async (...args: Parameters<typeof claim>) => {
          const result = await claim(...args);
          if (result !== null) totalClaims += 1;
          if (firstCall) {
            firstCall = false;
            firstClaimsArrived += 1;
            if (result !== null) firstClaimedEntries += 1;
            if (firstClaimsArrived === relayCount) {
              publisher.configureInitialClaims(firstClaimedEntries);
              claimBarrier.resolve();
            }
            await claimBarrier.promise;
          }
          return result;
        };
        const recordFailure = adapter.recordFailure.bind(adapter);
        adapter.recordFailure = async (...args: Parameters<typeof recordFailure>) => {
          try {
            const result = await recordFailure(...args);
            if (result?.status === 'failed') terminalFailure.resolve();
            return result;
          } catch (error) {
            const row = await database.client.query(
              "SELECT status FROM event_bus.outbox_entries WHERE id = $1",
              [entryId],
            );
            if (row.rows[0]?.status === 'failed') terminalFailure.resolve();
            throw error;
          }
        };
        const originalPublished = adapter.markPublished.bind(adapter);
        adapter.markPublished = async (...args: Parameters<typeof originalPublished>) => {
          const result = await originalPublished(...args);
          return result;
        };
        relays.push(new OutboxRelay(adapter as never, publisher as never, policy as never));
      }

      for (const relay of relays) relay.start();
      await terminalFailure.promise;
    } finally {
      await Promise.all(relays.map((relay) => relay.stop()));
      await Promise.all(prismaClients.map((prisma) => prisma.$disconnect()));
    }

    const row = await outboxRow(database, entryId);
    expect(row.rows).toHaveLength(1);
    expect(publisher.publishCalls).toBeLessThanOrEqual(totalClaims);
    expect(totalClaims).toBeLessThanOrEqual(maxAttempts);
    expect(row.rows[0]).toMatchObject({ status: 'failed', terminal_reason: 'publish_failure' });
  }, 15000);

  it('exclusively claims a row while its lease is active', async () => {
    const entryId = randomUUID();
    await appendPending(new PostgresOutboxAdapter(database.prisma), entryId);
    const policy = testEventDeliveryPolicy(3);
    const first = await (new PostgresOutboxAdapter(database.prisma)).claimNextPending(policy);
    const second = await (new PostgresOutboxAdapter(database.prisma)).claimNextPending(policy);
    expect(first?.entry).toBeDefined();
    expect(first?.claimToken).toEqual(expect.any(String));
    expect(second).toBeNull();
  });

  it('consumes an attempt when a worker crashes before publishing', async () => {
    const entryId = randomUUID();
    await appendPending(new PostgresOutboxAdapter(database.prisma), entryId);
    const claim = await (new PostgresOutboxAdapter(database.prisma))
      .claimNextPending(testEventDeliveryPolicy(3));
    const row = await outboxRow(database, entryId);
    expect(claim?.entry.attemptCount).toBe(1);
    expect(row.rows[0]).toMatchObject({
      status: 'pending',
      attempt_count: 1,
      claim_token: claim?.claimToken,
      claimed_by: expect.any(String),
      lease_expires_at: expect.any(Date),
    });
  });

  it('reclaims an expired lease while attempt budget remains', async () => {
    const entryId = randomUUID();
    await appendPending(new PostgresOutboxAdapter(database.prisma), entryId);
    const adapter = new PostgresOutboxAdapter(database.prisma);
    const first = await adapter.claimNextPending(testEventDeliveryPolicy(3));
    await database.client.query(
      'UPDATE event_bus.outbox_entries SET lease_expires_at = now() - interval \'1 second\' WHERE id = $1',
      [entryId],
    );
    const second = await adapter.claimNextPending(testEventDeliveryPolicy(3));
    if (first === null || second === null) throw new Error('Expected both lease claims.');
    expect(second?.entry.attemptCount).toBe(2);
    expect(second?.claimToken).not.toBe(first?.claimToken);
  });

  it('terminalizes an expired lease whose attempt budget is exhausted and retains it', async () => {
    const entryId = randomUUID();
    await database.client.query(
      `INSERT INTO event_bus.outbox_entries
       (id,event_id,tenant_id,created_at,status,attempt_count,publisher_module_id,
        claim_token,claimed_by,lease_expires_at)
       VALUES ($1,$2,$3,now(),'pending',3,'platform.tenant',$4,'worker-a',now()-interval '1 second')`,
      [entryId, `event-${entryId}`, `tenant-${entryId}`, randomUUID()],
    );
    const adapter = new PostgresOutboxAdapter(database.prisma);
    expect(await adapter.claimNextPending(testEventDeliveryPolicy(3))).toBeNull();
    const row = await outboxRow(database, entryId);
    expect(row.rows[0]).toMatchObject({
      status: 'failed',
      attempt_count: 3,
      terminal_reason: 'lease_expired_budget_exhausted',
    });
    expect(await adapter.claimNextPending(testEventDeliveryPolicy(3))).toBeNull();
    expect((await outboxRow(database, entryId)).rows).toHaveLength(1);
  });

  it('terminalizes a pending row without a lease when its attempt budget is exhausted', async () => {
    const entryId = randomUUID();
    await database.client.query(
      `INSERT INTO event_bus.outbox_entries
       (id,event_id,tenant_id,created_at,status,attempt_count,publisher_module_id)
       VALUES ($1,$2,$3,now(),'pending',3,'platform.tenant')`,
      [entryId, `event-${entryId}`, `tenant-${entryId}`],
    );
    const adapter = new PostgresOutboxAdapter(database.prisma);
    expect(await adapter.claimNextPending(testEventDeliveryPolicy(3))).toBeNull();
    const row = await outboxRow(database, entryId);
    expect(row.rows[0]).toMatchObject({
      status: 'failed',
      attempt_count: 3,
      terminal_reason: 'lease_expired_budget_exhausted',
      claim_token: null,
      claimed_by: null,
      lease_expires_at: null,
    });
  });

  it('fences delayed workers from success, retry, and terminal failure transitions', async () => {
    const entryId = randomUUID();
    await appendPending(new PostgresOutboxAdapter(database.prisma), entryId);
    const adapter = new PostgresOutboxAdapter(database.prisma);
    const policy = testEventDeliveryPolicy(3);
    const stale = await adapter.claimNextPending(policy);
    await database.client.query(
      'UPDATE event_bus.outbox_entries SET lease_expires_at = now() - interval \'1 second\' WHERE id = $1',
      [entryId],
    );
    const current = await adapter.claimNextPending(policy);
    if (stale === null || current === null) throw new Error('Expected both fenced lease claims.');
    const expected = (await outboxRow(database, entryId)).rows[0];
    await adapter.markPublished(entryId, stale.claimToken, new Date().toISOString());
    expect((await outboxRow(database, entryId)).rows[0]).toEqual(expected);
    await adapter.recordFailure(entryId, stale.claimToken, policy.maxAttempts);
    expect((await outboxRow(database, entryId)).rows[0]).toEqual(expected);
    await adapter.markTerminalFailure(entryId, stale.claimToken, 'invalid_payload');
    expect((await outboxRow(database, entryId)).rows[0]).toEqual(expected);
    expect(current.claimToken).not.toBe(stale.claimToken);
    expect(expected).toMatchObject({ status: 'pending', attempt_count: 2, claim_token: current.claimToken });
  });

  it('terminalizes an invalid payload with its current claim token', async () => {
    const entryId = randomUUID();
    await appendPending(new PostgresOutboxAdapter(database.prisma), entryId, null);
    const adapter = new PostgresOutboxAdapter(database.prisma);
    const terminal = deferred<void>();
    const markTerminalFailure = adapter.markTerminalFailure.bind(adapter);
    adapter.markTerminalFailure = async (...args: Parameters<typeof markTerminalFailure>) => {
      const result = await markTerminalFailure(...args);
      terminal.resolve();
      return result;
    };
    const publisher = new ControlledPublisher();
    const relay = new OutboxRelay(adapter, publisher as never, testEventDeliveryPolicy(3) as never);
    relay.start();
    try {
      await terminal.promise;
    } finally {
      await relay.stop();
    }
    const row = await outboxRow(database, entryId);
    expect(publisher.publishCalls).toBe(0);
    expect(row.rows[0]).toMatchObject({ status: 'failed', terminal_reason: 'invalid_payload' });
  });

  it.each([
    { label: '001-003', migrations: ['005'] as const },
    { label: '004', migrations: ['004', '005'] as const },
  ])('upgrades existing rows from $label and preserves terminal rows', async ({ migrations }) => {
    await database.close();
    database = await createOutboxLeaseTestDatabase(false);
    const ids = [randomUUID(), randomUUID(), randomUUID()];
    await database.client.query(
      `INSERT INTO event_bus.outbox_entries
       (id,event_id,tenant_id,created_at,status,attempt_count,published_at,publisher_module_id)
       VALUES
       ($1,$2,$3,now(),'pending',0,NULL,'platform.tenant'),
       ($4,$5,$6,now(),'published',1,now(),'platform.tenant'),
       ($7,$8,$9,now(),'failed',3,NULL,'platform.tenant')`,
      [ids[0], `event-${ids[0]}`, `tenant-${ids[0]}`, ids[1], `event-${ids[1]}`, `tenant-${ids[1]}`, ids[2], `event-${ids[2]}`, `tenant-${ids[2]}`],
    );
    await database.apply(migrations);
    const rows = await database.client.query(
      `SELECT id,status,attempt_count,terminal_reason,claim_token,claimed_by,lease_expires_at
       FROM event_bus.outbox_entries ORDER BY id`,
    );
    expect(rows.rows).toHaveLength(3);
    expect(rows.rows.find((row) => row.id === ids[0])).toMatchObject({ status: 'pending', attempt_count: 0 });
    expect(rows.rows.find((row) => row.id === ids[1])).toMatchObject({ status: 'published', attempt_count: 1 });
    expect(rows.rows.find((row) => row.id === ids[2])).toMatchObject({ status: 'failed', attempt_count: 3, terminal_reason: null });
    expect(rows.rows.every((row) => row.claim_token === null && row.claimed_by === null && row.lease_expires_at === null)).toBe(true);
  });
});
