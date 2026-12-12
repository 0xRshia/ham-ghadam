import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { nodeSourceModules } from "./node-source-module.mjs";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright");
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "event-photo-editor-"));
const { hashPassword } = await nodeSourceModules(path.join(directory, "modules"))("lib/passwords.ts");
const origin = "http://127.0.0.1:5271";
const id = crypto.randomUUID(), password = crypto.randomUUID();
const env = {
  ...process.env, DATABASE_PATH: path.join(directory, "test.sqlite"), MEDIA_PATH: path.join(directory, "media"),
  APP_ORIGIN: origin, HOST: "127.0.0.1", PORT: "5271", SEED_SAMPLE_EVENTS: "false", TEMP_LOGIN_ENABLED: "false",
  FAST_ADMIN_USERNAME: "photo-check", FAST_ADMIN_PASSWORD_HASH: await hashPassword(password),
};

// Two halves with a sharp boundary so moving the focal point has a testable visual effect.
async function photo(width, height, padded = false) {
  const half = width > height ? { width: width / 2, height } : { width, height: height / 2 };
  const pixels = await sharp({ create: { width, height, channels: 3, background: "blue" } })
    .composite([{ input: { create: { ...half, channels: 3, background: "red" } }, top: 0, left: 0 }])
    .png().toBuffer();
  const buffer = padded ? await sharp(pixels).ensureAlpha().extend({ left: 120, right: 80, background: "#00000000" }).png().toBuffer() : pixels;
  return { name: `${width}x${height}.png`, mimeType: "image/png", buffer };
}

// Local trimming is asynchronous. Both poster views must show the 540×1440 content,
// even if the server resizes its WebP variant or the browser corrects for density.
async function waitForTrimmedPoster(page, path) {
  await page.waitForFunction(expected => {
    const images = document.querySelectorAll("form section:last-of-type img");
    return images.length === 2 && [...images].every(img =>
      img.complete && img.naturalHeight > 0 && (expected ? new URL(img.currentSrc).pathname === expected : img.currentSrc.startsWith("blob:"))
      && Math.abs(img.naturalWidth - img.naturalHeight * 540 / 1440) <= 2);
  }, path);
}

async function sample(frame) {
  const image = sharp(await frame.screenshot({ animations: "disabled" }));
  const { width, height } = await image.metadata();
  const [red, , blue] = await image.extract({ left: Math.floor(width * 0.55), top: Math.floor(height * 0.55), width: 1, height: 1 }).raw().toBuffer();
  return red > 200 && blue < 50 ? "red" : blue > 200 && red < 50 ? "blue" : "unexpected";
}

async function waitForEditor(page) {
  // Streaming can briefly leave both the hidden server copy and the mounted
  // form in the DOM. Only inspect the two controls the admin can actually use.
  const zoom = page.locator("form input[type=range]:visible");
  await zoom.nth(1).waitFor();
  return zoom;
}

async function save(page, status = 200) {
  await delay(110); // The admin session has a 100ms write cooldown.
  const response = page.waitForResponse(r => r.url() === `${origin}/api/fast/events/${id}/photos` && r.request().method() === "POST");
  await page.getByRole("button", { name: "ذخیرهٔ عکس‌ها", exact: true }).click();
  const result = await response;
  assert.equal(result.status(), status, await result.text());
  await page.locator(status === 200 ? "form [role=status]" : "form [role=alert]").waitFor();
  return (await result.json()).event;
}

