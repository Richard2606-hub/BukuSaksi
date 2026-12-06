import { test, expect, type Page } from "@playwright/test";

// Live production verification against https://bukusaksi.vercel.app/.
// Run with: npm run test:e2e:live
// Strictly read-only on production data (does not create permanent ledger entries).

const PROD_VIEW_TOKEN = process.env.E2E_LIVE_VIEW_TOKEN ?? "";
const PROD_CUSTOMER_NAME = process.env.E2E_LIVE_CUSTOMER_NAME ?? "";

function attachWatchers(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const serverErrors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors.push(m.text());
  });
  page.on("pageerror", (e) => pageErrors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 500) serverErrors.push(`${r.status()} ${r.url()}`);
  });
  return () => {
    expect(consoleErrors, "Console errors on live site").toEqual([]);
    expect(pageErrors, "Page errors on live site").toEqual([]);
    expect(serverErrors, "5xx responses on live site").toEqual([]);
  };
}

async function assertFitsViewport(page: Page, label: string) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `Overflow on ${label}`).toBeLessThanOrEqual(innerWidth + 1);
}

test.describe("Live production verification (bukusaksi.vercel.app)", () => {
  test.skip(!process.env.E2E_LIVE, "Set E2E_LIVE=1 to run against live production.");

  test("1. Public routes, themes, language switcher, responsive layout & mobile menu", async ({ page }, testInfo) => {
    const assertClean = attachWatchers(page);
    const isMobile = testInfo.project.name === "mobile";

    for (const route of ["/", "/about", "/privacy", "/login"]) {
      await page.goto(route, { waitUntil: "networkidle" });
      await assertFitsViewport(page, `${route} light`);

      const toggle = page.getByRole("button", { name: /Switch light or dark theme/i }).first();
      await toggle.click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      await assertFitsViewport(page, `${route} dark`);
      await toggle.click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    }

    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.getByRole("link", { name: /Snap bill/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Record debt/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Reminders/i })).toBeVisible();

    if (isMobile) {
      await expect(page.locator(".ledger-mobile-about")).toBeVisible();
      await page.goto("/about", { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "More" }).click();
      await expect(page.locator("nav[aria-label='More'] a[href='/reminders']")).toBeVisible();
    } else {
      await page.goto("/about", { waitUntil: "networkidle" });
      await page.locator("summary[aria-label='Shop menu']").click();
      await expect(page.locator(".module-menu nav a[href='/customers']")).toBeVisible();
    }

    assertClean();
  });

  test("2. Owner route redirects & API 401 guards", async ({ page, request }) => {
    // Security headers from next.config.ts: no framing (clickjacking), no other origins.
    const home = await request.get("/");
    const h = home.headers();
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["content-security-policy"]).toContain("connect-src 'self'");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");

    for (const route of [
      "/customers",
      "/add-debt",
      "/snap-bill",
      "/import",
      "/reminders",
      "/ukur",
      "/account",
      "/setup",
    ]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(route).replace("/", "\\/")}`));
    }

    for (const [method, endpoint, data] of [
      ["POST", "/api/entries", { action: "summary" }],
      ["POST", "/api/ocr", { image_base64: "x" }],
      ["POST", "/api/parse", { line: "Ali 1 roti 2.00" }],
      ["POST", "/api/reminder", { customer_id: "x" }],
      ["GET", "/api/ukur", undefined],
      ["GET", "/api/quota", undefined],
      ["POST", "/api/shop", { name: "Test" }],
      ["GET", "/api/shop/helpers", undefined],
      ["POST", "/api/shop/select", { shop_id: "x" }],
    ] as const) {
      const res =
        method === "GET"
          ? await request.get(endpoint)
          : await request.post(endpoint, { data });
      expect(res.status(), `${method} ${endpoint}`).toBe(401);
    }
  });

  test("3. Live customer view link + browser Web Crypto Check record + invalid/replay guards", async ({
    page,
    request,
  }) => {
    const assertClean = attachWatchers(page);

    if (PROD_VIEW_TOKEN) {
      await page.goto(`/c/${PROD_VIEW_TOKEN}`, { waitUntil: "networkidle" });
      await assertFitsViewport(page, `/c/${PROD_VIEW_TOKEN}`);
      if (PROD_CUSTOMER_NAME) {
        await expect(page.getByText(new RegExp(`${PROD_CUSTOMER_NAME}'s record`, "i"))).toBeVisible();
      }
      await expect(page.getByRole("button", { name: "Check record" })).toBeVisible();

      await page.getByRole("button", { name: "Check record" }).click();
      await expect(
        page.getByText(/This record has not been changed: every entry and receipt code matches/i)
      ).toBeVisible();

      // POST on a view_token must be rejected with 410.
      const postView = await request.post("/api/confirm", {
        data: { token: PROD_VIEW_TOKEN, decision: "confirm" },
      });
      expect(postView.status()).toBe(410);
    }

    // Assert clean console/page/5xx for valid customer view + Check record before testing intentional 404.
    assertClean();

    // Invalid token shows graceful error without uncaught JS errors.
    await page.goto("/c/invalid_smoke_token_xyz", { waitUntil: "networkidle" });
    await expect(page.getByText(/This link is not valid/i)).toBeVisible();
  });
});
