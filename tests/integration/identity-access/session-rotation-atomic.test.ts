import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { Prisma, PrismaClient } from '@prisma/client';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PostgresAuditWriter } from '../../../src/contexts/audit/infrastructure/postgres-audit-writer';
import { AuthenticationAuditEffects } from '../../../src/contexts/identity-access/application/session-lifecycle';
import { PostgresAuthenticationSession } from '../../../src/contexts/identity-access/infrastructure/postgres-authentication-session';
import { PostgresSessionStatus } from '../../../src/contexts/identity-access/infrastructure/postgres-session-status';
import { bootstrap } from '../../../src/main';

const databaseUrl = process.env.PHASE3_DATABASE_URL;
const databaseName = `identity_rotation_${randomUUID().replaceAll('-', '')}`;
let isolatedUrl: string;
let administrator: Client;

function effects(
  tx: Prisma.TransactionClient,
  invalidTimestamp = false,
): AuthenticationAuditEffects {
  const audit = new PostgresAuditWriter(tx);
  return {
    async recordAuthentication(event) {
      await audit.append({
        eventId: randomUUID(),
        occurredAt: invalidTimestamp ? 'invalid-timestamp' : event.occurredAt,
        actorId: event.principalId ?? 'anonymous',
        action: `authentication.${event.action}.${event.outcome}`,
        targetId: event.sessionId ?? 'unknown',
        correlationId: event.correlationId,
        scope:
          event.tenantId === null
            ? { kind: 'platform' }
            : { kind: 'tenant', tenantId: event.tenantId },
        outcome: event.outcome,
      });
    },
  };
}

async function fixture(
  run: (
    prisma: PrismaClient,
    ids: {
      tenantId: string;
      userId: string;
      sessionId: string;
    },
  ) => Promise<void>,
): Promise<void> {
  const prisma = new PrismaClient({
    datasources: { db: { url: isolatedUrl } },
  });
  const tenantId = randomUUID();
  const userId = randomUUID();
  const sessionId = randomUUID();
  try {
    await prisma.$executeRaw(Prisma.sql`
      INSERT INTO tenant.tenants (id, name, slug, slug_comparison_key, status, isolation_root, created_at, updated_at)
      VALUES (${tenantId}, 'rotation', ${tenantId}, ${tenantId}, 'active', ${tenantId}, now(), now())
    `);
    await prisma.$executeRaw(Prisma.sql`
      INSERT INTO identity.users (
        id, tenant_id, email, email_comparison_key, password_hash, display_name, status, created_at, updated_at
      ) VALUES (${userId}, ${tenantId}, 'a@example.test', 'a@example.test', 'hash', 'User', 'active', now(), now())
    `);
    await prisma.$executeRaw(Prisma.sql`
      INSERT INTO identity.session_status (session_id, principal_id, status)
      VALUES (${sessionId}, ${userId}, 'active')
    `);
    await run(prisma, { tenantId, userId, sessionId });
  } finally {
    await prisma.$disconnect();
  }
}

