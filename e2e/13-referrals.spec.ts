import { test, expect } from "@playwright/test";

/**
 * Referral + share-result: public-surface and abuse tests.
 * Everything here is read-only / unauthenticated: it never creates data.
 */
test.describe("Referral entry link /r/[code]", () => {
  // Don't follow redirects: we assert on the redirect itself.
  const noFollow = { maxRedirects: 0 };

  test("valid-shape code sets an HttpOnly attribution cookie and redirects home", async ({ request }) => {
    const res = await request.get("/r/K7M2QX9P", noFollow);
    expect(res.status()).toBe(302);
    expect(new URL(res.headers()["location"]).pathname).toBe("/");
    const cookie = res.headers()["set-cookie"] ?? "";
    expect(cookie).toMatch(/rvy_ref=K7M2QX9P/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=lax/i);
  });

  test("garbage code redirects but sets no cookie", async ({ request }) => {
    const res = await request.get("/r/not-a-code", noFollow);
    expect(res.status()).toBe(302);
    expect(res.headers()["set-cookie"] ?? "").not.toMatch(/rvy_ref/);
  });

  test("real and fake codes are indistinguishable (no code-probing oracle)", async ({ request }) => {
    const a = await request.get("/r/K7M2QX9P", noFollow);
    const b = await request.get("/r/ZZZZZZZ2", noFollow);
    expect(a.status()).toBe(b.status());
    expect(a.headers()["location"]).toBe(b.headers()["location"]);
  });

  for (const evil of [
    "https://evil.example",
    "//evil.example",
    "/%5Cevil.example",
    "javascript:alert(1)",
    "/ok%0d%0aSet-Cookie:x=1",
  ]) {
    test(`open redirect blocked: to=${evil}`, async ({ request }) => {
      const res = await request.get(`/r/K7M2QX9P?to=${evil}`, noFollow);
      expect(res.status()).toBe(302);
      const loc = new URL(res.headers()["location"]);
      expect(loc.hostname).not.toContain("evil");
      expect(loc.pathname).toBe("/");
      expect(res.headers()["set-cookie"] ?? "").not.toMatch(/x=1/);
    });
  }

  test("a same-site `to` is honoured", async ({ request }) => {
    const res = await request.get(
      `/r/K7M2QX9P?to=${encodeURIComponent("/resources/visibility-scorecard?utm_source=t")}`,
      noFollow,
    );
    expect(new URL(res.headers()["location"]).pathname).toBe("/resources/visibility-scorecard");
  });
});

test.describe("Referral APIs reject anonymous callers", () => {
  test("GET /api/referral → 401", async ({ request }) => {
    expect((await request.get("/api/referral")).status()).toBe(401);
  });

  test("POST /api/referral/validate → 401", async ({ request }) => {
    const res = await request.post("/api/referral/validate", {
      data: { code: "K7M2QX9P", bundleId: "core", currency: "ngn" },
    });
    expect(res.status()).toBe(401);
  });

  test("PATCH /api/admin/referrals/[id] → 401 (and bad id → 404)", async ({ request }) => {
    const ok = await request.patch("/api/admin/referrals/11111111-1111-4111-8111-111111111111", { data: { action: "paid" } });
    expect(ok.status()).toBe(401);
    const bad = await request.patch("/api/admin/referrals/not-a-uuid", { data: {} });
    expect(bad.status()).toBe(404);
  });

  test("dashboard and admin referral pages require sign-in", async ({ request }) => {
    for (const path of ["/dashboard/referrals", "/admin/referrals"]) {
      const res = await request.get(path, { maxRedirects: 0 });
      expect([301, 302, 307, 308]).toContain(res.status());
      expect(res.headers()["location"]).toContain("/signin");
    }
  });
});

test.describe("Shared scorecard result /s/[token]", () => {
  for (const token of ["short", "%27%20OR%201=1--aaaaaaaaaa", "AAAAAAAAAAAAAAAAAAAAAA"]) {
    test(`unknown or malformed token 404s: ${token}`, async ({ request }) => {
      expect((await request.get(`/s/${token}`)).status()).toBe(404);
    });
  }

  // Path traversal is rejected by the hosting edge (400/403) before it reaches the app,
  // and by the app (404) when run locally. The only unacceptable outcomes are success or a 5xx.
  test("path traversal in the token is never served", async ({ request }) => {
    const res = await request.get("/s/../../etc/passwd");
    expect([400, 403, 404]).toContain(res.status());
  });

  test("share endpoint rejects a malformed lead id", async ({ request }) => {
    expect((await request.post("/api/scorecard/not-a-uuid/share")).status()).toBe(404);
  });

  test("share endpoint never reveals a lead for a random id", async ({ request }) => {
    const res = await request.post("/api/scorecard/11111111-1111-4111-8111-111111111111/share");
    // 404 once the DB is migrated; 503 while the migration is pending. Never 200.
    expect([404, 503]).toContain(res.status());
  });
});
