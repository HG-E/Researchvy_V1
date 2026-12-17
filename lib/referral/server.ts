/**
 * Referral service — server only (uses the service-role client).
 *
 * Design rules:
 *  1. The server is the only authority on money. Discounts and commissions are
 *     computed here from constants/referral.ts, never from client input.
 *  2. Rewards are earned only when an admin CONFIRMS payment, and are
 *     idempotent (DB unique indexes: one per order, one per referee).
 *  3. Failure-safe: if migration 034 has not been applied, every function here
 *     degrades to "referrals unavailable" and checkout keeps working untouched.
 */
import { randomInt } from "node:crypto";
import { NO_PAYOUT_REASON } from "@/constants/referral";
import { createSupabaseAdminClient } from "@/lib/auth/supabase";
import {
  applyDiscount, commissionFor, generateCode, isSelfReferral,
  maskEmail, normalizeCode,
} from "./core";

type PgError = { code?: string; message?: string } | null | undefined;

/** True when the error means "table/column not there yet" (migration 034 pending). */
export function isMissingSchema(error: PgError): boolean {
  if (!error) return false;
  const code = error.code ?? "";
  const msg = (error.message ?? "").toLowerCase();
  return (
    ["42P01", "42703", "PGRST200", "PGRST204", "PGRST205"].includes(code) ||
    msg.includes("does not exist") ||
    msg.includes("schema cache")
  );
}

const isUniqueViolation = (e: PgError) => e?.code === "23505";

// ── Codes ────────────────────────────────────────────────────────────────────

export interface CodeRecord { id: string; userId: string; code: string }

/** Get the user's code, creating one on first use. Null if referrals unavailable. */
export async function getOrCreateCode(userId: string): Promise<CodeRecord | null> {
  const admin = createSupabaseAdminClient();

  const read = async () =>
    admin.from("referral_codes").select("id,user_id,code,active").eq("user_id", userId).maybeSingle();

  const first = await read();
  if (first.error) {
    if (!isMissingSchema(first.error)) console.error("[referral] read code:", first.error.message);
    return null;
  }
  if (first.data) {
    if (!first.data.active) return null; // deactivated by an admin: do not mint a replacement
    return { id: first.data.id, userId, code: first.data.code };
  }

  // Random codes can collide (rarely): retry a few times, and treat losing a
  // race to our own parallel request (unique user_id) as success.
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = generateCode((n) => randomInt(n));
    const ins = await admin
      .from("referral_codes")
      .insert({ user_id: userId, code })
      .select("id,user_id,code")
      .single();
    if (!ins.error && ins.data) return { id: ins.data.id, userId, code: ins.data.code };
    if (isUniqueViolation(ins.error)) {
      const again = await read();
      if (again.data?.active) return { id: again.data.id, userId, code: again.data.code };
      continue; // code collision → new code
    }
    console.error("[referral] create code:", ins.error?.message);
    return null;
  }
  return null;
}

/** Look up an ACTIVE code from raw (untrusted) input. */
export async function lookupCode(raw: unknown): Promise<CodeRecord | null> {
  const code = normalizeCode(raw);
  if (!code) return null; // wrong shape never reaches the database
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("referral_codes")
    .select("id,user_id,code")
    .eq("code", code)
    .eq("active", true)
    .maybeSingle();
  if (error) {
    if (!isMissingSchema(error)) console.error("[referral] lookup:", error.message);
    return null;
  }
  return data ? { id: data.id, userId: data.user_id, code: data.code } : null;
}

// ── Applying a code to a new order ───────────────────────────────────────────

export type ReferralDecision =
  | { status: "none" }
  | { status: "applied"; codeId: string; code: string; discount: number; amount: number }
  | { status: "rejected"; reason: "invalid" | "self" | "not_first" };

export const REJECTION_MESSAGE: Record<"invalid" | "self" | "not_first", string> = {
  invalid:   "That referral code isn't valid.",
  self:      "You can't use your own referral code.",
  not_first: "Referral discounts apply to your first order only.",
};

/**
 * Decide whether `rawCode` can discount this user's order and by how much.
 * Does not write anything. Safe to call for previews (checkout) and for real orders.
 */
