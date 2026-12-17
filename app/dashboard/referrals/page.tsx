import { Gift, Users, Wallet, Clock } from "lucide-react";
import { generatePageMetadata } from "@/lib/seo/metadata";
import { getServerUser } from "@/lib/auth/supabase";
import { getReferralSummary } from "@/lib/referral/server";
import { REFERRAL, REFERRAL_PAYS } from "@/constants/referral";
import { ShareButtons } from "@/components/common/ShareButtons";

export const metadata = generatePageMetadata({ title: REFERRAL_PAYS ? "Refer & Earn" : "Refer a Colleague", noIndex: true });
export const dynamic = "force-dynamic";

const money = (cur: "ngn" | "usd", n: number) => (cur === "usd" ? `$${n}` : `₦${n.toLocaleString("en-NG")}`);

const STATUS = {
  pending:  { label: "Pending payout", color: "#B45309", bg: "#FEF3C7" },
  enrolled: { label: "Enrolled",       color: "#047857", bg: "#D1FAE5" },
  paid:    { label: "Paid",           color: "#047857", bg: "#D1FAE5" },
  void:    { label: "Not eligible",   color: "#B91C1C", bg: "#FEE2E2" },
} as const;

export default async function ReferralsPage() {
  const user = await getServerUser();
  const summary = user ? await getReferralSummary(user.id) : null;

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div>
        <p className="text-xs font-semibold tracking-widest uppercase mb-1" style={{ color: "#2563EB" }}>Dashboard</p>
        <h1 className="text-3xl font-bold" style={{ fontFamily: "var(--font-serif)", color: "#111827" }}>{REFERRAL_PAYS ? "Refer & Earn" : "Refer a Colleague"}</h1>
        <p className="text-sm mt-1" style={{ color: "#6B7280" }}>
          Help a colleague get found. They save {REFERRAL.refereeDiscountPct}% on their first order{REFERRAL_PAYS ? `, you earn ${REFERRAL.referrerCommissionPct}%` : ""}.
        </p>
      </div>

      {!summary ? (
        <div className="rounded-2xl border p-8 text-center" style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }}>
          <Gift className="h-8 w-8 mx-auto mb-3" style={{ color: "#2563EB" }} />
          <p className="text-sm font-semibold" style={{ color: "#111827" }}>Your referral link is almost ready.</p>
          <p className="text-sm mt-1" style={{ color: "#6B7280" }}>Please check back shortly.</p>
        </div>
      ) : (
        <>
          {/* Link + share */}
          <div className="rounded-2xl border p-6" style={{ backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" }}>
            <p className="text-xs font-bold tracking-widest uppercase mb-2" style={{ color: "#1D4ED8" }}>Your personal link</p>
            <p
              className="rounded-xl border px-4 py-3 text-sm font-mono break-all mb-4 select-all"
              style={{ backgroundColor: "#FFFFFF", borderColor: "#BFDBFE", color: "#111827" }}
            >
              {summary.link}
            </p>
            <ShareButtons
              url={summary.link}
              source="referral-page"
              subject="A programme that makes research findable"
              text={`I'm recommending Researchvy: it helps researchers get found, cited and trusted. Use my link for ${REFERRAL.refereeDiscountPct}% off your first order.`}
            />
          </div>

          {/* How it works */}
          <div className="grid sm:grid-cols-3 gap-3">
            {[
              { n: "1", t: "Share your link", d: "Send it to a colleague who'd benefit." },
              { n: "2", t: "They enrol", d: `They get ${REFERRAL.refereeDiscountPct}% off their first order, applied automatically.` },
              REFERRAL_PAYS
                ? { n: "3", t: "You earn", d: `When their payment is confirmed you earn ${REFERRAL.referrerCommissionPct}% of what they paid.` }
                : { n: "3", t: "You see the impact", d: "Once their payment is confirmed they appear below, so you know your recommendation helped." },
            ].map((s) => (
              <div key={s.n} className="rounded-2xl border p-4" style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }}>
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white mb-2" style={{ backgroundColor: "#2563EB" }}>{s.n}</span>
                <p className="text-sm font-semibold" style={{ color: "#111827" }}>{s.t}</p>
                <p className="text-xs mt-1 leading-relaxed" style={{ color: "#4B5563" }}>{s.d}</p>
              </div>
            ))}
          </div>

          {/* Totals */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl border p-4" style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }}>
              <Users className="h-4 w-4 mb-2" style={{ color: "#2563EB" }} />
              <p className="text-2xl font-bold" style={{ color: "#111827" }}>{summary.referrals.filter((r) => r.status !== "void").length}</p>
              <p className="text-xs" style={{ color: "#6B7280" }}>Colleagues enrolled</p>
            </div>
            {REFERRAL_PAYS && (
            <>
            <div className="rounded-2xl border p-4" style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }}>
              <Clock className="h-4 w-4 mb-2" style={{ color: "#B45309" }} />
              <p className="text-lg font-bold" style={{ color: "#111827" }}>
                {money("ngn", summary.totals.ngn.pending)}
                {summary.totals.usd.pending > 0 && <span> · {money("usd", summary.totals.usd.pending)}</span>}
              </p>
              <p className="text-xs" style={{ color: "#6B7280" }}>Pending payout</p>
            </div>
            <div className="rounded-2xl border p-4 col-span-2 sm:col-span-1" style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }}>
              <Wallet className="h-4 w-4 mb-2" style={{ color: "#047857" }} />
              <p className="text-lg font-bold" style={{ color: "#111827" }}>
                {money("ngn", summary.totals.ngn.paid)}
                {summary.totals.usd.paid > 0 && <span> · {money("usd", summary.totals.usd.paid)}</span>}
              </p>
              <p className="text-xs" style={{ color: "#6B7280" }}>Paid to you</p>
            </div>
            </>
            )}
          </div>

          {/* History */}
          <div className="rounded-2xl border overflow-hidden" style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }}>
            <p className="px-5 py-3 text-xs font-bold tracking-widest uppercase border-b" style={{ color: "#6B7280", borderColor: "#E2E8F0" }}>Your referrals</p>
            {summary.referrals.length === 0 ? (
              <p className="px-5 py-8 text-sm text-center" style={{ color: "#6B7280" }}>
                No referrals yet. Share your link and they&rsquo;ll show up here once their payment is confirmed.
              </p>
            ) : (
              <ul className="divide-y" style={{ borderColor: "#F1F5F9" }}>
                {summary.referrals.map((r) => {
                  const st = STATUS[r.status];
                  return (
                    <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <div>
                        <p className="text-sm font-medium" style={{ color: "#111827" }}>{r.email}</p>
                        <p className="text-xs" style={{ color: "#6B7280" }}>{new Date(r.createdAt).toLocaleDateString("en-GB")}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold" style={{ color: "#111827" }}>
                          {r.status === "void" || r.status === "enrolled" || !REFERRAL_PAYS ? "—" : money(r.currency ?? "ngn", r.commission)}
                        </p>
                        <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.color }}>{st.label}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <p className="text-xs leading-relaxed" style={{ color: "#6B7280" }}>
            {REFERRAL_PAYS && "Rewards are earned when your referral\u2019s first payment is confirmed and are paid manually by the Researchvy team. "}
            The discount applies to a new customer&rsquo;s first order only. Referring yourself, or accounts that belong to you, isn&rsquo;t eligible.
          </p>
        </>
      )}
    </div>
  );
}
