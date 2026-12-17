import { NextResponse } from "next/server";
import { getServerUser, createSupabaseAdminClient } from "@/lib/auth/supabase";

// Tells the (statically cached) public header who is signed in.
// Public pages must stay cacheable on the CDN, so the per-user bit is fetched
// from here by the browser instead of being read during server rendering.
export async function GET() {
  const noStore = { "Cache-Control": "private, no-store" };
  try {
    const user = await getServerUser();
    if (!user) return NextResponse.json({ user: null }, { headers: noStore });

    const admin = createSupabaseAdminClient();
    const { data: profile } = await admin
      .from("users")
      .select("full_name, avatar_url, role")
      .eq("id", user.id)
      .maybeSingle();

    return NextResponse.json(
      {
        user: {
          id:         user.id,
          name:       profile?.full_name || (user.user_metadata?.full_name as string | undefined) || null,
          email:      user.email ?? "",
          role:       profile?.role ?? "user",
          avatar_url: profile?.avatar_url ?? (user.user_metadata?.avatar_url as string | undefined) ?? null,
        },
      },
      { headers: noStore }
    );
  } catch {
    return NextResponse.json({ user: null }, { headers: noStore });
  }
}
