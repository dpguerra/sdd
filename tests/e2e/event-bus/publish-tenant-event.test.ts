import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import jwt from 'jsonwebtoken';
import { Client } from 'pg';
import { describe, expect, it } from 'vitest';
import { bootstrap } from '../../../src/main';
import { EventRegistry } from '../../../src/contexts/event-bus/application/event-registry';

const databaseUrl = process.env.PHASE3_DATABASE_URL;
const rabbitUrl = process.env.RABBITMQ_URL;

function headers(token?: string): Record<string, string> {
  return {
    'content-type': 'application/json',
    'x-correlation-id': randomUUID(),
    'idempotency-key': randomUUID(),
    ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
  };
}

async function withApplication(
  run: (base: string, database: Client, operator: string, app: Awaited<ReturnType<typeof bootstrap>>) => Promise<void>,
): Promise<void> {
  const key = process.env.PLATFORM_JWT_SIGNING_KEY;
  if (!databaseUrl || !rabbitUrl || !key) throw new TypeError('Disposable services and signing key are required.');
  const database = new Client({ connectionString: databaseUrl });
  const principalId = randomUUID();
  const sessionId = randomUUID();
  const oldPort = process.env.PORT;
  await database.connect();
  let app: Awaited<ReturnType<typeof bootstrap>> | undefined;
  try {
    await database.query(
      "INSERT INTO identity.session_status (session_id, principal_id, status) VALUES ($1, $2, 'active')",
      [sessionId, principalId],
    );
    const operator = jwt.sign(
      { sub: principalId, sessionId, scope: 'platform', roles: ['platform_operator'] },
      key, { algorithm: 'HS256', expiresIn: 300 },
    );
    const server = createServer();
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    if (address === null || typeof address === 'string') throw new TypeError('Test port unavailable.');
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    process.env.PORT = String(address.port);
    app = await bootstrap();
    await run(`http://127.0.0.1:${address.port}/v1`, database, operator, app);
  } finally {
    if (app !== undefined) await app.close();
    if (oldPort === undefined) delete process.env.PORT;
    else process.env.PORT = oldPort;
    await database.query('DELETE FROM identity.session_status WHERE session_id = $1', [sessionId]);
    await database.end();
  }
}

async function createTenantAndAdmin(base: string, operator: string): Promise<{ tenantId: string; token: string }> {
  const provision = await fetch(`${base}/tenants`, {
    method: 'POST', headers: headers(operator),
    body: JSON.stringify({ name: 'Event tenant', slug: `event-${randomUUID()}` }),
  });
  expect(provision.status).toBe(201);
  const tenant = await provision.json() as { id: string };
  const email = `admin-${randomUUID()}@example.test`;
  const password = `password-${randomUUID()}`;
  const admin = await fetch(`${base}/platform/tenants/${tenant.id}/bootstrap-administrator`, {
    method: 'POST', headers: headers(operator),
    body: JSON.stringify({ email, password, displayName: 'Administrator' }),
  });
  expect(admin.status).toBe(201);
  const login = await fetch(`${base}/auth/sessions`, {
    method: 'POST', headers: headers(),
    body: JSON.stringify({ tenantId: tenant.id, email, password }),
  });
  expect(login.status).toBe(201);
  const session = await login.json() as { accessToken: string };
  return { tenantId: tenant.id, token: session.accessToken };
}

async function createRoleToken(
  base: string, tenantId: string, adminToken: string, role: string,
): Promise<string> {
  const email = `event-user-${randomUUID()}@example.test`;
  const password = `password-${randomUUID()}`;
  const created = await fetch(`${base}/tenants/${tenantId}/users`, {
    method: 'POST', headers: headers(adminToken),
    body: JSON.stringify({ email, password, displayName: 'Event user', roles: [role] }),
  });
  expect(created.status).toBe(201);
  const login = await fetch(`${base}/auth/sessions`, {
    method: 'POST', headers: headers(),
    body: JSON.stringify({ tenantId, email, password }),
  });
  expect(login.status).toBe(201);
  return (await login.json() as { accessToken: string }).accessToken;
}

