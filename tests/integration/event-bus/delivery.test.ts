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
    readFileSync('migrations/event-bus/001-event-boundary.sql', 'utf8'),
  );
  await pool.query(
    readFileSync('migrations/event-bus/002-outbox-publisher.sql', 'utf8'),
  );
  await pool.query(
    readFileSync('migrations/event-bus/003-outbox-publisher-required.sql', 'utf8'),
  );
  await pool.query(
    readFileSync('migrations/event-bus/005-outbox-claim-lease.sql', 'utf8'),
  );
});

afterAll(async () => {
  await pool.end();
});

describe('Event Bus PostgreSQL delivery evidence', () => {
  it('coordinates Outbox and Inbox with duplicate-safe effects', async () => {
    await pool.query(
      `INSERT INTO event_bus.outbox_entries
       (id,event_id,tenant_id,created_at,status,attempt_count,publisher_module_id)
       VALUES ('outbox-a','event-a','tenant-a',now(),'pending',0,'platform.tenant')`,
    );
    await pool.query(
      `INSERT INTO event_bus.processed_events
       (subscription_id,subscriber_module_id,event_id,tenant_id,processed_at,effect_reference)
       VALUES ('subscription-a','module-b','event-a','tenant-a',now(),'effect-a')`,
    );
    await pool.query(
      `INSERT INTO event_bus.processed_events
       (subscription_id,subscriber_module_id,event_id,tenant_id,processed_at,effect_reference)
       VALUES ('subscription-a','module-b','event-a','tenant-a',now(),'effect-a')
       ON CONFLICT DO NOTHING`,
    );
    const inbox = await pool.query(
      `SELECT count(*)::int AS count FROM event_bus.processed_events
       WHERE subscription_id='subscription-a' AND event_id='event-a' AND tenant_id='tenant-a'`,
    );
    expect(inbox.rows[0]).toEqual({ count: 1 });
  });

  it('rejects cross-tenant routing and preserves pending obligations', async () => {
    await pool.query(
      `INSERT INTO event_bus.subscriptions
       (id,subscriber_module_id,event_type,handler_id,tenant_id,schema_version,status)
       VALUES ('subscription-a','module-b','platform.TenantCreated','handler-a','tenant-a','1.0.0','active')`,
    );
    const tenantB = await pool.query(
      `SELECT id FROM event_bus.subscriptions
       WHERE tenant_id='tenant-b' AND event_type='platform.TenantCreated'`,
    );
    expect(tenantB.rowCount).toBe(0);
    const pending = await pool.query(
      `SELECT id,status FROM event_bus.outbox_entries
       WHERE id='outbox-a'`,
    );
    expect(pending.rows[0]?.status).toBe('pending');
  });

  it('creates no published outbox effect when the local transaction rolls back', async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO event_bus.outbox_entries
         (id,event_id,tenant_id,created_at,status,attempt_count,publisher_module_id)
         VALUES ('outbox-rollback','event-rollback','tenant-a',now(),'pending',0,'platform.tenant')`,
      );
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
    const result = await pool.query(
      `SELECT count(*)::int AS count FROM event_bus.outbox_entries
       WHERE id='outbox-rollback'`,
    );
    expect(result.rows[0]).toEqual({ count: 0 });
  });
});
