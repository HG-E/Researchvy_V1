-- 034_referral_program.sql
-- Referral programme + shareable scorecard results.
-- Run in Supabase Dashboard → SQL Editor. Idempotent (safe to run twice).
-- Self-contained: creates the 023 tables if they were never applied.
--
-- Money rules enforced HERE (not only in app code), so a bug in a route can't
-- create double rewards or repeat discounts:
--   * one reward per order            -> unique(order_id)
--   * one reward per referee          -> unique(referee_user_id)
--   * one referral-discounted order   -> partial unique on orders(user_id)
--     per user at a time
--   * browsers can never write these tables (service role only)

-- ── 1. Tables (same shape as 023) ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS referral_codes (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code         TEXT UNIQUE NOT NULL,
  uses         INT  NOT NULL DEFAULT 0,
  earnings_ngn NUMERIC(10,2) NOT NULL DEFAULT 0,
  earnings_usd NUMERIC(10,2) NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS referrals (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referee_email  TEXT NOT NULL,
  order_id       UUID REFERENCES orders(id) ON DELETE SET NULL,
  commission_ngn NUMERIC(10,2) NOT NULL DEFAULT 0,
  commission_usd NUMERIC(10,2) NOT NULL DEFAULT 0,
  status         TEXT NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending','paid','void')),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── 2. New columns ───────────────────────────────────────────────────────────
ALTER TABLE referral_codes
  ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true;

-- One code per user.
CREATE UNIQUE INDEX IF NOT EXISTS referral_codes_one_per_user ON referral_codes (user_id);

-- Codes are 8 chars of an unambiguous alphabet (see constants/referral.ts).
DO $$ BEGIN
  ALTER TABLE referral_codes
    ADD CONSTRAINT referral_codes_format CHECK (code ~ '^[A-HJKMNP-Z2-9]{8}$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE referrals
  ADD COLUMN IF NOT EXISTS referee_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS code_id         UUID REFERENCES referral_codes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS currency        TEXT CHECK (currency IN ('ngn','usd')),
  ADD COLUMN IF NOT EXISTS order_amount    INTEGER,
  ADD COLUMN IF NOT EXISTS paid_at         TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS void_reason     TEXT,
  ADD COLUMN IF NOT EXISTS flagged         BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS flag_reason     TEXT;

-- Exactly one reward per order, and one per referee ever.
CREATE UNIQUE INDEX IF NOT EXISTS referrals_one_per_order   ON referrals (order_id)        WHERE order_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS referrals_one_per_referee ON referrals (referee_user_id) WHERE referee_user_id IS NOT NULL;
CREATE INDEX        IF NOT EXISTS referrals_referrer_idx    ON referrals (referrer_id, created_at DESC);

-- A referrer can never be their own referee (belt and braces to the app check).
DO $$ BEGIN
  ALTER TABLE referrals
    ADD CONSTRAINT referrals_not_self CHECK (referee_user_id IS NULL OR referee_user_id <> referrer_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── 3. Orders: record the discount that was applied ─────────────────────────
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS referral_code_id UUID REFERENCES referral_codes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS referral_discount INTEGER NOT NULL DEFAULT 0 CHECK (referral_discount >= 0),
  ADD COLUMN IF NOT EXISTS list_amount       INTEGER;

-- A user can hold only ONE live referral-discounted order at a time, even if two
-- checkout requests race. (Cancelled orders free the slot.)
CREATE UNIQUE INDEX IF NOT EXISTS orders_one_referral_discount_per_user
  ON orders (user_id)
  WHERE referral_code_id IS NOT NULL AND status <> 'cancelled';

-- ── 4. Scorecard: opt-in public share token (never expose the lead id) ──────
-- The lead id is a capability (it lets the holder attach an email to the lead),
-- so the public share URL uses a separate, random, revocable token.
ALTER TABLE visibility_scorecard_leads
  ADD COLUMN IF NOT EXISTS share_token    TEXT,
  ADD COLUMN IF NOT EXISTS shared_at      TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS share_user_id  UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS scorecard_leads_share_token
  ON visibility_scorecard_leads (share_token) WHERE share_token IS NOT NULL;

-- ── 5. Row-level security: read your own, write nothing from the browser ────
ALTER TABLE referral_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE referrals       ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "rc_own_read"  ON referral_codes;
DROP POLICY IF EXISTS "ref_own_read" ON referrals;
CREATE POLICY "rc_own_read"  ON referral_codes FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "ref_own_read" ON referrals       FOR SELECT USING (auth.uid() = referrer_id);

-- Every read and write goes through the server (service role), which bypasses RLS.
-- Revoke ALL browser access: referee_email is other people's data, and a
-- column-level REVOKE would do nothing while a table-level SELECT grant exists.
REVOKE ALL ON referral_codes FROM anon, authenticated;
REVOKE ALL ON referrals       FROM anon, authenticated;
