DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'tenant_role') THEN
    CREATE ROLE tenant_role NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'identity_role') THEN
    CREATE ROLE identity_role NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'audit_role') THEN
    CREATE ROLE audit_role NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'configuration_role') THEN
    CREATE ROLE configuration_role NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'event_bus_role') THEN
    CREATE ROLE event_bus_role NOLOGIN;
  END IF;
END $$;

GRANT USAGE ON SCHEMA tenant TO tenant_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA tenant TO tenant_role;
REVOKE ALL ON SCHEMA identity, audit, configuration FROM tenant_role;

GRANT USAGE ON SCHEMA identity TO identity_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA identity TO identity_role;
REVOKE ALL ON SCHEMA tenant, audit, configuration FROM identity_role;

GRANT USAGE ON SCHEMA audit TO audit_role;
REVOKE ALL ON ALL TABLES IN SCHEMA audit FROM audit_role;
GRANT SELECT, INSERT ON audit.audit_records TO audit_role;
REVOKE ALL ON SCHEMA tenant, identity, configuration FROM audit_role;

GRANT USAGE ON SCHEMA configuration TO configuration_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA configuration TO configuration_role;
REVOKE ALL ON SCHEMA tenant, identity, audit FROM configuration_role;

GRANT USAGE ON SCHEMA event_bus TO event_bus_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA event_bus TO event_bus_role;
REVOKE ALL ON SCHEMA tenant, identity, audit, configuration FROM event_bus_role;
