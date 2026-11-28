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

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'audit_role') THEN
    REVOKE ALL ON ALL TABLES IN SCHEMA audit FROM audit_role;
    GRANT SELECT, INSERT ON audit.audit_records TO audit_role;
  END IF;
END $$;
