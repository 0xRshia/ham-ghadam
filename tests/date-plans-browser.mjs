import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { nodeSourceModules } from "./node-source-module.mjs";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright");
const directory = mkdtempSync(join(tmpdir(), "date-night-browser-"));
const origin = "http://127.0.0.1:5273";
const env = { ...process.env, HOST: "127.0.0.1", PORT: "5273", APP_ORIGIN: origin,
  DATABASE_PATH: join(directory, "events.sqlite"), MEDIA_PATH: join(directory, "media"),
  ADMIN_PHONES: "09990000008",
  TEMP_LOGIN_ENABLED: "true", SEED_SAMPLE_EVENTS: "false", IDEKAVAN_API_KEY: "", IDEKAVAN_SENDER: "",
};
const token = randomBytes(32).toString("hex");
const adminToken = randomBytes(32).toString("hex");
const now = Date.now(), start = now + 7200000;
const errors = [];
let server, browser;
async function pageForUser(session) {
  const context = await browser.newContext({ baseURL: origin, viewport: { width: 390, height: 844 },
    timezoneId: "America/New_York", permissions: ["clipboard-read", "clipboard-write"] });
  if (session) await context.addCookies([{ name: "hg_session", value: session, url: origin }]);
  await context.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", e => errors.push(e.message));
  return page;
}
const button = (page, name) => page.getByRole("button", { name, exact: true });
const bar = page => page.getByRole("complementary", { name: "قرار پیش رو" });
const screenshot = async (page, name) => {
  if (process.env.DATE_SCREENSHOTS) await page.screenshot({ path: join(process.env.DATE_SCREENSHOTS, name + ".png") });
};

