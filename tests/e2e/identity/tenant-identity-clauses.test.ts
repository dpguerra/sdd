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

describe.skipIf(!databaseUrl || !rabbitUrl)('tenant role replacement through HTTP', () => {
  const replace = (
    base: string, tenantId: string, userId: string, token: string,
    etag: string, roles: readonly string[], correlationId = randomUUID(),
  ): Promise<Response> => fetch(`${base}/tenants/${tenantId}/users/${userId}/roles`, {
    method: 'PUT',
    headers: { ...headers(token, correlationId), 'if-match': etag },
    body: JSON.stringify({ roles }),
  });

  it('C48 replaces tenant roles, rejects unauthorized and invalid requests, and honors If-Match', async () => {
    await withApplication(async (base, database, operator) => {
      const tenant = await tenantAndAdmin(base, operator);
      const admin = await signIn(base, tenant.tenantId, tenant.email, tenant.password);
      const email = `roles-${randomUUID()}@example.test`;
      const password = `password-${randomUUID()}`;
      const created = await createUser(base, tenant.tenantId, admin.accessToken, email, password);
      expect(created.status).toBe(201);
      const user = await created.json() as { id: string };
      const etag = created.headers.get('etag');
      if (!etag) throw new TypeError('ETag missing.');
      const member = await signIn(base, tenant.tenantId, email, password);
      const deniedCorrelation = randomUUID();
      await expectProblem(await replace(base, tenant.tenantId, user.id, member.accessToken, etag, ['developer'], deniedCorrelation), 403, 'authorization_denied');
      const invalidCorrelation = randomUUID();
      await expectProblem(await replace(base, tenant.tenantId, user.id, admin.accessToken, etag, ['not_a_role'], invalidCorrelation), 422, 'validation_failed');
      const acceptedCorrelation = randomUUID();
      const accepted = await replace(base, tenant.tenantId, user.id, admin.accessToken, etag, ['developer', 'user'], acceptedCorrelation);
      expect(accepted.status).toBe(200);
      expect(await accepted.json()).toMatchObject({ id: user.id, tenantId: tenant.tenantId, roles: ['developer', 'user'] });
      expect(accepted.headers.get('etag')).not.toBe(etag);
      const stored = await database.query<{ role_id: string }>(
        'SELECT role_id FROM identity.user_roles WHERE tenant_id = $1 AND user_id = $2 ORDER BY role_id',
        [tenant.tenantId, user.id],
      );
      expect(stored.rows).toEqual([{ role_id: 'developer' }, { role_id: 'user' }]);
      await expectProblem(await replace(base, tenant.tenantId, user.id, admin.accessToken, etag, ['billing_manager']), 412, 'precondition_failed');
      expect((await database.query(
        'SELECT role_id FROM identity.user_roles WHERE tenant_id = $1 AND user_id = $2 ORDER BY role_id',
        [tenant.tenantId, user.id],
      )).rows).toEqual(stored.rows);
      for (const [correlation, actorId, denied] of [
        [acceptedCorrelation, admin.userId, false],
        [deniedCorrelation, member.userId, true],
        [invalidCorrelation, admin.userId, true],
      ] as const) {
        const audit = await database.query<{ tenant_id: string; actor_id: string; action: string; target_id: string; reason: string | null }>(
          'SELECT tenant_id, actor_id, action, target_id, reason FROM audit.audit_records WHERE correlation_id = $1',
          [correlation],
        );
        expect(audit.rows).toHaveLength(1);
        expect(audit.rows[0]).toMatchObject({ tenant_id: tenant.tenantId, actor_id: actorId, target_id: user.id });
        expect(audit.rows[0]?.action).toMatch(/role/i);
        if (denied) expect(audit.rows[0]?.reason).toBeTruthy();
      }
      const currentEtag = accepted.headers.get('etag');
      if (!currentEtag) throw new TypeError('ETag missing.');
      const promoted = await replace(base, tenant.tenantId, user.id, admin.accessToken, currentEtag, ['tenant_admin']);
      expect(promoted.status).toBe(200);
      expect((await createUser(base, tenant.tenantId, member.accessToken, `promoted-${randomUUID()}@example.test`, password)).status).toBe(201);
      const promotedEtag = promoted.headers.get('etag');
      if (!promotedEtag) throw new TypeError('ETag missing.');
      expect((await replace(base, tenant.tenantId, user.id, admin.accessToken, promotedEtag, ['user'])).status).toBe(200);
      await expectProblem(await createUser(base, tenant.tenantId, member.accessToken, `revoked-${randomUUID()}@example.test`, password), 403, 'authorization_denied');
    });
  });

  it('C49 rejects role assignment across tenants without changing the user', async () => {
    await withApplication(async (base, database, operator) => {
      const first = await tenantAndAdmin(base, operator);
      const second = await tenantAndAdmin(base, operator);
      const firstAdmin = await signIn(base, first.tenantId, first.email, first.password);
      const secondAdmin = await signIn(base, second.tenantId, second.email, second.password);
      const created = await createUser(base, first.tenantId, firstAdmin.accessToken, `roles-${randomUUID()}@example.test`, `password-${randomUUID()}`);
      expect(created.status).toBe(201);
      const user = await created.json() as { id: string };
      const etag = created.headers.get('etag');
      if (!etag) throw new TypeError('ETag missing.');
      const query = () => database.query(
        'SELECT u.tenant_id, u.version, r.role_id, r.tenant_id AS role_tenant FROM identity.users u LEFT JOIN identity.user_roles r ON r.user_id = u.id WHERE u.id = $1 ORDER BY r.role_id',
        [user.id],
      );
      const before = (await query()).rows;
      expect(before).toMatchObject([{ tenant_id: first.tenantId, role_id: 'user', role_tenant: first.tenantId }]);
      await expectProblem(await replace(base, second.tenantId, user.id, secondAdmin.accessToken, etag, ['developer']), 404, 'resource_not_found');
      await expectProblem(await replace(base, second.tenantId, user.id, firstAdmin.accessToken, etag, ['developer']), 403, 'authorization_denied');
      expect((await query()).rows).toEqual(before);
    });
  });

  it('C64 permits each catalog role and rejects a role outside the catalog', async () => {
    await withApplication(async (base, _database, operator) => {
      const tenant = await tenantAndAdmin(base, operator);
      const admin = await signIn(base, tenant.tenantId, tenant.email, tenant.password);
      const created = await createUser(base, tenant.tenantId, admin.accessToken, `roles-${randomUUID()}@example.test`, `password-${randomUUID()}`);
      expect(created.status).toBe(201);
      const user = await created.json() as { id: string };
      let etag = created.headers.get('etag');
      if (!etag) throw new TypeError('ETag missing.');
      for (const role of ['tenant_admin', 'user', 'billing_manager', 'developer', 'governance_officer']) {
        const response = await replace(base, tenant.tenantId, user.id, admin.accessToken, etag, [role]);
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({ id: user.id, roles: [role] });
        etag = response.headers.get('etag');
        if (!etag) throw new TypeError('ETag missing.');
      }
      await expectProblem(await replace(base, tenant.tenantId, user.id, admin.accessToken, etag, ['not_a_role']), 422, 'validation_failed');
    });
  });

  it('C72 denies platform authority assignment to self and another tenant user', async () => {
    await withApplication(async (base, database, operator) => {
      const tenant = await tenantAndAdmin(base, operator);
      const admin = await signIn(base, tenant.tenantId, tenant.email, tenant.password);
      const created = await createUser(base, tenant.tenantId, admin.accessToken, `roles-${randomUUID()}@example.test`, `password-${randomUUID()}`);
      expect(created.status).toBe(201);
      const user = await created.json() as { id: string };
      const memberEtag = created.headers.get('etag');
      if (!memberEtag) throw new TypeError('ETag missing.');
      const self = await fetch(`${base}/tenants/${tenant.tenantId}/users/${admin.userId}`, { headers: headers(admin.accessToken) });
      expect(self.status).toBe(200);
      const selfEtag = self.headers.get('etag');
      if (!selfEtag) throw new TypeError('ETag missing.');
      const query = () => database.query(
        'SELECT user_id, tenant_id, role_id FROM identity.user_roles WHERE user_id = ANY($1::text[]) ORDER BY user_id, role_id',
        [[admin.userId, user.id]],
      );
      const before = (await query()).rows;
      await expectProblem(await replace(base, tenant.tenantId, admin.userId, admin.accessToken, selfEtag, ['platform_operator']), 422, 'validation_failed');
      await expectProblem(await replace(base, tenant.tenantId, user.id, admin.accessToken, memberEtag, ['platform_operator']), 422, 'validation_failed');
      expect((await query()).rows).toEqual(before);
    });
  });

  it('rolls back role replacement when its audit write fails', async () => {
    await withApplication(async (base, database, operator) => {
      const tenant = await tenantAndAdmin(base, operator);
      const admin = await signIn(base, tenant.tenantId, tenant.email, tenant.password);
      const created = await createUser(base, tenant.tenantId, admin.accessToken, `roles-${randomUUID()}@example.test`, `password-${randomUUID()}`);
      expect(created.status).toBe(201);
      const user = await created.json() as { id: string };
      const etag = created.headers.get('etag');
      if (!etag) throw new TypeError('ETag missing.');
      await database.query('ALTER TABLE audit.audit_records RENAME TO audit_records_unavailable');
      try {
        await expectProblem(await replace(base, tenant.tenantId, user.id, admin.accessToken, etag, ['developer']), 503, 'dependency_unavailable');
      } finally {
        await database.query('ALTER TABLE audit.audit_records_unavailable RENAME TO audit_records');
      }
      const current = await fetch(`${base}/tenants/${tenant.tenantId}/users/${user.id}`, { headers: headers(admin.accessToken) });
      expect(current.status).toBe(200);
      expect(current.headers.get('etag')).toBe(etag);
      expect(await current.json()).toMatchObject({ roles: ['user'] });
    });
  });
});

