import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { getSharedResult, TIER_LABEL } from "@/lib/scorecard/share";
import { REFERRAL } from "@/constants/referral";

export const dynamic = "force-dynamic";

export async function generateMetadata(
  { params }: { params: Promise<{ token: string }> },
): Promise<Metadata> {
  const { token } = await params;
  const r = await getSharedResult(token);
  if (!r) return { title: "Visibility Scorecard", robots: { index: false, follow: false } };
  const tier = TIER_LABEL[r.tier]?.label ?? "";
  return {
    title: `I scored ${r.score}/100 on the Researcher Visibility Scorecard`,
    description: `${tier}. How findable is your research? Take the free 5-minute scorecard.`,
    // Shared results are personal: keep them out of search results (social previews still work).
    robots: { index: false, follow: false },
  };
}

export default async function SharedResultPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await getSharedResult(token);
  if (!r) notFound();

  const tier = TIER_LABEL[r.tier] ?? TIER_LABEL.invisible;
  const dest = "/resources/visibility-scorecard?utm_source=shared-result";
  // Route the visitor through /r/<code> so the sharer is credited if this person later enrols.
  const href = r.sharerCode ? `/r/${r.sharerCode}?to=${encodeURIComponent(dest)}` : dest;

  return (
    <main className="min-h-[70vh] px-4 py-14" style={{ backgroundColor: "#F8FAFC" }}>
      <div className="mx-auto max-w-xl">
        <div className="rounded-3xl p-8 text-center" style={{ backgroundColor: "#0F172A" }}>
          <p className="text-xs font-bold tracking-widest uppercase mb-4" style={{ color: "#60A5FA" }}>
            Researcher Visibility Scorecard
          </p>
          <p className="font-bold leading-none" style={{ fontFamily: "var(--font-serif)", fontSize: "5rem", color: "#F9FAFB" }}>
            {r.score}<span style={{ fontSize: "2rem", color: "#64748B" }}>/100</span>
          </p>
          <p className="mt-3 text-lg font-semibold" style={{ color: tier.color }}>{tier.label}</p>

          <div className="mt-8 space-y-3 text-left">
            {r.dimensions.map((d) => {
              const pct = d.max > 0 ? Math.round((d.score / d.max) * 100) : 0;
              return (
                <div key={d.id}>
                  <div className="flex justify-between text-xs mb-1" style={{ color: "#CBD5E1" }}>
                    <span>{d.label}</span><span>{d.score}/{d.max}</span>
                  </div>
                  <div className="h-2 rounded-full" style={{ backgroundColor: "#1E293B" }}>
                    <div className="h-2 rounded-full" style={{ width: `${pct}%`, backgroundColor: tier.color }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-8 text-center">
          <h1 className="text-2xl font-bold" style={{ fontFamily: "var(--font-serif)", color: "#111827" }}>
            How findable is <em>your</em> research?
          </h1>
          <p className="mt-2 text-sm" style={{ color: "#4B5563" }}>
            Twelve questions. Five minutes. A score out of 100 and a personalised action plan, free.
          </p>
          <Link
            href={href}
            className="mt-6 inline-flex items-center gap-2 rounded-xl px-7 py-4 text-base font-semibold text-white"
            style={{ backgroundColor: "#2563EB" }}
          >
            Get my free Visibility Score <ArrowRight className="h-4 w-4" />
          </Link>
          {r.sharerCode && (
            <p className="mt-3 text-xs" style={{ color: "#6B7280" }}>
              Invited by a Researchvy researcher: you&rsquo;ll get {REFERRAL.refereeDiscountPct}% off your first clinic order.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
