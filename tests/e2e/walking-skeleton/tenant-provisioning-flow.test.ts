import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import amqp from 'amqplib';
import jwt from 'jsonwebtoken';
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
    it.each(['DATABASE_URL', 'PLATFORM_JWT_SIGNING_KEY'] as const)(
      'fails startup when %s is missing',
      async (setting) => {
        const previous = process.env[setting];
        delete process.env[setting];
        try {
          await expect(bootstrap()).rejects.toThrow(setting);
        } finally {
          if (previous !== undefined) process.env[setting] = previous;
        }
      },
    );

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
        const response = await fetch(`http://127.0.0.1:${process.env.PORT}/v1/tenants`, {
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

describe.skipIf(!databaseUrl || !rabbitUrl)(
  'signed platform authority through the real application',
  () => {
    it('provisions a tenant using a signed operator token', async () => {
      const key = process.env.PLATFORM_JWT_SIGNING_KEY;
      if (!databaseUrl || !rabbitUrl || !key) {
        throw new TypeError('Disposable services and test signing key are required.');
      }
      const principalId = randomUUID();
      const sessionId = randomUUID();
      const correlationId = randomUUID();
      const slug = `tenant-${randomUUID()}`;
      const database = new Client({ connectionString: databaseUrl });
      await database.connect();
      const broker = await amqp.connect(rabbitUrl);
      const oldPort = process.env.PORT;
      process.env.PORT = String(await availablePort());
      let app: Awaited<ReturnType<typeof bootstrap>> | undefined;
      try {
        await database.query(
          "INSERT INTO identity.session_status (session_id, principal_id, status) VALUES ($1, $2, 'active')",
          [sessionId, principalId],
        );
        const token = jwt.sign(
          { sub: principalId, sessionId, scope: 'platform', roles: ['platform_operator'] },
          key,
          { algorithm: 'HS256', expiresIn: 300 },
        );
        app = await bootstrap();
        const response = await fetch(`http://127.0.0.1:${process.env.PORT}/v1/tenants`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
            'idempotency-key': randomUUID(),
            'x-correlation-id': correlationId,
          },
          body: JSON.stringify({ name: 'Walking skeleton', slug }),
        });
        expect(response.status).toBe(201);
        const tenants = await database.query<{ id: string }>(
          'SELECT id FROM tenant.tenants WHERE slug = $1',
          [slug],
        );
        expect(tenants.rows).toHaveLength(1);
        const tenantId = tenants.rows[0]?.id;
        expect(tenantId).toBeDefined();

      } finally {
        if (app !== undefined) await app.close();
        if (oldPort === undefined) delete process.env.PORT;
        else process.env.PORT = oldPort;
        await database.query('DELETE FROM identity.session_status WHERE session_id = $1', [sessionId]);
        await broker.close();
        await database.end();
      }
    });

    it.skip('slice 1A-2/1B pending', async () => {
      const key = process.env.PLATFORM_JWT_SIGNING_KEY;
      if (!databaseUrl || !rabbitUrl || !key) {
        throw new TypeError('Disposable services and test signing key are required.');
      }
      const principalId = randomUUID();
      const sessionId = randomUUID();
      const correlationId = randomUUID();
      const slug = `tenant-${randomUUID()}`;
      const database = new Client({ connectionString: databaseUrl });
      await database.connect();
      const broker = await amqp.connect(rabbitUrl);
      const oldPort = process.env.PORT;
      process.env.PORT = String(await availablePort());
      let app: Awaited<ReturnType<typeof bootstrap>> | undefined;
      try {
        await database.query(
          "INSERT INTO identity.session_status (session_id, principal_id, status) VALUES ($1, $2, 'active')",
          [sessionId, principalId],
        );
        const token = jwt.sign(
          { sub: principalId, sessionId, scope: 'platform', roles: ['platform_operator'] },
          key,
          { algorithm: 'HS256', expiresIn: 300 },
        );
        app = await bootstrap();
        const response = await fetch(`http://127.0.0.1:${process.env.PORT}/v1/tenants`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
            'idempotency-key': randomUUID(),
            'x-correlation-id': correlationId,
          },
          body: JSON.stringify({ name: 'Walking skeleton', slug }),
        });
        expect(response.status).toBe(201);
        const tenants = await database.query<{ id: string }>(
          'SELECT id FROM tenant.tenants WHERE slug = $1',
          [slug],
        );
        expect(tenants.rows).toHaveLength(1);
        const tenantId = tenants.rows[0]?.id;
        expect(tenantId).toBeDefined();
        const audit = await database.query<{ actor_id: string }>(
          'SELECT * FROM audit.audit_records WHERE target_id = $1 AND correlation_id = $2',
          [tenantId, correlationId],
        );
        expect(audit.rows).toHaveLength(1);
        expect(audit.rows[0]).toMatchObject({ actor_id: principalId });
        expect(JSON.stringify(audit.rows)).not.toContain(key);
        expect(JSON.stringify(audit.rows)).not.toContain(token);
        const outbox = await database.query<{ payload: unknown }>(
          'SELECT * FROM event_bus.outbox_entries WHERE tenant_id = $1',
          [tenantId],
        );
        expect(outbox.rows).toHaveLength(1);
        expect(outbox.rows[0]?.payload).toMatchObject({ source_module: 'platform.tenant' });
      } finally {
        if (app !== undefined) await app.close();
        if (oldPort === undefined) delete process.env.PORT;
        else process.env.PORT = oldPort;
        await database.query('DELETE FROM identity.session_status WHERE session_id = $1', [sessionId]);
        await broker.close();
        await database.end();
      }
    });

    it.each([
      ['invalid signature', 'invalid', 401],
      ['expired token', 'expired', 401],
      ['revoked session', 'revoked', 401],
      ['refresh token', 'refresh', 401],
      ['non-operator token', 'non-operator', 403],
    ] as const)(
      'rejects a %s without persistence effects',
      async (_description, kind, expectedStatus) => {
        const key = process.env.PLATFORM_JWT_SIGNING_KEY;
        if (!databaseUrl || !rabbitUrl || !key) {
          throw new TypeError('Disposable services and test signing key are required.');
        }
        const principalId = randomUUID();
        const sessionId = randomUUID();
        const database = new Client({ connectionString: databaseUrl });
        await database.connect();
        const broker = await amqp.connect(rabbitUrl);
        const oldPort = process.env.PORT;
        process.env.PORT = String(await availablePort());
        let app: Awaited<ReturnType<typeof bootstrap>> | undefined;
        try {
          await database.query(
            'INSERT INTO identity.session_status (session_id, principal_id, status) VALUES ($1, $2, $3)',
            [sessionId, principalId, kind === 'revoked' ? 'revoked' : 'active'],
          );
          const before = await database.query(
            `SELECT (SELECT count(*) FROM tenant.tenants) AS tenants,
                    (SELECT count(*) FROM audit.audit_records) AS audits,
                    (SELECT count(*) FROM event_bus.outbox_entries) AS outbox,
                    (SELECT count(*) FROM event_bus.processed_events) AS inbox`,
          );
          const token = jwt.sign(
            {
              sub: principalId,
              sessionId,
              scope: 'platform',
              roles: kind === 'non-operator' ? [] : ['platform_operator'],
              ...(kind === 'refresh' ? { tokenType: 'refresh' } : {}),
            },
            kind === 'invalid' ? randomBytes(32).toString('base64url') : key,
            { algorithm: 'HS256', expiresIn: kind === 'expired' ? -1 : 300 },
          );
          app = await bootstrap();
          const response = await fetch(`http://127.0.0.1:${process.env.PORT}/v1/tenants`, {
            method: 'POST',
            headers: {
              authorization: `Bearer ${token}`,
              'content-type': 'application/json',
              'idempotency-key': randomUUID(),
              'x-correlation-id': randomUUID(),
            },
            body: JSON.stringify({ name: 'Denied', slug: `denied-${randomUUID()}` }),
          });
          const after = await database.query(
            `SELECT (SELECT count(*) FROM tenant.tenants) AS tenants,
                    (SELECT count(*) FROM audit.audit_records) AS audits,
                    (SELECT count(*) FROM event_bus.outbox_entries) AS outbox,
                    (SELECT count(*) FROM event_bus.processed_events) AS inbox`,
          );
          expect(after.rows).toEqual(before.rows);
          expect(response.status).toBe(expectedStatus);
        } finally {
          if (app !== undefined) await app.close();
          if (oldPort === undefined) delete process.env.PORT;
          else process.env.PORT = oldPort;
          await database.query('DELETE FROM identity.session_status WHERE session_id = $1', [sessionId]);
          await broker.close();
          await database.end();
        }
      },
    );
  },
);