type MatrixRole = 'tenant_admin' | 'user' | 'billing_manager' | 'developer' | 'governance_officer';

interface AuthorizationOperation {
  readonly operationId: string;
  readonly method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  readonly path: (tenantId: string, userId: string) => string;
  readonly allowedRoles: readonly MatrixRole[];
  readonly allowedStatus: number;
  readonly allowedCode?: string;
  readonly body?: object;
  readonly sessionException?: boolean;
  readonly ownOnlyRoles?: readonly MatrixRole[];
  readonly denialAuditAction?: string;
  readonly denialAuditReason?: string;
}

// Permission identifiers and grants: contracts/openapi.yaml:175-201,221-224.
const authorizationMatrix: readonly AuthorizationOperation[] = [
  {
    // contracts/openapi.yaml:878
    operationId: 'createTenantUser', method: 'POST',
    path: (tenantId) => `/tenants/${tenantId}/users`,
    allowedRoles: ['tenant_admin'], allowedStatus: 422, allowedCode: 'validation_failed',
    body: {},
  },
  {
    // contracts/openapi.yaml:984
    operationId: 'replaceTenantUserRoles', method: 'PUT',
    path: (tenantId, userId) => `/tenants/${tenantId}/users/${userId}/roles`,
    allowedRoles: ['tenant_admin'], allowedStatus: 428, allowedCode: 'precondition_required',
    body: { roles: ['user'] }, denialAuditAction: 'identity.role.replace.denied',
  },
  {
    // contracts/openapi.yaml:919
    operationId: 'getTenantUser', method: 'GET',
    path: (tenantId, userId) => `/tenants/${tenantId}/users/${userId}`,
    allowedRoles: ['tenant_admin', 'user'], ownOnlyRoles: ['user'], allowedStatus: 200,
  },
  {
    // contracts/openapi.yaml:943
    operationId: 'updateTenantUser', method: 'PATCH',
    path: (tenantId, userId) => `/tenants/${tenantId}/users/${userId}`,
    allowedRoles: ['tenant_admin'], allowedStatus: 428, allowedCode: 'precondition_required',
    body: { status: 'deactivated' },
  },
  {
    // contracts/openapi.yaml:413
    operationId: 'revokeTenantSession', method: 'DELETE',
    path: () => '/auth/sessions/current',
    allowedRoles: ['tenant_admin', 'user', 'billing_manager', 'developer', 'governance_officer'],
    allowedStatus: 204, sessionException: true,
    denialAuditAction: 'authentication.logout.denied', denialAuditReason: 'authentication_denied',
  },
];

