import Link from "next/link";
import { Building2, User, ExternalLink } from "lucide-react";
import { generatePageMetadata } from "@/lib/seo/metadata";
import { getServerUser } from "@/lib/auth/supabase";
import { getMyOrgs } from "@/lib/orgs";
import { CreateOrgForm } from "@/components/dashboard/CreateOrgForm";

export const dynamic = "force-dynamic";
export const metadata = generatePageMetadata({ title: "My Organizations", noIndex: true });

const STATUS_STYLE = {
  pending:   { label: "Pending review", bg: "rgba(245,158,11,0.12)", color: "#B45309" },
  active:    { label: "Active",         bg: "rgba(16,185,129,0.12)", color: "#047857" },
  suspended: { label: "Suspended",      bg: "rgba(239,68,68,0.12)",  color: "#B91C1C" },
} as const;

export default async function OrganizationsPage() {
  const user = await getServerUser();
  if (!user) return null;
  const orgs = await getMyOrgs(user.id);

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div>
        <p className="text-xs font-semibold tracking-widest uppercase mb-1" style={{ color: "#2563EB" }}>Dashboard</p>
        <h1 className="text-3xl font-bold" style={{ fontFamily: "var(--font-serif)", color: "#111827" }}>
          My Organizations
        </h1>
        <p className="text-sm mt-1" style={{ color: "#6B7280" }}>
          Run your own presence on Researchvy as an individual or an institution. New organizations are reviewed before going public.
        </p>
      </div>

      {orgs.length > 0 && (
        <div className="space-y-3">
          {orgs.map((o) => {
            const s = STATUS_STYLE[o.status];
            const Icon = o.type === "institution" ? Building2 : User;
            return (
              <div key={o.id} className="rounded-2xl border p-5 flex items-center gap-4" style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }}>
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: "rgba(37,99,235,0.08)" }}>
                  <Icon className="h-5 w-5" style={{ color: "#2563EB" }} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm truncate" style={{ color: "#111827" }}>{o.name}</p>
                  <p className="text-xs" style={{ color: "#6B7280" }}>/o/{o.slug} · you are {o.role}</p>
                </div>
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap" style={{ backgroundColor: s.bg, color: s.color }}>
                  {s.label}
                </span>
                {o.status === "active" && (
                  <Link href={`/o/${o.slug}`} className="text-xs font-semibold inline-flex items-center gap-1" style={{ color: "#2563EB" }}>
                    View <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="rounded-2xl border p-6" style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }}>
        <h2 className="font-bold text-base mb-4" style={{ color: "#111827" }}>Create an organization</h2>
        <CreateOrgForm />
      </div>
    </div>
  );
}
