CREATE OR REPLACE FUNCTION event_bus.require_outbox_publisher()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.publisher_module_id IS NULL OR length(btrim(NEW.publisher_module_id)) = 0 THEN
    RAISE EXCEPTION 'publisher_module_id is required for new outbox entries'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS outbox_publisher_required ON event_bus.outbox_entries;
CREATE TRIGGER outbox_publisher_required
BEFORE INSERT ON event_bus.outbox_entries
FOR EACH ROW EXECUTE FUNCTION event_bus.require_outbox_publisher();
