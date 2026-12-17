import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient, getServerUser } from "@/lib/auth/supabase";
import { sendEventSubmitted } from "@/lib/email/index";
import { checkRateLimit, getRateLimitKey } from "@/lib/rate-limit";
import { validateEventInput, eventSlugBase, safeSearchTerm } from "@/lib/events/validate";
import { uniqueEventSlug } from "@/lib/events/slug";
import { requireOrgRole } from "@/lib/orgs";

const intParam = (v: string | null, fallback: number, max: number) => {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : fallback;
};

// GET /api/events — public listing (published + featured only)
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const type      = searchParams.get("type") ?? "";
  const format    = searchParams.get("format") ?? "";
  const audience  = searchParams.get("audience") ?? "";
  const upcoming  = searchParams.get("upcoming") === "true";
  const search    = safeSearchTerm(searchParams.get("search"));
  const limit     = Math.max(1, intParam(searchParams.get("limit"), 50, 100));
  const offset    = intParam(searchParams.get("offset"), 0, 10_000);

  const admin = createSupabaseAdminClient();
  let query = admin
    .from("events")
    .select("id,title,slug,short_description,event_type,format,location,timezone,created_at,start_date,end_date,registration_deadline,featured_image,is_free,fee_amount,fee_currency,organizer_name,organizer_type,target_audience,disciplines,tags,status,is_featured,views_count,call_for_papers_deadline,capacity")
    .in("status", ["published", "featured"])
    .order("is_featured", { ascending: false })
    .order("start_date", { ascending: true })
    .range(offset, offset + limit - 1);

  if (type)     query = query.eq("event_type", type);
  if (format)   query = query.eq("format", format);
  if (audience) query = query.eq("target_audience", audience);
  if (upcoming) query = query.gte("start_date", new Date().toISOString());
  if (search)   query = query.ilike("title", `%${search}%`);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "Failed to load events." }, { status: 500 });
  return NextResponse.json({ data });
}

// POST /api/events — authenticated event submission (always starts `pending`)
export async function POST(req: NextRequest) {
  const user = await getServerUser();
  if (!user) return NextResponse.json({ error: "Sign in to submit an event." }, { status: 401 });

  // Keyed by account, so colleagues behind one university IP don't block each other.
  const { allowed } = await checkRateLimit(`event-submit:${user.id}`, 10, 60 * 60 * 1000);
  const ip = await checkRateLimit(getRateLimitKey(req, "event-submit-ip"), 60, 60 * 60 * 1000);
  if (!allowed || !ip.allowed) {
    return NextResponse.json({ error: "Too many submissions. Please try again later." }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }

  const parsed = validateEventInput(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 422 });

  // Optional: post on behalf of an organization the user can publish for.
  const orgId = typeof body?.org_id === "string" && body.org_id ? body.org_id : null;
  if (orgId && !(await requireOrgRole(user.id, orgId, "instructor"))) {
    return NextResponse.json({ error: "You can't post events for that organization." }, { status: 403 });
  }

  const admin = createSupabaseAdminClient();
  const row = parsed.value;
  const slug = await uniqueEventSlug(admin, eventSlugBase(row.title as string));

  const { data, error } = await admin
    .from("events")
    .insert({
      ...row,
      ...(orgId ? { org_id: orgId } : {}),
      slug,
      status:       "pending",
      is_featured:  false,
      submitted_by: user.id,
    })
    .select("id,slug,title")
    .single();

  if (error) {
    console.error("[events] POST", error.message);
    return NextResponse.json({ error: "Submission failed. Please try again." }, { status: 500 });
  }

  // Confirmation email (fire-and-forget)
  if (user.email) {
    const firstName = user.user_metadata?.full_name?.split(" ")[0] ?? user.email.split("@")[0];
    sendEventSubmitted(user.email, firstName, row.title as string).catch(() => {});
  }

  return NextResponse.json({ data }, { status: 201 });
}
