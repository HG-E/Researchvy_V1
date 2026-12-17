import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient, getServerUser } from "@/lib/auth/supabase";
import { requireRole } from "@/lib/auth/permissions";
import { sendEventApproved, sendEventRejected } from "@/lib/email/index";
import { reviewTransition, type ReviewAction } from "@/lib/events/review";

// PATCH /api/admin/events/[id]/review — admin review actions
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const user = await getServerUser();
  if (!user) return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  const { allowed } = await requireRole(user.id, "admin");
  if (!allowed) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  let body: { action?: unknown; note?: unknown };
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Invalid JSON." }, { status: 400 }); }

  const action = body.action as ReviewAction;
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 1000) : "";

  const admin = createSupabaseAdminClient();
  const { data: event } = await admin
    .from("events")
    .select("id,title,slug,status,submitted_by")
    .eq("id", id)
    .single();
  if (!event) return NextResponse.json({ error: "Event not found." }, { status: 404 });

  const move = reviewTransition(action, event.status);
  if (!move.ok) return NextResponse.json({ error: move.error }, { status: move.code });

  // `.eq("status", …)` makes this a compare-and-set: two admins clicking at once
  // can't both act (and can't send two emails).
  const { data, error } = await admin
    .from("events")
    .update({
      status: move.status,
      is_featured: move.status === "featured",
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
      ...(note ? { review_note: note } : {}),
    })
    .eq("id", id)
    .eq("status", event.status)
    .select("id,slug,status")
    .maybeSingle();

  if (error) { console.error("[admin/events/review] PATCH", error.message); return NextResponse.json({ error: "Failed to update event status" }, { status: 500 }); }
  if (!data) return NextResponse.json({ error: "This event was just changed by someone else. Refresh and try again." }, { status: 409 });

  // Notify the submitter of approval or rejection
  if (event.submitted_by && (action === "publish" || action === "reject")) {
    const { data: submitter } = await admin
      .from("users").select("email,full_name").eq("id", event.submitted_by).single();
    if (submitter?.email) {
      const send = action === "publish"
        ? sendEventApproved(submitter.email, submitter.full_name, event.title, event.slug)
        : sendEventRejected(submitter.email, submitter.full_name, event.title, note);
      await send.catch(() => {});
    }
  }

  // Tell everyone who registered or saved it that it's off
  if (action === "cancel") {
    const [regs, saves] = await Promise.all([
      admin.from("event_registrations").select("user_id").eq("event_id", id).in("status", ["registered", "waitlisted"]),
      admin.from("event_saves").select("user_id").eq("event_id", id),
    ]);
    const ids = [...new Set([...(regs.data ?? []), ...(saves.data ?? [])].map((r) => r.user_id).filter(Boolean))];
    const rows = ids.map((user_id) => ({
      user_id, type: "system",
      title: `Cancelled: ${event.title}`,
      body: "This event has been cancelled. Check with the organiser for details.",
      href: `/events`,
      read: false,
    }));
    for (let i = 0; i < rows.length; i += 500) {
      const { error: nErr } = await admin.from("notifications").insert(rows.slice(i, i + 500));
      if (nErr) console.error("[admin/events/review] notify", nErr.message);
    }
  }

  return NextResponse.json({ data });
}
