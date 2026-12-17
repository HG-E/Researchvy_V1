import { NextResponse } from "next/server";
import { getServerUser } from "@/lib/auth/supabase";
import { getReferralSummary } from "@/lib/referral/server";
import { REFERRAL } from "@/constants/referral";

export const dynamic = "force-dynamic";

/** The signed-in user's referral link, stats and history (referee emails masked). */
export async function GET() {
  const user = await getServerUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const summary = await getReferralSummary(user.id);
  if (!summary) {
    // Programme not switched on yet (migration pending) or code deactivated.
    return NextResponse.json({ available: false });
  }
  return NextResponse.json({
    available: true,
    ...summary,
    terms: {
      refereeDiscountPct:    REFERRAL.refereeDiscountPct,
      referrerCommissionPct: REFERRAL.referrerCommissionPct,
    },
  });
}