const matrixRoles: readonly MatrixRole[] = [
  'tenant_admin', 'user', 'billing_manager', 'developer', 'governance_officer',
];

async function matrixUser(
  base: string, tenantId: string, adminToken: string, role: MatrixRole,
): Promise<Login & { password: string }> {
  const email = `matrix-${randomUUID()}@example.test`;
  const password = `password-${randomUUID()}`;
  const created = await createUser(base, tenantId, adminToken, email, password);
  expect(created.status).toBe(201);
  const user = await created.json() as { id: string };
  const etag = created.headers.get('etag');
  if (!etag) throw new TypeError('User ETag missing.');
  const replaced = await fetch(`${base}/tenants/${tenantId}/users/${user.id}/roles`, {
    method: 'PUT',
    headers: { ...headers(adminToken), 'if-match': etag },
    body: JSON.stringify({ roles: [role] }),
  });
  expect(replaced.status).toBe(200);
  expect(await replaced.json()).toMatchObject({ id: user.id, roles: [role] });
  return { ...await signIn(base, tenantId, email, password), password };
}

async function matrixBusinessState(database: Client, tenantId: string): Promise<unknown[]> {
  const result: unknown[] = [];
  for (const query of [
    'SELECT * FROM tenant.tenants WHERE id = $1 ORDER BY id',
    'SELECT * FROM identity.users WHERE tenant_id = $1 ORDER BY id',
    'SELECT * FROM identity.user_roles WHERE tenant_id = $1 ORDER BY user_id, role_id',
    'SELECT s.* FROM identity.session_status s JOIN identity.users u ON u.id = s.principal_id WHERE u.tenant_id = $1 ORDER BY s.session_id',
    'SELECT * FROM identity.refresh_records WHERE tenant_id = $1 ORDER BY principal_id, idempotency_key',
  ]) {
    result.push((await database.query(query, [tenantId])).rows);
  }
  return result;
}

