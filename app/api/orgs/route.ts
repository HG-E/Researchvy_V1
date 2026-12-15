import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient, getServerUser } from "@/lib/auth/supabase";
import { checkRateLimit, getRateLimitKey } from "@/lib/rate-limit";
import { getMyOrgs, validateOrgInput, MAX_ORGS_PER_USER, PUBLIC_ORG_COLUMNS } from "@/lib/orgs";

/** GET /api/orgs — organizations the signed-in user belongs to. */
export async function GET() {
  const user = await getServerUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ organizations: await getMyOrgs(user.id) });
}

/** POST /api/orgs — create an organization. It starts `pending` until a platform admin approves it. */
export async function POST(req: NextRequest) {
  const user = await getServerUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { allowed } = await checkRateLimit(getRateLimitKey(req, "org-create"), 5, 60 * 60 * 1000);
  if (!allowed) return NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429 });

  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const parsed = validateOrgInput(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const input = parsed.value;

  try {
    const admin = createSupabaseAdminClient();

    const { count } = await admin
      .from("organizations")
      .select("id", { count: "exact", head: true })
      .eq("created_by", user.id);
    if ((count ?? 0) >= MAX_ORGS_PER_USER) {
      return NextResponse.json({ error: `You can create up to ${MAX_ORGS_PER_USER} organizations.` }, { status: 403 });
    }

    const { data: org, error } = await admin
      .from("organizations")
      .insert({ ...input, status: "pending", is_platform: false, created_by: user.id })
      .select(PUBLIC_ORG_COLUMNS)
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ error: "That handle is already taken." }, { status: 409 });
      }
      console.error("[orgs] insert", error.message);
      return NextResponse.json({ error: "Could not create organization." }, { status: 500 });
    }

    const { error: memberErr } = await admin
      .from("organization_members")
      .insert({ org_id: org.id, user_id: user.id, role: "owner" });
    if (memberErr) {
      console.error("[orgs] member insert", memberErr.message);
      await admin.from("organizations").delete().eq("id", org.id); // don't leave an ownerless org
      return NextResponse.json({ error: "Could not create organization." }, { status: 500 });
    }

    return NextResponse.json({ organization: { ...org, role: "owner" } }, { status: 201 });
  } catch (e) {
    console.error("[orgs] POST", e);
    return NextResponse.json({ error: "Could not create organization." }, { status: 500 });
  }
}
