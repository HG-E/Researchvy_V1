import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/auth/supabase";
import { checkRateLimit, getRateLimitKey } from "@/lib/rate-limit";
import { evaluateReferral, REJECTION_MESSAGE } from "@/lib/referral/server";
import { isEarlyBird, resolveAmount } from "@/lib/orders";

export const dynamic = "force-dynamic";

/**
 * Checkout preview: "would this code work for me, and what would I pay?"
 * Price comes from the server's own price table (bundle/module/currency are
 * only selectors) so the preview can never disagree with the real order.
 * Requires sign-in and is rate-limited so codes can't be guessed at scale.
 */
export async function POST(request: NextRequest) {
  const user = await getServerUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { allowed } = await checkRateLimit(getRateLimitKey(request, "ref-validate"), 15, 10 * 60 * 1000);
  if (!allowed) return NextResponse.json({ error: "Too many attempts. Please wait a few minutes." }, { status: 429 });

  const body = await request.json().catch(() => ({})) as {
    code?: unknown; bundleId?: unknown; moduleId?: unknown; currency?: unknown; phone?: unknown;
  };
  if (typeof body.bundleId !== "string" || (body.currency !== "ngn" && body.currency !== "usd")) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const listAmount = resolveAmount(
    body.bundleId,
    typeof body.moduleId === "string" ? body.moduleId : null,
    body.currency,
    isEarlyBird(),
  );
  if (!listAmount) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const decision = await evaluateReferral({
    rawCode: body.code,
    user: { id: user.id, email: user.email ?? "", phone: typeof body.phone === "string" ? body.phone : null },
    listAmount,
  });

  if (decision.status === "applied") {
    return NextResponse.json({ ok: true, discount: decision.discount, amount: decision.amount, listAmount });
  }
  if (decision.status === "rejected") {
    return NextResponse.json({ ok: false, error: REJECTION_MESSAGE[decision.reason] });
  }
  return NextResponse.json({ ok: false, error: REJECTION_MESSAGE.invalid });
}
