import { NextRequest, NextResponse } from "next/server";
import { getServerUser, createSupabaseAdminClient } from "@/lib/auth/supabase";

// Per-user state for a (statically cached) opportunity page: saved?
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const noStore = { "Cache-Control": "private, no-store" };
  const user = await getServerUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401, headers: noStore });

  const { id } = await params;
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("opportunity_saves").select("opportunity_id")
    .eq("opportunity_id", id).eq("user_id", user.id).maybeSingle();
  return NextResponse.json({ saved: !!data }, { headers: noStore });
}
