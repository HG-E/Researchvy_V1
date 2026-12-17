import { generatePageMetadata } from "@/lib/seo/metadata";
import { createSupabaseAdminClient } from "@/lib/auth/supabase";
import { isMissingSchema } from "@/lib/referral/server";
import { ReferralActions } from "./ReferralActions";
import { NO_PAYOUT_REASON } from "@/constants/referral";

export const dynamic  = "force-dynamic";
export const metadata = generatePageMetadata({ title: "Referrals" });

type Row = {
  id: string; referee_email: string; status: "pending" | "paid" | "void";
  currency: "ngn" | "usd" | null; commission_ngn: number; commission_usd: number;
  order_amount: number | null; flagged: boolean; flag_reason: string | null;
  void_reason: string | null; created_at: string; paid_at: string | null; referrer_id: string;
};

const STATUS: Record<Row["status"], { label: string; bg: string; color: string }> = {
  pending: { label: "To pay",  bg: "rgba(245,158,11,0.1)", color: "#F59E0B" },
  paid:    { label: "Paid",    bg: "rgba(16,185,129,0.1)", color: "#10B981" },
  void:    { label: "Void",    bg: "rgba(239,68,68,0.08)", color: "#F87171" },
};
// A real referral with nothing to pay (programme is "give only") is not a fraud/void case.
const NO_PAYOUT = { label: "No payout", bg: "rgba(148,163,184,0.12)", color: "#94A3B8" };

const money = (cur: "ngn" | "usd" | null, n: number) =>
  cur === "usd" ? `$${n}` : `₦${Number(n).toLocaleString("en-NG")}`;

export default async function AdminReferralsPage() {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("referrals")
    .select("id,referrer_id,referee_email,status,currency,commission_ngn,commission_usd,order_amount,flagged,flag_reason,void_reason,created_at,paid_at")
    .order("created_at", { ascending: false })
    .limit(300);

  if (error && isMissingSchema(error)) {
    return (
      <div className="rounded-2xl border p-8" style={{ backgroundColor: "#0F172A", borderColor: "#1E293B" }}>
        <p className="text-sm font-semibold" style={{ color: "#F59E0B" }}>Referral programme not switched on yet.</p>
        <p className="mt-1 text-sm" style={{ color: "#9CA3AF" }}>
          Run <code>migrations/034_referral_program.sql</code> in the Supabase SQL Editor, then reload this page.
        </p>
      </div>
    );
  }

  const rows = (data ?? []) as Row[];

  // Resolve referrer names/emails in one query.
  const ids = [...new Set(rows.map((r) => r.referrer_id))];
  const { data: users } = ids.length
    ? await admin.from("users").select("id,email,full_name").in("id", ids)
    : { data: [] as { id: string; email: string; full_name: string }[] };
  const who = new Map((users ?? []).map((u) => [u.id, u]));

  const owed = { ngn: 0, usd: 0 };
  for (const r of rows) if (r.status === "pending") {
    owed.ngn += Number(r.commission_ngn); owed.usd += Number(r.commission_usd);
  }

  return (
    <div>
      <div className="mb-8">
        <p className="text-xs font-semibold tracking-widest uppercase mb-1" style={{ color: "#2563EB" }}>Admin › Referrals</p>
        <h1 className="text-3xl font-bold" style={{ fontFamily: "var(--font-serif)", color: "#F9FAFB" }}>Referral rewards</h1>
        <p className="mt-1 text-sm" style={{ color: "#6B7280" }}>
          Owed now: {money("ngn", owed.ngn)} · {money("usd", owed.usd)}. Rewards appear here when you confirm the referred customer&rsquo;s payment.
        </p>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-2xl border p-12 text-center" style={{ backgroundColor: "#0F172A", borderColor: "#1E293B" }}>
          <p className="text-sm" style={{ color: "#4B5563" }}>No referral rewards yet.</p>
        </div>
      ) : (
        <div className="rounded-2xl border overflow-hidden" style={{ backgroundColor: "#0F172A", borderColor: "#1E293B" }}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-xs font-semibold tracking-wider uppercase" style={{ borderColor: "#1E293B", color: "#4B5563" }}>
                  <th className="text-left px-5 py-3">Referrer (pay to)</th>
                  <th className="text-left px-5 py-3">Referred customer</th>
                  <th className="text-left px-5 py-3">Order paid</th>
                  <th className="text-left px-5 py-3">Reward</th>
                  <th className="text-left px-5 py-3">Status</th>
                  <th className="text-left px-5 py-3">Date</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const noPayout = r.status === "void" && r.void_reason === NO_PAYOUT_REASON;
                  const st = noPayout ? NO_PAYOUT : STATUS[r.status];
                  const u  = who.get(r.referrer_id);
                  const reward = r.currency === "usd" ? Number(r.commission_usd) : Number(r.commission_ngn);
                  return (
                    <tr key={r.id} className="border-b" style={{ borderColor: "#1E293B" }}>
                      <td className="px-5 py-4">
                        <p className="text-xs font-semibold" style={{ color: "#F9FAFB" }}>{u?.full_name || "—"}</p>
                        <p className="text-xs" style={{ color: "#6B7280" }}>{u?.email ?? r.referrer_id}</p>
                      </td>
                      <td className="px-5 py-4 text-xs" style={{ color: "#D1D5DB" }}>
                        {r.referee_email}
                        {r.flagged && (
                          <p className="text-[10px] font-bold mt-0.5" style={{ color: "#F87171" }}>⚑ {r.flag_reason ?? "Flagged"}</p>
                        )}
                      </td>
                      <td className="px-5 py-4 text-xs whitespace-nowrap" style={{ color: "#D1D5DB" }}>
                        {r.order_amount != null ? money(r.currency, r.order_amount) : "—"}
                      </td>
                      <td className="px-5 py-4 text-xs font-semibold whitespace-nowrap" style={{ color: "#F9FAFB" }}>
                        {money(r.currency, reward)}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className="rounded-full px-2.5 py-1 text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.color }}>
                          {st.label}
                        </span>
                        {r.status === "void" && r.void_reason && !noPayout && (
                          <p className="text-[10px] mt-1" style={{ color: "#6B7280" }}>{r.void_reason}</p>
                        )}
                      </td>
                      <td className="px-5 py-4 text-xs whitespace-nowrap" style={{ color: "#6B7280" }}>
                        {new Date(r.created_at).toLocaleDateString("en-GB")}
                      </td>
                      <td className="px-5 py-4"><ReferralActions id={r.id} status={r.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
