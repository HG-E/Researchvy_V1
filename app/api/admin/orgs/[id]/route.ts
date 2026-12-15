import { NextRequest, NextResponse } from "next/server";
import { getServerUser, createSupabaseAdminClient } from "@/lib/auth/supabase";
import { requireRole } from "@/lib/auth/permissions";
import { ORG_STATUSES, type OrgStatus } from "@/lib/orgs";

/** PATCH /api/admin/orgs/:id — platform admin approves / suspends an organization. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getServerUser();
  if (!user || !(await requireRole(user.id, "admin")).allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  let status: string | undefined;
  try { ({ status } = (await req.json()) as { status?: string }); } catch { /* handled below */ }
  if (!status || !ORG_STATUSES.includes(status as OrgStatus)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: org } = await admin.from("organizations").select("is_platform").eq("id", id).maybeSingle();
  if (!org) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (org.is_platform && status !== "active") {
    return NextResponse.json({ error: "The platform organization cannot be suspended." }, { status: 400 });
  }

  const { error } = await admin
    .from("organizations")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) {
    console.error("[admin/orgs] PATCH", error.message);
    return NextResponse.json({ error: "Failed to update organization" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
