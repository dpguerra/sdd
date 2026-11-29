import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import jwt from 'jsonwebtoken';
import { Client } from 'pg';
import { describe, expect, it } from 'vitest';
import { bootstrap } from '../../../src/main';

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
  run: (base: string, database: Client, operator: string) => Promise<void>,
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
    await run(`http://127.0.0.1:${address.port}/v1`, database, operator);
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
