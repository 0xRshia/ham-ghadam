import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import sharp from "sharp";
import { nodeSourceModules } from "./node-source-module.mjs";
import { createQueue } from "../poster-panel/queue.mjs";
import { createPanel } from "../poster-panel/server.mjs";

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "hamghadam-posters-"));
const app = "https://test.example", viewer = "https://viewer.example";
const key = "catalog-test-key-".repeat(3);
Object.assign(process.env, { DATABASE_PATH: path.join(directory, "test.db"), MEDIA_PATH: path.join(directory, "media"),
  SEED_SAMPLE_EVENTS: "false", APP_ORIGIN: app, CATALOG_IMPORT_SECRET: key, FAST_ADMIN_USERNAME: "poster-test" });
const db = new DatabaseSync(process.env.DATABASE_PATH);
const poster = fs.readFileSync("tests/fixtures/event-sheet-poster.webp");
const resized = await sharp(poster).resize(100, 116).jpeg().toBuffer();
const cookie = "hg_crawler_session=" + "b".repeat(64);
const actualFetch = globalThis.fetch;
let queue, server, browser;
try {
  db.exec("PRAGMA foreign_keys=ON");
  const { entries } = JSON.parse(fs.readFileSync("drizzle/meta/_journal.json", "utf8"));
  for (const entry of entries) db.exec(fs.readFileSync("drizzle/" + entry.tag + ".sql", "utf8"));
  const load = nodeSourceModules(path.join(directory, "modules"));
  const { importCatalogRecords } = await load("lib/catalog-import.ts");
  const jobs = await load("app/api/jobs/event-posters/route.ts");
  const media = await load("app/api/media/[id]/route.ts");
  const date = new Date(Date.now() + 86400000 * 8).toISOString().slice(0, 10);
  globalThis.fetch = async () => new Response(poster, { headers: { "content-type": "image/webp" } });
  const results = await importCatalogRecords(["one", "two", "three", "four"].map(name => ({
    source: "davvvat", external_id: "davvvat:" + name, source_url: "https://davvvat.ir/event/" + name,
    title: "نمایشگاه " + name, city: "تهران", venue: "گالری", address: "خیابان حافظ", organizer: "گالری",
    image_url: "https://davvvat-dastyar-pjkyk.hs3.ir/" + name + ".webp", start_date: date, end_date: date,
    start_time: "16:00", end_time: "21:00", category: "theater", price: 0,
  })));
  globalThis.fetch = actualFetch;
  assert.ok(results.every(x => x.status === "created"), JSON.stringify(results));
  assert.equal((await jobs.GET(new Request(app, { headers: { authorization: "Bearer " + key } }))).status, 401);

  let loseResponse = false, role = "admin", loggedIn = true;
  const request = async (url, init) => {
    const req = new Request(url, init);
    assert.equal(req.redirect, "error");
    if (url === viewer + "/api/admin/session") {
      assert.equal(req.headers.get("cookie"), cookie);
      return Response.json({ authenticated: loggedIn, user: { role, active: true, id: "operator" } });
    }
    if (url === app + "/api/jobs/event-posters") {
      const res = await jobs[req.method](req);
      if (loseResponse && req.method === "POST" && res.ok) {
        loseResponse = false;
        throw new Error("Disconnected after commit");
      }
      return res;
    }
    assert.ok(url.startsWith(app + "/api/media/"));
    assert.equal(req.headers.has("authorization"), false);
    return media.GET(req, { params: Promise.resolve({ id: new URL(url).pathname.split("/").at(-1) }) });
  };
  const options = { app, key: createHmac("sha256", key).update("event-posters:v1:" + app).digest("hex"),
    filename: path.join(directory, "archive.db"), request };
  queue = createQueue(options);
  const origin = "http://127.0.0.1:5237";
  server = createPanel({ viewer, origin, queue, request }).listen(5237, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port + "/posters/";
  const headers = { cookie, origin, "x-requested-with": "poster-panel" };
  const token = () => fetch(base + "api/token", { method: "POST", headers });
  assert.equal((await fetch(base, { redirect: "manual" })).status, 302);
  assert.equal((await fetch(base + "api/jobs")).status, 401);
  assert.equal((await fetch(base + "api/token", { method: "POST", headers: { cookie } })).status, 403);
  role = "user";
  assert.equal((await token()).status, 403);
  role = "admin";
  const client = { authorization: "Bearer " + (await (await token()).json()).token };
  const list = async () => (await fetch(base + "api/jobs", { headers: client })).json();
  const { main } = await list();
  assert.equal(main.length, 4);
  assert.equal(new Set(main.map(x => x.id)).size, 4);
  const [first, second] = main;
  const file = (id, kind) => fetch(base + "api/" + id + "/" + kind, { headers: client });
  const upload = (id, body) => fetch(base + "api/" + id + "/resized", {
    method: "PUT", headers: { ...client, "content-type": "image/jpeg" }, body,
  });
  assert.deepEqual(Buffer.from(await (await file(first.id, "original")).arrayBuffer()), poster);
  assert.equal((await upload(first.id, Buffer.from("wrong"))).status, 400);
  assert.equal((await list()).main.length, 4);
  assert.equal((await upload("0".repeat(24), resized)).status, 409);
  loseResponse = true;
  assert.equal((await upload(first.id, resized)).status, 202);
  await queue.retry();
  assert.equal((await list()).resized[0].status, "published");
  assert.equal((await upload(first.id, resized)).status, 200);
  assert.equal((await upload(first.id, poster)).status, 409);
  const row = id => db.prepare("SELECT image,card_image FROM events WHERE id=?").get(id);
  assert.equal(row(first.eventId).image, first.image);
  assert.ok(row(first.eventId).card_image);
  assert.equal(row(second.eventId).card_image, null);
  assert.deepEqual(Buffer.from(await (await file(first.id, "resized")).arrayBuffer()), resized);
  db.prepare("UPDATE events SET card_framing=? WHERE id=?").run('{"x":30,"y":40,"zoom":1}', second.eventId);
  assert.equal((await upload(second.id, resized)).status, 409);
  assert.equal(row(second.eventId).card_image, null);
  assert.equal((await list()).main.length, 2);
  loggedIn = false;
  assert.equal((await file(first.id, "original")).status, 401);
  loggedIn = true;
  if (process.argv.includes("--browser")) {
    const { chromium } = await import("playwright");
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
    await context.addCookies([{ name: "hg_crawler_session", value: cookie.split("=")[1], url: base }]);
    const page = await context.newPage();
    page.on("pageerror", error => console.error(error.message));
    page.on("response", async res => { if (res.status() >= 400 && res.url().includes("/posters/")) console.error(res.url(), res.status(), await res.text()); });
    page.setDefaultTimeout(6000);
    await page.goto(base);
    await page.locator("article img").first().waitFor();
    assert.equal(await page.locator("article").count(), 2);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByText("ساخت کاور", { exact: true }).first().click();
    await page.locator("#zoom").fill("125");
    await page.locator("#publish").click();
    await page.locator('[data-tab="resized"][aria-pressed=true]').waitFor();
    assert.equal((await list()).main.length, 1);
    await page.setViewportSize({ width: 1280, height: 870 });
    await page.locator("#files").setInputFiles({ name: main[3].id + ".jpg", mimeType: "image/jpeg", buffer: resized });
    await page.locator('[data-tab="main"] span', { hasText: "۰" }).waitFor({ timeout: 8000 });
    await page.locator('[data-tab="done"]').click();
    assert.equal(await page.locator("article").count(), 3);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await browser.close();
    console.log("PASS localhost mobile crop, desktop batch and archived originals");
  }
  db.prepare("UPDATE events SET card_framing=NULL WHERE id=?").run(second.eventId);
  assert.ok((await list()).resized.find(item => item.id === second.id).canRetry);
  assert.equal((await queue.submit(second.id)).status, "published");
  queue.close();
  db.prepare("UPDATE events SET published=0 WHERE id=?").run(first.eventId);
  queue = createQueue(options);
  assert.deepEqual(Buffer.from((await queue.file(first.id, "original")).bytes), poster);
  console.log("PASS poster panel sessions, immutable matching, validated uploads, concurrent edits, retry and archive");
} finally {
  globalThis.fetch = actualFetch;
  server?.close();
  await browser?.close();
  queue?.close();
  db.close();
  fs.rmSync(directory, { recursive: true, force: true });
}
