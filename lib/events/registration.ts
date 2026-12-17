import type { createSupabaseAdminClient } from "@/lib/auth/supabase";

type Admin = ReturnType<typeof createSupabaseAdminClient>;
export type RegistrationStatus = "registered" | "waitlisted" | "attended";

/** True when the DB function from migration 033 hasn't been applied yet. */
const missingFunction = (code?: string) => code === "PGRST202" || code === "42883";

export async function registerForEvent(
  admin: Admin, eventId: string, userId: string, capacity: number | null,
): Promise<{ id: string; status: RegistrationStatus; changed: boolean } | null> {
  const { data: existing } = await admin
    .from("event_registrations").select("id,status")
    .eq("event_id", eventId).eq("user_id", userId).maybeSingle();
  if (existing && existing.status !== "cancelled") {
    return { id: existing.id, status: existing.status as RegistrationStatus, changed: false };
  }

  // Preferred path: atomic, can't oversell.
  const rpc = await admin.rpc("register_for_event", { p_event: eventId, p_user: userId });
  if (!rpc.error) {
    const row = (rpc.data as { reg_id: string; reg_status: RegistrationStatus }[] | null)?.[0];
    return row ? { id: row.reg_id, status: row.reg_status, changed: true } : null;
  }
  if (!missingFunction(rpc.error.code)) {
    console.error("[events/register] rpc", rpc.error.message);
    return null;
  }

  // Fallback until migration 033 is applied (not safe against simultaneous requests).
  let status: RegistrationStatus = "registered";
  if (capacity) {
    const { count } = await admin
      .from("event_registrations").select("id", { count: "exact", head: true })
      .eq("event_id", eventId).eq("status", "registered");
    if ((count ?? 0) >= capacity) status = "waitlisted";
  }
  const { data, error } = await admin
    .from("event_registrations")
    .upsert({ event_id: eventId, user_id: userId, status }, { onConflict: "event_id,user_id" })
    .select("id").single();
  return error || !data ? null : { id: data.id, status, changed: true };
}

export async function cancelRegistration(
  admin: Admin, eventId: string, userId: string,
): Promise<{ ok: boolean; promotedUserId: string | null }> {
  const rpc = await admin.rpc("cancel_event_registration", { p_event: eventId, p_user: userId });
  if (!rpc.error) return { ok: true, promotedUserId: (rpc.data as string | null) ?? null };
  if (!missingFunction(rpc.error.code)) {
    console.error("[events/cancel] rpc", rpc.error.message);
    return { ok: false, promotedUserId: null };
  }
  const { error } = await admin
    .from("event_registrations").update({ status: "cancelled" })
    .eq("event_id", eventId).eq("user_id", userId).in("status", ["registered", "waitlisted"]);
  return { ok: !error, promotedUserId: null };
}
