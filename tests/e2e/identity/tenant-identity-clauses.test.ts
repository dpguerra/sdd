import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Client } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { bootstrap } from '../../../src/main';

const databaseUrl = process.env.PHASE3_DATABASE_URL;
const rabbitUrl = process.env.RABBITMQ_URL;

interface Login {
  accessToken: string;
  refreshCookie: string;
  userId: string;
}

function headers(token?: string, correlationId = randomUUID(), key = randomUUID()): Record<string, string> {
  return {
    'content-type': 'application/json',
    'idempotency-key': key,
    'x-correlation-id': correlationId,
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
    vi.restoreAllMocks();
    if (app !== undefined) await app.close();
    if (oldPort === undefined) delete process.env.PORT;
    else process.env.PORT = oldPort;
    await database.query('DELETE FROM identity.session_status WHERE session_id = $1', [sessionId]);
    await database.end();
  }
}

async function tenantAndAdmin(base: string, operator: string): Promise<{ tenantId: string; email: string; password: string }> {
  const tenantResponse = await fetch(`${base}/tenants`, {
    method: 'POST', headers: headers(operator),
    body: JSON.stringify({ name: 'Clause tenant', slug: `clauses-${randomUUID()}` }),
  });
  expect(tenantResponse.status).toBe(201);
  const tenant = await tenantResponse.json() as { id: string };
  const email = `admin-${randomUUID()}@example.test`;
  const password = `password-${randomUUID()}`;
  const response = await fetch(`${base}/platform/tenants/${tenant.id}/bootstrap-administrator`, {
    method: 'POST', headers: headers(operator),
    body: JSON.stringify({ email, password, displayName: 'Administrator' }),
  });
  expect(response.status).toBe(201);
  return { tenantId: tenant.id, email, password };
}

async function signIn(base: string, tenantId: string, email: string, password: string, correlationId = randomUUID()): Promise<Login> {
  const response = await fetch(`${base}/auth/sessions`, {
    method: 'POST', headers: headers(undefined, correlationId),
    body: JSON.stringify({ tenantId, email, password }),
  });
  expect(response.status).toBe(201);
  const body = await response.json() as { accessToken: string; userId: string };
  const refreshCookie = response.headers.get('set-cookie')?.split(';')[0];
  if (!refreshCookie) throw new TypeError('Refresh cookie missing.');
  return { ...body, refreshCookie };
}

async function createUser(
  base: string, tenantId: string, token: string, email: string, password: string,
): Promise<Response> {
  return fetch(`${base}/tenants/${tenantId}/users`, {
    method: 'POST', headers: headers(token),
    body: JSON.stringify({ email, password, displayName: 'Example user', roles: ['user'] }),
  });
}

async function refresh(base: string, cookie: string, correlationId = randomUUID(), key = randomUUID()): Promise<Response> {
  return fetch(`${base}/auth/tokens/refresh`, {
    method: 'POST', headers: { ...headers(undefined, correlationId, key), cookie },
  });
}

async function expectProblem(response: Response, status: number, code: string): Promise<void> {
  expect(response.status).toBe(status);
  expect(await response.json()).toMatchObject({ code });
}

