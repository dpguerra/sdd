CREATE SCHEMA IF NOT EXISTS audit;

CREATE TABLE IF NOT EXISTS audit.audit_records (
  id text PRIMARY KEY,
  tenant_id text NULL,
  actor_type text NOT NULL,
  actor_id text NOT NULL,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  occurred_at timestamptz NOT NULL,
  reason text NULL,
  correlation_id text NOT NULL,
  effective_tenant_id text NULL,
  parent_tenant_id text NULL,
  parent_actor_id text NULL,
  delegation_grant_id text NULL,
  CHECK (
    (effective_tenant_id IS NULL AND parent_tenant_id IS NULL AND parent_actor_id IS NULL AND delegation_grant_id IS NULL)
    OR
    (effective_tenant_id IS NOT NULL AND parent_tenant_id IS NOT NULL AND parent_actor_id IS NOT NULL AND delegation_grant_id IS NOT NULL)
  )
);