async function checkMatrixRequest(
  base: string, database: Client, tenantId: string, userId: string,
  operation: AuthorizationOperation, token: string | undefined,
  expectedStatus: number, expectedCode: string | undefined, secrets: readonly string[],
): Promise<void> {
  const correlationId = randomUUID();
  const before = await matrixBusinessState(database, tenantId);
  const response = await fetch(`${base}${operation.path(tenantId, userId)}`, {
    method: operation.method,
    headers: headers(token, correlationId),
    ...(operation.body === undefined ? {} : { body: JSON.stringify(operation.body) }),
  });
  const label = `${operation.operationId} user ${userId}: expected ${expectedStatus}, received ${response.status}`;
  expect.soft(response.status, label).toBe(expectedStatus);
  if (expectedCode !== undefined) {
    const body: unknown = await response.json();
    expect.soft(body, label).toMatchObject({ code: expectedCode });
  }
  if (expectedStatus !== 204) {
    expect.soft(await matrixBusinessState(database, tenantId), label).toEqual(before);
  }
  const audit = await database.query(
    'SELECT * FROM audit.audit_records WHERE correlation_id = $1 ORDER BY id', [correlationId],
  );
  if (operation.denialAuditAction !== undefined && expectedStatus !== 204) {
    expect.soft(audit.rows, label).toHaveLength(1);
    expect.soft(audit.rows[0], label).toMatchObject({
      correlation_id: correlationId,
      action: operation.denialAuditAction,
      reason: operation.denialAuditReason ?? expectedCode,
    });
  }
  for (const secret of secrets) {
    expect.soft(JSON.stringify(audit.rows), label).not.toContain(secret);
  }
}

