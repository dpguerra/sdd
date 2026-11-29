ALTER TABLE identity.session_status
  ADD COLUMN refresh_generation integer NOT NULL DEFAULT 0;

CREATE TABLE identity.refresh_records (
  tenant_id text NOT NULL,
  principal_id text NOT NULL,
  idempotency_key text NOT NULL,
  fingerprint text NOT NULL,
  session_id text NOT NULL,
  generation integer NOT NULL,
  issued_at bigint NOT NULL,
  roles text[] NOT NULL,
  PRIMARY KEY (tenant_id, principal_id, idempotency_key)
);

ALTER TABLE identity.users ADD COLUMN version integer NOT NULL DEFAULT 1;
