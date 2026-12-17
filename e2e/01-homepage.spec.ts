import { test, expect } from "@playwright/test";

test.describe("Homepage", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
  });

  test("page loads with correct title", async ({ page }) => {
    await expect(page).toHaveTitle(/Researchvy/i);
  });

  test("page titles name the brand exactly once", async ({ page }) => {
    // Regression: the title helper and the layout template both appended
    // "| Researchvy", so every title read "X | Researchvy | Researchvy".
    for (const path of ["/", "/about", "/clinics", "/events", "/insights"]) {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      const title = await page.title();
      expect(title.match(/Researchvy/gi)?.length ?? 0, title).toBeLessThanOrEqual(
        // "About Researchvy | Researchvy" legitimately contains the word twice
        path === "/about" ? 2 : 1
      );
      expect(title, title).not.toMatch(/\|\s*Researchvy\s*\|\s*Researchvy/i);
    }
  });

  test("hero headline is visible", async ({ page }) => {
    const h1 = page.locator("h1");
    await expect(h1).toBeVisible();
    const text = await h1.textContent();
    expect(text).toMatch(/great research/i);
  });

  test("hero rotating word cycles (seen / cited / found)", async ({ page }) => {
    const rotatingWords = ["seen.", "cited.", "found.", "read.", "heard."];
    const h1Text = await page.locator("h1").textContent();
    const hasWord = rotatingWords.some((w) => h1Text?.toLowerCase().includes(w));
    expect(hasWord).toBe(true);
  });

  test("'Join the Clinic' CTA is visible and links to WhatsApp or clinics", async ({ page }) => {
    // Two "Join the Clinic" links can exist (hero + elsewhere) — use first()
    const btn = page.getByRole("link", { name: /join the clinic/i }).first();
    await expect(btn).toBeVisible();
    const href = await btn.getAttribute("href");
    // WhatsApp short URL is wa.me — also accept /clinics path
    expect(href).toMatch(/wa\.me|whatsapp|clinics/i);
  });

  test("'Get My Free Visibility Score' CTA links to scorecard", async ({ page }) => {
    const btn = page.getByRole("link", { name: /get my free visibility score/i }).first();
    await expect(btn).toBeVisible();
    const href = await btn.getAttribute("href");
    expect(href).toContain("visibility-scorecard");
  });

  test("hero stat pills show 4 verifiable numbers", async ({ page }) => {
    // Wait for Framer Motion animations to complete
    await page.waitForTimeout(1500);
    for (const stat of ["38+", "≤20", "5", "100+"]) {
      await expect(page.getByText(stat, { exact: true }).first()).toBeVisible();
    }
  });

  test("trust micro-copy is present", async ({ page }) => {
    await page.waitForTimeout(1000);
    await expect(page.getByText(/38\+ countries/i).first()).toBeVisible();
    await expect(page.getByText(/certified on completion/i).first()).toBeVisible();
  });

  test("image on right column loads (no broken img)", async ({ page, isMobile }) => {
    test.skip(isMobile, "Hero photo is desktop-only (hidden below lg)");
    const heroImg = page.locator("section img").first();
    await expect(heroImg).toBeVisible();
    const naturalWidth = await heroImg.evaluate((img: HTMLImageElement) => img.naturalWidth);
    expect(naturalWidth).toBeGreaterThan(0);
  });

  test("'Three steps to research that gets found' section renders", async ({ page }) => {
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(500);
    await expect(page.getByText(/three steps to research that gets found/i)).toBeVisible();
  });

  // Scope to the journey section so we never match hidden or duplicate text elsewhere
  const bridge = (page: import("@playwright/test").Page) =>
    page.locator("section", { has: page.getByText(/three steps to research that gets found/i) });

  async function expectStepCard(
    page: import("@playwright/test").Page,
    title: string,
    price: RegExp,
  ) {
    // The section mounts and animates in on scroll; on a slow mobile connection a
    // single scroll-then-assert can run before it exists (blank page). Retry the
    // scroll + visibility checks together.
    const section = bridge(page);
    await expect(async () => {
      await section.scrollIntoViewIfNeeded({ timeout: 2_000 });
      await expect(section.getByRole("heading", { name: title })).toBeVisible({ timeout: 2_000 });
      await expect(section.getByText(price).first()).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
  }

  test("Step 01 Visibility Scorecard card visible", async ({ page }) => {
    await expectStepCard(page, "Visibility Scorecard", /free · 5 min/i);
  });

  test("Step 02 Digital Visibility Clinic card visible", async ({ page }) => {
    await expectStepCard(page, "Digital Visibility Clinic", /from \$79/i);
  });

  test("Step 03 Private Consulting card visible", async ({ page }) => {
    await expectStepCard(page, "Private Consulting", /from \$209/i);
  });

  test("impact narrative section renders journey steps", async ({ page }) => {
    await expect(page.getByText(/your research is meant to/i)).toBeVisible();
    await expect(page.getByText(/research happens/i)).toBeVisible();
  });

  test("testimonials section has at least one name", async ({ page }) => {
    // Desktop grid and mobile carousel both render the name; only one is visible per viewport
    // The section is client-rendered and animates in on scroll, so on a slow mobile
    // connection a single scroll-then-assert can run before it has mounted. Retry
    // the scroll + visibility check together instead of asserting once.
    const name = page.getByText(/Dr\. A\. Mensah/i).locator("visible=true").first();
    await expect(async () => {
      await name.scrollIntoViewIfNeeded({ timeout: 2_000 });
      await expect(name).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
  });

  test("footer has contact email", async ({ page }) => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(500);
    await expect(page.getByText(/info@researchvy\.com/i).first()).toBeVisible();
  });

  test("footer copyright year is 2026", async ({ page }) => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(500);
    await expect(page.getByText(/© 2026 Researchvy/i)).toBeVisible();
  });

  test("no console errors on load", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(3000);
    const realErrors = errors.filter(
      (e) =>
        !e.includes("Extension") &&
        !e.includes("favicon") &&
        !e.includes("404") &&
        // Dev-server only: React uses eval() in development, which the site CSP blocks.
        !e.includes("eval() is not supported")
    );
    expect(realErrors).toHaveLength(0);
  });
});
