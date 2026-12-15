import { NextResponse } from "next/server";
import { getActiveOrgBySlug } from "@/lib/orgs";

/** GET /api/orgs/:slug — public profile of an ACTIVE organization (no contact email). */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const org = await getActiveOrgBySlug(slug.toLowerCase());
    if (!org) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ organization: org });
  } catch (e) {
    console.error("[orgs/slug] GET", e);
    return NextResponse.json({ error: "Something went wrong." }, { status: 500 });
  }
}
