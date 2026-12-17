import { NextResponse } from "next/server";
import { getServerUser } from "@/lib/auth/supabase";
import { getUserEnrollments } from "@/lib/academy/courses";

// Per-user enrolment state for the (statically cached) course catalogue.
export async function GET() {
  const noStore = { "Cache-Control": "private, no-store" };
  const user = await getServerUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401, headers: noStore });
  const enrollments = await getUserEnrollments(user.id);
  return NextResponse.json(
    { enrollments: enrollments.map((e) => ({ course_id: e.course_id, expires_at: e.expires_at })) },
    { headers: noStore }
  );
}