async function businessState(database: Client, tenantId: string): Promise<unknown[]> {
  const state: unknown[] = [];
  for (const query of [
    'SELECT * FROM tenant.tenants WHERE id = $1 ORDER BY id',
    'SELECT * FROM identity.users WHERE tenant_id = $1 ORDER BY id',
    'SELECT * FROM identity.user_roles WHERE tenant_id = $1 ORDER BY user_id, role_id',
    'SELECT s.* FROM identity.session_status s JOIN identity.users u ON u.id = s.principal_id WHERE u.tenant_id = $1 ORDER BY s.session_id',
    'SELECT * FROM event_bus.outbox_entries WHERE tenant_id = $1 ORDER BY id',
  ]) {
    state.push((await database.query(query, [tenantId])).rows);
  }
  return state;
}

describe.skipIf(!databaseUrl || !rabbitUrl)('event publication authorization through HTTP', () => {
  it('registers only the platform event contract at application startup', async () => {
    await withApplication(async (_base, _database, _operator, app) => {
      expect(app.get(EventRegistry).list()).toEqual([{
        contract: {
          eventType: 'platform.TenantCreated',
          schemaVersion: '1.0.0',
          sourceModuleId: 'platform.tenant',
        },
        documentation: 'specs/001-platform-core-foundation/contracts/integration-events-v1.yaml',
        compatibility: ['1.0.0'],
      }]);
    });
  }, 90000);

  it.each([
    { label: 'missing token', tokenKind: 'missing', status: 401, code: 'authentication_required' },
    { label: 'invalid token', tokenKind: 'invalid', status: 401, code: 'authentication_required' },
    { label: 'billing manager', tokenKind: 'billing_manager', status: 403, code: 'authorization_denied' },
    { label: 'user', tokenKind: 'user', status: 403, code: 'authorization_denied' },
    { label: 'governance officer', tokenKind: 'governance_officer', status: 403, code: 'authorization_denied' },
  ])('P9 denies $label without changing business state', async ({ tokenKind, status, code }) => {
    await withApplication(async (base, database, operator) => {
      const tenant = await createTenantAndAdmin(base, operator);
      let token: string | undefined;
      if (tokenKind === 'invalid') token = 'invalid-token';
      else if (tokenKind !== 'missing') token = await createRoleToken(base, tenant.tenantId, tenant.token, tokenKind);
      const correlationId = randomUUID();
      const before = await businessState(database, tenant.tenantId);
      const response = await fetch(`${base}/tenants/${tenant.tenantId}/events`, {
        method: 'POST',
        headers: { ...headers(token), 'x-correlation-id': correlationId },
        body: JSON.stringify({
          event_id: randomUUID(), aggregate_id: tenant.tenantId, tenant_id: tenant.tenantId,
          timestamp: new Date().toISOString(), event_type: 'platform.TenantCreated',
          schema_version: '1.0.0', source_module: 'platform.tenant',
          data: { tenant_id: tenant.tenantId, name: 'Event tenant' },
          metadata: { correlation_id: correlationId },
        }),
      });
      expect.soft(response.status).toBe(status);
      const body: unknown = await response.json();
      expect.soft(body).toMatchObject({ code });
      expect.soft(await businessState(database, tenant.tenantId)).toEqual(before);
    });
  }, 90000);
});

function tenantCreatedEvent(tenantId: string, correlationId: string): Record<string, unknown> {
  return {
    event_id: randomUUID(),
    aggregate_id: tenantId,
    tenant_id: tenantId,
    timestamp: new Date().toISOString(),
    event_type: 'platform.TenantCreated',
    schema_version: '1.0.0',
    source_module: 'platform.tenant',
    data: { tenant_id: tenantId, name: 'Event tenant' },
    metadata: { correlation_id: correlationId },
  };
}

async function publish(
  base: string, tenantId: string, token: string, event: Record<string, unknown>,
  correlationId: string, key: string,
): Promise<Response> {
  return fetch(`${base}/tenants/${tenantId}/events`, {
    method: 'POST',
    headers: { ...headers(token), 'x-correlation-id': correlationId, 'idempotency-key': key },
    body: JSON.stringify(event),
  });
}

