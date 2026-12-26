import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import QRCode from "qrcode";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright");
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "ticket-cards-"));
const origin = "http://127.0.0.1:5272";
const env = {
  ...process.env, DATABASE_PATH: path.join(directory, "test.sqlite"), MEDIA_PATH: path.join(directory, "media"),
  APP_ORIGIN: origin, HOST: "127.0.0.1", PORT: "5272", SEED_SAMPLE_EVENTS: "false", TEMP_LOGIN_ENABLED: "false",
};
const token = randomBytes(32).toString("hex");
const now = Date.now(), dayMs = 86400000;
// Tomorrow at noon in Tehran keeps the fixture on one day even around midnight.
const tehranOffset = 210 * 60000;
const startsAt = Math.floor((now + tehranOffset) / dayMs) * dayMs - tehranOffset + 1.5 * dayMs;
const title = "کارگاه هنر و تجربه";
const qrValue = "second-pass-qr";

// Check the rendered QR modules too. Correct labels alone cannot identify a stale QR image.
async function assertPassImage(page) {
  const image = page.getByRole("img", { name: /QR.*نفر دوم/ });
  const { modules } = QRCode.create(qrValue, { errorCorrectionLevel: "M" });
  const actual = await image.evaluate(async (img, size) => {
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = img.naturalWidth;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const center = index => Math.floor((index + 4.5) * canvas.width / (size + 8));
    return Array.from({ length: size * size }, (_, index) => {
      const x = center(index % size), y = center(Math.floor(index / size));
      return pixels[(y * canvas.width + x) * 4] < 128 ? 1 : 0;
    });
  }, modules.size);
  assert.deepEqual(actual, Array.from(modules.data), "The selected attendee's own QR must be displayed");
}

function seed() {
  const db = new DatabaseSync(env.DATABASE_PATH);
  try {
    db.prepare("INSERT INTO users(id,phone,name,created_at) VALUES('buyer','09990000001','مهمان آزمایشی',?)").run(now);
    db.prepare("INSERT INTO sessions(hash,user_id,expires_at) VALUES(?,'buyer',?)")
      .run(createHash("sha256").update(token).digest("hex"), now + 600000);
    const insertPass = db.prepare("INSERT INTO entry_tickets(id,phone,attendee_name,qr_code,issued_at,created_at) VALUES(?,'09990000001',?,?,?,?)");
    insertPass.run("first", "نفر اول", "first-pass-qr", now, now);
    insertPass.run("second", "نفر دوم", qrValue, now - dayMs, now);
    for (const [id, start, name] of [["upcoming", startsAt, title], ["past", now - dayMs, "کنسرت"]]) {
      db.prepare("INSERT INTO events(id,title,description,category,venue,address,city,price,published,sample,starts_at,ends_at,image) VALUES(?,?,?,'art','تالار','نشانی','تهران',450000,1,0,?,?,'/images/pottery.jpg')")
        .run(id, name, name, start, start + 3600000);
      db.prepare("INSERT INTO reservations(id,user_id,event_id,quantity,total,amount_rial,status,request_key,created_at,payment_state) VALUES(?,'buyer',?,1,450000,4500000,'confirmed',?,?,'paid')")
        .run(id, id, id, now);
    }
  } finally { db.close(); }
}

