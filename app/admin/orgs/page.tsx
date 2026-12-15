import { generatePageMetadata } from "@/lib/seo/metadata";
import { createSupabaseAdminClient } from "@/lib/auth/supabase";
import { format } from "date-fns";
import { AlertCircle } from "lucide-react";
import { OrgStatusSelect } from "@/components/admin/OrgStatusSelect";

export const dynamic = "force-dynamic";
export const metadata = generatePageMetadata({ title: "Organizations", noIndex: true });

type Row = {
  id: string; slug: string; name: string; type: string; status: string;
  is_platform: boolean; country: string | null; contact_email: string | null; created_at: string;
};

async function getOrgs(): Promise<{ rows: Row[]; error: boolean }> {
  try {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("organizations")
      .select("id, slug, name, type, status, is_platform, country, contact_email, created_at")
      .order("created_at", { ascending: false })
      .limit(300);
    if (error) return { rows: [], error: true };
    return { rows: (data ?? []) as Row[], error: false };
  } catch {
    return { rows: [], error: true };
  }
}

export default async function AdminOrgsPage() {
  const { rows, error } = await getOrgs();
  const pending = rows.filter((r) => r.status === "pending").length;

  return (
    <div>
      <div className="mb-8">
        <p className="text-xs font-semibold tracking-widest uppercase mb-1" style={{ color: "#2563EB" }}>Admin › Organizations</p>
        <h1 className="text-3xl font-bold" style={{ fontFamily: "var(--font-serif)", color: "#F9FAFB" }}>Organizations</h1>
        <p className="mt-1 text-sm" style={{ color: "#6B7280" }}>
          {rows.length} total · {pending} awaiting review. Approving makes the public profile live.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border px-5 py-4 mb-6" style={{ backgroundColor: "rgba(239,68,68,0.05)", borderColor: "rgba(239,68,68,0.2)" }}>
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" style={{ color: "#FCA5A5" }} />
          <p className="text-sm" style={{ color: "#9CA3AF" }}>Could not load organizations. Confirm migration 031 has been run.</p>
        </div>
      )}

      <div className="space-y-2">
        {rows.map((o) => (
          <div key={o.id} className="rounded-xl border px-4 py-3 flex flex-wrap items-center gap-4" style={{ backgroundColor: "#0F172A", borderColor: "#1E293B" }}>
            <div className="flex-1 min-w-[200px]">
              <p className="text-sm font-semibold" style={{ color: "#F9FAFB" }}>
                {o.name}{o.is_platform && <span className="ml-2 text-[10px] font-bold" style={{ color: "#60A5FA" }}>PLATFORM</span>}
              </p>
              <p className="text-xs" style={{ color: "#6B7280" }}>
                /o/{o.slug} · {o.type}{o.country ? ` · ${o.country}` : ""}{o.contact_email ? ` · ${o.contact_email}` : ""}
              </p>
            </div>
            <span className="text-xs" style={{ color: "#6B7280" }}>{format(new Date(o.created_at), "d MMM yyyy")}</span>
            <OrgStatusSelect id={o.id} initial={o.status} locked={o.is_platform} />
          </div>
        ))}
        {!error && rows.length === 0 && (
          <p className="text-sm" style={{ color: "#6B7280" }}>No organizations yet.</p>
        )}
      </div>
    </div>
  );
}
