-- 031_organizations.sql
-- Multi-tenancy foundation: organizations + memberships.
-- Backward compatible: org_id columns are NULLABLE and backfilled to the
-- Researchvy platform org, so existing code keeps working unchanged.
-- Writes go through the service role (API routes), matching the existing pattern.
-- Run in Supabase Dashboard → SQL Editor. Idempotent.

-- ── Organizations ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS organizations (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  slug          TEXT        NOT NULL UNIQUE
                CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  name          TEXT        NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  type          TEXT        NOT NULL DEFAULT 'individual'
                CHECK (type IN ('individual','institution')),
  description   TEXT        CHECK (description IS NULL OR char_length(description) <= 2000),
  website_url   TEXT,
  logo_url      TEXT,
  country       TEXT,
  contact_email TEXT,                                   -- never exposed publicly
  brand         JSONB       NOT NULL DEFAULT '{}'::jsonb,
  -- pending → active (approved by a platform admin) → suspended
  status        TEXT        NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending','active','suspended')),
  is_platform   BOOLEAN     NOT NULL DEFAULT false,     -- true only for Researchvy itself
  created_by    UUID        REFERENCES users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS organizations_one_platform
  ON organizations (is_platform) WHERE is_platform;
CREATE INDEX IF NOT EXISTS organizations_status_idx ON organizations (status);
CREATE INDEX IF NOT EXISTS organizations_created_by_idx ON organizations (created_by);

-- ── Memberships ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS organization_members (
  org_id     UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id    UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT        NOT NULL DEFAULT 'member'
             CHECK (role IN ('member','instructor','admin','owner')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id, user_id)
);
CREATE INDEX IF NOT EXISTS organization_members_user_idx ON organization_members (user_id);

-- ── RLS ───────────────────────────────────────────────────────────────────────
ALTER TABLE organizations        ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;

-- Anyone can see ACTIVE orgs (public profile). contact_email is never selected
-- by public API routes. Members can also see their own org in any status.
DROP POLICY IF EXISTS "orgs_public_read_active" ON organizations;
CREATE POLICY "orgs_public_read_active"
  ON organizations FOR SELECT
  USING (status = 'active');

DROP POLICY IF EXISTS "orgs_member_read" ON organizations;
CREATE POLICY "orgs_member_read"
  ON organizations FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM organization_members m
    WHERE m.org_id = organizations.id AND m.user_id = auth.uid()
  ));

-- Users see only their own membership rows. All writes use the service role.
DROP POLICY IF EXISTS "org_members_self_read" ON organization_members;
CREATE POLICY "org_members_self_read"
  ON organization_members FOR SELECT
  USING (user_id = auth.uid());

-- ── Researchvy as the first tenant ────────────────────────────────────────────
INSERT INTO organizations (slug, name, type, description, website_url, status, is_platform)
VALUES (
  'researchvy', 'Researchvy', 'institution',
  'Scholarly visibility and research intelligence platform.',
  'https://researchvy.com', 'active', true
)
ON CONFLICT (slug) DO NOTHING;

-- Existing platform admins become owners of the Researchvy org.
INSERT INTO organization_members (org_id, user_id, role)
SELECT o.id, u.id, 'owner'
FROM organizations o
JOIN users u ON u.role = 'admin'
WHERE o.is_platform
ON CONFLICT DO NOTHING;

-- ── Tenant column on content tables (nullable, backfilled) ────────────────────
DO $$
DECLARE
  t TEXT;
  platform UUID;
BEGIN
  SELECT id INTO platform FROM organizations WHERE is_platform;
  FOREACH t IN ARRAY ARRAY['events','research_opportunities','courses','orders']
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format(
        'ALTER TABLE %I ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES organizations(id) ON DELETE SET NULL', t);
      EXECUTE format('UPDATE %I SET org_id = $1 WHERE org_id IS NULL', t) USING platform;
      EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I (org_id)', t || '_org_id_idx', t);
    END IF;
  END LOOP;
END $$;