describe.skipIf(!databaseUrl)('atomic tenant session lifecycle', () => {
  beforeAll(async () => {
    if (!databaseUrl) throw new TypeError('Disposable PostgreSQL is required.');
    administrator = new Client({ connectionString: databaseUrl });
    await administrator.connect();
    await administrator.query(`CREATE DATABASE "${databaseName}"`);
    const url = new URL(databaseUrl);
    url.pathname = `/${databaseName}`;
    isolatedUrl = url.toString();
    const client = new Client({ connectionString: isolatedUrl });
    await client.connect();
    try {
      for (const migration of [
        'migrations/tenant/001-tenant-boundary.sql',
        'migrations/identity/001-identity-boundary.sql',
        'migrations/identity/005-session-lifecycle.sql',
        'migrations/audit/001-audit-boundary.sql',
        'migrations/audit/002-audit-retention.sql',
      ]) {
        await client.query(readFileSync(migration, 'utf8'));
      }
    } finally {
      await client.end();
    }
  });

  afterAll(async () => {
    await administrator.query(`DROP DATABASE IF EXISTS "${databaseName}"`);
    await administrator.end();
  });

  it('rotates once, permits exact replay, and rejects reuse and revoked sessions', async () => {
    await fixture(async (prisma, ids) => {
      const store = new PostgresAuthenticationSession(prisma, (tx) =>
        effects(tx),
      );
      const input = {
        tenantId: ids.tenantId,
        principalId: ids.userId,
        sessionId: ids.sessionId,
        generation: 0,
        idempotencyKey: randomUUID(),
        fingerprint: randomUUID(),
        issuedAt: Math.floor(Date.now() / 1000),
        correlationId: randomUUID(),
      };
      const [first, replay] = await Promise.all([
        store.rotate(input),
        store.rotate(input),
      ]);
      expect(first).toEqual({
        outcome: 'rotated',
        generation: 1,
        issuedAt: input.issuedAt,
        roles: [],
      });
      expect(replay).toEqual(first);
      expect(
        await store.rotate({ ...input, idempotencyKey: randomUUID() }),
      ).toEqual({ outcome: 'invalid' });
      expect(
        await store.rotate({ ...input, fingerprint: randomUUID() }),
      ).toEqual({ outcome: 'idempotency_conflict' });
      const audit = await prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
        SELECT count(*) FROM audit.audit_records WHERE correlation_id = ${input.correlationId}
      `);
      expect(audit[0]?.count).toBe(1n);
      await prisma.$executeRaw(Prisma.sql`
        UPDATE identity.session_status SET status = 'revoked' WHERE session_id = ${ids.sessionId}
      `);
      expect(
        await store.rotate({
          ...input,
          generation: 1,
          idempotencyKey: randomUUID(),
        }),
      ).toEqual({ outcome: 'invalid' });
    });
  });

  it('rolls back refresh and logout when the production audit writer fails', async () => {
    await fixture(async (prisma, ids) => {
      const store = new PostgresAuthenticationSession(prisma, (tx) =>
        effects(tx, true),
      );
      const input = {
        tenantId: ids.tenantId,
        principalId: ids.userId,
        sessionId: ids.sessionId,
        generation: 0,
        idempotencyKey: randomUUID(),
        fingerprint: randomUUID(),
        issuedAt: Math.floor(Date.now() / 1000),
        correlationId: randomUUID(),
      };
      await expect(store.rotate(input)).rejects.toThrow();
      const status = await prisma.$queryRaw<
        Array<{ status: string; refresh_generation: number }>
      >(Prisma.sql`
        SELECT status, refresh_generation FROM identity.session_status WHERE session_id = ${ids.sessionId}
      `);
      expect(status).toEqual([{ status: 'active', refresh_generation: 0 }]);
      const records = await prisma.$queryRaw<
        Array<{ count: bigint }>
      >(Prisma.sql`
        SELECT count(*) FROM identity.refresh_records WHERE session_id = ${ids.sessionId}
      `);
      expect(records[0]?.count).toBe(0n);
      const sessions = new PostgresSessionStatus(prisma, (tx) =>
        effects(tx, true),
      );
      await expect(
        sessions.revokeCurrent({
          ...ids,
          principalId: ids.userId,
          correlationId: randomUUID(),
        }),
      ).rejects.toThrow();
      const after = await prisma.$queryRaw<
        Array<{ status: string }>
      >(Prisma.sql`
        SELECT status FROM identity.session_status WHERE session_id = ${ids.sessionId}
      `);
      expect(after).toEqual([{ status: 'active' }]);
    });
  });
  it('audits a malformed sign-in body without recording its contents', async () => {
    const portServer = createServer();
    await new Promise<void>((resolve, reject) => {
      portServer.once('error', reject);
      portServer.listen(0, '127.0.0.1', resolve);
    });
    const address = portServer.address();
    if (address === null || typeof address === 'string')
      throw new TypeError('Port is unavailable.');
    await new Promise<void>((resolve, reject) => {
      portServer.close((error) => (error ? reject(error) : resolve()));
    });
    const priorUrl = process.env.DATABASE_URL;
    const priorPort = process.env.PORT;
    process.env.DATABASE_URL = isolatedUrl;
    process.env.PORT = String(address.port);
    let app: Awaited<ReturnType<typeof bootstrap>> | undefined;
    const prisma = new PrismaClient({
      datasources: { db: { url: isolatedUrl } },
    });
    try {
      app = await bootstrap();
      const correlation = randomUUID();
      const secret = `sensitive-${randomUUID()}`;
      const response = await fetch(
        `http://127.0.0.1:${address.port}/v1/auth/sessions`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-correlation-id': correlation,
          },
          body: `{"password":"${secret}"`,
        },
      );
      expect(response.status).toBe(400);
      const rows = await prisma.$queryRaw<
        Array<{ action: string; reason: string }>
      >(Prisma.sql`
          SELECT action, reason FROM audit.audit_records WHERE correlation_id = ${correlation}
        `);
      expect(rows).toEqual([
        {
          action: 'authentication.login.denied',
          reason: 'authentication_denied',
        },
      ]);
      expect(JSON.stringify(rows)).not.toContain(secret);
    } finally {
      if (app !== undefined) await app.close();
      await prisma.$disconnect();
      if (priorUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = priorUrl;
      if (priorPort === undefined) delete process.env.PORT;
      else process.env.PORT = priorPort;
    }
  });
});
