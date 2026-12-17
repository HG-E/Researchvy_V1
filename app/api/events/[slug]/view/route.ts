import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/auth/supabase";
import { checkRateLimit, getRateLimitKey } from "@/lib/rate-limit";

// View counter. Event pages are statically cached, so counting during server
// render would only count cache regenerations; the browser reports the view instead.
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { allowed } = await checkRateLimit(getRateLimitKey(req, "event-view"), 60, 60 * 60 * 1000);
  if (!allowed) return NextResponse.json({ ok: false }, { status: 429 });

  const { slug } = await params;
  const admin = createSupabaseAdminClient();
  const { data } = await admin.from("events").select("id, views_count").eq("slug", slug).in("status", ["published", "featured"]).maybeSingle();
  if (data) await admin.from("events").update({ views_count: (data.views_count ?? 0) + 1 }).eq("id", data.id);
  return NextResponse.json({ ok: true });
}
