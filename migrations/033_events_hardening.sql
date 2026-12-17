-- 033_events_hardening.sql
-- Run in Supabase Dashboard → SQL Editor. Idempotent.

-- ── Allow "meeting" as an event type ──────────────────────────────────────────
DO $$
DECLARE c TEXT;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.events'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%event_type%'
  LOOP
    EXECUTE format('ALTER TABLE events DROP CONSTRAINT %I', c);
  END LOOP;
  ALTER TABLE events ADD CONSTRAINT events_event_type_check CHECK (event_type IN (
    'conference','seminar','workshop','symposium','webinar',
    'lecture','panel','hackathon','meeting','other'
  ));
END $$;

-- Sanity guards for new writes (NOT VALID: existing rows are not re-checked)
ALTER TABLE events DROP CONSTRAINT IF EXISTS events_capacity_positive;
ALTER TABLE events ADD  CONSTRAINT events_capacity_positive CHECK (capacity IS NULL OR capacity > 0) NOT VALID;
ALTER TABLE events DROP CONSTRAINT IF EXISTS events_end_after_start;
ALTER TABLE events ADD  CONSTRAINT events_end_after_start CHECK (end_date IS NULL OR end_date >= start_date) NOT VALID;

-- ── Atomic registration (no overselling) ──────────────────────────────────────
CREATE OR REPLACE FUNCTION register_for_event(p_event UUID, p_user UUID)
RETURNS TABLE (reg_id UUID, reg_status TEXT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  cap INT;
  cur TEXT;
  taken INT;
  next_status TEXT := 'registered';
BEGIN
  -- Row lock serialises concurrent registrations for the same event.
  SELECT e.capacity INTO cap FROM events e WHERE e.id = p_event FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'event_not_found'; END IF;

  SELECT r.status INTO cur FROM event_registrations r
   WHERE r.event_id = p_event AND r.user_id = p_user;

  IF cur IN ('registered','waitlisted','attended') THEN
    RETURN QUERY SELECT r.id, r.status FROM event_registrations r
      WHERE r.event_id = p_event AND r.user_id = p_user;
    RETURN;
  END IF;

  IF cap IS NOT NULL THEN
    SELECT count(*) INTO taken FROM event_registrations r
     WHERE r.event_id = p_event AND r.status = 'registered';
    IF taken >= cap THEN next_status := 'waitlisted'; END IF;
  END IF;

  RETURN QUERY
    INSERT INTO event_registrations AS r (event_id, user_id, status)
    VALUES (p_event, p_user, next_status)
    ON CONFLICT (event_id, user_id)
      DO UPDATE SET status = EXCLUDED.status, registered_at = now()
    RETURNING r.id, r.status;
END $$;

-- ── Cancel + promote the longest-waiting person ───────────────────────────────
CREATE OR REPLACE FUNCTION cancel_event_registration(p_event UUID, p_user UUID)
RETURNS UUID   -- user_id promoted from the waitlist, or NULL
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  cur TEXT;
  promoted UUID;
BEGIN
  PERFORM 1 FROM events e WHERE e.id = p_event FOR UPDATE;

  SELECT r.status INTO cur FROM event_registrations r
   WHERE r.event_id = p_event AND r.user_id = p_user;
  IF cur IS NULL OR cur NOT IN ('registered','waitlisted') THEN RETURN NULL; END IF;

  UPDATE event_registrations SET status = 'cancelled'
   WHERE event_id = p_event AND user_id = p_user;

  IF cur = 'registered' THEN
    SELECT r.user_id INTO promoted FROM event_registrations r
     WHERE r.event_id = p_event AND r.status = 'waitlisted' AND r.user_id IS NOT NULL
     ORDER BY r.registered_at LIMIT 1;
    IF promoted IS NOT NULL THEN
      UPDATE event_registrations SET status = 'registered'
       WHERE event_id = p_event AND user_id = promoted;
    END IF;
  END IF;
  RETURN promoted;
END $$;

-- SECURITY DEFINER + a user id parameter: only the server (service role) may call these.
REVOKE ALL ON FUNCTION register_for_event(UUID, UUID)         FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION cancel_event_registration(UUID, UUID)  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION register_for_event(UUID, UUID)        TO service_role;
GRANT EXECUTE ON FUNCTION cancel_event_registration(UUID, UUID) TO service_role;
