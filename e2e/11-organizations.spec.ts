import { test, expect } from "@playwright/test";

// Multi-tenancy surface: auth guards and public-profile behaviour.
// DB-backed happy paths (create → approve → public page) need a signed-in
// session and migration 031 applied, so they're covered manually for now.
test.describe("Organizations", () => {
  test("GET /api/orgs requires sign-in", async ({ request }) => {
    const res = await request.get("/api/orgs");
    expect(res.status()).toBe(401);
  });

  test("POST /api/orgs requires sign-in", async ({ request }) => {
    const res = await request.post("/api/orgs", { data: { name: "Acme", type: "individual" } });
    expect(res.status()).toBe(401);
  });

  test("admin approval endpoint rejects anonymous callers", async ({ request }) => {
    const res = await request.patch("/api/admin/orgs/00000000-0000-0000-0000-000000000000", {
      data: { status: "active" },
    });
    expect(res.status()).toBe(403);
  });

  test("unknown organization profile returns 404", async ({ page }) => {
    const res = await page.goto("/o/this-org-does-not-exist", { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBe(404);
  });

  test("dashboard organizations page redirects anonymous users to sign-in", async ({ page }) => {
    await page.goto("/dashboard/organizations", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/signin/, { timeout: 20_000 });
  });
});
