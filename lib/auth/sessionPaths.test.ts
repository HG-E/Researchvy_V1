import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { needsSession } from "./sessionPaths.ts";

const READS_SESSION = /getServerUser|createSupabaseServerClient|auth\.getUser/;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/^(page\.tsx|route\.ts)$/.test(name)) out.push(p);
  }
  return out;
}

function toRoute(file: string): string {
  const rel = file.replace(/\\/g, "/").replace(/^.*?app\/\(public\)/, "");
  const segs = rel.split("/").slice(0, -1).filter(Boolean)
    .map((s) => (s.startsWith("[") ? "x" : s));
  return "/" + segs.join("/");
}

test("every public page that reads the session is refreshed by the proxy", () => {
  const files = walk(join(process.cwd(), "app", "(public)"));
  const offenders = files
    .filter((f) => READS_SESSION.test(readFileSync(f, "utf8")))
    .map(toRoute)
    .filter((r) => !needsSession(r));
  assert.deepEqual(offenders, [], "add these to SESSION_PATH_PREFIXES in lib/auth/sessionPaths.ts");
});

test("purely public pages skip the session round-trip", () => {
  for (const p of ["/", "/about", "/events", "/events/some-slug", "/insights", "/insights/some-slug", "/opportunities", "/opportunities/some-id", "/academy/courses", "/dashboardx"]) {
    assert.equal(needsSession(p), false, p);
  }
});

test("guarded, checkout, submit and course-detail paths refresh the session", () => {
  for (const p of ["/dashboard", "/dashboard/x", "/admin/orders", "/api/orders", "/clinics/checkout", "/clinics/checkout/abc", "/events/submit", "/opportunities/submit", "/academy/courses/some-course"]) {
    assert.equal(needsSession(p), true, p);
  }
});
