import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// Helper to watch for runtime errors and HTTP 5xx during every test.
function attachErrorWatchers(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const serverErrors: string[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  page.on("response", (res) => {
    if (res.status() >= 500) {
      serverErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  return {
    assertClean() {
      expect(consoleErrors, "Unexpected console.error").toEqual([]);
      expect(pageErrors, "Unexpected uncaught pageerror").toEqual([]);
      expect(serverErrors, "Unexpected 5xx response").toEqual([]);
    },
  };
}

async function assertNoHorizontalOverflow(page: Page, routeLabel: string) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    overflow.scrollWidth,
    `Horizontal overflow on ${routeLabel}: scrollWidth=${overflow.scrollWidth} > innerWidth=${overflow.innerWidth}`
  ).toBeLessThanOrEqual(overflow.innerWidth + 1);
}

function makeTinyPngBuffer(): Buffer {
  return Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64"
  );
}

test.describe("Buku Saksi full E2E (Desktop & Mobile)", () => {
  test("1. Layout, responsive nav, light/dark themes, language switch, and zero overflow across all routes", async ({
    page,
  }, testInfo) => {
    const watch = attachErrorWatchers(page);
    const isMobile = testInfo.project.name === "mobile";

    const routes = [
      "/",
      "/about",
      "/privacy",
      "/login",
      "/snap-bill",
      "/add-debt",
      "/import",
      "/customers",
      "/reminders",
      "/ukur",
      "/account",
    ];

    for (const route of routes) {
      await page.goto(route, { waitUntil: "networkidle" });
      await assertNoHorizontalOverflow(page, `${route} (light)`);

      const toggle = page.getByRole("button", { name: /Switch light or dark theme/i });
      if ((await toggle.count()) > 0) {
        await toggle.first().click();
        await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
        await assertNoHorizontalOverflow(page, `${route} (dark)`);
        await toggle.first().click();
        await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
      }
    }

    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.getByRole("link", { name: /Snap bill/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Record debt/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Reminders/i })).toBeVisible();

    // Language switch round-trip (EN -> BM -> EN).
    await Promise.all([
      page.waitForEvent("load"),
      page.locator("header select.lang-switch").first().selectOption("ms"),
    ]);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("link", { name: /Bil Kilat/i })).toBeVisible();
    await Promise.all([
      page.waitForEvent("load"),
      page.locator("header select.lang-switch").first().selectOption("en"),
    ]);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("link", { name: /Snap bill/i })).toBeVisible();

    if (isMobile) {
      await expect(page.locator(".ledger-mobile-about")).toBeVisible();
      await page.goto("/customers", { waitUntil: "networkidle" });
      const moreBtn = page.getByRole("button", { name: "More" });
      await expect(moreBtn).toBeVisible();
      await moreBtn.click();
      await expect(page.locator("nav[aria-label='More'] a[href='/reminders']")).toBeVisible();
    } else {
      await page.goto("/customers", { waitUntil: "networkidle" });
      const menuBtn = page.locator("summary[aria-label='Shop menu']");
      await expect(menuBtn).toBeVisible();
      await menuBtn.click();
      await expect(page.locator(".module-menu nav a[href='/add-debt']")).toBeVisible();
    }

    watch.assertClean();
  });

  test("2. Core witness loop: Record debt -> Yes, confirm -> permanent view link -> Check record + live tamper detection", async ({
    page,
    request,
  }, testInfo) => {
    const watch = attachErrorWatchers(page);
    const customerName = `Ali_${testInfo.project.name}`;

    // 2a. Add debt with one-liner, IC note scrubbing, phone, and flags.
    await page.goto("/add-debt", { waitUntil: "networkidle" });
    await page.getByLabel(/Write one line/i).fill(`${customerName} 2 roti 1 milo 8.50`);
    await page.getByRole("button", { name: "Read line" }).click();

    await expect(page.locator("#debt-customer")).toHaveValue(customerName);
    await page.locator("#debt-phone").fill("0123456789");
    await page.getByText("Important", { exact: true }).click();
    await page.getByRole("button", { name: /Save & send to confirm/i }).click();

    await expect(page.getByText("Debt recorded")).toBeVisible();
    await expect(page.getByText(/Total RM8\.50/)).toBeVisible();

    const waHref = await page.getByRole("link", { name: "Send on WhatsApp" }).getAttribute("href");
    expect(waHref).toContain("https://wa.me/60123456789?text=");

    const confirmUrlText = await page.getByText(/^To confirm:/).textContent();
    const confirmUrl = confirmUrlText!.replace("To confirm:", "").trim();
    const confirmToken = confirmUrl.split("/c/")[1];
    expect(confirmToken).toBeTruthy();

    const viewUrlText = await page.getByText(/^Customer's permanent record:/).textContent();
    const viewUrl = viewUrlText!.replace("Customer's permanent record:", "").trim();
    const viewToken = viewUrl.split("/c/")[1];
    expect(viewToken).toBeTruthy();

    // Also test tamper-proof code calculation & IC scrubbing directly via API.
    const apiDebt = await request.post("/api/entries", {
      data: {
        action: "debt.create",
        customer_nickname: customerName,
        items: [{ name: "air", qty: 1, price_sen: 150 }],
        total_sen: 99999,
        note: "IC 900101-10-1234",
      },
    });
    expect(apiDebt.status()).toBe(200);
    const apiDebtJson = await apiDebt.json();
    expect(apiDebtJson.entry.amount_sen).toBe(150);
    expect(apiDebtJson.entry.note).toBe("IC [•••]");

    // 2b. Customer opens one-time confirm link and taps Yes, confirm.
    await page.goto(confirmUrl, { waitUntil: "networkidle" });
    await assertNoHorizontalOverflow(page, `/c/${confirmToken}`);
    await expect(page.getByText(`${customerName}'s record`)).toBeVisible();
    await expect(page.getByText("Check this entry")).toBeVisible();
    await expect(page.getByText("RM8.50").first()).toBeVisible();

    await page.getByRole("button", { name: "Yes, confirm" }).click();
    await expect(page.getByText(/The record is confirmed and sealed/i)).toBeVisible();

    // 2c. Replaying the spent one-time confirm token must fail with 410.
    const replay = await request.post("/api/confirm", {
      data: { token: confirmToken, decision: "dispute" },
    });
    expect(replay.status()).toBe(410);

    // Using permanent view_token on POST must also fail with 410.
    const postView = await request.post("/api/confirm", {
      data: { token: viewToken, decision: "confirm" },
    });
    expect(postView.status()).toBe(410);

    // 2d. Open permanent view link and run Check record (browser Web Crypto).
    await page.goto(viewUrl, { waitUntil: "networkidle" });
    await expect(page.getByText(/Your permanent link/i)).toBeVisible();
    await page.getByRole("button", { name: "Check record" }).click();
    await expect(
      page.getByText(/This record has not been changed: every entry and receipt code matches/i)
    ).toBeVisible();

    // 2e. Live tamper test: edit amount_sen directly in db.json and verify Check record catches it.
    const dbFile = path.join(process.env.E2E_DATA_DIR!, "db.json");
    const db = JSON.parse(fs.readFileSync(dbFile, "utf8"));
    const targetEntry = db.entries.find(
      (e: { id: string; amount_sen: number }) => e.id === apiDebtJson.entry.id
    );
    expect(targetEntry).toBeDefined();
    const originalAmount = targetEntry.amount_sen;
    targetEntry.amount_sen = 9900;
    fs.writeFileSync(dbFile, JSON.stringify(db, null, 2));

    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Check record" }).click();
    await expect(page.getByText(/entries don't match/i)).toBeVisible();
    await page.locator("summary", { hasText: "Technical details" }).click();
    await expect(page.getByText(/hash_mismatch/i)).toBeVisible();

    // Restore original amount so later tests remain clean.
    targetEntry.amount_sen = originalAmount;
    fs.writeFileSync(dbFile, JSON.stringify(db, null, 2));

    watch.assertClean();
  });

  test("3. Dispute (Not correct) -> UI Correction (Fix entry) -> Customer confirms -> Customers search, edit, payment & Reminders", async ({
    page,
    request,
  }, testInfo) => {
    const watch = attachErrorWatchers(page);
    const customerName = `Siti_${testInfo.project.name}`;

    // Create a debt without phone to verify copy-link fallback and no broken wa.me/60 link.
    await page.goto("/add-debt", { waitUntil: "networkidle" });
    await page.getByLabel(/Write one line/i).fill(`${customerName} 3 kuih 60.00`);
    await page.getByRole("button", { name: "Read line" }).click();
    await page.getByRole("button", { name: /Save & send to confirm/i }).click();

    await expect(page.getByRole("button", { name: "Copy confirmation link" })).toBeVisible();
    const confirmUrl = (await page.getByText(/^To confirm:/).textContent())!
      .replace("To confirm:", "")
      .trim();

    // Customer taps Not correct -> confirm dispute.
    await page.goto(confirmUrl, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Not correct" }).click();
    await page.getByRole("button", { name: "Yes, it's not correct" }).click();
    await expect(page.getByText(/The shop owner will contact you/i)).toBeVisible();

    // Check /customers: Not correct badge, search (when >1 customer), edit contact, Fix entry UI correction.
    await page.goto("/customers", { waitUntil: "networkidle" });
    await assertNoHorizontalOverflow(page, "/customers");
    const searchBox = page.getByLabel("Search name or number");
    if (await searchBox.isVisible()) await searchBox.fill(customerName);
    const card = page.locator("li", { hasText: customerName }).first();
    await expect(card).toBeVisible();
    await expect(card.getByText("Not correct")).toBeVisible();

    // Edit customer phone on /customers.
    await card.getByRole("button", { name: "Edit customer details" }).click();
    await card.getByLabel("WhatsApp number").fill("0198887777");
    await card.getByRole("button", { name: "Save" }).click();
    await expect(card.getByText(/0198887777/)).toBeVisible();

    // Owner records correction via UI sheet (RM60.00 -> RM6.00).
    await card.getByRole("button", { name: "Fix entry" }).click();
    const sheet = page.locator("dialog[open]");
    await expect(sheet).toBeVisible();
    await sheet.locator("#fix-amount").fill("6.00");
    await sheet.getByRole("button", { name: /Save correction & request confirm/i }).click();
    await expect(sheet.getByText("Correction recorded")).toBeVisible();
    const fixWaHref = await sheet.getByRole("link", { name: "Send to confirm on WhatsApp" }).getAttribute("href");
    expect(fixWaHref).toContain("https://wa.me/60198887777?text=");
    const fixLinkMatch = decodeURIComponent(fixWaHref!).match(/https?:\/\/\S+\/c\/[A-Za-z0-9_-]+/);
    expect(fixLinkMatch).toBeTruthy();
    await sheet.getByRole("button", { name: "Close" }).last().click();

    // Customer confirms the corrected RM6.00 entry.
    await page.goto(fixLinkMatch![0], { waitUntil: "networkidle" });
    await expect(page.getByText("RM6.00").first()).toBeVisible();
    await page.getByRole("button", { name: "Yes, confirm" }).click();
    await expect(page.getByText(/The record is confirmed and sealed/i)).toBeVisible();

    // Partial payment: RM2.50 out of RM6.00.
    await page.goto("/customers", { waitUntil: "networkidle" });
    const searchAfterFix = page.getByLabel("Search name or number");
    if (await searchAfterFix.isVisible()) await searchAfterFix.fill(customerName);
    const cardAfterFix = page.locator("li", { hasText: customerName }).first();
    await expect(cardAfterFix.getByText("Not correct")).toHaveCount(0);
    await cardAfterFix.getByRole("button", { name: "Record payment" }).click();
    const paySheet = page.locator("dialog[open]");
    await paySheet.locator("#pay-amount").fill("2.50");
    await paySheet.getByRole("button", { name: "Save & issue receipt" }).click();
    await expect(paySheet.getByText("Payment recorded")).toBeVisible();
    await paySheet.getByRole("button", { name: "Close" }).last().click();
    await expect(cardAfterFix.getByText("RM3.50")).toBeVisible();

    const summaryRes = await request.post("/api/entries", { data: { action: "summary" } });
    const summary = await summaryRes.json();
    const siti = summary.customers.find((c: { nickname: string }) => c.nickname === customerName);
    expect(siti).toBeDefined();

    // Reminders: test tones & languages + Pengawal toneCheck blocking banned words.
    await page.goto("/reminders", { waitUntil: "networkidle" });
    await assertNoHorizontalOverflow(page, "/reminders");
    await page.locator("#recipient").selectOption(siti.id);

    for (const [toneLabel, langCode] of [
      ["Gentle", "bm"],
      ["Normal", "english"],
      ["Firm", "manglish"],
    ]) {
      await page.locator("label.choice", { hasText: toneLabel }).click();
      await page.locator("main select.lang-switch").selectOption(langCode);
      await page.getByRole("button", { name: "Draft reminder" }).click();
      await expect(page.getByText(/Tone check passed/i)).toBeVisible();
      await expect(page.getByLabel("Message preview")).toContainText("RM3.50");
    }

    // Type a banned threat word into preview -> Open WhatsApp must disappear.
    await page.getByLabel("Message preview").fill("Bayar sekarang atau saya saman mahkamah!");
    await expect(page.getByText(/Check the tone before sending:.*legal threat/i)).toBeVisible();
    await expect(page.getByRole("link", { name: "Open WhatsApp" })).toHaveCount(0);

    // Clean message restores Open WhatsApp link with updated text.
    await page.getByLabel("Message preview").fill(`Hi ${customerName}, balance RM3.50 please. Thank you!`);
    await expect(page.getByText(/Tone check passed/i)).toBeVisible();
    const remWa = await page.getByRole("link", { name: "Open WhatsApp" }).getAttribute("href");
    expect(remWa).toContain("https://wa.me/60198887777?text=");

    // Pay remaining RM3.50 -> balance hits RM0.00.
    await page.goto("/customers", { waitUntil: "networkidle" });
    const searchFinal = page.getByLabel("Search name or number");
    if (await searchFinal.isVisible()) await searchFinal.fill(customerName);
    const updatedCard = page.locator("li", { hasText: customerName }).first();
    await updatedCard.getByRole("button", { name: "Record payment" }).click();
    const finalPaySheet = page.locator("dialog[open]");
    await finalPaySheet.getByRole("button", { name: /Full balance: RM3\.50/ }).click();
    await finalPaySheet.getByRole("button", { name: "Save & issue receipt" }).click();
    await expect(finalPaySheet.getByText("Payment recorded")).toBeVisible();
    await finalPaySheet.getByRole("button", { name: "Close" }).last().click();
    await expect(updatedCard.getByText("RM0.00")).toBeVisible();

    watch.assertClean();
  });

  test("4. DuitNow QR + Snap bill (print, receipt, debt) + Import review UI + Stats", async ({
    page,
  }, testInfo) => {
    const watch = attachErrorWatchers(page);
    const png = makeTinyPngBuffer();

    // 4a. Upload DuitNow QR on /account.
    await page.goto("/account", { waitUntil: "networkidle" });
    await assertNoHorizontalOverflow(page, "/account");
    await page.locator('input[type="file"]').setInputFiles({
      name: "qr.png",
      mimeType: "image/png",
      buffer: png,
    });
    await expect(page.locator('img[alt="Shop DuitNow QR"]').first()).toBeVisible();

    // 4b. Snap bill: multi-photo attach + remove + manual entry -> QR visible -> Print -> Paid Now -> Receipt.
    await page.goto("/snap-bill", { waitUntil: "networkidle" });
    await assertNoHorizontalOverflow(page, "/snap-bill");

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles([
      { name: "order1.png", mimeType: "image/png", buffer: png },
      { name: "order2.png", mimeType: "image/png", buffer: png },
    ]);
    await expect(page.locator('img[alt="Order 1"]')).toBeVisible();
    await expect(page.locator('img[alt="Order 2"]')).toBeVisible();

    await page.getByRole("button", { name: "Remove photo 2" }).click();
    await expect(page.locator('img[alt="Order 2"]')).toHaveCount(0);

    await page.getByRole("button", { name: /Or type the items yourself/i }).click();
    await page.getByLabel("Item name").first().fill("Nasi Lemak");
    await page.locator('input[aria-label="Quantity"]').first().fill("2");
    await page.getByLabel("Unit price (RM)").first().fill("3.50");
    await page.locator("#bill-customer").fill(`Yati_${testInfo.project.name}`);
    await page.locator("#bill-phone").fill("01122334455");

    await expect(page.getByText("RM7.00").first()).toBeVisible();
    await page.getByRole("button", { name: "Prepare bill" }).click();
    await expect(page.getByText(/Bill ready · RM7\.00/)).toBeVisible();
    await expect(page.getByRole("button", { name: /Print bill/i })).toBeVisible();
    await expect(page.locator('img[alt="Shop DuitNow QR"]').first()).toBeVisible();

    await page.getByRole("button", { name: /Mark paid & issue receipt/i }).click();
    await expect(page.getByText("Receipt sealed", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Send on WhatsApp" })).toBeVisible();

    // 4c. Second bill -> Make it a debt.
    await page.goto("/snap-bill", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Or type the items yourself/i }).click();
    await page.getByLabel("Item name").first().fill("Teh Tarik");
    await page.getByLabel("Unit price (RM)").first().fill("2.50");
    await page.locator("#bill-customer").fill(`Bala_${testInfo.project.name}`);
    await page.getByRole("button", { name: "Prepare bill" }).click();
    await page.getByRole("button", { name: /Make it a debt/i }).click();
    await expect(page.getByText(/The bill is now a debt/)).toBeVisible();

    // Remove DuitNow QR on /account to leave clean state.
    await page.goto("/account", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Remove QR" }).click();
    await expect(page.locator('img[alt="Shop DuitNow QR"]')).toHaveCount(0);

    // 4d. Import Book: mock /api/ocr response with low-confidence row + paid row, verify review table & opening.import.
    await page.route("**/api/ocr", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          rows: [
            {
              customer: `BookCust_${testInfo.project.name}`,
              item: "Beras 5kg",
              amount_text: "RM18.00",
              amount_sen: 1800,
              date_text: "01/12",
              paid: false,
              confidence: 0.55,
            },
            {
              customer: "AlreadyPaid",
              item: "Gula",
              amount_text: "RM3.00",
              amount_sen: 300,
              date_text: "01/12",
              paid: true,
              confidence: 0.95,
            },
          ],
          quota: { bucket: "photo", used: 1, limit: 100, remaining: 99, low: false, exhausted: false, resets_at: new Date().toISOString() },
        }),
      });
    });

    await page.goto("/import", { waitUntil: "networkidle" });
    await assertNoHorizontalOverflow(page, "/import");
    await page.locator('input[type="file"]').setInputFiles({
      name: "555.png",
      mimeType: "image/png",
      buffer: png,
    });
    await page.getByRole("button", { name: "Read page" }).click();

    await expect(page.getByText("Check how this line was read")).toBeVisible();
    await expect(page.getByText("Marked paid in the book")).toBeVisible();
    await page.getByRole("button", { name: /Save as opening balances \(1\)/ }).click();
    await expect(page.getByText(/Opening balances saved/i)).toBeVisible();

    // 4e. Check /ukur telemetry reflects events.
    await page.goto("/ukur", { waitUntil: "networkidle" });
    await assertNoHorizontalOverflow(page, "/ukur");
    await expect(page.getByText("Today's ILMU limits")).toBeVisible();
    await expect(page.getByText("Recent activity")).toBeVisible();

    watch.assertClean();
  });

  test("5. Login page UX: Google CTA + mocked 429 rate-limit message & cooldown", async ({
    page,
  }) => {
    const watch = attachErrorWatchers(page);

    await page.goto("/login", { waitUntil: "networkidle" });
    await assertNoHorizontalOverflow(page, "/login");

    const googleBtn = page.getByRole("link", { name: /Sign in with Google/i });
    await expect(googleBtn).toBeVisible();
    await expect(googleBtn).toHaveAttribute("href", /\/api\/auth\/google/);

    await page.route("**/api/auth/signin", async (route) => {
      await route.fulfill({
        status: 429,
        contentType: "application/json",
        body: JSON.stringify({
          error:
            "The email sending limit is reached for now. Please wait 45 seconds. Try signing in with Google below, or try again shortly.",
          code: "rate_limit",
          retry_after: 45,
        }),
      });
    });

    watch.assertClean();

    await page.getByLabel("Email").fill("testowner@gmail.com");
    await page.getByRole("button", { name: "Send link" }).click();

    await expect(page.locator("p[role='alert']")).toContainText(/email sending limit/i);
    await expect(page.getByRole("button", { name: /Wait \d+ s/ })).toBeDisabled();
  });

  test("6. Shop bar: current shop on every shop page, switch in place, unsaved drafts kept per shop", async ({
    page,
  }) => {
    const watch = attachErrorWatchers(page);

    // Local mode has one shop; fake a person who owns one shop and helps in another.
    let current = "shop-a";
    const shops = [
      { id: "shop-a", name: "Kedai Ujian", role: "owner" },
      { id: "shop-b", name: "Kedai Kedua Mak Cik Rosnah Yang Namanya Agak Panjang", role: "helper" },
    ];
    await page.route("**/api/shop", (route) =>
      route.request().method() === "GET"
        ? route.fulfill({ json: { shops, has_any_shop: true, current_id: current } })
        : route.continue()
    );
    await page.route("**/api/shop/select", async (route) => {
      current = JSON.parse(route.request().postData() ?? "{}").shop_id;
      await route.fulfill({ json: { ok: true } });
    });
    const shopBar = () => page.getByRole("region", { name: "Current shop" });

    // 6a. On every shop page, with no overflow even with a long second shop name around.
    for (const route of ["/add-debt", "/snap-bill", "/customers", "/reminders", "/import", "/ukur", "/account"]) {
      await page.goto(route, { waitUntil: "networkidle" });
      await expect(shopBar()).toContainText("Kedai Ujian");
      await expect(shopBar()).toContainText("Owner");
      await assertNoHorizontalOverflow(page, `${route} with shop bar`);
    }

    // 6b. Not on public pages.
    for (const route of ["/about", "/privacy", "/login"]) {
      await page.goto(route, { waitUntil: "networkidle" });
      await expect(shopBar()).toHaveCount(0);
    }

    // 6c. Half-typed debt in shop A, switch to shop B from the bar: the draft stays with shop A.
    await page.goto("/add-debt", { waitUntil: "networkidle" });
    await expect(shopBar()).toContainText("Kedai Ujian");
    const line = page.getByLabel(/Write one line/i);
    await line.fill("Ali 2 roti 1 milo 8.50");

    await shopBar().getByRole("button", { name: /Switch/ }).click();
    await expect(shopBar().getByRole("group", { name: "Choose a shop" })).toBeVisible();
    await shopBar().getByRole("button", { name: /Kedai Kedua/ }).click();
    await expect(shopBar()).toContainText("Kedai Kedua");
    await expect(shopBar()).toContainText("Helper");
    await expect(line).toHaveValue("");
    await assertNoHorizontalOverflow(page, "/add-debt in shop B");

    // 6d. Back to shop A: its draft comes back.
    await shopBar().getByRole("button", { name: /Switch/ }).click();
    await shopBar().getByRole("button", { name: /Kedai Ujian/ }).click();
    await expect(shopBar()).toContainText("Owner");
    await expect(line).toHaveValue("Ali 2 roti 1 milo 8.50");

    // 6e. Escape closes the list.
    await shopBar().getByRole("button", { name: /Switch/ }).click();
    await page.keyboard.press("Escape");
    await expect(shopBar().getByRole("group", { name: "Choose a shop" })).toHaveCount(0);

    watch.assertClean();
  });
});