let browser, server;
try {
  assert.equal(spawnSync(process.execPath, ["scripts/migrate-node.mjs"], { env }).status, 0);
  const db = new DatabaseSync(env.DATABASE_PATH);
  db.prepare("INSERT INTO events(id,title,description,category,venue,address,city,price,published,sample,starts_at,ends_at) VALUES(?,?,?,?,?,?,?,0,1,0,?,?)")
    .run(id, "آزمون قاب‌بندی", "آزمون ویرایش تصاویر", "books", "محل آزمون", "نشانی", "تهران", Date.now() + 86400000, Date.now() + 90000000);
  db.close();
  server = spawn(process.execPath, ["dist/standalone/server.js"], { env, stdio: ["ignore", "ignore", "inherit"] });
  for (let i = 0; i < 80; i++) {
    assert.equal(server.exitCode, null, "Local server exited before startup");
    if (await fetch(origin + "/api/health").then(r => r.ok, () => false)) break;
    await delay(200);
  }
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
  const context = await browser.newContext({ baseURL: origin, viewport: { width: 390, height: 844 } });
  context.setDefaultTimeout(15000);
  const errors = [];
  context.on("page", page => page.on("pageerror", error => errors.push(error.message)));
  const login = await context.request.post("/api/fast/session", { headers: { Origin: origin }, data: { username: env.FAST_ADMIN_USERNAME, password } });
  assert.equal(login.status(), 200);
  const editor = `/fast/events/${id}/photos`;
  const page = await context.newPage();
  await page.goto(editor);
  await waitForEditor(page);
  const sections = page.locator("form:visible section");
  const card = sections.first(), poster = sections.last();
  await card.locator("summary").click();
  await poster.locator("summary").click();
  const prompts = await page.locator("details textarea").evaluateAll(list => list.map(item => item.value));
  assert.equal(prompts.length, 4);
  for (const [index, [size, ratio]] of [["1000 × 1160", "25:29"], ["1200 × 700", "12:7"], ["880 × 960", "11:12"], ["1308 × 960", "327:240"]].entries()) {
    assert.ok(prompts[index].includes(size) && prompts[index].includes(ratio), prompts[index]);
  }
  await card.locator("input[type=file]").setInputFiles(await photo(1440, 540));
  const paddedPoster = await photo(540, 1440, true);
  await poster.locator("input[type=file]").setInputFiles(paddedPoster);
  await waitForTrimmedPoster(page);
  const previews = page.locator("form [role=slider] img, form figure img");
  await previews.nth(5).waitFor();
  for (const image of await previews.all()) {
    await image.scrollIntoViewIfNeeded();
    await image.evaluate(img => img.decode());
  }
  for (const width of [320, 360, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, `Editor overflows at ${width}px`);
    const frames = await previews.evaluateAll(images => images.map(img => {
      const frame = img.parentElement;
      return [frame.clientWidth, frame.clientHeight, img.clientWidth, img.clientHeight, getComputedStyle(img).objectFit];
    }));
    const ratios = [250 / 290, 250 / 290, 240 / 140, 88 / 96, 327 / 240, 327 / 240];
    assert.equal(frames.length, ratios.length);
    frames.forEach(([w, h, iw, ih, fit], index) => {
      assert.deepEqual([iw, ih, fit], [w, h, "cover"], `Image must fill frame ${index} at ${width}px`);
      assert.ok(w > 0 && h > 0 && Math.abs(w - h * ratios[index]) < 1.5, `Wrong aspect ratio for frame ${index} at ${width}px`);
    });
  }
  const drag = card.locator("[role=slider]");
  await drag.dragTo(drag, { sourcePosition: { x: 100, y: 100 }, targetPosition: { x: 140, y: 100 } });
  assert.equal(await sample(drag), "red", "Dragging the wide photo right must reveal its left half");
  await card.getByRole("button", { name: /بازگشت به وسط/ }).click();
  const uploaded = await save(page);
  assert.match(uploaded.card_image, /^\/api\/media\//);
  assert.match(uploaded.image, /^\/api\/media\//);
  assert.notEqual(uploaded.card_image, uploaded.image);
  await waitForTrimmedPoster(page, uploaded.image);
  assert.deepEqual(Buffer.from(await (await fetch(origin + uploaded.image)).arrayBuffer()), paddedPoster.buffer, "Original file keeps its padding");

  // Start from the same snapshot. Each tab changes only one side of the editor.
  const other = await context.newPage();
  await other.goto(editor);
  await waitForEditor(other);
  for (const [section, key] of [[card, "Shift+ArrowRight"], [other.locator("form:visible section").last(), "Shift+ArrowDown"]]) {
    const frame = section.locator("[role=slider]");
    await frame.locator("img").evaluate(img => img.decode());
    assert.equal(await sample(frame), "blue");
    await frame.press(key);
    await frame.press(key);
    assert.equal(await sample(frame), "red", "The visible crop must follow the focal point");
    await section.locator("input[type=range]").press("ArrowUp");
  }
  const first = await save(page);
  assert.deepEqual(first.card_framing, { x: 30, y: 50, zoom: 1.05 });
  const second = await save(other);
  assert.deepEqual(second.card_framing, first.card_framing, "An unrelated poster edit must preserve the card crop");
  assert.deepEqual(second.poster_framing, { x: 50, y: 30, zoom: 1.05 });
  await poster.locator("[role=slider]").press("ArrowDown");
  await save(page, 409);
  await other.reload();
  const restored = await waitForEditor(other);
  assert.deepEqual(await restored.evaluateAll(inputs => inputs.map(i => i.valueAsNumber)), [1.05, 1.05]);

  for (const [url, selector, src, position] of [
    ["/events?view=all", ".el-event-list .el-event-image img", uploaded.card_image, "30% 50%"],
    [`/events/${id}`, ".el-detail-hero img", uploaded.image, "50% 30%"],
  ]) {
    await other.goto(url);
    const image = other.locator(selector).first();
    await image.scrollIntoViewIfNeeded();
    const actual = await image.evaluate(async img => {
      await img.decode();
      const style = getComputedStyle(img);
      return [new URL(img.currentSrc).pathname, style.objectPosition, new DOMMatrix(style.transform).a];
    });
    assert.deepEqual(actual, [src, position, 1.05]);
  }
  assert.deepEqual(errors, []);
  console.log("PASS photo editor responsive previews, prompts, uploads, concurrent edits, precise zoom and public crops");
} finally {
  await browser?.close();
  if (server?.exitCode === null) {
    const stopped = new Promise(resolve => server.once("exit", resolve));
    server.kill("SIGTERM");
    await stopped;
  }
  fs.rmSync(directory, { recursive: true, force: true });
}