try {
  execFileSync(process.execPath, ["scripts/migrate-node.mjs"], { env });
  const db = new DatabaseSync(env.DATABASE_PATH);
  db.prepare("INSERT INTO users(id,name,phone,created_at) VALUES('host','هستی','09990000009',?)").run(now);
  db.prepare("INSERT INTO sessions(hash,user_id,expires_at) VALUES(?,'host',?)")
    .run(createHash("sha256").update(token).digest("hex"), now + 3600000);
  db.prepare("INSERT INTO users(id,name,phone,created_at) VALUES('admin','مدیر',?,?)").run(env.ADMIN_PHONES, now);
  db.prepare("INSERT INTO sessions(hash,user_id,expires_at) VALUES(?,'admin',?)")
    .run(createHash("sha256").update(adminToken).digest("hex"), now + 3600000);
  db.prepare(`INSERT INTO events(id,title,description,category,venue,address,city,price,published,sample,starts_at,ends_at,lat,lng,image)
    VALUES('evening','اجرای عصر','گفتگو','art','تالار','انقلاب','تهران',0,1,0,?,?,35.7008,51.3917,'/images/pottery.jpg')`)
    .run(start, start + 3600000);
  db.close();
  server = spawn(process.execPath, ["dist/standalone/server.js"], { env, stdio: ["ignore", "ignore", "inherit"] });
  for (let i = 0; i < 80; i++) {
    assert.equal(server.exitCode, null, "Test server exited during startup");
    if (await fetch(origin + "/api/health").then(response => response.ok, () => false)) break;
    await delay(200);
  }
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
  const host = await pageForUser(token);
  await host.goto("/date-night");
  const idea = host.locator('a[href*="idea=show-evening"]');
  await idea.waitFor();
  await screenshot(host, "events");
  await idea.click();
  const { persianInput } = await nodeSourceModules(directory)("lib/persian-date.ts");
  await host.locator("input[name=name]").fill("دیدار در کافه و تماشای اجرای عصر با دوستان");
  assert.equal(await host.locator('input[maxlength="10"]').inputValue(), persianInput(start));
  await button(host, "ساخت قرار و دریافت پیوند دعوت").click();
  await button(host, "کپی پیوند دعوت").click();
  await host.getByText("پیوند دعوت کپی شد.").waitFor();
  const url = await host.evaluate(() => navigator.clipboard.readText());
  assert(url.startsWith(origin + "/date-night/invite#"));
  const file = host.waitForEvent("download");
  await button(host, "دریافت کارت PDF").click();
  const pdf = await file;
  assert.equal(await pdf.failure(), null);
  assert.match(pdf.suggestedFilename(), /\.pdf$/);
  const guest = await pageForUser();
  await guest.goto(url);
  await guest.waitForURL(/login\?next=/);
  assert(!guest.url().includes(new URL(url).hash));
  await guest.locator("input[type=tel]").fill("09108624708");
  await guest.getByRole("checkbox").check();
  await guest.locator('button[type="submit"]').click();
  await button(guest, "می‌آیم").click();
  await button(guest, "لغو حضور").waitFor();
  await guest.evaluate(() => scrollTo(0, 0));
  await screenshot(guest, "accepted");
  assert.equal(await bar(guest).count(), 0, "Never place a reminder over the detail banner");
  await guest.goto("/cafes");
  await bar(guest).waitFor();
  await guest.locator('a[href="/date-night/lists"]').first().waitFor();
  assert.equal(await guest.getByText("افزودن مکان").count(), 0);
  for (const width of [320, 390, 768, 820, 1024, 1440]) {
    await guest.setViewportSize({ width, height: 844 });
    const check = await bar(guest).evaluate(el => {
      const title = el.querySelector("strong"), time = el.querySelector("time");
      return {
        readable: getComputedStyle(title).color === "rgb(255, 255, 255)",
        fits: el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth,
        separate: title.getBoundingClientRect().left > time.getBoundingClientRect().right,
        aboveHeader: el.getBoundingClientRect().bottom <= document.querySelector("main header").getBoundingClientRect().top + 1,
      };
    });
    assert(Object.values(check).every(Boolean), JSON.stringify({ width, check }));
    await screenshot(guest, "reminder-" + width);
  }
  await bar(guest).getByRole("link").click();
  await button(guest, "لغو حضور").click();
  await button(guest, "می‌آیم").waitFor();
  await guest.goto("/date-night");
  await guest.getByText("نمی‌آیم", { exact: true }).waitFor();
  assert.equal(await bar(guest).count(), 0);
  await button(host, "لغو قرار").click();
  await host.getByRole("dialog").getByRole("button", { name: "لغو قرار", exact: true }).click();
  await host.getByText("میزبان این قرار را لغو کرده است.").waitFor();
  await guest.goto("/admin/venues");
  await guest.getByText("دسترسی مدیر سایت لازم است").waitFor();
  assert.equal(await guest.locator('input[name="address"]').count(), 0);
  const oldForm = await guest.goto("/cafes/new");
  assert.equal(oldForm.status(), 404);
  const admin = await pageForUser(adminToken);
  await admin.goto("/admin");
  await admin.locator('main a[href="/admin/venues"]').last().click();
  await admin.locator('input[name="name"]').fill("رستوران باغ");
  await admin.locator('input[name="address"]').fill("تهران");
  await admin.locator('input[name="averagePrice"]').fill("۱۲۰٬۰۰۰");
  await admin.locator('input[name="tags"]').fill("ایرانی، سنتی");
  await admin.locator('textarea[name="comment"]').fill("دنج و آرام");
  await button(admin, "۵ ستاره").click();
  for (const width of [320, 390, 1024]) {
    await admin.setViewportSize({ width, height: 900 });
    await admin.evaluate(() => scrollTo(0, 0));
    assert(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Admin form fits " + width);
    await screenshot(admin, "admin-venue-" + width);
  }
  await button(admin, "ثبت مکان").click();
  await admin.waitForURL(/\/cafes\/local-/);
  await guest.goto(admin.url());
  await guest.getByText("دنج و آرام", { exact: true }).waitFor();
  await guest.locator('textarea[name="comment"]').fill("محیط دوستانه");
  await button(guest, "۴ ستاره").click();
  await button(guest, "ثبت نظر").click();
  await guest.getByText("محیط دوستانه", { exact: true }).first().waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS Site-admin-only place creation, retired public form and regular guest reviews");
  console.log("PASS Date Night event, Tehran date, host PDF, invitation through login, responsive reminder, withdrawal and cancellation");
} finally {
  await browser?.close();
  if (server?.exitCode === null) {
    const stopped = new Promise(resolve => server.once("exit", resolve));
    server.kill("SIGTERM");
    await stopped;
  }
  rmSync(directory, { recursive: true, force: true });
}
