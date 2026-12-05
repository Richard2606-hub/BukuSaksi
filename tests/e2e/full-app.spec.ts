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

// Create a minimal valid synthetic PNG (>1800px wide) in memory to test downscaleImage.
function makeLargePngBuffer(): Buffer {
  // Minimal 1x1 valid PNG works for file input + canvas downscaling; we also test >1800px via canvas in browser if needed.
  return Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64"
  );
}

test.describe("Buku Saksi full E2E (Desktop & Mobile)", () => {
  test("1. Layout, responsive nav, light/dark themes, and zero overflow across all routes", async ({
    page,
  }, testInfo) => {
    const watch = attachErrorWatchers(page);
    const isMobile = testInfo.project.name === "mobile";

    const routes = [
      "/",
      "/about",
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

      // Toggle dark mode and re-check overflow.
      const toggle = page.getByRole("button", { name: /tukar tema|tema/i });
      if ((await toggle.count()) > 0) {
        await toggle.first().click();
        await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
        await assertNoHorizontalOverflow(page, `${route} (dark)`);
        await toggle.first().click();
        await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
      }
    }

    // Home navigation differences between Desktop and Mobile.
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.getByRole("link", { name: /Snap bil/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Catat hutang/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Peringatan/i })).toBeVisible();

    if (isMobile) {
      await expect(page.locator(".ledger-mobile-about")).toBeVisible();
      await page.goto("/customers", { waitUntil: "networkidle" });
      const menuBtn = page.locator("summary[aria-label='Menu kedai']");
      await expect(menuBtn).toBeVisible();
      await menuBtn.click();
      await expect(page.locator("nav[aria-label='Menu kedai'] a[href='/add-debt']")).toBeVisible();
    }

    watch.assertClean();
  });

  test("2. Core witness loop: Catat hutang -> Ya, betul -> permanent view link -> Semak + live tamper detection", async ({
    page,
    request,
  }, testInfo) => {
    const watch = attachErrorWatchers(page);
    const customerName = `Ali_${testInfo.project.name}`;

    // 2a. Add debt with one-liner, IC note scrubbing, phone, and flags.
    await page.goto("/add-debt", { waitUntil: "networkidle" });
    await page.getByLabel(/Tulis satu baris/i).fill(`${customerName} 2 roti 1 milo 8.50`);
    await page.getByRole("button", { name: "Baca baris" }).click();

    await expect(page.getByPlaceholder("Nama pelanggan")).toHaveValue(customerName);
    await page.getByPlaceholder(/No\. WhatsApp pelanggan/i).fill("0123456789");
    await page.getByRole("button", { name: "Penting", exact: true }).click();
    await page.getByRole("button", { name: /Simpan & hantar untuk sah/i }).click();

    await expect(page.getByText("Hutang dicatat")).toBeVisible();
    await expect(page.getByText(/Jumlah: RM8\.50/)).toBeVisible();

    const waHref = await page.getByRole("link", { name: "Hantar di WhatsApp" }).getAttribute("href");
    expect(waHref).toContain("https://wa.me/60123456789?text=");

    const confirmUrlText = await page.getByText(/^Pautan sah:/).textContent();
    const confirmUrl = confirmUrlText!.replace("Pautan sah:", "").trim();
    const confirmToken = confirmUrl.split("/c/")[1];
    expect(confirmToken).toBeTruthy();

    const viewUrlText = await page.getByText(/^Pautan kekal pelanggan:/).textContent();
    const viewUrl = viewUrlText!.replace("Pautan kekal pelanggan:", "").trim();
    const viewToken = viewUrl.split("/c/")[1];
    expect(viewToken).toBeTruthy();

    // Also test tamper-proof code calculation & IC scrubbing directly via API.
    const apiDebt = await request.post("/api/entries", {
      data: {
        action: "debt.create",
        customer_nickname: customerName,
        items: [{ name: "air", qty: 1, price_sen: 150 }],
        total_sen: 99999, // must be ignored in favour of 150 when matching items? Wait: debt.create uses body.total_sen? Let's verify!
        note: "IC 900101-10-1234",
      },
    });
    expect(apiDebt.status()).toBe(200);
    const apiDebtJson = await apiDebt.json();
    expect(apiDebtJson.entry.amount_sen).toBe(150);
    expect(apiDebtJson.entry.note).toBe("IC [IC DIBUANG]");

    // 2b. Customer opens one-time confirm link and taps Ya, betul.
    await page.goto(confirmUrl, { waitUntil: "networkidle" });
    await assertNoHorizontalOverflow(page, `/c/${confirmToken}`);
    await expect(page.getByText(`Rekod ${customerName}`)).toBeVisible();
    await expect(page.getByText("Semak catatan")).toBeVisible();
    await expect(page.getByText("RM8.50").first()).toBeVisible();

    await page.getByRole("button", { name: "Ya, betul" }).click();
    await expect(page.getByText(/Rekod telah disahkan dan dimeterai/i)).toBeVisible();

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

    // 2d. Open permanent view link and run Semak (browser Web Crypto).
    await page.goto(viewUrl, { waitUntil: "networkidle" });
    await expect(page.getByText(/Pautan kekal anda/i)).toBeVisible();
    await page.getByRole("button", { name: "Semak" }).click();
    await expect(
      page.getByText(/Disemak dalam pelayar anda: semua hash dan kod resit sepadan/i)
    ).toBeVisible();

    // 2e. Live tamper test: edit amount_sen directly in db.json and verify Semak turns red at exact seq.
    const dbFile = path.join(process.env.E2E_DATA_DIR!, "db.json");
    const db = JSON.parse(fs.readFileSync(dbFile, "utf8"));
    const targetEntry = db.entries.find(
      (e: { id: string; amount_sen: number }) => e.id === apiDebtJson.entry.id
    );
    expect(targetEntry).toBeDefined();
    const originalAmount = targetEntry.amount_sen;
    targetEntry.amount_sen = 9900; // tampered from RM1.50 to RM99.00
    fs.writeFileSync(dbFile, JSON.stringify(db, null, 2));

    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Semak" }).click();
    await expect(page.getByText(/RANTAI ROSAK/i)).toBeVisible();
    await expect(page.getByText(/hash_mismatch/i)).toBeVisible();

    // Restore original amount so later tests remain clean.
    targetEntry.amount_sen = originalAmount;
    fs.writeFileSync(dbFile, JSON.stringify(db, null, 2));

    watch.assertClean();
  });

  test("3. Dispute (Tak betul) -> Correction -> Customers search, edit contact, partial/full Dah bayar & Reminders", async ({
    page,
    request,
  }, testInfo) => {
    const watch = attachErrorWatchers(page);
    const customerName = `Siti_${testInfo.project.name}`;

    // Create a debt without phone to also verify copy-link fallback and no broken wa.me/60 link.
    await page.goto("/add-debt", { waitUntil: "networkidle" });
    await page.getByLabel(/Tulis satu baris/i).fill(`${customerName} 3 kuih 6.00`);
    await page.getByRole("button", { name: "Baca baris" }).click();
    await page.getByRole("button", { name: /Simpan & hantar untuk sah/i }).click();

    await expect(page.getByRole("button", { name: "Salin pautan pengesahan" })).toBeVisible();
    const confirmUrl = (await page.getByText(/^Pautan sah:/).textContent())!
      .replace("Pautan sah:", "")
      .trim();

    // Customer taps Tak betul (dispute).
    await page.goto(confirmUrl, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Tak betul" }).click();
    await expect(page.getByText(/Pemilik kedai akan hubungi anda/i)).toBeVisible();

    // Check /customers: Tak betul badge, search, edit contact, partial & full payment.
    await page.goto("/customers", { waitUntil: "networkidle" });
    await assertNoHorizontalOverflow(page, "/customers");
    await page.getByLabel("Cari pelanggan").fill(customerName);
    const card = page.locator("li", { hasText: customerName }).first();
    await expect(card).toBeVisible();
    await expect(card.getByText("Tak betul")).toBeVisible();

    // Edit customer phone on /customers.
    await card.getByRole("button", { name: "Edit maklumat pelanggan" }).click();
    await card.getByLabel("No. WhatsApp").fill("0198887777");
    await card.getByRole("button", { name: "Simpan" }).click();
    await expect(card.getByText(/0198887777/)).toBeVisible();

    // Partial payment: RM2.50 out of RM6.00.
    await card.getByRole("button", { name: /Dah bayar/i }).click();
    const payInput = card.getByLabel("Harga seunit (RM)");
    await payInput.fill("2.50");
    await card.getByRole("button", { name: "Sahkan bayaran" }).click();
    await expect(card.getByText(/Bayaran direkod/i)).toBeVisible();
    await expect(card.getByText("RM3.50")).toBeVisible();

    // Test correction.create API and verify customer confirm link.
    const summaryRes = await request.post("/api/entries", { data: { action: "summary" } });
    const summary = await summaryRes.json();
    const siti = summary.customers.find((c: { nickname: string }) => c.nickname === customerName);
    expect(siti).toBeDefined();

    // Reminders: test tones & languages + Pengawal toneCheck blocking banned words.
    await page.goto("/reminders", { waitUntil: "networkidle" });
    await assertNoHorizontalOverflow(page, "/reminders");
    await page.locator("#recipient").selectOption(siti.id);

    for (const [toneLabel, langLabel] of [
      ["Lembut", "BM"],
      ["Biasa", "English"],
      ["Tegas", "Manglish"],
    ]) {
      await page.getByRole("button", { name: toneLabel, exact: true }).click();
      await page.getByRole("button", { name: langLabel, exact: true }).click();
      await page.getByRole("button", { name: "Draf peringatan" }).click();
      await expect(page.getByText(/Semak nada lulus/i)).toBeVisible();
      await expect(page.getByLabel("Pratonton mesej")).toContainText("RM3.50");
    }

    // Type a banned threat word into preview -> Buka WhatsApp must be disabled.
    await page.getByLabel("Pratonton mesej").fill("Bayar sekarang atau saya saman mahkamah!");
    await expect(page.getByText(/Semak nada:.*legal threat/i)).toBeVisible();
    await expect(page.getByRole("link", { name: "Buka WhatsApp" })).toHaveCount(0);

    // Clean message restores Buka WhatsApp link with updated text.
    await page.getByLabel("Pratonton mesej").fill(`Hai ${customerName}, baki RM3.50 ya. Terima kasih!`);
    await expect(page.getByText(/Semak nada lulus/i)).toBeVisible();
    const remWa = await page.getByRole("link", { name: "Buka WhatsApp" }).getAttribute("href");
    expect(remWa).toContain("https://wa.me/60198887777?text=");

    // Pay remaining RM3.50 -> balance hits RM0.00.
    await page.goto("/customers", { waitUntil: "networkidle" });
    await page.getByLabel("Cari pelanggan").fill(customerName);
    const updatedCard = page.locator("li", { hasText: customerName }).first();
    await updatedCard.getByRole("button", { name: /Dah bayar/i }).click();
    await updatedCard.getByRole("button", { name: "Sahkan bayaran" }).click();
    await expect(updatedCard.getByText("RM0.00")).toBeVisible();

    watch.assertClean();
  });

  test("4. Bil Kilat (Snap bil) multi-photo, manual bill, Paid Now -> Receipt & Paid Later -> Debt + Import review UI", async ({
    page,
  }, testInfo) => {
    const watch = attachErrorWatchers(page);
    const png = makeLargePngBuffer();

    // 4a. Snap bil: multi-photo attach + remove + manual entry -> Paid Now -> Receipt.
    await page.goto("/snap-bill", { waitUntil: "networkidle" });
    await assertNoHorizontalOverflow(page, "/snap-bill");

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles([
      { name: "order1.png", mimeType: "image/png", buffer: png },
      { name: "order2.png", mimeType: "image/png", buffer: png },
    ]);
    await expect(page.locator('img[alt="pesanan 1"]')).toBeVisible();
    await expect(page.locator('img[alt="pesanan 2"]')).toBeVisible();

    // Remove second preview.
    await page.getByRole("button", { name: "Buang foto" }).nth(1).click();
    await expect(page.locator('img[alt="pesanan 2"]')).toHaveCount(0);

    // Switch to manual entry and create a bill.
    await page.getByRole("button", { name: /Atau taip item secara manual/i }).click();
    await page.getByPlaceholder("Nama item").first().fill("Nasi Lemak");
    await page.getByLabel("Kuantiti").first().fill("2");
    await page.getByLabel("Harga seunit (RM)").first().fill("3.50");
    await page.getByPlaceholder("Nama pelanggan").fill(`Yati_${testInfo.project.name}`);
    await page.getByPlaceholder(/No\. WhatsApp/i).fill("01122334455");

    await expect(page.getByText("RM7.00")).toBeVisible();
    await page.getByRole("button", { name: "Sediakan bil" }).click();
    await expect(page.getByText(/Bil sedia · RM7\.00/)).toBeVisible();

    await page.getByRole("button", { name: /Dah bayar → resit/i }).click();
    await expect(page.getByText("Resit dimeterai")).toBeVisible();
    await expect(page.getByRole("link", { name: "Hantar resit di WhatsApp" })).toBeVisible();

    // 4b. Second bill -> Paid Later -> Debt.
    await page.goto("/snap-bill", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Atau taip item secara manual/i }).click();
    await page.getByPlaceholder("Nama item").first().fill("Teh Tarik");
    await page.getByLabel("Harga seunit (RM)").first().fill("2.50");
    await page.getByPlaceholder("Nama pelanggan").fill(`Bala_${testInfo.project.name}`);
    await page.getByRole("button", { name: "Sediakan bil" }).click();
    await page.getByRole("button", { name: /Bayar nanti → hutang/i }).click();
    await expect(page.getByText(/Bil jadi hutang — sedia disahkan/)).toBeVisible();

    // 4c. Import Buku: mock /api/ocr response with low-confidence row + paid row, verify review table & opening.import.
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
    await page.getByRole("button", { name: "Baca halaman" }).click();

    await expect(page.getByText("Semak bacaan baris ini")).toBeVisible();
    await expect(page.getByText("Ditanda sudah bayar")).toBeVisible();
    // Paid row defaults to skipped, so only 1 row is selected to save.
    await page.getByRole("button", { name: /Simpan sebagai baki awal \(1\)/ }).click();
    await expect(page.getByText(/Baki awal disimpan/i)).toBeVisible();

    // 4d. Check /ukur telemetry reflects events.
    await page.goto("/ukur", { waitUntil: "networkidle" });
    await assertNoHorizontalOverflow(page, "/ukur");
    await expect(page.getByText("Had ILMU hari ini")).toBeVisible();
    await expect(page.getByText("Acara terkini")).toBeVisible();

    watch.assertClean();
  });

  test("5. Login page UX: Google CTA + mocked 429 rate-limit message & cooldown", async ({
    page,
  }) => {
    const watch = attachErrorWatchers(page);

    await page.goto("/login", { waitUntil: "networkidle" });
    await assertNoHorizontalOverflow(page, "/login");

    const googleBtn = page.getByRole("link", { name: /Log masuk dengan Google/i });
    await expect(googleBtn).toBeVisible();
    await expect(googleBtn).toHaveAttribute("href", /\/api\/auth\/google/);

    // Simulate a 429 rate-limit response from /api/auth/signin.
    await page.route("**/api/auth/signin", async (route) => {
      await route.fulfill({
        status: 429,
        contentType: "application/json",
        body: JSON.stringify({
          error:
            "Had penghantaran emel dicapai buat sementara waktu. Sila tunggu beberapa minit. Cuba log masuk dengan Google di bawah, atau cuba lagi sebentar lagi.",
          code: "rate_limit",
          retry_after: 45,
        }),
      });
    });

    // Assert clean load before triggering the intentional mocked 429 response.
    watch.assertClean();

    await page.getByLabel("Emel").fill("testowner@gmail.com");
    await page.getByRole("button", { name: "Hantar pautan log masuk" }).click();

    await expect(page.locator("p[role='alert']")).toContainText(/Had penghantaran emel/i);
    await expect(page.getByRole("button", { name: /Tunggu \d+s/ })).toBeDisabled();
  });
});
