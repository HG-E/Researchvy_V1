import { test, expect } from "@playwright/test";

// Guards and input handling around event posting. Signed-in flows
// (submit → review → publish → RSVP) still need a manual pass.
test.describe("Events hardening", () => {
  test("submitting requires sign-in", async ({ request }) => {
    const res = await request.post("/api/events", { data: { title: "x" } });
    expect(res.status()).toBe(401);
  });

  test("admin create and review reject anonymous callers", async ({ request }) => {
    expect((await request.post("/api/admin/events", { data: {} })).status()).toBe(401);
    const review = await request.patch("/api/admin/events/00000000-0000-0000-0000-000000000000/review", {
      data: { action: "publish" },
    });
    expect(review.status()).toBe(401);
  });

  test("listing survives hostile search and paging input", async ({ request }) => {
    const res = await request.get("/api/events?search=a%2Cstatus.eq.pending)&limit=abc&offset=-5");
    expect(res.status()).toBe(200);
    const { data } = await res.json();
    for (const e of data) expect(["published", "featured"]).toContain(e.status);
  });

  test("events page renders with a filter-injection query", async ({ page }) => {
    const res = await page.goto("/events?q=%25%2C(status.eq.pending", { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBe(200);
    await expect(page.locator("h1").first()).toBeVisible();
  });
});