describe.skipIf(!databaseUrl || !rabbitUrl)('tenant identity clause evidence through HTTP', () => {
  it('C31 creates the requested user without exposing its password', async () => {
    await withApplication(async (base, database, operator) => {
      const tenant = await tenantAndAdmin(base, operator);
      const admin = await signIn(base, tenant.tenantId, tenant.email, tenant.password);
      const email = `user-${randomUUID()}@example.test`;
      const password = `password-${randomUUID()}`;
      const response = await createUser(base, tenant.tenantId, admin.accessToken, email, password);
      expect(response.status).toBe(201);
      const body = await response.json() as { id: string; email: string; displayName: string };
      expect(body).toMatchObject({ email, displayName: 'Example user' });
      expect(JSON.stringify(body)).not.toContain(password);
      const stored = await database.query<{ password_hash: string }>(
        'SELECT password_hash FROM identity.users WHERE id = $1', [body.id],
      );
      const hash = stored.rows[0]?.password_hash;
      if (!hash) throw new TypeError('Password hash missing.');
      expect(hash).not.toBe(password);
      expect(JSON.stringify(body)).not.toContain(hash);
      expect(body).not.toHaveProperty('passwordHash');
      expect(await bcrypt.compare(password, hash)).toBe(true);
      await expectProblem(await createUser(base, tenant.tenantId, admin.accessToken, 'not-an-email', password), 422, 'validation_failed');
    });
  });

  it('C32 rejects case-only duplicates but permits the same email in another tenant', async () => {
    await withApplication(async (base, _database, operator) => {
      const first = await tenantAndAdmin(base, operator);
      const second = await tenantAndAdmin(base, operator);
      const firstAdmin = await signIn(base, first.tenantId, first.email, first.password);
      const secondAdmin = await signIn(base, second.tenantId, second.email, second.password);
      const email = `user-${randomUUID()}@example.test`;
      const password = `password-${randomUUID()}`;
      expect((await createUser(base, first.tenantId, firstAdmin.accessToken, email, password)).status).toBe(201);
      await expectProblem(await createUser(base, first.tenantId, firstAdmin.accessToken, email.toUpperCase(), password), 409, 'conflict');
      expect((await createUser(base, second.tenantId, secondAdmin.accessToken, email, password)).status).toBe(201);
    });
  });

  it('C34 denies non-admin and cross-tenant deactivation and preserves the active user', async () => {
    await withApplication(async (base, _database, operator) => {
      const tenant = await tenantAndAdmin(base, operator);
      const other = await tenantAndAdmin(base, operator);
      const admin = await signIn(base, tenant.tenantId, tenant.email, tenant.password);
      const otherAdmin = await signIn(base, other.tenantId, other.email, other.password);
      const email = `user-${randomUUID()}@example.test`;
      const password = `password-${randomUUID()}`;
      const created = await createUser(base, tenant.tenantId, admin.accessToken, email, password);
      expect(created.status).toBe(201);
      const user = await created.json() as { id: string };
      const etag = created.headers.get('etag');
      if (!etag) throw new TypeError('ETag missing.');
      const member = await signIn(base, tenant.tenantId, email, password);
      const patch = (token: string): Promise<Response> => fetch(`${base}/tenants/${tenant.tenantId}/users/${user.id}`, {
        method: 'PATCH',
        headers: { ...headers(token), 'content-type': 'application/merge-patch+json', 'if-match': etag },
        body: JSON.stringify({ status: 'deactivated' }),
      });
      await expectProblem(await patch(member.accessToken), 403, 'authorization_denied');
      await expectProblem(await patch(otherAdmin.accessToken), 403, 'authorization_denied');
      const retained = await fetch(`${base}/tenants/${tenant.tenantId}/users/${user.id}`, { headers: headers(admin.accessToken) });
      expect(retained.status).toBe(200);
      expect(await retained.json()).toMatchObject({ status: 'active' });
      const allowed = await patch(admin.accessToken);
      expect(allowed.status).toBe(200);
      expect(await allowed.json()).toMatchObject({ status: 'deactivated' });
    });
  });

  it('C38 retains the account and its existing audit history after deactivation', async () => {
    await withApplication(async (base, database, operator) => {
      const tenant = await tenantAndAdmin(base, operator);
      const admin = await signIn(base, tenant.tenantId, tenant.email, tenant.password);
      const email = `user-${randomUUID()}@example.test`;
      const password = `password-${randomUUID()}`;
      const created = await createUser(base, tenant.tenantId, admin.accessToken, email, password);
      expect(created.status).toBe(201);
      const user = await created.json() as { id: string };
      const etag = created.headers.get('etag');
      if (!etag) throw new TypeError('ETag missing.');
      await signIn(base, tenant.tenantId, email, password);
      const query = () => database.query(
        'SELECT * FROM audit.audit_records WHERE actor_id = $1 OR target_id = $1 ORDER BY id', [user.id],
      );
      const before = await query();
      expect(before.rowCount).toBeGreaterThan(0);
      const response = await fetch(`${base}/tenants/${tenant.tenantId}/users/${user.id}`, {
        method: 'PATCH',
        headers: { ...headers(admin.accessToken), 'content-type': 'application/merge-patch+json', 'if-match': etag },
        body: JSON.stringify({ status: 'deactivated' }),
      });
      expect(response.status).toBe(200);
      expect((await query()).rows).toEqual(before.rows);
      const stored = await database.query('SELECT status FROM identity.users WHERE tenant_id = $1 AND id = $2', [tenant.tenantId, user.id]);
      expect(stored.rows).toEqual([{ status: 'deactivated' }]);
      const rejected = await fetch(`${base}/auth/sessions`, {
        method: 'POST', headers: headers(), body: JSON.stringify({ tenantId: tenant.tenantId, email, password }),
      });
      await expectProblem(rejected, 401, 'invalid_credentials');
    });
  });

  it('C39 and C40 issue bounded tokens and reject them after expiry', async () => {
    await withApplication(async (base, _database, operator) => {
      const tenant = await tenantAndAdmin(base, operator);
      const response = await fetch(`${base}/auth/sessions`, {
        method: 'POST', headers: headers(),
        body: JSON.stringify({ tenantId: tenant.tenantId, email: tenant.email, password: tenant.password }),
      });
      expect(response.status).toBe(201);
      const body = await response.json() as { accessToken: string; userId: string };
      const cookie = response.headers.get('set-cookie');
      expect(cookie).toMatch(/httponly/i);
      expect(cookie).toMatch(/secure/i);
      expect(cookie).toMatch(/samesite/i);
      const cookieValue = cookie?.split(';')[0];
      const refreshToken = cookieValue?.split('=')[1];
      if (!cookieValue || !refreshToken) throw new TypeError('Refresh cookie missing.');
      const accessClaims = jwt.decode(body.accessToken);
      const refreshClaims = jwt.decode(refreshToken);
      if (!accessClaims || typeof accessClaims === 'string' || typeof accessClaims.iat !== 'number' || typeof accessClaims.exp !== 'number' ||
          !refreshClaims || typeof refreshClaims === 'string' || typeof refreshClaims.iat !== 'number' || typeof refreshClaims.exp !== 'number') {
        throw new TypeError('Token timestamps missing.');
      }
      expect(accessClaims.exp - accessClaims.iat).toBe(900);
      expect(refreshClaims.exp - refreshClaims.iat).toBe(604800);
      const clock = vi.spyOn(Date, 'now').mockReturnValue((accessClaims.exp + 1) * 1000);
      await expectProblem(await fetch(`${base}/tenants/${tenant.tenantId}/users/${body.userId}`, {
        headers: headers(body.accessToken),
      }), 401, 'authentication_required');
      clock.mockReturnValue((refreshClaims.exp + 1) * 1000);
      await expectProblem(await refresh(base, cookieValue), 401, 'invalid_credentials');
      clock.mockRestore();
    });
  });

  it('C42 rejects a token with only its signature changed', async () => {
    await withApplication(async (base, _database, operator) => {
      const tenant = await tenantAndAdmin(base, operator);
      const login = await signIn(base, tenant.tenantId, tenant.email, tenant.password);
      const url = `${base}/tenants/${tenant.tenantId}/users/${login.userId}`;
      expect((await fetch(url, { headers: headers(login.accessToken) })).status).toBe(200);
      const parts = login.accessToken.split('.');
      if (parts.length !== 3 || !parts[2]) throw new TypeError('Invalid JWT.');
      const altered = `${parts[0]}.${parts[1]}.${parts[2][0] === 'A' ? 'B' : 'A'}${parts[2].slice(1)}`;
      await expectProblem(await fetch(url, { headers: headers(altered) }), 401, 'authentication_required');
    });
  });

  it('C50 resolves the tenant before looking up an account', async () => {
    await withApplication(async (base, database, operator) => {
      const tenant = await tenantAndAdmin(base, operator);
      await database.query('ALTER TABLE identity.users RENAME TO users_lookup_unavailable');
      try {
        const request = (tenantId: string) => fetch(`${base}/auth/sessions`, {
          method: 'POST', headers: headers(),
          body: JSON.stringify({ tenantId, email: tenant.email, password: tenant.password }),
        });
        await expectProblem(await request(randomUUID()), 401, 'invalid_credentials');
        await expectProblem(await request(tenant.tenantId), 503, 'dependency_unavailable');
      } finally {
        await database.query('ALTER TABLE identity.users_lookup_unavailable RENAME TO users');
      }
    });
  });

  it('C28 C29 C61 and C62 audit successful and rejected refresh and logout without secrets', async () => {
    await withApplication(async (base, database, operator) => {
      const tenant = await tenantAndAdmin(base, operator);
      const loginCorrelation = randomUUID();
      const login = await signIn(base, tenant.tenantId, tenant.email, tenant.password, loginCorrelation);
      const failedLoginCorrelation = randomUUID();
      await expectProblem(await fetch(`${base}/auth/sessions`, {
        method: 'POST', headers: headers(undefined, failedLoginCorrelation),
        body: JSON.stringify({ tenantId: tenant.tenantId, email: tenant.email, password: 'wrong-password' }),
      }), 401, 'invalid_credentials');
      const refreshCorrelation = randomUUID();
      const key = randomUUID();
      const renewed = await refresh(base, login.refreshCookie, refreshCorrelation, key);
      expect(renewed.status).toBe(200);
      const rotated = renewed.headers.get('set-cookie')?.split(';')[0];
      if (!rotated) throw new TypeError('Rotated cookie missing.');
      const conflictCorrelation = randomUUID();
      await expectProblem(await refresh(base, rotated, conflictCorrelation, key), 409, 'idempotency_key_reused');
      const reusedCorrelation = randomUUID();
      await expectProblem(await refresh(base, login.refreshCookie, reusedCorrelation), 401, 'invalid_credentials');
      const logoutCorrelation = randomUUID();
      const logout = await fetch(`${base}/auth/sessions/current`, {
        method: 'DELETE', headers: headers(login.accessToken, logoutCorrelation),
      });
      expect(logout.status).toBe(204);
      const deniedLogoutCorrelation = randomUUID();
      await expectProblem(await fetch(`${base}/auth/sessions/current`, {
        method: 'DELETE', headers: headers(login.accessToken, deniedLogoutCorrelation),
      }), 401, 'authentication_required');
      const deniedRefreshCorrelation = randomUUID();
      await expectProblem(await refresh(base, rotated, deniedRefreshCorrelation), 401, 'invalid_credentials');
      const invalidCorrelation = randomUUID();
      await expectProblem(await refresh(base, 'refreshToken=invalid', invalidCorrelation), 401, 'invalid_credentials');
      for (const [correlation, action] of [
        [loginCorrelation, 'authentication.login.accepted'],
        [failedLoginCorrelation, 'authentication.login.denied'],
        [refreshCorrelation, 'authentication.refresh.accepted'],
        [conflictCorrelation, 'authentication.refresh.denied'],
        [reusedCorrelation, 'authentication.refresh.denied'],
        [logoutCorrelation, 'authentication.logout.accepted'],
        [deniedLogoutCorrelation, 'authentication.logout.denied'],
        [deniedRefreshCorrelation, 'authentication.refresh.denied'],
        [invalidCorrelation, 'authentication.refresh.denied'],
      ]) {
        const rows = await database.query<{ action: string }>(
          'SELECT * FROM audit.audit_records WHERE correlation_id = $1', [correlation],
        );
        expect(rows.rows).toHaveLength(1);
        expect(rows.rows[0]?.action).toBe(action);
        const content = JSON.stringify(rows.rows);
        for (const secret of [tenant.password, 'wrong-password', login.accessToken, login.refreshCookie.split('=')[1], rotated.split('=')[1]]) {
          if (secret) expect(content).not.toContain(secret);
        }
      }
    });
  });

  it('C56 rejects audit mutation using the application database role', async () => {
    await withApplication(async (base, database, operator) => {
      expect(databaseUrl).toBe(process.env.DATABASE_URL);
      const tenant = await tenantAndAdmin(base, operator);
      const correlation = randomUUID();
      await signIn(base, tenant.tenantId, tenant.email, tenant.password, correlation);
      const rows = await database.query<{ id: string }>(
        'SELECT id FROM audit.audit_records WHERE correlation_id = $1', [correlation],
      );
      expect(rows.rows).toHaveLength(1);
      const eventId = rows.rows[0]?.id;
      if (!eventId) throw new TypeError('Audit event missing.');
      for (const [statement, values, message] of [
        ['UPDATE audit.audit_records SET action = $1 WHERE id = $2', ['tampered', eventId], 'Audit records are immutable'],
        ['DELETE FROM audit.audit_records WHERE id = $1', [eventId], 'Audit retention period has not elapsed'],
      ] as const) {
        await database.query('BEGIN');
        try {
          await expect(database.query(statement, [...values]))
            .rejects.toMatchObject({ code: '55000', message });
        } finally {
          await database.query('ROLLBACK');
        }
      }
      const retained = await database.query('SELECT action FROM audit.audit_records WHERE id = $1', [eventId]);
      expect(retained.rows).toEqual([{ action: 'authentication.login.accepted' }]);
    });
  });
});
