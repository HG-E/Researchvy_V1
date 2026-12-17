import { cleanHttpUrl } from "@/lib/events/validate";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient, getServerUser } from "@/lib/auth/supabase";
import { requireRole } from "@/lib/auth/permissions";

async function isAdmin(callerId: string): Promise<boolean> {
  const { allowed } = await requireRole(callerId, "admin");
  return allowed;
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const caller = await getServerUser();
  if (!caller) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await isAdmin(caller.id))) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const raw     = await request.json().catch(() => ({})) as Record<string, unknown>;
  const ALLOWED = ["title","body","category","target_level","apply_url","deadline","is_published","is_featured","funder","value","currency","submission_status","review_note"];
  const updateData = Object.fromEntries(Object.entries(raw).filter(([k]) => ALLOWED.includes(k)));
  if (!Object.keys(updateData).length) return NextResponse.json({ error: "No valid fields provided" }, { status: 400 });
  const admin = createSupabaseAdminClient();
  if ("apply_url" in updateData && !cleanHttpUrl(updateData.apply_url)) {
    return NextResponse.json({ error: "apply_url must be a valid http(s) link" }, { status: 400 });
  }
  const { error } = await admin.from("research_opportunities").update(updateData).eq("id", id);
  if (error) { console.error("[admin/opportunities] PATCH", error.message); return NextResponse.json({ error: "Failed to update opportunity" }, { status: 500 }); }
  return NextResponse.json({ success: true });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const caller = await getServerUser();
  if (!caller) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await isAdmin(caller.id))) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("research_opportunities").delete().eq("id", id);
  if (error) { console.error("[admin/opportunities] DELETE", error.message); return NextResponse.json({ error: "Failed to delete opportunity" }, { status: 500 }); }
  return NextResponse.json({ success: true });
}
