-- 032_security_lockdown.sql          ⚠  URGENT — apply first, independent of 031/033
-- Run in Supabase Dashboard → SQL Editor. Idempotent. Safe for the app: every
-- write affected here already goes through the server's service-role client.
--
-- Fixes (all exploitable with the PUBLIC anon key + any signed-in session):
--   1. Any user could set their own users.role = 'admin'.
--   2. Any user could insert/update an order as confirmed (free access).
--   3. Any user could publish events/opportunities without review.
--   4. Anyone could overwrite scorecard leads; enrolment/progress could be forged.
--   5. Certificate recipient emails and public-profile emails were readable.

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('users',                      'users_update_own'),
    ('users',                      'users_own_update'),
    ('users',                      'users_public_profile_read'),
    ('orders',                     'orders_own_insert'),
    ('orders',                     'orders_own_submit'),
    ('orders',                     'orders_own_update'),
    ('certificates',               'certs_verify_public'),
    ('certificates',               'certificates_public_read'),
    ('clinic_registrations',       'reg_insert_own'),
    ('clinic_enquiries',           'enquiry_insert_own'),
    ('academy_enquiries',          'academy_enquiry_insert_own'),
    ('participant_task_progress',  'progress_own_insert'),
    ('participant_task_progress',  'progress_own_update'),
    ('participant_task_progress',  'progress_own_delete'),
    ('lesson_progress',            'users upsert own progress'),
    ('lesson_progress',            'users update own progress'),
    ('visibility_scorecard_leads', 'scorecard_anon_insert'),
    ('visibility_scorecard_leads', 'scorecard_auth_insert'),
    ('visibility_scorecard_leads', 'scorecard_anon_update'),
    ('visibility_scorecard_leads', 'scorecard_auth_update_own'),
    ('pre_clinic_registrations',   'pre_clinic_anon_insert'),
    ('pre_clinic_registrations',   'pre_clinic_auth_insert'),
    ('newsletters',                'newsletter_insert'),
    ('events',                     'events_authenticated_insert'),
    ('events',                     'events_own_update_pending'),
    ('event_registrations',        'event_regs_own_insert'),
    ('event_registrations',        'event_regs_own_cancel'),
    ('research_opportunities',     'Auth users can submit opportunities'),
    ('research_opportunities',     'Submitters can update own pending'),
    ('research_opportunities',     'opportunities_public_read')
  ) AS t(tbl, pol)
  LOOP
    IF to_regclass('public.' || r.tbl) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.pol, r.tbl);
    END IF;
  END LOOP;
END $$;

-- Defence in depth: even if an UPDATE policy is re-added later, a browser
-- session can never change its own role.
CREATE OR REPLACE FUNCTION protect_user_role()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF current_user IN ('anon','authenticated') AND NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'role cannot be changed from a client session';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS users_protect_role ON public.users;
CREATE TRIGGER users_protect_role
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION protect_user_role();

-- ── AFTER RUNNING: check nothing was already abused ──────────────────────────
-- SELECT id, email, role FROM users WHERE role <> 'user';
-- SELECT order_number, status, created_at FROM orders WHERE status = 'confirmed';
-- Tables with row-level security OFF (should return no rows):
-- SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity;
-- Remaining client-writable policies (review anything unexpected):
-- SELECT tablename, policyname, cmd FROM pg_policies WHERE schemaname = 'public' AND cmd <> 'SELECT';
