import type { createSupabaseAdminClient } from "@/lib/auth/supabase";

/** First free slug: base, base-2, base-3 … then a random suffix (bounded, never loops forever). */
export async function uniqueEventSlug(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  base: string,
): Promise<string> {
  for (let i = 1; i <= 20; i++) {
    const candidate = i === 1 ? base : `${base}-${i}`;
    const { count } = await admin.from("events").select("id", { count: "exact", head: true }).eq("slug", candidate);
    if (!count) return candidate;
  }
  return `${base}-${crypto.randomUUID().slice(0, 8)}`;
}
