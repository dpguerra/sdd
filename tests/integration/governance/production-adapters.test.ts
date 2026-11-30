import { readFileSync } from 'node:fs';
import pg from 'pg';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PostgresTenantRepository } from '../../../src/contexts/tenant/infrastructure/postgres-tenant-repository';
import { PostgresIdentityRepository } from '../../../src/contexts/identity-access/infrastructure/postgres-identity-repository';
import { PostgresSessionStatus } from '../../../src/contexts/identity-access/infrastructure/postgres-session-status';
import { PostgresAuditWriter } from '../../../src/contexts/audit/infrastructure/postgres-audit-writer';
import { PostgresTenantConfigurationRepository } from '../../../src/contexts/configuration/infrastructure/postgres-tenant-settings';
import { PostgresOutboxAdapter, PostgresInboxAdapter } from '../../../src/contexts/event-bus/infrastructure/persistence/outbox-inbox-adapters';
import { PostgresChildProvisioningStore } from '../../../src/contexts/tenant/infrastructure/postgres-child-provisioning-store';
import { createTenant } from '../../../src/contexts/tenant/domain/tenant';
import { createTenantUser } from '../../../src/contexts/identity-access/domain/user-role';
import { randomUUID } from 'node:crypto';

const connectionString =
  process.env.PHASE3_DATABASE_URL ??
  'postgres://postgres:phase3test@127.0.0.1:54329/platform_phase3';
const pool = new pg.Pool({ connectionString, max: 8 });

let prisma: PrismaClient;

beforeAll(async () => {
  for (const file of [
    'migrations/tenant/001-tenant-boundary.sql',
    'migrations/identity/001-identity-boundary.sql',
    'migrations/audit/001-audit-boundary.sql',
    'migrations/audit/002-audit-retention.sql',
    'migrations/configuration/001-configuration-boundary.sql',
    'migrations/event-bus/001-event-boundary.sql',
    'migrations/event-bus/002-outbox-publisher.sql',
    'migrations/event-bus/003-outbox-publisher-required.sql',
    'migrations/event-bus/005-outbox-claim-lease.sql',
    'migrations/roles.sql',
  ]) {
    await pool.query(readFileSync(file, 'utf8'));
  }
  prisma = new PrismaClient({
    datasources: { db: { url: connectionString } },
  });
});

afterAll(async () => {
  await prisma?.$disconnect();
  await pool.end();
});

