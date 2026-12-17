import { NextRequest, NextResponse } from "next/server";
import { getServerUser, createSupabaseAdminClient } from "@/lib/auth/supabase";

// Per-user state for a (statically cached) event page: saved? registered?
export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const noStore = { "Cache-Control": "private, no-store" };
  const user = await getServerUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401, headers: noStore });

  const { slug } = await params;
  const admin = createSupabaseAdminClient();
  const { data: ev } = await admin.from("events").select("id").eq("slug", slug).maybeSingle();
  if (!ev) return NextResponse.json({ saved: false, status: null }, { headers: noStore });

  const [save, reg] = await Promise.all([
    admin.from("event_saves").select("event_id").eq("event_id", ev.id).eq("user_id", user.id).maybeSingle(),
    admin.from("event_registrations").select("status").eq("event_id", ev.id).eq("user_id", user.id).maybeSingle(),
  ]);
  return NextResponse.json({ saved: !!save.data, status: reg.data?.status ?? null }, { headers: noStore });
}
