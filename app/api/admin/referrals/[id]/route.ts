import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient, getServerUser } from "@/lib/auth/supabase";
import { requireRole } from "@/lib/auth/permissions";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Admin: mark a referral reward as paid, or void it (e.g. the referee was
 * refunded, or the signup looks fraudulent).
 *
 * Transitions are atomic: the UPDATE only matches the status we expect, so two
 * admins clicking at once, or a double-click, can never pay a reward twice.
 *   pending -> paid
 *   pending -> void
 *   paid    -> void   (clawback record; money movement is handled off-platform)
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const caller = await getServerUser();
  if (!caller) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { allowed } = await requireRole(caller.id, "admin");
  if (!allowed) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => ({})) as { action?: unknown; reason?: unknown };
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 300) : "";

  const admin = createSupabaseAdminClient();

  if (body.action === "paid") {
    const { data, error } = await admin
      .from("referrals")
      .update({ status: "paid", paid_at: new Date().toISOString() })
      .eq("id", id).eq("status", "pending")
      .select("id");
    if (error) return NextResponse.json({ error: "Update failed" }, { status: 500 });
    if (!data?.length) return NextResponse.json({ error: "Only a pending reward can be marked paid" }, { status: 409 });
    return NextResponse.json({ success: true, status: "paid" });
  }

  if (body.action === "void") {
    if (!reason) return NextResponse.json({ error: "A reason is required to void a reward" }, { status: 400 });
    const { data, error } = await admin
      .from("referrals")
      .update({ status: "void", void_reason: reason })
      .eq("id", id).in("status", ["pending", "paid"])
      .select("id");
    if (error) return NextResponse.json({ error: "Update failed" }, { status: 500 });
    if (!data?.length) return NextResponse.json({ error: "This reward is already void" }, { status: 409 });
    return NextResponse.json({ success: true, status: "void" });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
