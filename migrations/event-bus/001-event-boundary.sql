CREATE SCHEMA IF NOT EXISTS event_bus;

CREATE TABLE IF NOT EXISTS event_bus.outbox_entries (
  id text PRIMARY KEY,
  event_id text NOT NULL,
  tenant_id text NOT NULL,
  created_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('pending', 'published', 'failed')),
  attempt_count integer NOT NULL DEFAULT 0,
  published_at timestamptz NULL,
  payload jsonb NULL
);

CREATE TABLE IF NOT EXISTS event_bus.processed_events (
  subscription_id text NOT NULL,
  subscriber_module_id text NOT NULL,
  event_id text NOT NULL,
  tenant_id text NOT NULL,
  processed_at timestamptz NOT NULL,
  effect_reference text NULL,
  PRIMARY KEY (subscription_id, event_id, tenant_id)
);

CREATE TABLE IF NOT EXISTS event_bus.subscriptions (
  id text PRIMARY KEY,
  subscriber_module_id text NOT NULL,
  event_type text NOT NULL,
  handler_id text NOT NULL,
  tenant_id text NOT NULL,
  schema_version text NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'revoked')),
  UNIQUE (subscriber_module_id, event_type, handler_id, tenant_id, schema_version)
);
