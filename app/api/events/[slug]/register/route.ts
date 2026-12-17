import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient, getServerUser } from "@/lib/auth/supabase";
import { sendRSVPConfirmation } from "@/lib/email";
import { checkRateLimit } from "@/lib/rate-limit";
import { registerForEvent, cancelRegistration } from "@/lib/events/registration";

// POST /api/events/[slug]/register — RSVP to an internal event
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const user = await getServerUser();
  if (!user) return NextResponse.json({ error: "Sign in to register." }, { status: 401 });

  // Keyed by account: a whole campus often shares one public IP.
  const { allowed } = await checkRateLimit(`event-register:${user.id}`, 20, 60 * 60 * 1000);
  if (!allowed) return NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429 });

  const admin = createSupabaseAdminClient();

  const { data: event, error: evErr } = await admin
    .from("events")
    .select("id,title,registration_type,capacity,status,registration_deadline,start_date,end_date")
    .eq("slug", slug)
    .in("status", ["published", "featured"])
    .single();

  if (evErr || !event) return NextResponse.json({ error: "Event not found." }, { status: 404 });
  if (event.registration_type !== "internal")
    return NextResponse.json({ error: "This event uses external registration." }, { status: 400 });

  const now = new Date();
  if (new Date(event.end_date ?? event.start_date) < now)
    return NextResponse.json({ error: "This event has already taken place." }, { status: 400 });
  if (event.registration_deadline && new Date(event.registration_deadline) < now)
    return NextResponse.json({ error: "Registration deadline has passed." }, { status: 400 });

  const result = await registerForEvent(admin, event.id, user.id, event.capacity);
  if (!result) return NextResponse.json({ error: "Registration failed. Please try again." }, { status: 500 });

  // Fire-and-forget confirmation email (only when something actually changed)
  if (user.email && result.changed) {
    const { data: userRow } = await admin.from("users").select("full_name").eq("id", user.id).single();
    const fullName  = (userRow?.full_name as string | null) ?? (user.user_metadata?.full_name as string | null) ?? "";
    const firstName = fullName.split(" ")[0] || "Researcher";
    sendRSVPConfirmation(user.email, firstName, event.title as string, slug, result.status === "waitlisted")
      .catch(() => {});
  }

  return NextResponse.json({ data: { id: result.id, status: result.status } });
}

// DELETE /api/events/[slug]/register — cancel RSVP
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const user = await getServerUser();
  if (!user) return NextResponse.json({ error: "Unauthorised." }, { status: 401 });

  const admin = createSupabaseAdminClient();

  const { data: event } = await admin.from("events").select("id,title").eq("slug", slug).single();
  if (!event) return NextResponse.json({ error: "Event not found." }, { status: 404 });

  const result = await cancelRegistration(admin, event.id, user.id);
  if (!result.ok) return NextResponse.json({ error: "Failed to cancel registration." }, { status: 500 });

  if (result.promotedUserId) {
    await admin.from("notifications").insert({
      user_id: result.promotedUserId,
      type:    "system",
      title:   `A place opened up: ${event.title}`,
      body:    "You've been moved from the waitlist and are now registered.",
      href:    `/events/${slug}`,
      read:    false,
    });
  }

  return NextResponse.json({ data: { cancelled: true } });
}
