import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { createSupabaseAdminClient, getServerUser } from "@/lib/auth/supabase";
import { checkRateLimit, getRateLimitKey } from "@/lib/rate-limit";
import { isMissingSchema, getOrCreateCode } from "@/lib/referral/server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Opt-in: turn a completed scorecard into a public, shareable result link.
 *
 * Security notes:
 *  - The lead id (a secret held by the person who took the test) is never put in
 *    the public URL. A separate random token is, because the lead id can also
 *    attach an email to the lead.
 *  - The public page exposes score/tier/dimension bars only: no name, email or answers.
 *  - Idempotent: calling again returns the same token.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { allowed } = await checkRateLimit(getRateLimitKey(request, "scorecard-share"), 20, 60 * 60 * 1000);
  if (!allowed) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

  const admin = createSupabaseAdminClient();
  const { data: lead, error } = await admin
    .from("visibility_scorecard_leads").select("id,share_token").eq("id", id).maybeSingle();

  if (error) {
    if (isMissingSchema(error)) return NextResponse.json({ error: "Sharing isn't available yet" }, { status: 503 });
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
  if (!lead) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://researchvy.com").replace(/\/$/, "");
  if (lead.share_token) return NextResponse.json({ token: lead.share_token, url: `${site}/s/${lead.share_token}` });

  const user = await getServerUser(); // optional: lets the share link credit the sharer's referral code
  if (user) await getOrCreateCode(user.id); // make sure the sharer has a code to be credited
  const token = randomBytes(16).toString("base64url"); // 22 chars, 128 bits

  // Conditional update: if two requests race, only one token is ever stored.
  const { data: updated, error: upErr } = await admin
    .from("visibility_scorecard_leads")
    .update({ share_token: token, shared_at: new Date().toISOString(), share_user_id: user?.id ?? null })
    .eq("id", id).is("share_token", null)
    .select("share_token");
  if (upErr) return NextResponse.json({ error: "Server error" }, { status: 500 });

  let finalToken = updated?.[0]?.share_token as string | undefined;
  if (!finalToken) {
    const { data: again } = await admin
      .from("visibility_scorecard_leads").select("share_token").eq("id", id).maybeSingle();
    finalToken = again?.share_token ?? undefined;
  }
  if (!finalToken) return NextResponse.json({ error: "Server error" }, { status: 500 });
  return NextResponse.json({ token: finalToken, url: `${site}/s/${finalToken}` });
}
