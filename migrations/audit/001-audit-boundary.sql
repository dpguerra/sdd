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

ALTER TABLE audit.audit_records
  ADD COLUMN IF NOT EXISTS recorded_at timestamptz NOT NULL DEFAULT clock_timestamp();

CREATE TABLE IF NOT EXISTS audit.retention_policy (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  retention_years integer NOT NULL CHECK (retention_years >= 7)
);
INSERT INTO audit.retention_policy (id, retention_years)
VALUES (true, 7) ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION audit.protect_audit_record()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  years integer;
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.recorded_at := clock_timestamp();
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' OR TG_OP = 'TRUNCATE' THEN
    RAISE EXCEPTION 'Audit records are immutable' USING ERRCODE = '55000';
  END IF;
  SELECT retention_years INTO years FROM audit.retention_policy WHERE id = true;
  IF years IS NULL OR clock_timestamp() < OLD.recorded_at + make_interval(years => years) THEN
    RAISE EXCEPTION 'Audit retention period has not elapsed' USING ERRCODE = '55000';
  END IF;
  RETURN OLD;
END $$;

CREATE OR REPLACE TRIGGER protect_audit_record
  BEFORE INSERT OR UPDATE OR DELETE ON audit.audit_records
  FOR EACH ROW EXECUTE FUNCTION audit.protect_audit_record();

CREATE OR REPLACE TRIGGER protect_audit_truncate
  BEFORE TRUNCATE ON audit.audit_records
  FOR EACH STATEMENT EXECUTE FUNCTION audit.protect_audit_record();
