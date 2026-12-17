/**
 * Which URL paths must go through the Supabase session refresh in proxy.ts.
 *
 * Why this exists: Supabase access tokens expire (about hourly). A Server
 * Component cannot write cookies, so if a page calls getServerUser() and the
 * proxy did NOT refresh the session first, the page refreshes the token in
 * memory but the browser never receives the new one. The old refresh token can
 * then be rejected on the next request and the visitor is signed out.
 * Every path whose page/route reads the session must be listed here.
 *
 * Pure (no imports) so it can be unit-tested. The test in sessionPaths.test.ts
 * scans app/ and fails if a session-reading page is missing from this list.
 *
 * A prefix without a trailing slash matches the path itself and everything under
 * it. A prefix WITH a trailing slash matches only deeper paths, so listing
 * "/events/" covers /events/[slug] and /events/submit but not the static /events
 * index.
 */
export const SESSION_PATH_PREFIXES = [
  // Always guarded or auth-related
  "/dashboard",
  "/admin",
  "/signin",
  "/signup",
  "/api",
  "/auth",
  // Public pages that read the signed-in user server-side. Keep this list as
  // narrow as the test allows: every entry costs a Supabase Auth round-trip per
  // request. Content pages (events/insights/opportunities detail, course list)
  // are statically cached and load personal state client-side via /api/**/me.
  "/clinics/checkout",
  "/academy/courses/", // course detail only; the /academy/courses list is static
  "/events/submit",
  "/opportunities/submit",
] as const;

export function needsSession(path: string): boolean {
  return SESSION_PATH_PREFIXES.some((p) =>
    p.endsWith("/") ? path.startsWith(p) : path === p || path.startsWith(p + "/"),
  );
}