export async function evaluateReferral(opts: {
  rawCode: unknown;
  user: { id: string; email: string; phone?: string | null };
  listAmount: number;
}): Promise<ReferralDecision> {
  if (opts.rawCode == null || opts.rawCode === "") return { status: "none" };

  const record = await lookupCode(opts.rawCode);
  if (!record) return { status: "rejected", reason: "invalid" };

  const admin = createSupabaseAdminClient();

  // Referrer identity, for the self-referral screen.
  const { data: ref } = await admin.auth.admin.getUserById(record.userId);
  const { data: refOrder } = await admin
    .from("orders").select("user_phone").eq("user_id", record.userId)
    .not("user_phone", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();

  if (
    isSelfReferral(
      { userId: record.userId, email: ref?.user?.email ?? "", phone: refOrder?.user_phone ?? null },
      { userId: opts.user.id, email: opts.user.email, phone: opts.user.phone ?? null },
    )
  ) {
    return { status: "rejected", reason: "self" };
  }

  // First order only: any earlier non-cancelled order (confirmed or still open)
  // disqualifies, so a code can't be stacked across several small purchases.
  const { count, error: cErr } = await admin
    .from("orders").select("id", { count: "exact", head: true })
    .eq("user_id", opts.user.id).neq("status", "cancelled");
  if (cErr) {
    console.error("[referral] order count:", cErr.message);
    return { status: "rejected", reason: "invalid" };
  }
  if ((count ?? 0) > 0) return { status: "rejected", reason: "not_first" };

  const { discount, amount } = applyDiscount(opts.listAmount);
  if (discount <= 0) return { status: "none" };
  return { status: "applied", codeId: record.id, code: record.code, discount, amount };
}

// ── Earning the reward (called when an admin confirms payment) ───────────────

/**
 * Create the referrer's commission for a confirmed order. Idempotent: calling it
 * twice (double-click, retry, two admins) yields exactly one reward.
 * Never throws — a reward problem must not undo an enrolment confirmation.
 */
export async function awardReferralForOrder(orderId: string): Promise<void> {
  try {
    const admin = createSupabaseAdminClient();
    const { data: order, error } = await admin
      .from("orders")
      .select("id,user_id,user_email,user_phone,currency,amount,status,referral_code_id")
      .eq("id", orderId)
      .maybeSingle();

    if (error) {
      if (!isMissingSchema(error)) console.error("[referral] award read:", error.message);
      return;
    }
    if (!order || order.status !== "confirmed" || !order.referral_code_id || !order.user_id) return;

    const { data: code } = await admin
      .from("referral_codes").select("id,user_id").eq("id", order.referral_code_id).maybeSingle();
    if (!code) return;

    const { data: ref } = await admin.auth.admin.getUserById(code.user_id);
    const { data: refOrder } = await admin
      .from("orders").select("user_phone").eq("user_id", code.user_id)
      .not("user_phone", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();

    // Check BOTH the email typed on the order (client-supplied) and the verified
    // account email, so retyping an email on the order form can't dodge the screen.
    const { data: referee } = await admin.auth.admin.getUserById(order.user_id);
    const referrerParty = { userId: code.user_id, email: ref?.user?.email ?? "", phone: refOrder?.user_phone ?? null };
    const selfDealing =
      isSelfReferral(referrerParty, { userId: order.user_id, email: order.user_email, phone: order.user_phone }) ||
      isSelfReferral(referrerParty, { userId: order.user_id, email: referee?.user?.email ?? "", phone: order.user_phone });

    const commission = selfDealing ? 0 : commissionFor(order.amount);
    // A genuine referral with nothing to pay (programme is "give only") is still recorded
    // so the referrer can see it, but it is not owed money and is not fraud.
    const noPayout = !selfDealing && commission <= 0;
    const row = {
      referrer_id:     code.user_id,
      referee_user_id: order.user_id,
      referee_email:   order.user_email,
      order_id:        order.id,
      code_id:         code.id,
      currency:        order.currency,
      order_amount:    order.amount,
      commission_ngn:  order.currency === "ngn" ? commission : 0,
      commission_usd:  order.currency === "usd" ? commission : 0,
      // Self-dealing is recorded (so an admin sees it) but void, with no payout.
      status:          selfDealing || noPayout ? "void" : "pending",
      flagged:         selfDealing,
      flag_reason:     selfDealing ? "Referee matches referrer (email/phone) at confirmation" : null,
      void_reason:     selfDealing ? "self-referral" : noPayout ? NO_PAYOUT_REASON : null,
    };

    const { error: insErr } = await admin.from("referrals").insert(row);
    if (insErr) {
      if (isUniqueViolation(insErr)) return; // already rewarded: idempotent no-op
      console.error("[referral] award insert:", insErr.message);
      return;
    }

    if (row.status === "pending" && ref?.user?.email) {
      const { sendReferralRewardEmail } = await import("@/lib/email/index");
      sendReferralRewardEmail({
        to: ref.user.email,
        name: (ref.user.user_metadata?.full_name as string | undefined) ?? "",
        currency: order.currency,
        amount: commission,
      }).catch((e: unknown) => console.error("[referral] reward email:", e));
    }
  } catch (e) {
    console.error("[referral] award failed:", e);
  }
}

// ── Dashboard / admin reads ──────────────────────────────────────────────────

export interface ReferralSummary {
  code: string;
  link: string;
  referrals: Array<{
    id: string; email: string; status: "pending" | "paid" | "void" | "enrolled";
    currency: "ngn" | "usd" | null; commission: number; createdAt: string;
  }>;
  totals: Record<"ngn" | "usd", { pending: number; paid: number }>;
}

export function referralLink(code: string): string {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://researchvy.com").replace(/\/$/, "");
  return `${base}/r/${code}`;
}

export async function getReferralSummary(userId: string): Promise<ReferralSummary | null> {
  const record = await getOrCreateCode(userId);
  if (!record) return null;

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("referrals")
    .select("id,referee_email,status,void_reason,currency,commission_ngn,commission_usd,created_at")
    .eq("referrer_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error && !isMissingSchema(error)) console.error("[referral] summary:", error.message);

  const totals = { ngn: { pending: 0, paid: 0 }, usd: { pending: 0, paid: 0 } };
  const referrals = (data ?? []).map((r) => {
    const currency = (r.currency as "ngn" | "usd" | null) ?? (Number(r.commission_usd) > 0 ? "usd" : "ngn");
    const commission = Number(currency === "usd" ? r.commission_usd : r.commission_ngn);
    if (r.status === "pending") totals[currency].pending += commission;
    if (r.status === "paid") totals[currency].paid += commission;
    return {
      id: r.id as string,
      email: maskEmail(r.referee_email as string),
      // "enrolled" = a real referral with no payout attached (not the same as void/fraud)
      status: (r.status === "void" && r.void_reason === NO_PAYOUT_REASON
        ? "enrolled"
        : r.status) as "pending" | "paid" | "void" | "enrolled",
      currency, commission, createdAt: r.created_at as string,
    };
  });

  return { code: record.code, link: referralLink(record.code), referrals, totals };
}
