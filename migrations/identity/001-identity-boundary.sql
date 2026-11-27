CREATE SCHEMA IF NOT EXISTS identity;

CREATE TABLE IF NOT EXISTS identity.users (
  id text PRIMARY KEY,
  tenant_id text NOT NULL,
  email text NOT NULL,
  email_comparison_key text NOT NULL,
  password_hash text NOT NULL,
  display_name text NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'deactivated')),
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  last_login_at timestamptz NULL,
  deactivated_at timestamptz NULL,
  UNIQUE (tenant_id, email_comparison_key)
);

CREATE TABLE IF NOT EXISTS identity.user_roles (
  user_id text NOT NULL,
  role_id text NOT NULL,
  tenant_id text NOT NULL,
  assigned_at timestamptz NOT NULL,
  assigned_by text NOT NULL,
  PRIMARY KEY (user_id, role_id, tenant_id)
);

CREATE TABLE IF NOT EXISTS identity.session_status (
  session_id text PRIMARY KEY,
  principal_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'revoked', 'expired'))
);
