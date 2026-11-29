import { createHmac, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import jwt from 'jsonwebtoken';
import { Client } from 'pg';
import { describe, expect, it } from 'vitest';
import { bootstrap } from '../../../src/main';

const databaseUrl = process.env.PHASE3_DATABASE_URL;
const rabbitUrl = process.env.RABBITMQ_URL;

interface Login {
  accessToken: string;
  tenantId: string;
  userId: string;
  refreshCookie: string;
}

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
    server.close((error) => error ? reject(error) : resolve());
  });
  return address.port;
}

async function withApplication(
  run: (base: string, database: Client, operatorToken: string) => Promise<void>,
): Promise<void> {
  const key = process.env.PLATFORM_JWT_SIGNING_KEY;
  if (!databaseUrl || !rabbitUrl || !key) {
    throw new TypeError('Disposable services and the test signing key are required.');
  }
  const database = new Client({ connectionString: databaseUrl });
  const principalId = randomUUID();
  const sessionId = randomUUID();
  const previousPort = process.env.PORT;
  await database.connect();
  let app: Awaited<ReturnType<typeof bootstrap>> | undefined;
  try {
    await database.query(
      "INSERT INTO identity.session_status (session_id, principal_id, status) VALUES ($1, $2, 'active')",
      [sessionId, principalId],
    );
    const operatorToken = jwt.sign(
      { sub: principalId, sessionId, scope: 'platform', roles: ['platform_operator'] },
      key,
      { algorithm: 'HS256', expiresIn: 300 },
    );
    const port = await availablePort();
    process.env.PORT = String(port);
    app = await bootstrap();
    await run(`http://127.0.0.1:${port}/v1`, database, operatorToken);
  } finally {
    if (app !== undefined) await app.close();
    if (previousPort === undefined) delete process.env.PORT;
    else process.env.PORT = previousPort;
    await database.query('DELETE FROM identity.session_status WHERE session_id = $1', [sessionId]);
    await database.end();
  }
}

function headers(token?: string, correlationId = randomUUID()): Record<string, string> {
  return {
    'content-type': 'application/json',
    'idempotency-key': randomUUID(),
    'x-correlation-id': correlationId,
    ...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
  };
}

async function createTenantAndAdmin(
  base: string,
  operatorToken: string,
  email: string,
  password: string,
): Promise<{ tenantId: string; adminId: string }> {
  const tenantResponse = await fetch(`${base}/tenants`, {
    method: 'POST',
    headers: headers(operatorToken),
    body: JSON.stringify({ name: 'Identity test tenant', slug: `identity-${randomUUID()}` }),
  });
  expect(tenantResponse.status).toBe(201);
  const tenant = await tenantResponse.json() as { id: string };
  const adminResponse = await fetch(`${base}/platform/tenants/${tenant.id}/bootstrap-administrator`, {
    method: 'POST',
    headers: headers(operatorToken),
    body: JSON.stringify({ email, password, displayName: 'Tenant administrator' }),
  });
  expect(adminResponse.status).toBe(201);
  const admin = await adminResponse.json() as { id: string };
  return { tenantId: tenant.id, adminId: admin.id };
}

async function signIn(
  base: string,
  tenantId: string,
  email: string,
  password: string,
  correlationId = randomUUID(),
): Promise<Login> {
  const response = await fetch(`${base}/auth/sessions`, {
    method: 'POST',
    headers: headers(undefined, correlationId),
    body: JSON.stringify({ tenantId, email, password }),
  });
  expect(response.status).toBe(201);
  const body = await response.json() as {
    accessToken: string;
    tokenType: string;
    expiresIn: number;
    tenantId: string;
    userId: string;
  };
  expect(body).toMatchObject({ tokenType: 'Bearer', expiresIn: 900, tenantId });
  expect(body.accessToken).toBeTruthy();
  expect(JSON.stringify(body)).not.toContain(password);
  const cookie = response.headers.get('set-cookie');
  expect(cookie).toMatch(/httponly/i);
  expect(cookie).toMatch(/secure/i);
  expect(cookie).toMatch(/samesite/i);
  if (cookie === null) throw new TypeError('Refresh cookie was not returned.');
  const refreshCookie = cookie.split(';')[0];
  if (!refreshCookie) throw new TypeError('Refresh cookie is empty.');
  return { accessToken: body.accessToken, tenantId: body.tenantId, userId: body.userId, refreshCookie };
}

