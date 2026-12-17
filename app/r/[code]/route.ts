import { NextRequest, NextResponse } from "next/server";
import { REFERRAL } from "@/constants/referral";
import { normalizeCode, safeInternalPath } from "@/lib/referral/core";

/**
 * Referral entry point: researchvy.com/r/ABCD2345[?to=/some/page]
 *
 * - Stores the code in a first-party cookie so it survives signup (including
 *   OAuth round-trips) until checkout, where the SERVER validates it.
 * - Deliberately NOT rate-limited: setting a cookie is idempotent and harmless, and
 *   attribution must keep working even if the rate-limit store (Redis) is down.
 * - Behaves identically for real and fake codes, so it can't be used to probe
 *   which codes exist. Validity is only ever checked at checkout.
 * - `to` is restricted to same-site paths (no open redirect).
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code: raw } = await params;
  const dest = safeInternalPath(request.nextUrl.searchParams.get("to"), "/");
  const res = NextResponse.redirect(new URL(dest, request.nextUrl.origin), 302);
  res.headers.set("Cache-Control", "no-store");

  const code = normalizeCode(raw);
  if (!code) return res;

  res.cookies.set(REFERRAL.cookieName, code, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: REFERRAL.cookieDays * 24 * 60 * 60,
  });
  return res;
}