describe('production PostgreSQL adapter gate evidence', () => {
  it('upgrades existing outbox rows and rejects blank publisher attribution', async () => {
    const database = `outbox_migration_${randomUUID().replaceAll('-', '')}`;
    const url = new URL(connectionString);
    url.pathname = `/${database}`;
    await pool.query(`CREATE DATABASE "${database}"`);
    const upgrade = new pg.Client({ connectionString: url.toString() });
    try {
      await upgrade.connect();
      await upgrade.query(readFileSync('migrations/event-bus/001-event-boundary.sql', 'utf8'));
      await upgrade.query(
        `INSERT INTO event_bus.outbox_entries
         (id, event_id, tenant_id, created_at, status)
         VALUES ('legacy', 'event', 'tenant', now(), 'pending')`,
      );
      await upgrade.query(readFileSync('migrations/event-bus/002-outbox-publisher.sql', 'utf8'));
      await upgrade.query(readFileSync('migrations/event-bus/002-outbox-publisher.sql', 'utf8'));
      const legacy = await upgrade.query(
        "SELECT id, publisher_module_id FROM event_bus.outbox_entries WHERE id = 'legacy'",
      );
      expect(legacy.rows).toEqual([{ id: 'legacy', publisher_module_id: null }]);
      await upgrade.query(readFileSync('migrations/event-bus/003-outbox-publisher-required.sql', 'utf8'));
      await upgrade.query(readFileSync('migrations/event-bus/003-outbox-publisher-required.sql', 'utf8'));
      await upgrade.query(readFileSync('migrations/event-bus/005-outbox-claim-lease.sql', 'utf8'));
      await upgrade.query(readFileSync('migrations/event-bus/005-outbox-claim-lease.sql', 'utf8'));
      await expect(upgrade.query(
        `INSERT INTO event_bus.outbox_entries (id, event_id, tenant_id, created_at, status)
         VALUES ('unattributed', 'event-2', 'tenant', now(), 'pending')`,
      )).rejects.toMatchObject({ code: '23514' });
      await upgrade.query("UPDATE event_bus.outbox_entries SET status = 'failed', terminal_reason = 'publish_failure' WHERE id = 'legacy'");
      await upgrade.query(
        "UPDATE event_bus.outbox_entries SET publisher_module_id = 'platform.tenant' WHERE id = 'legacy'",
      );
      await expect(
        upgrade.query("UPDATE event_bus.outbox_entries SET publisher_module_id = ' ' WHERE id = 'legacy'"),
      ).rejects.toMatchObject({ code: '23514' });
    } finally {
      await upgrade.end();
      await pool.query(`DROP DATABASE "${database}"`);
    }
  });

  it('upgrades an existing 001 audit database with 002 without losing records', async () => {
    const database = `audit_migration_${randomUUID().replaceAll('-', '')}`;
    const url = new URL(connectionString);
    url.pathname = `/${database}`;
    await pool.query(`CREATE DATABASE "${database}"`);
    const upgrade = new pg.Client({ connectionString: url.toString() });
    try {
      await upgrade.connect();
      await upgrade.query(readFileSync('migrations/audit/001-audit-boundary.sql', 'utf8'));
      await upgrade.query(
        `INSERT INTO audit.audit_records
         (id, actor_type, actor_id, action, target_type, target_id, occurred_at, correlation_id)
         VALUES ('existing-audit', 'user', 'actor', 'tenant.create', 'tenant', 'tenant-a', now(), 'correlation')`,
      );
      await upgrade.query('GRANT USAGE ON SCHEMA audit TO audit_role');
      await upgrade.query('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA audit TO audit_role');
      const before = await upgrade.query(
        "SELECT has_table_privilege('audit_role', 'audit.audit_records', 'UPDATE') AS can_update",
      );
      expect(before.rows[0]?.can_update).toBe(true);
      await upgrade.query(readFileSync('migrations/audit/002-audit-retention.sql', 'utf8'));
      const records = await upgrade.query(
        "SELECT id, recorded_at FROM audit.audit_records WHERE id = 'existing-audit'",
      );
      expect(records.rows).toEqual([
        expect.objectContaining({ id: 'existing-audit', recorded_at: expect.any(Date) }),
      ]);
      await expect(
        upgrade.query("DELETE FROM audit.audit_records WHERE id = 'existing-audit'"),
      ).rejects.toThrow(/Audit retention period has not elapsed/);
      const privileges = await upgrade.query(
        "SELECT has_table_privilege('audit_role', 'audit.audit_records', 'UPDATE') AS can_update",
      );
      expect(privileges.rows[0]?.can_update).toBe(false);
    } finally {
      await upgrade.end();
      await pool.query(`DROP DATABASE "${database}"`);
    }
  });

  it('SC-015 rejects update and delete of an audit writer record', async () => {
    const id = randomUUID();
    const writer = new PostgresAuditWriter(prisma);
    await writer.append({
      eventId: id, occurredAt: new Date().toISOString(), actorType: 'user',
      actorId: 'audit-actor', action: 'tenant.create', targetType: 'tenant',
      targetId: 'tenant-marker-a', correlationId: 'audit-correlation',
      traceId: 'audit-trace', scope: { kind: 'tenant', tenantId: 'tenant-marker-a' },
      outcome: 'accepted', reason: null,
    });
    const stored = await pool.query(
      'SELECT tenant_id, action, recorded_at FROM audit.audit_records WHERE id = $1',
      [id],
    );
    expect(stored.rows).toEqual([expect.objectContaining({
      tenant_id: 'tenant-marker-a', action: 'tenant.create', recorded_at: expect.any(Date),
    })]);
    for (const sql of [
      'UPDATE audit.audit_records SET action = $1 WHERE id = $2',
      'DELETE FROM audit.audit_records WHERE $1::text IS NOT NULL AND id = $2',
    ]) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SET LOCAL ROLE audit_role');
        await expect(client.query(sql, ['changed', id])).rejects.toMatchObject({ code: '42501' });
      } finally {
        await client.query('ROLLBACK');
        client.release();
      }
    }
    await expect(pool.query('UPDATE audit.audit_records SET action = $1 WHERE id = $2', ['changed', id]))
      .rejects.toThrow(/Audit records are immutable/);
    await expect(pool.query('DELETE FROM audit.audit_records WHERE id = $1', [id]))
      .rejects.toThrow(/Audit retention period has not elapsed/);
    await expect(pool.query('TRUNCATE audit.audit_records'))
      .rejects.toThrow(/Audit records are immutable/);
    await expect(pool.query('UPDATE audit.retention_policy SET retention_years = 6 WHERE id = true'))
      .rejects.toMatchObject({ code: '23514' });
    const policy = await pool.query('SELECT retention_years FROM audit.retention_policy WHERE id = true');
    expect(policy.rows[0]?.retention_years).toBe(7);
  });
  it('G-PERSIST-001/002 tenant, identity, audit and configuration adapters stay in their owner schemas', async () => {
    const tenantAdapter = new PostgresTenantRepository(prisma);
    const tenant = createTenant({
      id: 'adapter-tenant-a',
      name: 'Adapter Tenant A',
      slug: 'adapter-tenant-a',
      parentTenantId: null,
      isolationRoot: 'adapter-root-a',
      createdAt: '2026-11-27T00:00:00Z',
    });
    await expect(
      tenantAdapter.createWithUniqueSlug(
        { kind: 'platform' },
        tenant,
      ),
    ).resolves.toMatchObject({ outcome: 'created' });

    const identityAdapter = new PostgresIdentityRepository(prisma);
    const user = createTenantUser({
      id: 'adapter-user-a',
      tenantId: tenant.id,
      email: 'adapter@example.com',
      displayName: 'Adapter User',
      passwordHash: 'hash',
      now: '2026-11-27T00:00:00Z',
    });
    await expect(
      identityAdapter.createTenantUser(tenant.id, user),
    ).resolves.toMatchObject({ outcome: 'created' });

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE tenant_role');
      await expect(
        client.query('SELECT * FROM identity.users LIMIT 1'),
      ).rejects.toMatchObject({ code: '42501' });
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }

    const auditAdapter = new PostgresAuditWriter(prisma);
    await auditAdapter.append({
      eventId: 'adapter-audit-a',
      occurredAt: '2026-11-27T00:00:00Z',
      actorType: 'user',
      actorId: 'adapter-user-a',
      action: 'tenant.update',
      targetType: 'tenant',
      targetId: tenant.id,
      correlationId: 'adapter-correlation-a',
      traceId: 'adapter-trace-a',
      scope: { kind: 'tenant', tenantId: tenant.id },
      outcome: 'accepted',
      reason: '[REDACTED]',
    });

    const configurationAdapter = new PostgresTenantConfigurationRepository(prisma);
    await configurationAdapter.upsert(
      { kind: 'tenant', tenantId: tenant.id },
      {
        key: 'smtp.password',
        source: 'database',
        scope: { kind: 'tenant', tenantId: tenant.id },
        content: {
          kind: 'secret',
          secretReference: 'secret://smtp/password:v2',
        },
      },
    );
    const configs = await configurationAdapter.list({
      kind: 'tenant',
      tenantId: tenant.id,
    });
    expect(configs[0]?.content).toEqual({
      kind: 'secret',
      secretReference: 'secret://smtp/password:v2',
    });
  });

  it('G-IDENTITY-001 production repository enforces uniqueness and fail-closed session status', async () => {
    const tenantAdapter = new PostgresTenantRepository(prisma);
    await tenantAdapter.createWithUniqueSlug(
      { kind: 'platform' },
      createTenant({
        id: 'identity-adapter-tenant',
        name: 'Identity Adapter',
        slug: 'identity-adapter',
        parentTenantId: null,
        isolationRoot: 'identity-root',
        createdAt: '2026-11-27T00:00:00Z',
      }),
    );
    const identityAdapter = new PostgresIdentityRepository(prisma);
    const userA = createTenantUser({
      id: 'identity-adapter-user-a',
      tenantId: 'identity-adapter-tenant',
      email: 'Identity@Example.COM',
      displayName: 'Identity A',
      passwordHash: 'hash',
      now: '2026-11-27T00:00:00Z',
    });
    await expect(
      identityAdapter.createTenantUser('identity-adapter-tenant', userA),
    ).resolves.toMatchObject({ outcome: 'created' });
    await expect(
      identityAdapter.createTenantUser(
        'identity-adapter-tenant',
        createTenantUser({
          id: 'identity-adapter-user-b',
          tenantId: 'identity-adapter-tenant',
          email: 'identity@example.com',
          displayName: 'Identity B',
          passwordHash: 'PLAINTEXT-SECRET-7f3a',
          now: '2026-11-27T00:00:01Z',
        }),
      ),
    ).resolves.toMatchObject({ outcome: 'email_conflict' });

    const sessionAdapter = new PostgresSessionStatus(prisma);
    await expect(
      sessionAdapter.getStatus('missing-session-marker'),
    ).resolves.toMatchObject({ status: 'revoked' });
  });

  it('G-PERSIST-004 production child store replays exact identity and conflicts on changed fingerprint', async () => {
    const store = new PostgresChildProvisioningStore(prisma);
    const record = {
      requestId: 'adapter-request-a',
      parentTenantId: 'identity-adapter-tenant',
      requesterUserId: 'identity-adapter-user-a',
      proposedName: 'Adapter Child',
      proposedSlug: 'adapter-child',
      idempotencyKey: 'adapter-idem-a',
      idempotencyIdentity: 'fingerprint-a',
      status: 'received' as const,
      creationAuthorized: false as const,
      submittedAt: '2026-11-27T00:00:00Z',
      correlationId: 'adapter-correlation',
      traceId: 'adapter-trace',
      version: 1,
      classification: 'internal',
      auditReference: 'adapter-audit',
    };
    await expect(store.submit(record)).resolves.toMatchObject({ outcome: 'accepted' });
    await expect(store.submit(record)).resolves.toMatchObject({ outcome: 'replay' });
    await expect(
      store.submit({ ...record, idempotencyIdentity: 'PLAINTEXT-SECRET-7f3a' }),
    ).resolves.toMatchObject({ outcome: 'conflict' });
  });

  it('G-PERSIST-004 production outbox and inbox preserve commit, dedupe and tenant scope', async () => {
    const outbox = new PostgresOutboxAdapter(prisma);
    const inbox = new PostgresInboxAdapter(prisma);
    await outbox.append({
      id: 'adapter-outbox-a',
      eventId: 'adapter-event-a',
      tenantId: 'identity-adapter-tenant',
      createdAt: '2026-11-27T00:00:00Z',
      status: 'pending',
      attemptCount: 0,
      publishedAt: null,
      publisherModuleId: 'identity',
      payload: { tenantId: 'identity-adapter-tenant', eventId: 'adapter-event-a' },
    });
    const claimed = await outbox.claimNextPending({ leaseDurationMs: 60000, maxAttempts: 3 });
    expect(claimed?.entry.eventId).toBe('adapter-event-a');
    await outbox.markPublished('adapter-outbox-a', claimed!.claimToken, '2026-11-27T00:00:01Z');
    await expect(
      inbox.recordProcessed({
        subscriptionId: 'adapter-subscription-a',
        subscriberModuleId: 'module-a',
        eventId: 'adapter-event-a',
        tenantId: 'identity-adapter-tenant',
        processedAt: '2026-11-27T00:00:02Z',
        effectReference: 'effect-a',
      }),
    ).resolves.toBe('recorded');
    await expect(
      inbox.recordProcessed({
        subscriptionId: 'adapter-subscription-a',
        subscriberModuleId: 'module-a',
        eventId: 'adapter-event-a',
        tenantId: 'identity-adapter-tenant',
        processedAt: '2026-11-27T00:00:03Z',
        effectReference: 'effect-a',
      }),
    ).resolves.toBe('duplicate');
  });
});