async function refresh(base: string, cookie: string, correlationId = randomUUID()): Promise<Response> {
  return fetch(`${base}/auth/tokens/refresh`, {
    method: 'POST',
    headers: { ...headers(undefined, correlationId), cookie },
  });
}

async function readUser(base: string, login: Login): Promise<Response> {
  return fetch(`${base}/tenants/${login.tenantId}/users/${login.userId}`, {
    headers: headers(login.accessToken),
  });
}

describe.skipIf(!databaseUrl || !rabbitUrl)('tenant sessions through the real application', () => {
  it('creates users only for an active tenant administrator and preserves idempotency', async () => {
    await withApplication(async (base, database, operator) => {
      const { tenantId, adminId } = await createTenantAndAdmin(
        base, operator, `admin-${randomUUID()}@example.test`, `test-${randomUUID()}`,
      );
      const key = process.env.PLATFORM_JWT_SIGNING_KEY;
      if (!key) throw new TypeError('Test signing key is required.');
      const signingKey = createHmac('sha256', key).update('tenant-access-token-v1').digest('hex');
      const sessionId = randomUUID();
      await database.query(
        "INSERT INTO identity.session_status (session_id, principal_id, status) VALUES ($1, $2, 'active')",
        [sessionId, adminId],
      );
      const sign = (claims: object, expiresIn = 300): string =>
        jwt.sign(claims, signingKey, { algorithm: 'HS256', expiresIn });
      const claims = { sub: adminId, sessionId, tenant: tenantId, scope: 'tenant', tokenType: 'access' };
      const token = sign(claims);
      const requestHeaders = headers(token);
      const email = `created-${randomUUID()}@example.test`;
      const body = JSON.stringify({ email, password: `test-${randomUUID()}`, displayName: 'Created user', roles: ['user'] });
      const url = `${base}/tenants/${tenantId}/users`;
      const create = (authorization: string, requestBody = body, suppliedHeaders = requestHeaders): Promise<Response> =>
        fetch(url, { method: 'POST', headers: { ...suppliedHeaders, authorization: `Bearer ${authorization}` }, body: requestBody });
      const [first, replay] = await Promise.all([create(token), create(token)]);
      expect(first.status).toBe(201);
      expect(replay.status).toBe(201);
      expect(first.headers.get('etag')).toBe('"1"');
      const created = await first.json() as { id: string; roles: string[] };
      expect(await replay.json()).toEqual(created);
      expect(created.roles).toEqual(['user']);
      expect(JSON.stringify(created)).not.toContain('password');
      const duplicate = await create(token, JSON.stringify({
        email: email.toUpperCase(), password: 'another-test-password', displayName: 'Duplicate', roles: ['user'],
      }), headers(token));
      expect(duplicate.status).toBe(409);
      const conflictingReplay = await create(token, JSON.stringify({
        email, password: 'another-test-password', displayName: 'Changed', roles: ['user'],
      }));
      expect(conflictingReplay.status).toBe(409);
      expect((await create(sign({ ...claims, tenant: randomUUID() }))).status).toBe(401);
      expect((await create(sign(claims, -1))).status).toBe(401);
      expect((await create(operator)).status).toBe(401);
      const crossTenant = await fetch(`${base}/tenants/${randomUUID()}/users`, {
        method: 'POST', headers: requestHeaders, body,
      });

      expect(crossTenant.status).toBe(403);
      await database.query("UPDATE identity.users SET status = 'deactivated' WHERE id = $1", [adminId]);
      expect((await create(token)).status).toBe(401);
      await database.query("UPDATE identity.users SET status = 'active' WHERE id = $1", [adminId]);
      await database.query(
        "DELETE FROM identity.user_roles WHERE tenant_id = $1 AND user_id = $2 AND role_id = 'tenant_admin'",
        [tenantId, adminId],
      );
      expect((await create(token)).status).toBe(403);
      await database.query("UPDATE identity.session_status SET status = 'revoked' WHERE session_id = $1", [sessionId]);
      expect((await create(token)).status).toBe(401);
      const roles = await database.query(
        'SELECT role_id FROM identity.user_roles WHERE tenant_id = $1 AND user_id = $2',
        [tenantId, created.id],
      );
      expect(roles.rows).toEqual([{ role_id: 'user' }]);
      const stored = await database.query<{ password_hash: string }>(
        'SELECT password_hash FROM identity.users WHERE id = $1', [created.id],
      );
      expect(stored.rows[0]?.password_hash).toMatch(/^\$2[aby]\$/);
    });
  });
  it('issues tenant-bound session tokens usable for user creation and replays a sign-in', async () => {
    await withApplication(async (base, database, operator) => {
      const email = `admin-${randomUUID()}@example.test`;
      const password = `test-${randomUUID()}`;
      const { tenantId, adminId } = await createTenantAndAdmin(base, operator, email, password);
      const requestHeaders = headers();
      const body = JSON.stringify({ tenantId, email, password });
      const login = (): Promise<Response> => fetch(`${base}/auth/sessions`, {
        method: 'POST', headers: requestHeaders, body,
      });
      const [first, replay] = await Promise.all([login(), login()]);
      expect(first.status).toBe(201);
      expect(replay.status).toBe(201);
      const result = await first.json() as { accessToken: string; userId: string; roles: string[] };
      expect(await replay.json()).toEqual(result);
      expect(replay.headers.get('set-cookie')).toBe(first.headers.get('set-cookie'));
      expect(result.userId).toBe(adminId);
      expect(result.roles).toEqual(['tenant_admin']);
      const claims = jwt.decode(result.accessToken);
      expect(claims).toMatchObject({ sub: adminId, tenant: tenantId, tokenType: 'access' });
      if (claims === null || typeof claims === 'string' || typeof claims.exp !== 'number' || typeof claims.iat !== 'number') {
        throw new TypeError('Access token claims are invalid.');
      }
      expect(claims.exp - claims.iat).toBe(900);
      const cookie = first.headers.get('set-cookie');
      expect(cookie).toMatch(/Path=\/v1\/auth\/tokens\/refresh/i);
      const refreshJwt = cookie?.split(';')[0]?.split('=')[1];
      if (!refreshJwt) throw new TypeError('Refresh token is missing.');
      const refreshClaims = jwt.decode(refreshJwt);
      if (refreshClaims === null || typeof refreshClaims === 'string' ||
          typeof refreshClaims.exp !== 'number' || typeof refreshClaims.iat !== 'number') {
        throw new TypeError('Refresh token claims are invalid.');
      }
      expect(refreshClaims.exp - refreshClaims.iat).toBe(604800);
      const changed = await fetch(`${base}/auth/sessions`, {
        method: 'POST', headers: requestHeaders,
        body: JSON.stringify({ tenantId, email: email.toUpperCase(), password }),
      });
      expect(changed.status).toBe(409);
      const created = await fetch(`${base}/tenants/${tenantId}/users`, {
        method: 'POST', headers: headers(result.accessToken),
        body: JSON.stringify({
          email: `member-${randomUUID()}@example.test`, password,
          displayName: 'Member', roles: ['user'],
        }),
      });
      expect(created.status).toBe(201);
      const sessions = await database.query(
        'SELECT session_id FROM identity.session_status WHERE principal_id = $1', [adminId],
      );
      expect(sessions.rowCount).toBe(1);
    });
  });
  it('bootstraps one administrator atomically and replays its idempotent request', async () => {
    await withApplication(async (base, database, operator) => {
      const tenantResponse = await fetch(`${base}/tenants`, {
        method: 'POST',
        headers: headers(operator),
        body: JSON.stringify({ name: 'Bootstrap test', slug: `bootstrap-${randomUUID()}` }),
      });
      expect(tenantResponse.status).toBe(201);
      const tenant = await tenantResponse.json() as { id: string };
      const url = `${base}/platform/tenants/${tenant.id}/bootstrap-administrator`;
      const password = `test-password-${randomUUID()}`;
      const body = JSON.stringify({
        email: `admin-${randomUUID()}@example.test`,
        password,
        displayName: 'Tenant administrator',
      });
      const unauthorized = await fetch(url, { method: 'POST', headers: headers(), body });
      expect(unauthorized.status).toBe(401);
      const key = randomUUID();
      const correlationId = randomUUID();
      const requestHeaders = { ...headers(operator, correlationId), 'idempotency-key': key };
      const competingHeaders = headers(operator);
      const [first, concurrent] = await Promise.all([
        fetch(url, { method: 'POST', headers: requestHeaders, body }),
        fetch(url, { method: 'POST', headers: competingHeaders, body }),
      ]);
      expect([first.status, concurrent.status].sort()).toEqual([201, 409]);
      const winner = first.status === 201 ? first : concurrent;
      const winnerHeaders = first.status === 201 ? requestHeaders : competingHeaders;
      const created = await winner.json() as { id: string };
      const replay = await fetch(url, { method: 'POST', headers: winnerHeaders, body });
      expect(replay.status).toBe(201);
      expect(await replay.json()).toMatchObject({ id: created.id, roles: ['tenant_admin'] });
      const conflict = await fetch(url, {
        method: 'POST',
        headers: winnerHeaders,
        body: JSON.stringify({ email: `admin-${randomUUID()}@example.test`, password, displayName: 'Other' }),
      });
      expect(conflict.status).toBe(409);
      expect(await conflict.json()).toMatchObject({ code: 'idempotency_key_reused' });
      const admins = await database.query<{ user_id: string }>(
        "SELECT user_id FROM identity.user_roles WHERE tenant_id = $1 AND role_id = 'tenant_admin'",
        [tenant.id],
      );
      expect(admins.rows).toEqual([{ user_id: created.id }]);
      const audits = await database.query(
        "SELECT * FROM audit.audit_records WHERE target_id = $1 AND action = 'tenant_admin.bootstrap'",
        [created.id],
      );
      expect(audits.rows).toHaveLength(1);
      expect(JSON.stringify(audits.rows)).not.toContain(password);
    });
  });

  it('allows existing non-admins but denies bootstrap when an administrator already exists', async () => {
    await withApplication(async (base, database, operator) => {
      for (const role of ['user', 'tenant_admin']) {
        const tenantResponse = await fetch(`${base}/tenants`, {
          method: 'POST',
          headers: headers(operator),
          body: JSON.stringify({ name: 'Existing user test', slug: `existing-${randomUUID()}` }),
        });
        expect(tenantResponse.status).toBe(201);
        const tenant = await tenantResponse.json() as { id: string };
        const userId = randomUUID();
        const email = `existing-${randomUUID()}@example.test`;
        await database.query(
          `INSERT INTO identity.users
           (id, tenant_id, email, email_comparison_key, password_hash, display_name, status, created_at, updated_at)
           VALUES ($1, $2, $3, $3, $4, 'Existing user', 'active', now(), now())`,
          [userId, tenant.id, email, 'fixture-hash-not-used-for-authentication'],
        );
        await database.query(
          `INSERT INTO identity.user_roles (user_id, role_id, tenant_id, assigned_at, assigned_by)
           VALUES ($1, $2, $3, now(), $1)`,
          [userId, role, tenant.id],
        );
        if (role === 'user') {
          const duplicate = await fetch(`${base}/platform/tenants/${tenant.id}/bootstrap-administrator`, {
            method: 'POST',
            headers: headers(operator),
            body: JSON.stringify({
              email: email.toUpperCase(),
              password: `test-password-${randomUUID()}`,
              displayName: 'Initial administrator',
            }),
          });
          expect(duplicate.status).toBe(409);
          expect(await duplicate.json()).toMatchObject({ code: 'conflict' });
        }
        const response = await fetch(`${base}/platform/tenants/${tenant.id}/bootstrap-administrator`, {
          method: 'POST',
          headers: headers(operator),
          body: JSON.stringify({
            email: `new-${randomUUID()}@example.test`,
            password: `test-password-${randomUUID()}`,
            displayName: 'Initial administrator',
          }),
        });
        expect(response.status).toBe(role === 'user' ? 201 : 409);
        const count = await database.query<{ count: string }>(
          "SELECT count(*) FROM identity.user_roles WHERE tenant_id = $1 AND role_id = 'tenant_admin'",
          [tenant.id],
        );
        expect(count.rows[0]?.count).toBe('1');
      }
    });
  });

  it('rolls back bootstrap when its audit insert fails', async () => {
    await withApplication(async (base, database, operator) => {
      const tenantResponse = await fetch(`${base}/tenants`, {
        method: 'POST',
        headers: headers(operator),
        body: JSON.stringify({ name: 'Audit failure test', slug: `audit-failure-${randomUUID()}` }),
      });
      expect(tenantResponse.status).toBe(201);
      const tenant = await tenantResponse.json() as { id: string };
      const correlationId = randomUUID();
      const constraint = `test_audit_${randomUUID().replaceAll('-', '')}`;
      const email = `audit-rollback-${randomUUID()}@example.test`;
      await database.query(
        `ALTER TABLE audit.audit_records ADD CONSTRAINT "${constraint}" CHECK (correlation_id <> '${correlationId}')`,
      );
      try {
        const response = await fetch(`${base}/platform/tenants/${tenant.id}/bootstrap-administrator`, {
          method: 'POST',
          headers: headers(operator, correlationId),
          body: JSON.stringify({ email, password: `test-password-${randomUUID()}`, displayName: 'Admin' }),
        });
        expect(response.status).toBe(503);
        expect(await response.json()).toMatchObject({ code: 'dependency_unavailable' });
        const effects = await database.query<{ users: string; roles: string; bootstrap: string }>(
          `SELECT (SELECT count(*) FROM identity.users WHERE tenant_id = $1) AS users,
                  (SELECT count(*) FROM identity.user_roles WHERE tenant_id = $1) AS roles,
                  (SELECT count(*) FROM identity.bootstrap_records WHERE tenant_id = $1) AS bootstrap`,
          [tenant.id],
        );
        expect(effects.rows).toEqual([{ users: '0', roles: '0', bootstrap: '0' }]);
      } finally {
        await database.query(`ALTER TABLE audit.audit_records DROP CONSTRAINT "${constraint}"`);
      }
    });
  });

  it('rejects sign-in without an explicit tenant', async () => {
    await withApplication(async (base) => {
      const response = await fetch(`${base}/auth/sessions`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ email: 'missing@example.test', password: 'not-a-real-password' }),
      });
      expect(response.status).toBe(422);
      expect(await response.json()).toMatchObject({ code: 'validation_failed' });
    });
  });

  it('signs in with an explicit tenant and denies an unknown tenant and wrong password', async () => {
    await withApplication(async (base, _database, operator) => {
      const email = `admin-${randomUUID()}@example.test`;
      const password = `test-password-${randomUUID()}`;
      const { tenantId, adminId } = await createTenantAndAdmin(base, operator, email, password);
      const login = await signIn(base, tenantId, email, password);
      expect(login.userId).toBe(adminId);
      const wrong = await fetch(`${base}/auth/sessions`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ tenantId, email, password: 'incorrect-test-password' }),
      });
      expect(wrong.status).toBe(401);
      expect(await wrong.json()).toMatchObject({ code: 'invalid_credentials' });
      const unknown = await fetch(`${base}/auth/sessions`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ tenantId: randomUUID(), email, password }),
      });
      expect(unknown.status).toBeGreaterThanOrEqual(400);
      expect(unknown.status).toBeLessThan(500);
      expect(['invalid_credentials', 'resource_not_found', 'tenant_context_required'])
        .toContain((await unknown.json() as { code: string }).code);
    });
  });

  it('keeps accounts with the same email in different tenants separate', async () => {
    await withApplication(async (base, _database, operator) => {
      const email = `shared-${randomUUID()}@example.test`;
      const firstPassword = `first-${randomUUID()}`;
      const secondPassword = `second-${randomUUID()}`;
      const first = await createTenantAndAdmin(base, operator, email, firstPassword);
      const second = await createTenantAndAdmin(base, operator, email, secondPassword);
      const firstLogin = await signIn(base, first.tenantId, email.toUpperCase(), firstPassword);
      const secondLogin = await signIn(base, second.tenantId, email, secondPassword);
      expect(firstLogin.userId).toBe(first.adminId);
      expect(secondLogin.userId).toBe(second.adminId);
      expect(firstLogin.userId).not.toBe(secondLogin.userId);
      const wrongTenantPassword = await fetch(`${base}/auth/sessions`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ tenantId: first.tenantId, email, password: secondPassword }),
      });
      expect(wrongTenantPassword.status).toBe(401);
      expect(await wrongTenantPassword.json()).toMatchObject({ code: 'invalid_credentials' });
    });
  });

  it('rotates a refresh cookie and issues a new access token', async () => {
    await withApplication(async (base, _database, operator) => {
      const email = `refresh-${randomUUID()}@example.test`;
      const password = `test-password-${randomUUID()}`;
      const tenant = await createTenantAndAdmin(base, operator, email, password);
      const login = await signIn(base, tenant.tenantId, email, password);
      const response = await refresh(base, login.refreshCookie);
      expect(response.status).toBe(200);
      const body = await response.json() as { accessToken: string; expiresIn: number };
      expect(body.expiresIn).toBe(900);
      expect(body.accessToken).toBeTruthy();
      expect(body.accessToken).not.toBe(login.accessToken);
      const rotatedCookie = response.headers.get('set-cookie');
      expect(rotatedCookie).toMatch(/httponly/i);
      expect(rotatedCookie?.split(';')[0]).not.toBe(login.refreshCookie);
      const invalid = await refresh(base, 'refresh=invalid');
      expect(invalid.status).toBe(401);
    });
  });

  it('revokes only the current session on logout', async () => {
    await withApplication(async (base, _database, operator) => {
      const email = `logout-${randomUUID()}@example.test`;
      const password = `test-password-${randomUUID()}`;
      const tenant = await createTenantAndAdmin(base, operator, email, password);
      const first = await signIn(base, tenant.tenantId, email, password);
      const second = await signIn(base, tenant.tenantId, email, password);
      expect((await readUser(base, first)).status).toBe(200);
      expect((await readUser(base, second)).status).toBe(200);
      const logout = await fetch(`${base}/auth/sessions/current`, {
        method: 'DELETE',
        headers: headers(first.accessToken),
      });
      expect(logout.status).toBe(204);
      expect((await readUser(base, first)).status).toBe(401);
      expect((await refresh(base, first.refreshCookie)).status).toBe(401);
      expect((await readUser(base, second)).status).toBe(200);
      expect((await refresh(base, second.refreshCookie)).status).toBe(200);
    });
  });

  it('deactivation denies every issued token and new sign-in', async () => {
    await withApplication(async (base, database, operator) => {
      const adminEmail = `admin-${randomUUID()}@example.test`;
      const password = `test-password-${randomUUID()}`;
      const tenant = await createTenantAndAdmin(base, operator, adminEmail, password);
      const admin = await signIn(base, tenant.tenantId, adminEmail, password);
      const email = `user-${randomUUID()}@example.test`;
      const created = await fetch(`${base}/tenants/${tenant.tenantId}/users`, {
        method: 'POST',
        headers: headers(admin.accessToken),
        body: JSON.stringify({ email, password, displayName: 'Tenant user', roles: ['user'] }),
      });
      expect(created.status).toBe(201);
      const user = await created.json() as { id: string };
      const etag = created.headers.get('etag');
      expect(etag).toBeTruthy();
      if (etag === null) throw new TypeError('User ETag was not returned.');
      const first = await signIn(base, tenant.tenantId, email, password);
      const second = await signIn(base, tenant.tenantId, email, password);
      expect((await readUser(base, first)).status).toBe(200);
      expect((await readUser(base, second)).status).toBe(200);
      const updated = await fetch(`${base}/tenants/${tenant.tenantId}/users/${user.id}`, {
        method: 'PATCH',
        headers: { ...headers(admin.accessToken), 'content-type': 'application/merge-patch+json', 'if-match': etag },
        body: JSON.stringify({ status: 'deactivated' }),
      });
      expect(updated.status).toBe(200);
      const retained = await database.query<{ status: string }>(
        'SELECT status FROM identity.users WHERE id = $1 AND tenant_id = $2',
        [user.id, tenant.tenantId],
      );
      expect(retained.rows).toEqual([{ status: 'deactivated' }]);
      for (const login of [first, second]) {
        expect((await readUser(base, login)).status).toBe(401);
        expect((await refresh(base, login.refreshCookie)).status).toBe(401);
      }
      const denied = await fetch(`${base}/auth/sessions`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ tenantId: tenant.tenantId, email, password }),
      });
      expect(denied.status).toBe(401);
      expect(await denied.json()).toMatchObject({ code: 'invalid_credentials' });
    });
  });

  it('audits login, refresh, logout and failed attempts without secrets', async () => {
    await withApplication(async (base, database, operator) => {
      const email = `audit-${randomUUID()}@example.test`;
      const password = `test-password-${randomUUID()}`;
      const tenant = await createTenantAndAdmin(base, operator, email, password);
      const loginCorrelation = randomUUID();
      const refreshCorrelation = randomUUID();
      const logoutCorrelation = randomUUID();
      const failureCorrelation = randomUUID();
      const login = await signIn(base, tenant.tenantId, email, password, loginCorrelation);
      const renewed = await refresh(base, login.refreshCookie, refreshCorrelation);
      expect(renewed.status).toBe(200);
      const renewedBody = await renewed.json() as { accessToken: string };
      expect(renewedBody.accessToken).toBeTruthy();
      const renewedCookie = renewed.headers.get('set-cookie')?.split(';')[0];
      expect(renewedCookie).toBeTruthy();
      if (!renewedCookie) throw new TypeError('Rotated refresh cookie was not returned.');
      const logout = await fetch(`${base}/auth/sessions/current`, {
        method: 'DELETE',
        headers: headers(login.accessToken, logoutCorrelation),
      });
      expect(logout.status).toBe(204);
      const failed = await fetch(`${base}/auth/sessions`, {
        method: 'POST',
        headers: headers(undefined, failureCorrelation),
        body: JSON.stringify({ tenantId: tenant.tenantId, email, password: 'incorrect-test-password' }),
      });
      expect(failed.status).toBe(401);
      const rows = await database.query<{ correlation_id: string; action: string }>(
        'SELECT * FROM audit.audit_records WHERE correlation_id = ANY($1::text[])',
        [[loginCorrelation, refreshCorrelation, logoutCorrelation, failureCorrelation]],
      );
      for (const [correlation, pattern] of [
        [loginCorrelation, /login|sign.?in/i],
        [refreshCorrelation, /refresh/i],
        [logoutCorrelation, /logout|sign.?out/i],
        [failureCorrelation, /login|sign.?in|auth/i],
      ] as const) {
        const matching = rows.rows.filter((row) => row.correlation_id === correlation);
        expect(matching).toHaveLength(1);
        expect(matching[0]?.action).toMatch(pattern);
      }
      const serialized = JSON.stringify(rows.rows);
      const refreshValue = login.refreshCookie.slice(login.refreshCookie.indexOf('=') + 1);
      const renewedRefreshValue = renewedCookie.slice(renewedCookie.indexOf('=') + 1);
      expect(refreshValue).toBeTruthy();
      expect(renewedRefreshValue).toBeTruthy();
      expect(serialized).not.toContain(password);
      expect(serialized).not.toContain('incorrect-test-password');
      expect(serialized).not.toContain(login.accessToken);
      expect(serialized).not.toContain(renewedBody.accessToken);
      expect(serialized).not.toContain(refreshValue);
      expect(serialized).not.toContain(renewedRefreshValue);
    });
  });
});