describe.skipIf(!databaseUrl || !rabbitUrl)('tenant role policy through HTTP', () => {
  it('C63 applies the contract role matrix and authentication exceptions', async () => {
    await withApplication(async (base, database, operator) => {
      const tenant = await tenantAndAdmin(base, operator);
      const admin = await signIn(base, tenant.tenantId, tenant.email, tenant.password);
      const principals = new Map<MatrixRole, Login & { password: string }>();
      for (const role of matrixRoles) {
        principals.set(role, await matrixUser(base, tenant.tenantId, admin.accessToken, role));
      }
      for (const operation of authorizationMatrix) {
        for (const role of matrixRoles) {
          const principal = principals.get(role);
          if (!principal) throw new TypeError(`Matrix principal missing: ${role}`);
          const allowed = operation.allowedRoles.includes(role);
          await checkMatrixRequest(
            base, database, tenant.tenantId, principal.userId, operation, principal.accessToken,
            allowed ? operation.allowedStatus : 403,
            allowed ? operation.allowedCode : 'authorization_denied',
            [principal.accessToken, principal.password],
          );
          if (operation.ownOnlyRoles?.includes(role)) {
            await checkMatrixRequest(
              base, database, tenant.tenantId, admin.userId, operation, principal.accessToken,
              403, 'authorization_denied', [principal.accessToken, principal.password],
            );
          }
        }
        await checkMatrixRequest(
          base, database, tenant.tenantId, admin.userId, operation, undefined,
          401, 'authentication_required', [admin.accessToken],
        );
        await checkMatrixRequest(
          base, database, tenant.tenantId, admin.userId, operation, 'invalid-token',
          401, 'authentication_required', ['invalid-token', admin.accessToken],
        );
      }
    });
  }, 90000);

  it('C69 denies the billing-only role every registered tenant operation except logout', async () => {
    await withApplication(async (base, database, operator) => {
      const tenant = await tenantAndAdmin(base, operator);
      const admin = await signIn(base, tenant.tenantId, tenant.email, tenant.password);
      const billing = await matrixUser(base, tenant.tenantId, admin.accessToken, 'billing_manager');
      for (const operation of authorizationMatrix) {
        if (operation.sessionException) continue;
        expect.soft(operation.allowedRoles).not.toContain('billing_manager');
        await checkMatrixRequest(
          base, database, tenant.tenantId, billing.userId, operation, billing.accessToken,
          403, 'authorization_denied', [billing.accessToken, billing.password],
        );
      }
    });
  }, 90000);
});

describe.skipIf(!databaseUrl || !rabbitUrl)('implicit HEAD authorization through HTTP', () => {
  it('applies the GET authorization decisions to HEAD without a response body', async () => {
    await withApplication(async (base, _database, operator) => {
      const tenant = await tenantAndAdmin(base, operator);
      const otherTenant = await tenantAndAdmin(base, operator);
      const admin = await signIn(base, tenant.tenantId, tenant.email, tenant.password);
      const otherAdmin = await signIn(base, otherTenant.tenantId, otherTenant.email, otherTenant.password);
      const user = await matrixUser(base, tenant.tenantId, admin.accessToken, 'user');
      const billing = await matrixUser(base, tenant.tenantId, admin.accessToken, 'billing_manager');
      const cases = [
        { label: 'no token', token: undefined, userId: user.userId, status: 401, code: 'authentication_required' },
        { label: 'invalid token', token: 'invalid-token', userId: user.userId, status: 401, code: 'authentication_required' },
        { label: 'billing manager', token: billing.accessToken, userId: billing.userId, status: 403, code: 'authorization_denied' },
        { label: 'other tenant admin', token: otherAdmin.accessToken, userId: user.userId, status: 403, code: 'authorization_denied' },
        { label: 'own user', token: user.accessToken, userId: user.userId, status: 200 },
        { label: 'same tenant admin', token: admin.accessToken, userId: user.userId, status: 200 },
      ];
      for (const testCase of cases) {
        const url = `${base}/tenants/${tenant.tenantId}/users/${testCase.userId}`;
        const get = await fetch(url, { method: 'GET', headers: headers(testCase.token) });
        expect.soft(get.status, `${testCase.label} GET`).toBe(testCase.status);
        const getBody: unknown = await get.json();
        if (testCase.code !== undefined) {
          expect.soft(getBody, `${testCase.label} GET reason`).toMatchObject({ code: testCase.code });
        } else {
          expect.soft(getBody, `${testCase.label} GET user`).toMatchObject({ id: testCase.userId });
        }
        const head = await fetch(url, { method: 'HEAD', headers: headers(testCase.token) });
        const body = await head.text();
        expect.soft(head.status, `${testCase.label} HEAD`).toBe(testCase.status);
        expect.soft(head.status, `${testCase.label} HEAD versus GET`).toBe(get.status);
        expect.soft(body, `${testCase.label} HEAD body`).toBe('');
        console.info(`HEAD ${testCase.label}: GET ${get.status}, HEAD ${head.status}, body length ${body.length}`);
      }
    });
  }, 90000);
});
