CREATE TABLE IF NOT EXISTS event_bus.publication_acceptances (
  tenant_id text NOT NULL,
  principal_id text NOT NULL,
  idempotency_key text NOT NULL,
  request_fingerprint text NOT NULL,
  event_id text NOT NULL UNIQUE,
  accepted_at timestamptz NOT NULL,
  PRIMARY KEY (tenant_id, principal_id, idempotency_key)
);
