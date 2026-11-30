import { readFileSync } from 'node:fs';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const { Pool } = pg;
const pool = new Pool({
  connectionString:
    process.env.PHASE3_DATABASE_URL ??
    'postgres://postgres:phase3test@127.0.0.1:54329/platform_phase3',
  max: 8,
});

beforeAll(async () => {
  await pool.query(
    'DROP SCHEMA IF EXISTS tenant, identity, audit, configuration, event_bus CASCADE',
  );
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
});

afterAll(async () => {
  await pool.end();
});

describe('US15 shared physical infrastructure data-boundary isolation', () => {
  it('allows separate owner roles to see only their own schemas', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE tenant_role');
      await expect(
        client.query('SELECT * FROM tenant.tenants LIMIT 1'),
      ).resolves.toBeDefined();
      await expect(
        client.query('SELECT * FROM identity.users LIMIT 1'),
      ).rejects.toMatchObject({ code: '42501' });
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  });

  it('rejects cross-owner migration and shared-authoritative-table fixtures', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE tenant_role');
      await expect(
        client.query(
          'CREATE TABLE identity.cross_owner_migration_probe (id text)',
        ),
      ).rejects.toMatchObject({ code: '42501' });
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  });
});
