CREATE SCHEMA IF NOT EXISTS configuration;

CREATE TABLE IF NOT EXISTS configuration.configuration_values (
  id text PRIMARY KEY,
  key text NOT NULL,
  scope_type text NOT NULL CHECK (scope_type IN ('global', 'tenant', 'module')),
  tenant_id text NULL,
  module_id text NULL,
  source text NOT NULL CHECK (source IN ('environment', 'file', 'database')),
  value jsonb NULL,
  secret_reference text NULL,
  valid_from timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  UNIQUE (key, scope_type, tenant_id, module_id, source),
  CHECK (
    (scope_type = 'global' AND tenant_id IS NULL)
    OR
    (scope_type = 'tenant' AND tenant_id IS NOT NULL)
    OR
    (scope_type = 'module' AND tenant_id IS NOT NULL)
  )
);
