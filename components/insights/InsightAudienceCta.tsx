"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useMeState } from "@/lib/client/useMeState";
import { ScrollTriggerLeadCapture } from "@/components/insights/ScrollTriggerLeadCapture";

/**
 * Bottom-of-article call to action. Anonymous readers (and the cached HTML) get the
 * scroll-triggered lead capture; signed-in readers get the clinic-first CTA.
 */
export function InsightAudienceCta({ articleTitle }: { articleTitle: string }) {
  const { data } = useMeState<{ user: { id: string } | null }>("/api/auth/me");
  const signedIn = !!data?.user;

  if (!signedIn) {
    return (
      <div className="mt-12">
        <ScrollTriggerLeadCapture articleTitle={articleTitle} threshold={0.6} />
      </div>
    );
  }

  return (
    <div
      className="mt-12 rounded-2xl overflow-hidden border"
      style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }}
    >
      <div className="h-0.5" style={{ background: "linear-gradient(90deg, #2563EB, #10B981)" }} />
      <div className="p-6 sm:p-8">
        <p className="text-xs font-semibold tracking-widest uppercase mb-2" style={{ color: "#2563EB" }}>
          Ready to Act?
        </p>
        <p className="text-xl font-bold mb-2" style={{ fontFamily: "var(--font-serif)", color: "#111827" }}>
          Turn this insight into measurable visibility.
        </p>
        <p className="text-sm leading-relaxed mb-5" style={{ color: "#4B5563" }}>
          The Digital Visibility Clinic works through your actual profile — your ORCID, Google Scholar, Scopus —
          across 5 live sessions. You leave with a strategy, a certificate, and results you can track.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/clinics"
            className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition-all duration-200 hover:-translate-y-0.5"
            style={{ backgroundColor: "#2563EB" }}
          >
            View the Clinic
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/resources/visibility-scorecard"
            className="inline-flex items-center gap-2 rounded-xl border px-5 py-2.5 text-sm font-semibold transition-colors"
            style={{ borderColor: "#E2E8F0", color: "#4B5563" }}
          >
            Check My Visibility Score First
          </Link>
        </div>
        <p className="text-xs mt-3" style={{ color: "#4B5563" }}>
          Need 1-on-1 support?{" "}
          <Link href="/clinics/private-consulting" className="font-semibold hover:underline" style={{ color: "#A78BFA" }}>
            Private Consulting — from $209 →
          </Link>
        </p>
      </div>
    </div>
  );
}
