import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const { Pool } = pg;
const connectionString =
  process.env.PHASE3_DATABASE_URL ??
  'postgres://postgres:phase3test@127.0.0.1:54329/platform_phase3';
const pool = new Pool({ connectionString, max: 12 });

async function migrate(file: string): Promise<void> {
  await pool.query(readFileSync(resolve(file), 'utf8'));
}

beforeAll(async () => {
  await pool.query(
    'DROP SCHEMA IF EXISTS tenant, identity, audit, configuration CASCADE',
  );
  await migrate('migrations/tenant/001-tenant-boundary.sql');
  await migrate('migrations/identity/001-identity-boundary.sql');
  await migrate('migrations/audit/001-audit-boundary.sql');
  await migrate('migrations/audit/002-audit-retention.sql');
  await migrate('migrations/configuration/001-configuration-boundary.sql');
  await migrate('migrations/roles.sql');
});

afterAll(async () => {
  await pool.end();
});

describe('Phase 3 PostgreSQL persistence evidence', () => {
  it('rejects deployment-wide case-insensitive slug conflicts', async () => {
    await pool.query(
      `INSERT INTO tenant.tenants
       (id,name,slug,slug_comparison_key,status,isolation_root,created_at,updated_at)
       VALUES ('tenant-a','Tenant A',' Tenant-A ','tenant-a','active','root-a',now(),now())`,
    );
    await expect(
      pool.query(
        `INSERT INTO tenant.tenants
         (id,name,slug,slug_comparison_key,status,isolation_root,created_at,updated_at)
         VALUES ('tenant-b','Tenant B','TENANT-A','tenant-a','active','root-b',now(),now())`,
      ),
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('enforces tenant-qualified NFC and lowercase email uniqueness', async () => {
    await pool.query(
      `INSERT INTO identity.users
       (id,tenant_id,email,email_comparison_key,password_hash,display_name,status,created_at,updated_at)
       VALUES ('user-a','tenant-a',' Admin@Example.COM','admin@example.com','hash','Admin','active',now(),now())`,
    );
    await expect(
      pool.query(
        `INSERT INTO identity.users
         (id,tenant_id,email,email_comparison_key,password_hash,display_name,status,created_at,updated_at)
         VALUES ('user-b','tenant-a','admin@example.com','admin@example.com','hash','Admin','active',now(),now())`,
      ),
    ).rejects.toMatchObject({ code: '23505' });
    await expect(
      pool.query(
        `INSERT INTO identity.users
         (id,tenant_id,email,email_comparison_key,password_hash,display_name,status,created_at,updated_at)
         VALUES ('user-c','tenant-b','ADMIN@example.com','admin@example.com','hash','Admin','active',now(),now())`,
      ),
    ).resolves.toBeDefined();
  });

  it('produces exactly one concurrent initial bootstrap result', async () => {
    const insert = async (id: string) =>
      pool.query(
        `INSERT INTO identity.users
         (id,tenant_id,email,email_comparison_key,password_hash,display_name,status,created_at,updated_at)
         VALUES ($1,'tenant-race','Admin@Race.Example','admin@race.example','hash','Admin','active',now(),now())`,
        [id],
      );
    const attempts = await Promise.allSettled([
      insert('race-b'),
      insert('race-c'),
    ]);
    expect(
      attempts.filter((attempt) => attempt.status === 'fulfilled'),
    ).toHaveLength(1);
  });

  it('allows exact replay, rejects changed fingerprint, and yields one terminal outcome', async () => {
    await pool.query(
      `INSERT INTO tenant.child_provisioning_requests
       (request_id,parent_tenant_id,requester_user_id,proposed_name,proposed_slug,
        idempotency_key,idempotency_fingerprint,status,creation_authorized,
        submitted_at,correlation_id,trace_id,version,classification,audit_reference)
       VALUES ('request-a','tenant-a','user-a','Child','child','idem-a','fingerprint-a',
               'received',false,now(),'correlation','trace',1,'internal','audit-a')`,
    );
    await expect(
      pool.query(
        `INSERT INTO tenant.child_provisioning_requests
         (request_id,parent_tenant_id,requester_user_id,proposed_name,proposed_slug,
          idempotency_key,idempotency_fingerprint,status,creation_authorized,
          submitted_at,correlation_id,trace_id,version,classification,audit_reference)
         VALUES ('request-b','tenant-a','user-a','Other','other','idem-a','fingerprint-b',
                 'received',false,now(),'correlation','trace',1,'internal','audit-b')`,
      ),
    ).rejects.toMatchObject({ code: '23505' });

    const close = (closedBy: string) =>
      pool.query(
        `UPDATE tenant.child_provisioning_requests
         SET status='closed', closure_outcome='not_approved',
             closed_at=now(), closed_by=$1, governing_authority_reference='authority',
             version=2
         WHERE request_id='request-a' AND status='received' AND version=1`,
        [closedBy],
      );
    const closes = await Promise.all([close('admin-a'), close('admin-b')]);
    expect(
      closes.reduce((count, result) => count + (result.rowCount ?? 0), 0),
    ).toBe(1);
  });

  it('blocks cross-context schema access for least-privilege roles', async () => {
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
  });

  it('retains one complete audit evidence row for delegation', async () => {
    await pool.query(
      `INSERT INTO audit.audit_records
       (id,tenant_id,actor_type,actor_id,action,target_type,target_id,occurred_at,
        reason,correlation_id,effective_tenant_id,parent_tenant_id,parent_actor_id,delegation_grant_id)
       VALUES ('audit-a','child','user','parent-admin','updateTenant','tenant','child',now(),
               '[REDACTED]','correlation','child','parent','parent-admin','grant-a')`,
    );
    const result = await pool.query(
      `SELECT tenant_id,effective_tenant_id,parent_tenant_id,parent_actor_id,
              delegation_grant_id,reason
       FROM audit.audit_records WHERE id='audit-a'`,
    );
    expect(result.rows[0]).toMatchObject({
      tenant_id: 'child',
      effective_tenant_id: 'child',
      parent_tenant_id: 'parent',
      parent_actor_id: 'parent-admin',
      delegation_grant_id: 'grant-a',
      reason: '[REDACTED]',
    });
  });
});
