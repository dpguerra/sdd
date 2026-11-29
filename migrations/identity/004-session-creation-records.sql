CREATE TABLE identity.session_creation_records (
  tenant_id text NOT NULL,
  principal_id text NOT NULL,
  idempotency_key text NOT NULL,
  fingerprint text NOT NULL,
  session_id text NOT NULL,
  issued_at bigint NOT NULL,
  roles text[] NOT NULL,
  PRIMARY KEY (tenant_id, principal_id, idempotency_key)
);
