// End-to-end workflow check against local Supabase + `next start`.
const { chromium } = require("playwright");
const fs = require("fs");

const BASE = "http://localhost:3000";
const OUT = process.env.E2E_OUT || require("path").join(__dirname, "output");
fs.mkdirSync(OUT, { recursive: true });
const state = {};

async function login(browser, email) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("  [pageerror]", email, e.message));
  await page.goto(`${BASE}/login`);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Password").fill("Demo@12345");
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20000 });
  console.log(`✓ ${email} signed in → ${new URL(page.url()).pathname}`);
  return { ctx, page };
}

async function toast(page, re) {
  await page.locator("[data-sonner-toast]").filter({ hasText: re }).first().waitFor({ timeout: 20000 });
}

async function step(name, fn, page) {
  try {
    await fn();
    console.log("✓", name);
  } catch (e) {
    console.log("✗", name, "\n ", e.message.split("\n")[0]);
    if (page) await page.screenshot({ path: `${OUT}/fail-${name.replace(/\W+/g, "_")}.png`, fullPage: true });
    throw e;
  }
}

async function pick(select, text) {
  const value = await select.evaluate((el, t) => {
    const o = [...el.options].find((x) => x.textContent.includes(t));
    return o ? o.value : null;
  }, text);
  if (value === null) throw new Error("option not found: " + text);
  await select.selectOption(value);
}

module.exports = { pick, login, toast, step, BASE, OUT, state, chromium, fs };