let server, browser;
try {
  assert.equal(spawnSync(process.execPath, ["scripts/migrate-node.mjs"], { env }).status, 0);
  seed();
  server = spawn(process.execPath, ["dist/standalone/server.js"], { env, stdio: ["ignore", "ignore", "inherit"] });
  for (let i = 0; i < 80; i++) {
    assert.equal(server.exitCode, null, "Local server exited before startup");
    if (await fetch(origin + "/api/health").then(response => response.ok, () => false)) break;
    await delay(200);
  }

  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
  const context = await browser.newContext({ baseURL: origin, viewport: { width: 375, height: 812 }, timezoneId: "America/New_York" });
  context.setDefaultTimeout(15000);
  await context.addCookies([{ name: "hg_session", value: token, url: origin }]);
  await context.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage(), errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem("hg_map_introduction_completed", "1"));
  await page.goto("/account");
  await page.locator(".el-booking-card").first().waitFor();
  assert.equal(await page.locator("h1").innerText(), "حساب من");
  assert.equal(await page.locator(".el-ticket-calendar").count(), 0);
  assert.equal(await page.getByRole("link", { name: "سفارش‌های من" }).getAttribute("href"), "/reservations");
  assert.equal(await page.locator('.el-profile-identity a').getAttribute("href"), "/account/edit");
  assert.match(await page.locator('.el-account-page a[href="/wallet"]').innerText(), /۰ اعتبار/);
  await page.getByRole("tab", { name: "مجموعه‌ها" }).click();
  await page.locator(".el-collection-create").waitFor();
  await page.getByRole("tab", { name: "درباره" }).click();
  await page.locator("#profile-panel").getByText("معرفی ثبت نشده است.").waitFor();
  assert.equal(await page.locator(".el-booking-card").count(), 3);
  assert.equal(await page.getByRole("img", { name: /QR/ }).count(), 0);
  await page.getByRole("link", { name: /نفر دوم/ }).click();
  await assertPassImage(page);
  await page.goto("/account/ticket");
  await page.getByRole("img", { name: /QR.*نفر اول/ }).waitFor();

  await page.goto("/reservations");
  assert.equal(await page.locator("h1").innerText(), "سفارش‌های من");
  const order = page.locator('.el-booking-card a[href="/reservations/upcoming"]');
  await order.locator("img").waitFor();
  assert.match(await order.innerText(), /۴۵۰٬۰۰۰ تومان/);
  assert.match(await order.innerText(), /تالار، نشانی/);
  await page.getByRole("button", { name: "گذشته", exact: true }).click();
  await page.locator(".el-booking-past").filter({ hasText: "کنسرت" }).waitFor();
  await page.getByRole("button", { name: "پیش رو", exact: true }).click();
  const marked = page.locator(".el-calendar-dates [data-ticket=true]");
  await marked.click();
  assert.equal(await page.locator(".el-booking-card").count(), 1, "Undated entry passes are not event sessions");
  await page.getByRole("button", { name: "انتخاب تاریخ" }).click();
  // Selecting an already selected day clears the filter. Tomorrow can be the
  // first day of the Persian month, so pick another day in that case.
  const firstDaySelected = await marked.locator("strong").innerText() === "۱";
  const calendarDays = page.locator("dialog[open] table button");
  assert.equal(await calendarDays.first().innerText(), "۱");
  await calendarDays.nth(firstDaySelected ? 1 : 0).click();
  await page.locator("dialog").waitFor({ state: "hidden" });
  assert.equal(await page.locator(".el-calendar-dates [aria-pressed=true] strong").innerText(), firstDaySelected ? "۲" : "۱");
  await page.getByRole("button", { name: "انتخاب تاریخ" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "همهٔ روزها" }).click();
  assert.equal(await page.locator(".el-booking-card").count(), 3);
  await page.getByRole("link", { name: new RegExp(title) }).click();
  await page.locator(".el-ticket-paper").waitFor();

  await page.setViewportSize({ width: 320, height: 812 });
  const orders = new DatabaseSync(env.DATABASE_PATH);
  try {
    orders.prepare("UPDATE reservations SET status='hold',payment_state='pending',expires_at=? WHERE id='upcoming'")
      .run(Date.now() + 6000);
  } finally { orders.close(); }
  await page.goto("/reservations");
  await order.getByRole("timer").waitFor();
  assert.match(await order.innerText(), /مبلغ قابل پرداخت/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.getByRole("button", { name: "لغوشده", exact: true }).click();
  await order.getByText("منقضی‌شده").waitFor();
  assert.equal(await order.getByRole("timer").count(), 0);
  await order.click();
  await page.getByRole("button", { name: "بررسی وضعیت پرداخت" }).waitFor();
  assert.equal(await page.getByRole("button", { name: "ادامهٔ پرداخت" }).count(), 0);

  await page.goto("/?layout=v2");
  const card = page.locator(".el-event-feature").getByRole("link", { name: title, exact: true });
  await card.waitFor();
  assert.equal(await card.getAttribute("href"), "/events/upcoming");
  assert.equal(await card.locator(".el-date-badge strong").innerText(),
    new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", day: "numeric" }).format(startsAt));
  assert.deepEqual(await card.evaluate(el => [el.offsetWidth, el.offsetHeight, getComputedStyle(el.querySelector(".el-event-copy")).backdropFilter]),
    [250, 290, "blur(6px)"]);
  assert.match(await card.innerText(), /۴۵۰٬۰۰۰ تومان/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  assert.deepEqual(errors, []);
  console.log("PASS profile ticket summaries, exact entry QR, Jalali date filters, past reservations, details and featured event overlays");
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    const stopped = new Promise(resolve => server.once("exit", resolve));
    server.kill("SIGTERM");
    await stopped;
  }
  fs.rmSync(directory, { recursive: true, force: true });
}
