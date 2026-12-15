import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Building2, User, Globe, MapPin } from "lucide-react";
import { generatePageMetadata } from "@/lib/seo/metadata";
import { getActiveOrgBySlug } from "@/lib/orgs";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const org = await getActiveOrgBySlug(slug.toLowerCase()).catch(() => null);
  if (!org) return generatePageMetadata({ title: "Organization", noIndex: true });
  return generatePageMetadata({
    title: org.name,
    description: org.description ?? `${org.name} on Researchvy`,
    path: `/o/${org.slug}`,
  });
}

export default async function OrganizationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const org = await getActiveOrgBySlug(slug.toLowerCase()).catch(() => null);
  if (!org) notFound();

  const Icon = org.type === "institution" ? Building2 : User;
  return (
    <div className="min-h-screen" style={{ backgroundColor: "#FFFFFF" }}>
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ backgroundColor: "rgba(37,99,235,0.08)" }}>
            <Icon className="h-6 w-6" style={{ color: "#2563EB" }} />
          </div>
          <p className="text-xs font-semibold tracking-widest uppercase" style={{ color: "#2563EB" }}>
            {org.type === "institution" ? "Institution" : "Trainer / Researcher"}
          </p>
        </div>
        <h1 className="text-4xl font-bold mb-4" style={{ fontFamily: "var(--font-serif)", color: "#111827" }}>
          {org.name}
        </h1>
        {org.description && (
          <p className="text-base leading-relaxed mb-6 whitespace-pre-line" style={{ color: "#374151" }}>
            {org.description}
          </p>
        )}
        <div className="flex flex-wrap gap-4 text-sm" style={{ color: "#4B5563" }}>
          {org.country && (
            <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4" />{org.country}</span>
          )}
          {org.website_url && (
            <a href={org.website_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1.5 font-semibold" style={{ color: "#2563EB" }}>
              <Globe className="h-4 w-4" />Website
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
