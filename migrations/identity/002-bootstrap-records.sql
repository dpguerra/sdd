CREATE TABLE IF NOT EXISTS identity.bootstrap_records (
  tenant_id text PRIMARY KEY,
  user_id text NOT NULL,
  email text NOT NULL,
  display_name text NOT NULL,
  created_at timestamptz NOT NULL,
  principal_id text NOT NULL,
  idempotency_key text NULL,
  request_fingerprint text NULL,
  CHECK ((idempotency_key IS NULL) = (request_fingerprint IS NULL))
);