async function outboxForEvent(database: Client, eventId: unknown): Promise<unknown[]> {
  if (typeof eventId !== 'string') throw new TypeError('Event identifier is required.');
  return (await database.query(
    'SELECT event_id, tenant_id, publisher_module_id, payload FROM event_bus.outbox_entries WHERE event_id = $1',
    [eventId],
  )).rows;
}

describe.skipIf(!databaseUrl || !rabbitUrl)('event publication acceptance through HTTP', () => {
  it('P1 accepts a registered event and stores its canonical envelope once', async () => {
    await withApplication(async (base, database, operator) => {
      const tenant = await createTenantAndAdmin(base, operator);
      const correlationId = randomUUID();
      const event = tenantCreatedEvent(tenant.tenantId, correlationId);
      const response = await publish(base, tenant.tenantId, tenant.token, event, correlationId, randomUUID());
      expect.soft(response.status).toBe(202);
      expect.soft(await response.json()).toMatchObject({
        eventId: event.event_id, status: 'accepted', acceptedAt: expect.any(String),
      });
      expect.soft(await outboxForEvent(database, event.event_id)).toEqual([{
        event_id: event.event_id, tenant_id: tenant.tenantId,
        publisher_module_id: 'platform.tenant', payload: event,
      }]);
    });
  }, 90000);

  it('P2 denies an event whose tenant differs from the authenticated tenant', async () => {
    await withApplication(async (base, database, operator) => {
      const tenant = await createTenantAndAdmin(base, operator);
      const correlationId = randomUUID();
      const event = tenantCreatedEvent(randomUUID(), correlationId);
      const response = await publish(base, tenant.tenantId, tenant.token, event, correlationId, randomUUID());
      expect.soft(response.status).toBe(403);
      expect.soft(await response.json()).toMatchObject({
        status: 403, code: 'tenant_context_mismatch', correlationId,
      });
      expect.soft(await outboxForEvent(database, event.event_id)).toEqual([]);
    });
  }, 90000);

  it.each([
    { label: 'unregistered event type', changes: { event_type: 'platform.UnregisteredEvent' } },
    { label: 'unregistered version', changes: { schema_version: '99.0.0' } },
    { label: 'extra envelope property', changes: { unexpected: true } },
  ])('P3 rejects $label without an outbox entry', async ({ changes }) => {
    await withApplication(async (base, database, operator) => {
      const tenant = await createTenantAndAdmin(base, operator);
      const correlationId = randomUUID();
      const event: Record<string, unknown> = { ...tenantCreatedEvent(tenant.tenantId, correlationId), ...changes };
      const response = await publish(base, tenant.tenantId, tenant.token, event, correlationId, randomUUID());
      expect.soft(response.status).toBe(422);
      expect.soft(await response.json()).toMatchObject({
        status: 422, code: expect.any(String), correlationId,
      });
      expect.soft(await outboxForEvent(database, event.event_id)).toEqual([]);
    });
  }, 90000);

  it('P4 rolls back acceptance when a real outbox constraint rejects the insert', async () => {
    await withApplication(async (base, database, operator) => {
      const tenant = await createTenantAndAdmin(base, operator);
      const correlationId = randomUUID();
      const event = tenantCreatedEvent(tenant.tenantId, correlationId);
      if (typeof event.event_id !== 'string') throw new TypeError('Event identifier is required.');
      const constraint = `reject_${randomUUID().replaceAll('-', '')}`;
      const key = randomUUID();
      await database.query(
        `ALTER TABLE event_bus.outbox_entries ADD CONSTRAINT "${constraint}" CHECK (event_id <> '${event.event_id}')`,
      );
      try {
        const response = await publish(base, tenant.tenantId, tenant.token, event, correlationId, key);
        expect.soft(response.status).toBe(503);
        expect.soft(await response.json()).toMatchObject({ code: 'dependency_unavailable', correlationId });
        expect.soft(await outboxForEvent(database, event.event_id)).toEqual([]);
        const acceptances = await database.query(
          'SELECT event_id FROM event_bus.publication_acceptances WHERE event_id = $1', [event.event_id],
        );
        expect.soft(acceptances.rows).toEqual([]);
      } finally {
        await database.query(`ALTER TABLE event_bus.outbox_entries DROP CONSTRAINT "${constraint}"`);
      }
      const retried = await publish(base, tenant.tenantId, tenant.token, event, correlationId, key);
      expect.soft(retried.status).toBe(202);
      expect.soft(await outboxForEvent(database, event.event_id)).toHaveLength(1);
    });
  }, 90000);

  it('P5 accepts concurrent identical requests only once', async () => {
    await withApplication(async (base, database, operator) => {
      const tenant = await createTenantAndAdmin(base, operator);
      const correlationId = randomUUID();
      const key = randomUUID();
      const event = tenantCreatedEvent(tenant.tenantId, correlationId);
      const responses = await Promise.all([
        publish(base, tenant.tenantId, tenant.token, event, correlationId, key),
        publish(base, tenant.tenantId, tenant.token, event, correlationId, key),
      ]);
      expect.soft(responses.map((response) => response.status)).toEqual([202, 202]);
      const bodies: unknown[] = await Promise.all(responses.map((response) => response.json()));
      expect.soft(bodies[0]).toEqual(bodies[1]);
      expect.soft(await outboxForEvent(database, event.event_id)).toHaveLength(1);
    });
  }, 90000);

  it('P5 replays the same request and conflicts on a changed body without another entry', async () => {
    await withApplication(async (base, database, operator) => {
      const tenant = await createTenantAndAdmin(base, operator);
      const correlationId = randomUUID();
      const key = randomUUID();
      const event = tenantCreatedEvent(tenant.tenantId, correlationId);
      const first = await publish(base, tenant.tenantId, tenant.token, event, correlationId, key);
      const firstBody: unknown = await first.json();
      const replay = await publish(base, tenant.tenantId, tenant.token, event, correlationId, key);
      const replayBody: unknown = await replay.json();
      const changed = await publish(base, tenant.tenantId, tenant.token, { ...event, aggregate_id: 'changed' }, correlationId, key);
      expect.soft(first.status).toBe(202);
      expect.soft(replay.status).toBe(202);
      expect.soft(replayBody).toEqual(firstBody);
      expect.soft(changed.status).toBe(409);
      expect.soft(await changed.json()).toMatchObject({ status: 409, code: expect.any(String), correlationId });
      expect.soft(await outboxForEvent(database, event.event_id)).toHaveLength(1);
    });
  }, 90000);

  it('P8 accepts a registered event with zero subscriptions', async () => {
    await withApplication(async (base, database, operator) => {
      const tenant = await createTenantAndAdmin(base, operator);
      const subscriptions = await database.query(
        'SELECT id FROM event_bus.subscriptions WHERE tenant_id = $1', [tenant.tenantId],
      );
      expect(subscriptions.rows).toEqual([]);
      const correlationId = randomUUID();
      const event = tenantCreatedEvent(tenant.tenantId, correlationId);
      const response = await publish(base, tenant.tenantId, tenant.token, event, correlationId, randomUUID());
      expect.soft(response.status).toBe(202);
      expect.soft(await response.json()).toMatchObject({ eventId: event.event_id, status: 'accepted' });
      expect.soft(await outboxForEvent(database, event.event_id)).toHaveLength(1);
    });
  }, 90000);

  it.each(['tenant_admin', 'developer'])('P9 allows %s to publish a registered event', async (role) => {
    await withApplication(async (base, database, operator) => {
      const tenant = await createTenantAndAdmin(base, operator);
      const token = role === 'tenant_admin'
        ? tenant.token
        : await createRoleToken(base, tenant.tenantId, tenant.token, role);
      const correlationId = randomUUID();
      const event = tenantCreatedEvent(tenant.tenantId, correlationId);
      const response = await publish(base, tenant.tenantId, token, event, correlationId, randomUUID());
      expect.soft(response.status).toBe(202);
      expect.soft(await response.json()).toMatchObject({ eventId: event.event_id, status: 'accepted' });
      expect.soft(await outboxForEvent(database, event.event_id)).toHaveLength(1);
    });
  }, 90000);
});
