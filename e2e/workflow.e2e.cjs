// Full workflow in a real browser. Requires: local Supabase (npm run db:reset), `next build && next start`,
// and Playwright (`npm i -D playwright && npx playwright install chromium`). Run: npm run test:e2e
const { pick, login, toast, step, BASE, OUT, state, chromium, fs } = require("./helpers.cjs");

(async () => {
  const browser = await chromium.launch();
  try {
    // ---------------- Window maker creates order
    const wm = await login(browser, "maker@demo.local");
    const p = wm.page;
    await step("open new order", async () => {
      await p.goto(`${BASE}/window-maker/orders/new`);
      await p.getByText("Material lines").waitFor();
    }, p);

    await step("enter header", async () => {
      await pick(p.getByLabel("Colour / anodizing party *"), "Demo Anodizing & Coating");
      await p.getByLabel("Processing required").selectOption("ANODIZING");
      await p.getByLabel("Customer / site").fill("E2E Site");
    }, p);

    await step("paste 4 lines from Excel", async () => {
      await p.getByRole("button", { name: "Paste from Excel" }).click();
      const text = ["2 Track Bottom\t60\t15\t3", "2 Track Bottom\t60\t12\t7", "2 Track Top\t60\t10\t5", "Outer Frame\t75\t16\t10"].join("\n");
      await p.getByRole("dialog").locator("textarea").fill(text);
      await p.getByRole("dialog").getByRole("button", { name: /Add 4 row/ }).click();
      await toast(p, /4 row\(s\) pasted/);
    }, p);

    await step("totals = 25 pcs / 339 rft", async () => {
      await p.getByText("Total pieces:").locator("strong").filter({ hasText: "25" }).waitFor();
      await p.getByText("Total running feet:").locator("strong").filter({ hasText: "339" }).waitFor();
    }, p);

    await step("keyboard entry of a 5th line", async () => {
      await p.getByRole("button", { name: "Add row" }).click();
      const row = 4;
      // Rows after paste: blank rows replaced; find first row index with empty item
      const items = p.locator('[data-entry-col="0"]');
      const count = await items.count();
      const target = items.nth(count - 1);
      await target.focus();
      await p.keyboard.press("O"); // opens search with "O"
      await p.getByPlaceholder("Search item…").fill("Outer");
      await p.keyboard.press("Enter");
      const idx = count - 1;
      await pick(p.locator(`[data-entry-row="${idx}"][data-entry-col="1"]`), "60");
      await p.locator(`[data-entry-row="${idx}"][data-entry-col="2"]`).fill("8");
      await p.keyboard.press("Enter");
      await p.locator(`[data-entry-row="${idx}"][data-entry-col="3"]`).fill("2");
      void row;
      await p.getByText("Total pieces:").locator("strong").filter({ hasText: "27" }).waitFor();
    }, p);

    await step("draft auto-saves and URL becomes edit page", async () => {
      await p.waitForURL(/\/window-maker\/orders\/[0-9a-f-]{36}\/edit/, { timeout: 15000 });
      await p.getByText(/Saved \d/).waitFor({ timeout: 15000 });
      state.orderId = p.url().match(/orders\/([0-9a-f-]{36})/)[1];
    }, p);

    await step("upload handwritten bill photo", async () => {
      const png = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        "base64",
      );
      fs.writeFileSync(`${OUT}/bill.png`, png);
      await p.locator('input[type="file"]').first().setInputFiles(`${OUT}/bill.png`);
      await toast(p, /uploaded/i);
      await p.getByText("bill.png").first().waitFor();
    }, p);

    await p.screenshot({ path: `${OUT}/01-order-entry.png`, fullPage: true });

    await step("submit order", async () => {
      await p.getByRole("button", { name: "Submit order" }).first().click();
      await p.getByRole("dialog").getByRole("button", { name: "Submit order" }).click();
      await p.waitForURL(new RegExp(`/window-maker/orders/${state.orderId}$`), { timeout: 20000 });
      await p.getByText("Submitted").first().waitFor();
    }, p);

    await step("allocate split across suppliers + own stock", async () => {
      await p.getByRole("tab", { name: "Suppliers" }).click();
      await p.getByRole("button", { name: /Allocate 27 pcs/ }).click();
      const dlg = p.getByRole("dialog");
      const rows = dlg.locator("select[aria-label=Supplier]");
      const n = await rows.count();
      // line 1 → split: 2 to supplier A, 1 to supplier B
      await dlg.getByTitle("Split this line with another supplier").first().click();
      await pick(dlg.locator("select[aria-label=Supplier]").nth(0), "Demo Aluminium Supplier A");
      await dlg.locator("input[aria-label=Pieces]").nth(0).fill("2");
      await pick(dlg.locator("select[aria-label=Supplier]").nth(1), "Demo Aluminium Supplier B");
      await dlg.locator("input[aria-label=Pieces]").nth(1).fill("1");
      for (let i = 2; i <= n; i++) {
        const label = i === n ? "Own stock (my workshop)" : "Demo Aluminium Supplier A";
        await pick(dlg.locator("select[aria-label=Supplier]").nth(i), label);
      }
      await dlg.getByRole("button", { name: "Send to suppliers" }).click();
      await toast(p, /allocation\(s\) sent/);
    }, p);

    await step("over-allocation is blocked in UI (nothing left)", async () => {
      await p.getByRole("button", { name: /Allocate \d+ pcs/ }).waitFor({ state: "detached", timeout: 10000 });
    }, p);
    await p.screenshot({ path: `${OUT}/02-allocation.png`, fullPage: true });

    // ---------------- Supplier B rejects, Supplier A accepts all + marks ready
    const sb = await login(browser, "supplier2@demo.local");
    await step("supplier B sees only its own line and rejects", async () => {
      await sb.page.goto(`${BASE}/supplier/orders/${state.orderId}`);
      await sb.page.getByText("1 line(s)").waitFor();
      await sb.page.getByRole("button", { name: "Reject" }).click();
      await sb.page.getByRole("dialog").locator("textarea").fill("No stock of 60 mm");
      await sb.page.getByRole("dialog").getByRole("button", { name: "Reject allocation" }).click();
      await toast(sb.page, /rejected/i);
    }, sb.page);

    const sa = await login(browser, "supplier1@demo.local");
    await step("supplier A accepts all pending", async () => {
      await sa.page.goto(`${BASE}/supplier/orders/${state.orderId}`);
      await sa.page.getByRole("button", { name: /Accept all \d+ pending/ }).click();
      await sa.page.getByRole("alertdialog").getByRole("button", { name: "Accept all" }).click();
      await toast(sa.page, /response\(s\) submitted/);
    }, sa.page);

    await step("window maker reallocates rejected piece to supplier A", async () => {
      await p.reload();
      await p.getByRole("tab", { name: "Suppliers" }).click();
      await p.getByRole("button", { name: "Reallocate" }).click();
      await pick(p.getByRole("dialog").locator("select[aria-label=Supplier]"), "Demo Aluminium Supplier A");
      await p.getByRole("dialog").getByRole("button", { name: "Send to suppliers" }).click();
      await toast(p, /allocation\(s\) sent/);
    }, p);

    await step("supplier A accepts reallocation and marks all ready", async () => {
      await sa.page.reload();
      await sa.page.getByRole("button", { name: "Respond" }).click();
      await sa.page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
      await toast(sa.page, /confirmed/i);
      for (;;) {
        await sa.page.waitForTimeout(500);
        const btn = sa.page.getByRole("button", { name: "Mark ready" });
        if ((await btn.count()) === 0) break;
        await btn.first().click();
        await sa.page.getByRole("dialog").getByRole("button", { name: "Mark ready" }).click();
        await toast(sa.page, /ready for pickup/i);
        await sa.page.locator("[data-sonner-toast]").first().waitFor({ state: "detached", timeout: 15000 }).catch(() => {});
      }
    }, sa.page);
    await sa.page.screenshot({ path: `${OUT}/03-supplier.png`, fullPage: true });

    // ---------------- Colour party pickups
    const cp = await login(browser, "colour@demo.local");
    const c = cp.page;
    await step("colour party schedules pickup from supplier A (short by 1)", async () => {
      await c.goto(`${BASE}/colour-party/orders/${state.orderId}`);
      await c.getByRole("tab", { name: /Pickups/ }).click();
      await c.getByRole("button", { name: "Schedule pickup" }).click();
      const dlg = c.getByRole("dialog");
      await pick(dlg.locator("select").first(), "Supplier warehouse – Demo Aluminium Supplier A");
      await dlg.getByLabel("Driver / person").fill("Ramesh");
      await dlg.getByRole("button", { name: /Schedule \d+ pcs/ }).click();
      await toast(c, /Pickup scheduled/);
    }, c);

    await step("supplier A sees pickup code; colour party confirms with wrong then right OTP", async () => {
      await sa.page.reload();
      await sa.page.getByRole("tab", { name: /Pickups/ }).click();
      const code = (await sa.page.locator(".font-mono").first().innerText()).trim();
      await c.reload();
      await c.getByRole("tab", { name: /Pickups/ }).click();
      await c.getByRole("button", { name: "Confirm pickup" }).first().click();
      const dlg = c.getByRole("dialog");
      // short-pick line 1 of the batch by 1
      const first = dlg.locator("input[inputmode=numeric]").first();
      const expected = Number(await first.inputValue());
      await first.fill(String(expected - 1));
      await dlg.getByLabel(/Pickup code/).fill(code === "000000" ? "111111" : "000000");
      await dlg.getByRole("button", { name: /Confirm \d+ pcs picked/ }).click();
      await toast(c, /incorrect|invalid|wrong/i);
      await dlg.getByLabel(/Pickup code/).fill(code);
      await dlg.getByRole("button", { name: /Confirm \d+ pcs picked/ }).click();
      await toast(c, /Pickup confirmed/);
    }, c);

    await step("colour party schedules workshop pickup + remainder, source confirms", async () => {
      await c.reload();
      await c.getByRole("tab", { name: /Pickups/ }).click();
      // Remaining batches: supplier A remainder (1 pc) and workshop own stock
      for (const src of ["Supplier warehouse – Demo Aluminium Supplier A", "Demo Window Works (workshop)"]) {
        await c.getByRole("button", { name: "Schedule pickup" }).click();
        await pick(c.getByRole("dialog").locator("select").first(), src);
        await c.getByRole("dialog").getByRole("button", { name: /Schedule \d+ pcs/ }).click();
        await toast(c, /Pickup scheduled/);
        await c.waitForTimeout(800);
      }
      // window maker (source) confirms workshop batch without OTP
      await p.reload();
      await p.getByRole("tab", { name: /Pickups/ }).click();
      await p.getByRole("button", { name: "Confirm pickup" }).first().click();
      await p.getByRole("dialog").getByRole("button", { name: /Confirm \d+ pcs picked/ }).click();
      await toast(p, /Pickup confirmed/);
      // supplier A confirms its remainder batch without OTP
      await sa.page.reload();
      await sa.page.getByRole("tab", { name: /Pickups/ }).click();
      await sa.page.getByRole("button", { name: "Confirm pickup" }).first().click();
      await sa.page.getByRole("dialog").getByRole("button", { name: /Confirm \d+ pcs picked/ }).click();
      await toast(sa.page, /Pickup confirmed/);
    }, c);

    await step("colour party confirms receipt of all batches", async () => {
      await c.reload();
      await c.getByRole("tab", { name: /Pickups/ }).click();
      for (;;) {
        const btn = c.getByRole("button", { name: "Confirm receipt" });
        if ((await btn.count()) === 0) break;
        await btn.first().click();
        await c.getByRole("dialog").getByRole("button", { name: "Save receipt" }).click();
        await toast(c, /receipt recorded/i);
        await c.waitForTimeout(1500);
      }
      await c.getByText("Material Received").first().waitFor();
    }, c);
    await c.screenshot({ path: `${OUT}/04-pickups.png`, fullPage: true });

    await step("processing: start, output with 1 damaged, rework, finish", async () => {
      await c.getByRole("tab", { name: "Processing" }).click();
      await c.getByRole("button", { name: "Start processing" }).click();
      await c.getByRole("dialog").getByLabel("Colour / shade").fill("Champagne");
      await c.getByRole("dialog").getByRole("button", { name: "Start" }).click();
      await toast(c, /Processing started/);
      await c.getByRole("button", { name: "Record output" }).click();
      let dlg = c.getByRole("dialog");
      const n = await dlg.locator("input[placeholder^='≤']").count();
      for (let i = 0; i < n; i += 2) {
        const max = Number((await dlg.locator("input[placeholder^='≤']").nth(i).getAttribute("placeholder")).replace(/\D/g, ""));
        if (i === 0) {
          await dlg.locator("input[placeholder^='≤']").nth(i).fill(String(max - 1));
          await dlg.locator("input[placeholder^='≤']").nth(i + 1).fill("1");
          await dlg.locator("input.h-8:not([placeholder])").first().fill("Scratch on surface");
        } else {
          await dlg.locator("input[placeholder^='≤']").nth(i).fill(String(max));
        }
      }
      await dlg.getByRole("button", { name: /Save output/ }).click();
      await toast(c, /Processing (completed|output recorded)/);
      await c.getByRole("button", { name: "Rework" }).click();
      dlg = c.getByRole("dialog");
      await dlg.locator("textarea").fill("Re-anodize");
      await dlg.getByRole("button", { name: "Send for rework" }).click();
      await toast(c, /rework/i);
      await c.getByRole("button", { name: "Record output" }).click();
      dlg = c.getByRole("dialog");
      await dlg.locator("input[placeholder^='≤']").first().fill("1");
      await dlg.getByRole("button", { name: /Save output/ }).click();
      await toast(c, /Processing completed/);
    }, c);

    await step("ready for delivery and dispatch", async () => {
      await c.getByRole("button", { name: "Ready for delivery" }).click();
      await c.getByRole("dialog").getByRole("button", { name: /Mark \d+ pcs ready/ }).click();
      await toast(c, /ready for delivery/i);
      await c.getByRole("tab", { name: /Delivery/ }).click();
      await c.getByRole("button", { name: "Dispatch" }).click();
      await c.getByRole("dialog").getByRole("button", { name: /Dispatch \d+ pcs/ }).click();
      await toast(c, /Dispatch created/);
    }, c);
    await c.screenshot({ path: `${OUT}/05-processing.png`, fullPage: true });

    await step("driver confirms delivery with window maker's code", async () => {
      await p.reload();
      await p.getByRole("tab", { name: /Delivery/ }).click();
      const code = (await p.locator(".font-mono").first().innerText()).trim();
      await c.reload();
      await c.getByRole("tab", { name: /Delivery/ }).click();
      await c.getByRole("button", { name: "Confirm delivery" }).click();
      await c.getByRole("dialog").getByLabel(/Delivery code/).fill(code);
      await c.getByRole("dialog").getByRole("button", { name: "Confirm delivery" }).click();
      await toast(c, /Delivery confirmed/);
    }, c);

    await step("window maker completes order and sees full history", async () => {
      await p.reload();
      await p.getByRole("button", { name: "Mark completed" }).click();
      await p.getByRole("dialog").getByRole("button", { name: "Mark completed" }).click();
      await toast(p, /completed/i);
      await p.reload();
      await p.getByRole("tab", { name: "History" }).click();
      await p.getByText("Delivered").first().waitFor();
      const count = await p.locator("ol.border-l > li").count();
      console.log(`  history entries: ${count}`);
    }, p);
    await p.screenshot({ path: `${OUT}/06-history.png`, fullPage: true });

    await step("reconciliation report + CSV", async () => {
      await p.goto(`${BASE}/window-maker/reports?report=reconciliation`);
      await p.getByText("Quantity reconciliation").first().waitFor();
      const res = await wm.ctx.request.get(`${BASE}/api/reports/reconciliation`);
      const csv = await res.text();
      if (res.status() !== 200 || !csv.includes("Balance to deliver")) throw new Error("CSV failed " + res.status());
      console.log("  CSV lines:", csv.trim().split("\n").length);
    }, p);
    await p.screenshot({ path: `${OUT}/07-report.png`, fullPage: true });

    await step("supplier B cannot see supplier A's allocations", async () => {
      await sb.page.goto(`${BASE}/supplier/orders/${state.orderId}`);
      const text = await sb.page.locator("main").innerText();
      if (text.includes("Demo Aluminium Supplier A")) throw new Error("Supplier B sees supplier A");
    }, sb.page);

    await step("mobile layout renders", async () => {
      const m = await browser.newContext({ ...require("playwright").devices["iPhone 13"], storageState: await wm.ctx.storageState() });
      const mp = await m.newPage();
      await mp.goto(`${BASE}/window-maker/orders/new`);
      await mp.getByText("Material lines").waitFor();
      await mp.screenshot({ path: `${OUT}/08-mobile-entry.png`, fullPage: true });
      await m.close();
    });
    console.log("\nE2E WORKFLOW PASSED for order", state.orderId);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error("E2E FAILED:", e.message.split("\n")[0]);
  process.exit(1);
});
