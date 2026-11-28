import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import amqp from 'amqplib';
import { Client } from 'pg';
import { describe, expect, it } from 'vitest';
import { bootstrap } from '../../../src/main';

const databaseUrl = process.env.PHASE3_DATABASE_URL;
const rabbitUrl = process.env.RABBITMQ_URL;

async function availablePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new TypeError('An available TCP port could not be determined.');
  }
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  return address.port;
}

describe.skipIf(!databaseUrl || !rabbitUrl)(
  'tenant provisioning through the real application',
  () => {
    it('rejects an unauthenticated createTenant request without persistence effects', async () => {
      if (!databaseUrl || !rabbitUrl) {
        throw new TypeError('Disposable PostgreSQL and RabbitMQ URLs are required.');
      }
      const database = new Client({ connectionString: databaseUrl });
      await database.connect();
      const broker = await amqp.connect(rabbitUrl);
      const oldPort = process.env.PORT;
      process.env.PORT = String(await availablePort());
      let app: Awaited<ReturnType<typeof bootstrap>> | undefined;
      try {
        const before = await database.query(
          `SELECT (SELECT count(*) FROM tenant.tenants) AS tenants,
                  (SELECT count(*) FROM audit.audit_records) AS audits,
                  (SELECT count(*) FROM event_bus.outbox_entries) AS outbox,
                  (SELECT count(*) FROM event_bus.processed_events) AS inbox`,
        );
        app = await bootstrap();
        const response = await fetch(`http://127.0.0.1:${process.env.PORT}/tenants`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'idempotency-key': randomUUID(),
            'x-correlation-id': randomUUID(),
          },
          body: JSON.stringify({
            name: 'Unauthorized tenant',
            slug: `unauthorized-${randomUUID()}`,
            parentTenantId: null,
          }),
        });
        const after = await database.query(
          `SELECT (SELECT count(*) FROM tenant.tenants) AS tenants,
                  (SELECT count(*) FROM audit.audit_records) AS audits,
                  (SELECT count(*) FROM event_bus.outbox_entries) AS outbox,
                  (SELECT count(*) FROM event_bus.processed_events) AS inbox`,
        );
        expect(after.rows).toEqual(before.rows);
        expect(response.status).toBe(401);
      } finally {
        if (app !== undefined) await app.close();
        if (oldPort === undefined) delete process.env.PORT;
        else process.env.PORT = oldPort;
        await broker.close();
        await database.end();
      }
    });
  },
);
