CREATE TABLE identity.user_creation_records (
  tenant_id text NOT NULL,
  principal_id text NOT NULL,
  idempotency_key text NOT NULL,
  fingerprint text NOT NULL,
  user_id text NOT NULL,
  email text NOT NULL,
  email_comparison_key text NOT NULL,
  display_name text NOT NULL,
  created_at timestamptz NOT NULL,
  PRIMARY KEY (tenant_id, principal_id, idempotency_key)
);
