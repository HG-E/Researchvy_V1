import { createSupabaseAdminClient } from "@/lib/auth/supabase";

export const SHARE_TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;

export const TIER_LABEL: Record<string, { label: string; color: string }> = {
  leader:           { label: "Visibility Leader", color: "#10B981" },
  emerging:         { label: "Emerging",          color: "#F59E0B" },
  significant_gaps: { label: "Significant Gaps",  color: "#F97316" },
  invisible:        { label: "Invisible",         color: "#EF4444" },
};

export const DIMENSION_LABEL: Record<string, string> = {
  identity:        "Scholar Identity",
  discoverability: "Discoverability",
  citationhealth:  "Citation Health",
  communication:   "Communication",
};

export interface SharedResult {
  score: number;
  tier: string;
  dimensions: Array<{ id: string; label: string; score: number; max: number }>;
  /** Referral code of the person who shared (if they were signed in), for attribution. */
  sharerCode: string | null;
}

/**
 * Public view of a shared scorecard result. Returns ONLY non-identifying data:
 * no name, email, answers or lead id. Null for unknown/malformed tokens.
 */
export async function getSharedResult(token: string): Promise<SharedResult | null> {
  if (!SHARE_TOKEN_RE.test(token)) return null;
  try {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("visibility_scorecard_leads")
      .select("total_score,tier,dimension_scores,share_user_id")
      .eq("share_token", token)
      .maybeSingle();
    if (error || !data) return null;

    const dims = (data.dimension_scores ?? {}) as Record<string, { score: number; maxPoints: number }>;
    let sharerCode: string | null = null;
    if (data.share_user_id) {
      const { data: rc } = await admin
        .from("referral_codes").select("code").eq("user_id", data.share_user_id).eq("active", true).maybeSingle();
      sharerCode = rc?.code ?? null;
    }
    return {
      score: data.total_score as number,
      tier: data.tier as string,
      dimensions: Object.entries(dims)
        .filter(([id]) => id in DIMENSION_LABEL)
        .map(([id, v]) => ({ id, label: DIMENSION_LABEL[id], score: v.score, max: v.maxPoints })),
      sharerCode,
    };
  } catch {
    return null;
  }
}
