ALTER TABLE event_bus.outbox_entries
  ADD COLUMN IF NOT EXISTS publisher_module_id text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'event_bus.outbox_entries'::regclass
      AND conname = 'outbox_publisher_nonblank'
  ) THEN
    ALTER TABLE event_bus.outbox_entries
      ADD CONSTRAINT outbox_publisher_nonblank
      CHECK (publisher_module_id IS NULL OR length(btrim(publisher_module_id)) > 0);
  END IF;
END $$;
