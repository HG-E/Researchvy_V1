import { createSupabaseAdminClient } from "@/lib/auth/supabase";

// ── Types & constants ────────────────────────────────────────────────────────

export const ORG_TYPES    = ["individual", "institution"] as const;
export const ORG_STATUSES = ["pending", "active", "suspended"] as const;
/** Ascending privilege: index = level. */
export const ORG_ROLES    = ["member", "instructor", "admin", "owner"] as const;

export type OrgType   = (typeof ORG_TYPES)[number];
export type OrgStatus = (typeof ORG_STATUSES)[number];
export type OrgRole   = (typeof ORG_ROLES)[number];

export interface Organization {
  id:          string;
  slug:        string;
  name:        string;
  type:        OrgType;
  description: string | null;
  website_url: string | null;
  logo_url:    string | null;
  country:     string | null;
  brand:       Record<string, unknown>;
  status:      OrgStatus;
  is_platform: boolean;
  created_at:  string;
}

/** Columns safe to return publicly (no contact_email, no created_by). */
export const PUBLIC_ORG_COLUMNS =
  "id, slug, name, type, description, website_url, logo_url, country, brand, status, is_platform, created_at";

/** Max organizations a single user may create (abuse guard, free-tier friendly). */
export const MAX_ORGS_PER_USER = 5;

/** Slugs that would collide with app routes or look official. */
const RESERVED_SLUGS = new Set([
  "admin", "api", "app", "auth", "dashboard", "o", "org", "orgs", "researchvy",
  "support", "help", "billing", "settings", "signin", "signup", "root", "www",
  "clinics", "events", "academy", "insights", "opportunities", "about", "contact",
]);

export const SLUG_RE  = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const EMAIL_RE = /^[^\s@?]+@[^\s@?]+\.[^\s@?]+$/;

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug);
}

// ── Validation ───────────────────────────────────────────────────────────────

export interface OrgInput {
  name:          string;
  slug:          string;
  type:          OrgType;
  description:   string | null;
  website_url:   string | null;
  country:       string | null;
  contact_email: string | null;
}

const oneLine = (s: unknown, max: number) =>
  typeof s === "string" ? s.replace(/[\r\n]+/g, " ").trim().slice(0, max) : "";

export function validateOrgInput(
  body: unknown,
): { ok: true; value: OrgInput } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;

  const name = oneLine(b.name, 120);
  if (name.length < 2) return { ok: false, error: "Please enter a name (at least 2 characters)." };

  const slug = oneLine(b.slug, 40).toLowerCase() || slugify(name);
  if (!SLUG_RE.test(slug)) {
    return { ok: false, error: "Handle must be 3–40 characters: lowercase letters, numbers and hyphens." };
  }
  if (isReservedSlug(slug)) return { ok: false, error: "That handle is reserved. Please choose another." };

  const type = b.type;
  if (!ORG_TYPES.includes(type as OrgType)) return { ok: false, error: "Choose individual or institution." };

  const description = typeof b.description === "string" ? b.description.trim().slice(0, 2000) : "";

  let website_url: string | null = null;
  const rawUrl = oneLine(b.website_url, 300);
  if (rawUrl) {
    try {
      const u = new URL(rawUrl);
      if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("protocol");
      website_url = u.toString();
    } catch {
      return { ok: false, error: "Website must be a valid http(s) URL." };
    }
  }

  const contact = oneLine(b.contact_email, 200).toLowerCase();
  if (contact && !EMAIL_RE.test(contact)) return { ok: false, error: "Please enter a valid contact email." };

  return {
    ok: true,
    value: {
      name,
      slug,
      type: type as OrgType,
      description:   description || null,
      website_url,
      country:       oneLine(b.country, 80) || null,
      contact_email: contact || null,
    },
  };
}

// ── Queries (server-only; service role) ──────────────────────────────────────

export interface MyOrg extends Organization { role: OrgRole }

export async function getMyOrgs(userId: string): Promise<MyOrg[]> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("organization_members")
    .select(`role, organizations (${PUBLIC_ORG_COLUMNS})`)
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  if (error || !data) return [];
  return data.flatMap((row) => {
    const o = (Array.isArray(row.organizations) ? row.organizations[0] : row.organizations) as Organization | null;
    return o ? [{ ...o, role: row.role as OrgRole }] : [];
  });
}

export async function getActiveOrgBySlug(slug: string): Promise<Organization | null> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("organizations")
    .select(PUBLIC_ORG_COLUMNS)
    .eq("slug", slug)
    .eq("status", "active")
    .maybeSingle();
  return (data as Organization | null) ?? null;
}

export async function getOrgRole(userId: string, orgId: string): Promise<OrgRole | null> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("organization_members")
    .select("role")
    .eq("org_id", orgId)
    .eq("user_id", userId)
    .maybeSingle();
  return (data?.role as OrgRole | undefined) ?? null;
}

export function orgRoleAtLeast(role: OrgRole | null, min: OrgRole): boolean {
  return role !== null && ORG_ROLES.indexOf(role) >= ORG_ROLES.indexOf(min);
}

/** Server-side guard for org-scoped actions: member must hold `min` role in an ACTIVE org. */
export async function requireOrgRole(
  userId: string,
  orgId: string,
  min: OrgRole,
): Promise<boolean> {
  const admin = createSupabaseAdminClient();
  const { data: org } = await admin.from("organizations").select("status").eq("id", orgId).maybeSingle();
  if (!org || org.status !== "active") return false;
  return orgRoleAtLeast(await getOrgRole(userId, orgId), min);
}
