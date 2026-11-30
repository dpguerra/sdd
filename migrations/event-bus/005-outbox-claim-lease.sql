ALTER TABLE event_bus.outbox_entries
  ADD COLUMN IF NOT EXISTS claim_token text NULL,
  ADD COLUMN IF NOT EXISTS claimed_by text NULL,
  ADD COLUMN IF NOT EXISTS lease_expires_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS terminal_reason text NULL;

ALTER TABLE event_bus.outbox_entries
  DROP CONSTRAINT IF EXISTS outbox_terminal_reason_allowed,
  ADD CONSTRAINT outbox_terminal_reason_allowed
    CHECK (terminal_reason IS NULL OR terminal_reason IN (
      'publish_failure',
      'lease_expired_budget_exhausted',
      'invalid_payload'
    )),
  DROP CONSTRAINT IF EXISTS outbox_failed_requires_terminal_reason,
  ADD CONSTRAINT outbox_failed_requires_terminal_reason
    CHECK (status <> 'failed' OR terminal_reason IS NOT NULL) NOT VALID;

CREATE INDEX IF NOT EXISTS outbox_entries_claimable_idx
  ON event_bus.outbox_entries (created_at, id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS outbox_entries_expired_lease_idx
  ON event_bus.outbox_entries (lease_expires_at, created_at, id)
  WHERE status = 'pending' AND lease_expires_at IS NOT NULL;
