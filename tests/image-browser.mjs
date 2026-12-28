import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright");
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "image-browser-"));
const origin = "http://127.0.0.1:5194";
const env = { ...process.env, DATABASE_PATH: path.join(directory, "db.sqlite"), MEDIA_PATH: path.join(directory, "media"), APP_ORIGIN: origin, HOST: "127.0.0.1", PORT: "5194", SEED_SAMPLE_EVENTS: "false" };
assert.equal(spawnSync(process.execPath, ["scripts/migrate-node.mjs"], { env }).status, 0);
const db = new DatabaseSync(env.DATABASE_PATH);
fs.mkdirSync(env.MEDIA_PATH);
async function seedPoster(width, height) {
  const id = crypto.randomUUID(), mediaId = crypto.randomUUID(), key = `${crypto.randomUUID()}.png`;
  // The optimized hero can trim transparent edges, but opening it must restore the original canvas.
  const source = await sharp("public/illustrations/events-light.png")
    .resize(width, height, { fit: "contain", background: "#00000000" }).png().toBuffer();
  fs.writeFileSync(path.join(env.MEDIA_PATH, key), source);
  db.prepare("INSERT INTO events(id,title,description,category,venue,address,city,price,published,sample,starts_at,ends_at,image) VALUES(?,?,?,?,?,?,?,0,1,0,?,?,?)")
    .run(id, "آزمون تصویر", "بررسی تصویر واقعی در پایگاه ایزوله", "books", "محل آزمون", "نشانی", "تهران", Date.now() + 86400000, Date.now() + 90000000, `/api/media/${mediaId}`);
  db.prepare("INSERT INTO event_media(id,event_id,storage_key,content_type,byte_size,role,position,created_at) VALUES(?,?,?,?,?,'cover',0,?)")
    .run(mediaId, id, key, "image/png", source.length, Date.now());
  return { id, mediaId, width, height, bytes: source.length };
}
const portrait = await seedPoster(1440, 2160), landscape = await seedPoster(2160, 1080);

async function checkViewer(page, poster, mobile) {
  const trigger = page.locator(".el-detail-hero-button");
  const dialog = page.locator(".el-photo-viewer[open]");
  const image = dialog.locator("img");
  const zoom = dialog.locator("button[aria-pressed]");
  await trigger.click();
  await dialog.waitFor();
  const initial = await image.evaluate(async img => {
    await img.decode();
    const box = img.getBoundingClientRect(), stage = img.parentElement.getBoundingClientRect();
    return { source: img.currentSrc, dimensions: [img.naturalWidth, img.naturalHeight],
      fits: box.left > stage.left && box.right < stage.right && box.top > stage.top && box.bottom < stage.bottom,
      proportional: Math.abs(box.width - box.height * img.naturalWidth / img.naturalHeight) < 1 };
  });
  assert.equal(initial.source, `${origin}/api/media/${poster.mediaId}`);
  assert.deepEqual(initial.dimensions, [poster.width, poster.height]);
  assert.ok(initial.fits && initial.proportional, "The whole poster fits with margins at its original aspect ratio");
  assert.deepEqual(await dialog.locator("button svg").evaluateAll(icons => icons.map(icon => getComputedStyle(icon).color)),
    ["rgb(255, 255, 255)", "rgb(255, 255, 255)"], "Both controls contrast with the dark viewer");
  assert.ok(await dialog.evaluate(el => el.matches(":modal") && document.activeElement === el.querySelector("button")));
  await page.keyboard.press("Shift+Tab");
  assert.ok(await zoom.evaluate(button => document.activeElement === button), "Focus stays in the modal");
  await page.keyboard.press("Enter");
  const enlarged = dialog.locator(".el-photo-viewer-zoomed");
  await enlarged.waitFor();
  assert.ok(await enlarged.evaluate(stage => {
    const img = stage.querySelector("img"), view = stage.getBoundingClientRect();
    if (getComputedStyle(stage).direction !== "rtl" || stage.scrollWidth <= stage.clientWidth) return false;
    stage.scrollTo(0, 0);
    const start = img.getBoundingClientRect();
    stage.scrollTo(-stage.scrollWidth, stage.scrollHeight);
    const end = img.getBoundingClientRect();
    return start.right <= view.right + 1 && start.top >= view.top - 1 && end.left >= view.left - 1 && end.bottom <= view.bottom + 1;
  }), "Panning reaches all four edges of the zoomed image in RTL");
  await zoom.click();
  await enlarged.waitFor({ state: "detached" });
  if (mobile) {
    await image.tap();
    await image.tap();
  } else {
    await image.dblclick();
  }
  await enlarged.waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.ok(await trigger.evaluate(button => document.activeElement === button), "Escape returns focus to the poster");
  await trigger.click();
  await dialog.locator(".el-photo-viewer-stage").click({ position: { x: 5, y: 5 } });
  await dialog.waitFor({ state: "detached" });
}
const server = spawn(process.execPath, ["dist/standalone/server.js"], { env, stdio: ["ignore", "pipe", "pipe"] });
let output = "";
for (const stream of [server.stdout, server.stderr]) stream.on("data", chunk => { output += chunk; });
let browser;
try {
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(`${origin}/api/health`)).ok) break; } catch {}
    if (server.exitCode !== null) throw new Error(output);
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
  await page.route("https://**/*", route => route.abort());
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`${origin}/events/${portrait.id}`);
    await page.waitForFunction(() => {
      const image = document.querySelector(".el-detail-hero .el-poster-art");
      return image?.complete && image.naturalWidth > 0;
    });
    const image = await page.locator(".el-detail-hero .el-poster-art").evaluate(image => ({ src: image.currentSrc, loading: image.loading, priority: image.fetchPriority, fit: getComputedStyle(image).objectFit }));
    assert.match(image.src, /\?poster=1&w=\d+&v=1$/);
    assert.equal(image.fit, "cover", "Posters fill their frame proportionally, never stretched");
    assert.equal(await page.locator(".el-detail-hero img").count(), 1);
    assert.ok(await page.locator(".el-detail-hero").evaluate(frame => {
      const poster = frame.querySelector("img");
      return poster.clientWidth === frame.clientWidth && poster.clientHeight === frame.clientHeight;
    }), "The whole poster fills the existing detail frame");
    assert.equal(image.loading, "eager");
    assert.equal(image.priority, "high");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    const response = await fetch(image.src);
    assert.equal(response.headers.get("content-type"), "image/webp");
    assert.ok((await response.arrayBuffer()).byteLength < portrait.bytes);
    assert.equal((await fetch(image.src, { headers: { "If-None-Match": response.headers.get("etag") } })).status, 304);
    await checkViewer(page, portrait, width < 768);
    await page.evaluate(() => localStorage.setItem("hg_theme", "dark"));
    await page.goto(`${origin}/events/${landscape.id}`);
    await page.locator("html.dark").waitFor();
    await checkViewer(page, landscape, width < 768);
    await page.evaluate(() => localStorage.setItem("hg_theme", "light"));
  }
  await page.evaluate(() => localStorage.setItem("hg_map_introduction_completed", "1"));
  await page.goto(`${origin}/events`);
  await page.waitForURL(origin + "/");
  await page.locator(".el-event-feature").first().waitFor();
  const tiles = page.locator(".el-category-list button");
  assert.equal(await tiles.count(), 7);
  const profile = page.locator("header").getByRole("link", { name: "پروفایل", exact: true });
  assert.equal(await profile.getAttribute("href"), "/account");
  assert.deepEqual(await page.locator(".el-navigation a").evaluateAll(links => links.map(link => link.getAttribute("href"))),
    ["/", "/?q=", "/?map=events", "/account"]);
  for (const width of [1280, 720, 375, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const layout = await tiles.evaluateAll(buttons => ({
      rows: new Set(buttons.map(button => button.offsetTop)).size,
      overflow: document.documentElement.scrollWidth > innerWidth,
      aligned: buttons.every(button => button.querySelector("strong").offsetHeight === buttons[0].querySelector("strong").offsetHeight),
    }));
    assert.deepEqual(layout, { rows: width >= 720 ? 1 : 2, overflow: false, aligned: true }, `Grid at ${width}px`);
    assert.ok(await profile.evaluate(link => {
      const actions = link.parentElement.getBoundingClientRect();
      return Math.abs(link.getBoundingClientRect().left - actions.left) < 1;
    }), "Profile is the leftmost header action");
  }
  const images = tiles.locator("img");
  assert.equal(await images.count(), 7);
  assert.ok(await images.evaluateAll(async items => {
    await Promise.all(items.map(img => img.decode()));
    return items.every(img => /\/optimized\/banners-squirrel-.+\.webp$/.test(img.currentSrc)
      && getComputedStyle(img).objectFit === "cover" && img.width / img.height < 1.4);
  }), "Only the mascot end of each optimized category banner is visible");
  assert.ok(await tiles.locator('img[loading="lazy"]').count() > 0);
  const books = tiles.filter({ hasText: "کتاب و گفتگو" });
  await books.click();
  assert.equal(await books.getAttribute("aria-pressed"), "true");
  await page.locator(".el-event-list").first().waitFor();
  assert.equal(await page.locator(".el-event-list").count(), 2);
  await tiles.filter({ hasText: "موسیقی" }).click();
  await page.getByText("نتیجه‌ای پیدا نشد", { exact: true }).waitFor();
  await tiles.filter({ hasText: "موسیقی" }).click();
  await page.locator(".el-event-feature").first().waitFor();
  await page.getByRole("textbox", { name: "جستجوی رویداد" }).fill("آزمون تصویر");
  await page.locator(".el-event-list").first().waitFor();
  await page.getByRole("button", { name: "پاک کردن جستجو" }).click();
  await books.waitFor();
  await profile.click();
  await page.waitForURL(origin + "/account");
  await page.locator('.el-navigation a[href="/account"][aria-current="page"]').waitFor();
  await page.locator('.el-profile-identity').waitFor();
  assert.ok(await page.locator(".el-navigation a").evaluateAll(links =>
    links.every(link => link.getBoundingClientRect().left >= links.at(-1).getBoundingClientRect().left)));
  assert.equal(await page.getByRole("link", { name: "ورود / ثبت‌نام" }).getAttribute("href"), "/login?next=%2Faccount");
  await page.locator('.el-navigation a[href="/?map=events"]').click();
  await page.waitForURL(origin + "/map");
  await page.goBack();
  await page.locator(".el-profile-identity").waitFor();

  // Serve the same static files as the discovery proxy while keeping the local Node API.
  await page.route(origin + "/webapp-v16/**", route =>
    route.fulfill({ path: "blog/landing-site" + new URL(route.request().url()).pathname }));
  await page.route(url => url.origin === origin && url.pathname === "/", route => {
    const request = route.request();
    const params = new URL(request.url()).searchParams;
    if (!request.isNavigationRequest() || params.has("_rsc") || params.has("layout")) return route.continue();
    return route.fulfill({ path: "blog/landing-site/webapp-v16/index.html" });
  });
  // Start without the legacy introduction flag. A router request for home would
  // load the old catalog and immediately send this visitor to /map?intro=1.
  await page.evaluate(() => localStorage.removeItem("hg_map_introduction_completed"));
  await page.locator('.el-navigation a[href="/?map=events"]').click();
  await page.locator(".mapPanel.eventMap").waitFor();
  await page.locator(".map-tools a").click();
  await page.locator(".el-map-empty").waitFor();
  await page.locator(".el-map-home").click();
  await page.locator(".cityWelcome").waitFor();
  assert.equal(page.url(), origin + "/");
  await page.locator('#cityChoices [data-do="setCity:تهران"]').click();
  await page.locator(".homeTopics").waitFor();
  await page.locator('#nav [data-do="go:map"]').click();
  await page.locator(".mapPanel.eventMap").waitFor();
  assert.equal(page.url(), origin + "/?map=events");
  await page.goBack();
  await page.locator(".homeTopics").waitFor();
  assert.equal(page.url(), origin + "/");
  await page.goForward();
  await page.locator(".mapPanel.eventMap").waitFor();
  await page.locator('.pageTitle [data-do="back"]').click();
  await page.locator(".homeTopics").waitFor();
  assert.equal(page.url(), origin + "/");
  await page.goto(origin + "/?map=events");
  await page.locator('#nav [data-do="go:home"]').click();
  await page.locator(".homeTopics").waitFor();
  assert.equal(page.url(), origin + "/", "Direct map links return to discovery without assuming a previous home entry");
  await page.goto(origin + "/map?intro=1");
  await page.locator('.el-map-city option[value="تهران"]').waitFor({ state: "attached" });
  await page.locator(".el-map-home").click();
  await page.locator(".homeTopics").waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem("hg_map_introduction_completed")), "1");
  await page.goBack();
  await page.locator(".homeTopics").waitFor();
  assert.equal(page.url(), origin + "/", "Skipping the introduction replaces its history entry");
  await page.goto(origin + "/map?layout=v2");
  await page.locator(".el-map-empty").waitFor();
  await page.locator(".el-map-home").click();
  await page.locator(".el-catalog-v2").waitFor();
  assert.equal(page.url(), origin + "/?layout=v2", "Explicit layout links still open their requested catalog");
  console.log("PASS profile map tab, full map home, discovery Back and Forward without legacy onboarding");
  const rename = db.prepare("UPDATE events SET title = ? WHERE id = ?");
  rename.run("تئاتر کتاب", portrait.id);
  rename.run("کارگاه کتاب", landscape.id);
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const requests = [];
    const collect = request => requests.push(new URL(request.url()).pathname);
    page.on("request", collect);
    await page.goto(origin + "/?page=home");
    const nav = page.locator(width < 960 ? "#nav" : ".deskBar nav");
    await nav.locator("button").first().waitFor();
    assert.deepEqual(await nav.locator("button").allTextContents(), ["خانه", "جست‌وجو", "نقشه", "پروفایل"]);
    assert.ok(await nav.locator("button").evaluateAll(buttons =>
      buttons.every(button => button.getBoundingClientRect().left >= buttons.at(-1).getBoundingClientRect().left)));
    const topics = page.locator(".homeTopics");
    await topics.waitFor();
    assert.equal(requests.filter(path => path === "/api/events").length, 1, "Home reuses the first catalog request");
    assert.equal(await page.locator(".collection .listing").count(), 2);
    assert.equal(await page.locator(".collection .like").count(), 0);
    const variant = width === 320 ? "mobile" : "desktop";
    const banners = ["calendar", "theatre", "workshop"];
    for (const [index, name] of banners.entries()) {
      await page.locator(`[data-do="slide:${index}"]`).click();
      const banner = page.locator(`.heroTap[data-art="${name}"]:not(.lastSlide)`);
      assert.ok(await banner.locator("strong").isVisible());
      const image = await banner.locator("img").evaluate(async img => {
        await img.decode();
        return { src: new URL(img.currentSrc).pathname, ratio: img.clientWidth / img.clientHeight };
      });
      assert.equal(image.src, `/webapp-v16/assets/banner-${name}-${variant}.webp`);
      assert.ok(Math.abs(image.ratio - (width === 320 ? 1484 / 1060 : 2000 / 667)) < 0.01);
    }
    page.off("request", collect);
    assert.ok(requests.filter(path => path.includes("/assets/banner-")).every(path => path.endsWith(`-${variant}.webp`)),
      "Switching slides only downloads the appropriate artwork for this viewport");
    assert.equal(await topics.locator("li").count(), 9);
    assert.ok(await topics.evaluate(section => section.previousElementSibling.id === "banner"
      && section.nextElementSibling.classList.contains("weeklyTitle")));
    assert.ok(await topics.locator("li").evaluateAll(items =>
      items.every(item => item.querySelector("b").getBoundingClientRect().width <= item.clientWidth - 6)));
    if (width === 320) {
      assert.ok(await page.locator(".homeTopics ul, .collection .rail").evaluateAll(rails => rails.every(rail => {
        const bounds = rail.getBoundingClientRect();
        return bounds.left === 0 && bounds.right === innerWidth && document.documentElement.scrollWidth === innerWidth;
      })), "Mobile carousels extend to both viewport edges");
    }
    const dockLayout = dock => {
      const { width, height, bottom } = dock.getBoundingClientRect();
      return [width, height, bottom, getComputedStyle(dock).borderRadius,
        ...[...dock.querySelectorAll("svg path")].map(path => path.getAttribute("d"))];
    };
    const homeDock = width === 320 ? await nav.evaluate(dockLayout) : null;
    await nav.locator('[data-do="search"]').click();
    await page.locator("#searchTopics").waitFor();
    assert.equal(await page.locator(".suggestions svg").first().evaluate(svg => getComputedStyle(svg).color), "rgb(255, 129, 66)");
    assert.equal(await page.locator("#sheet .sheetHead button").evaluate(button => getComputedStyle(button).borderWidth), "0px");
    const closeSearch = page.locator("#sheet .sheetHead button");
    await closeSearch.focus();
    assert.ok(await closeSearch.evaluate(button => [button, button.querySelector("svg")]
      .every(node => getComputedStyle(node).outlineStyle === "none")));
    const booksTopic = page.locator('.topicIndex a[href="/?q=&category=cat3"]');
    const booksCount = await booksTopic.locator("small").innerText();
    assert.match(booksCount, /^[۱-۹][۰-۹]* رویداد$/);
    await booksTopic.hover();
    assert.equal(await booksTopic.evaluate(link => getComputedStyle(link).outlineStyle), "none");
    assert.ok(await booksTopic.locator("img").evaluate(async img => {
      await img.decode();
      return img.getAttribute("src") === "/map-discovery/books.webp" && getComputedStyle(img).objectFit === "contain";
    }));
    await booksTopic.click();
    const filters = page.locator('.topicStrip [data-do="filters"]');
    assert.ok((await page.locator(".matchCount").innerText()).includes(booksCount.replace("رویداد", "نتیجه")));
    await filters.click();
    const resultsDialog = page.getByRole("dialog", { name: "فیلتر نتیجه‌ها" });
    assert.ok(await resultsDialog.getByRole("radio", { name: "کتاب", exact: true }).isChecked());
    assert.ok(await resultsDialog.locator(".map-filter-fields").evaluate(el => el.scrollWidth <= el.clientWidth));
    await resultsDialog.locator("summary").click();
    await resultsDialog.locator('[name="day"]').selectOption({ index: 1 });
    await resultsDialog.getByRole("button", { name: "اعمال فیلترها (۰)" }).waitFor();
    await resultsDialog.getByRole("radio", { name: "فردا", exact: true }).check();
    assert.equal(await resultsDialog.locator('[name="day"]').inputValue(), "0");
    await resultsDialog.getByRole("button", { name: "اعمال فیلترها (۲)" }).click();
    assert.equal(new URL(page.url()).searchParams.get("when"), "tomorrow");
    assert.equal(await page.locator("#results .listing").count(), 2);
    assert.equal(await page.locator("#results .listing .like").count(), 0);
    await filters.click();
    await resultsDialog.getByRole("button", { name: "پاک کردن" }).click();
    assert.ok(await resultsDialog.locator('[name="topic"][value=""]').isChecked());
    await page.keyboard.press("Escape");
    assert.equal(new URL(page.url()).searchParams.get("category"), "cat3", "Cancel discards the reset draft");
    await nav.locator('[data-do="profile"]').click();
    await page.waitForURL(origin + "/account");
    await page.locator('.el-profile-identity').waitFor();
    if (homeDock) {
      const dock = page.locator(".el-navigation");
      assert.deepEqual(await dock.evaluate(dockLayout), homeDock, "Profile matches the discovery dock and icons");
      assert.ok(await dock.evaluate(node => Math.abs(node.querySelector(".lens").getBoundingClientRect().left -
        node.querySelector('[aria-current="page"]').getBoundingClientRect().left) < 1));
    }
    await page.locator('a[href="/?page=plans"]').click();
    await page.locator(".savedPlans").waitFor();
    assert.equal(await page.locator(".eventPrint .like").count(), 0);
  }
  for (const { id } of [portrait, landscape]) rename.run("آزمون تصویر", id);
  await page.goto(origin + "/events/" + portrait.id);
  await page.locator(".el-favorite-button").click();
  await page.locator('.el-favorite-button[aria-pressed="true"]').waitFor();
  await page.evaluate(id => localStorage.setItem("hg.likes", JSON.stringify([id])), landscape.id);
  await page.goto(origin + "/account");
  await page.locator('a[href="/?group=hearts"]').click();
  await page.locator(`[data-do="like:${portrait.id}"]`).click();
  await page.reload();
  await page.locator(`[data-do="like:${landscape.id}"]`).waitFor();
  assert.equal(await page.locator("#results .listing").count(), 1, "Removing a guest favorite preserves older saves");
  console.log("PASS responsive banners, guest profile, card actions, search and saved plans");

  const settings = await page.goto(origin + "/settings");
  const initiallyDisabled = await page.evaluate(html => new DOMParser().parseFromString(html, "text/html")
    .querySelector('input[role="switch"]')?.disabled, await settings.text());
  assert.equal(initiallyDisabled, true, "The contrast switch must not accept changes before hydration");
  await page.getByRole("switch").check();
  await page.goto(origin + "/?page=home");
  assert.equal(await page.locator("html").getAttribute("data-contrast"), "more");
  console.log("PASS contrast becomes interactive after hydration and persists in discovery");

  // Exercise the same discovery document and API with external tiles blocked.
  db.prepare("UPDATE events SET city = 'شیراز', lat = 29.59, lng = 52.58 WHERE id = ?").run(portrait.id);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + "/?map=events");
  await page.locator('#mapEvents .mapEventRow small').waitFor();
  assert.equal(await page.locator(".posterPin").count(), 0, "No invented coordinates");
  await page.locator(".mapCity").click();
  await page.locator('[data-do="setCity:شیراز"]').click();
  const marker = page.locator(".posterPin[aria-pressed=true]");
  await marker.waitFor();
  assert.equal(await page.locator(".mapEventInfo").getAttribute("href"), "/events/" + portrait.id);
  assert.ok(await marker.locator("img").evaluate(async img => { await img.decode(); return img.naturalWidth > 0; }));
  db.prepare("UPDATE events SET city = 'شیراز', lat = 29.59, lng = 52.58 WHERE id = ?").run(landscape.id);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await marker.locator("b").filter({ hasText: "۲" }).waitFor();
  await marker.tap();
  await page.locator(`#mapEvents .mapEventRow[aria-current=true] a[href="/events/${landscape.id}"]`).waitFor();
  assert.equal(await page.locator("#mapEvents .mapEventRow").count(), 2);
  const isA4 = node => {
    const { width, height } = node.getBoundingClientRect();
    return Math.abs(height / width - Math.SQRT2) < 0.02;
  };
  // Cycling the cluster replaces the previous poster on the next animation frame.
  await marker.locator(`img[src*="${landscape.mediaId}"]`).waitFor();
  assert.ok(await marker.evaluate(isA4));
  assert.ok(await page.locator(".mapEventPoster").first().evaluate(isA4));

  // At zoom 15 these two venues are 47px apart. Drag one past the
  // right-hand cutoff while their shared poster remains fully visible.
  db.prepare("UPDATE events SET lng = 52.581 WHERE id = ?").run(landscape.id);
  const mediaPattern = origin + "/api/media/**";
  const photos = Promise.withResolvers();
  await page.route(mediaPattern, async route => {
    await photos.promise;
    await route.continue();
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await marker.locator("b").filter({ hasText: "۲" }).waitFor();
  assert.ok(await marker.locator("svg").isVisible(), "Pins show the category while the poster is pending");
  const start = await marker.evaluate(pin => {
    const rect = pin.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, left: pin.offsetLeft, label: pin.title };
  });
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (const dx of [105, 0]) {
    await page.mouse.move(start.x + dx, start.y, { steps: 5 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await marker.evaluate(pin => pin.offsetLeft), start.left + dx);
    assert.equal(await marker.getAttribute("title"), start.label);
    assert.equal(await marker.locator("b").innerText(), "۲");
    assert.match(await page.locator(".areaCount").innerText(), /^۲ /);
  }
  await page.mouse.up();
  photos.resolve();
  await marker.locator("img").waitFor();
  assert.equal(await marker.locator("svg").count(), 0, "The loaded poster replaces the category icon");
  await page.unroute(mediaPattern);
  console.log("PASS discovery map keeps group counts, posters and coordinates stable while panning");

  db.prepare("UPDATE events SET price = 100000 WHERE id = ?").run(portrait.id);
  db.prepare("UPDATE events SET title = 'کارگاه تصویر', price = 300000 WHERE id = ?").run(landscape.id);
  await page.goto(origin + "/?group=hands");
  await page.locator('.topicStrip [data-do="filters"]').click();
  const resultFilters = page.getByRole("dialog", { name: "فیلتر نتیجه‌ها" });
  assert.equal(await resultFilters.locator(".map-filter-bars i").count(), 24);
  await resultFilters.getByRole("button", { name: "پاک کردن" }).click();
  await resultFilters.getByRole("radio", { name: "کمترین قیمت" }).check();
  await resultFilters.getByRole("slider", { name: "حداکثر قیمت به تومان" }).press("ArrowLeft");
  await resultFilters.getByRole("button", { name: "اعمال فیلترها (۱)" }).click();
  await page.reload();
  await page.locator(`#results .listing a[href="/events/${portrait.id}"]`).waitFor();
  assert.equal(await page.locator("#results .listing").count(), 1);
  assert.equal(await page.locator("#sortBy").inputValue(), "price");
  console.log("PASS topic icons, result filters, draft count, reset, cancel and restored price range");
  for (const [pathname, posterSelector, frameSelector] of [
    ["/?map=places", ".mapEventInfo", ".mapEventPoster"],
    ["/map", ".el-map-result-list .el-event-image", ".el-map-drawer .el-event-image"],
  ]) {
    await page.goto(origin + pathname);
    await page.locator(posterSelector).first().waitFor();
    assert.ok(await page.locator(frameSelector).first().evaluate(isA4));
    assert.equal(await page.getByRole("button", { name: /کافه.*رستوران/ }).count(), 0);
    const filter = page.getByRole("button", { name: /^فیلترهای نقشه/ });
    await filter.click();
    const dialog = page.getByRole("dialog", { name: "فیلترهای نقشه" });
    await dialog.waitFor();
    assert.equal(await dialog.locator('[name="topic"]').count(), 9);
    assert.equal(await dialog.locator(".map-filter-bars i").count(), 24);
    await dialog.getByRole("radio", { name: "کارگاه‌ها", exact: true }).check();
    await dialog.getByRole("radio", { name: "فردا", exact: true }).check();
    const applyOne = dialog.getByRole("button", { name: "اعمال فیلترها (۱)" });
    await applyOne.click();
    await page.locator(`${posterSelector}[href="/events/${landscape.id}"]`).waitFor();
    assert.equal(await page.locator(posterSelector).count(), 1);
    await filter.click();
    await dialog.getByRole("button", { name: "پاک کردن" }).click();
    await dialog.getByRole("button", { name: "اعمال فیلترها (۲)" }).waitFor();
    await dialog.getByRole("radio", { name: "ارزان‌ترین", exact: true }).check();
    const max = dialog.getByRole("slider", { name: "حداکثر قیمت به تومان" });
    await max.focus();
    await page.keyboard.press("ArrowLeft");
    await applyOne.click();
    await page.locator(`${posterSelector}[href="/events/${portrait.id}"]`).waitFor();
    assert.equal(await page.locator(posterSelector).count(), 1);
  }
  console.log("PASS both maps: illustrated filters, live price range, Tehran date, reset, A4 posters and venue switch removal");
  await page.context().setGeolocation({ latitude: 29.59, longitude: 52.58 });
  await page.context().grantPermissions(["geolocation"], { origin });
  await page.locator(".el-map-mode").click();
  await page.locator(".el-map-locate").click();
  await page.locator(".el-map-drawer-actions .el-button-primary").click();
  await page.locator(".el-search-events .el-event-distance").first().waitFor();
  assert.equal(page.url(), origin + "/events?view=all", "Coordinates stay in memory when confirming a location");
  await page.locator('.el-header a[href="/"]').click();
  await page.locator(".homeTopics").waitFor();
  console.log("PASS location confirmation retains distances and the results header returns to discovery");

  // Keep the map SDK and real location API, with an empty local style and simulated positions.
  await page.route("https://tiles.openfreemap.org/styles/**", route => route.fulfill({
    json: { version: 8, sources: {}, layers: [{ id: "background", type: "background" }] },
  }));
  db.prepare("UPDATE events SET city='تهران', lat=35.714, lng=51.395 WHERE id=?").run(portrait.id);
  db.prepare("UPDATE events SET lat=35.708, lng=51.403 WHERE id=?").run(landscape.id);
  await page.setViewportSize({ width: 320, height: 680 });
  await page.context().setGeolocation({ latitude: 35.71, longitude: 51.402 });
  await page.context().clearPermissions();
  await page.context().grantPermissions([], { origin });
  await page.goto(origin + "/?map=events");
  await page.locator(".myLocation").click();
  await page.locator("#message.visible").filter({ hasText: "موقعیتت در دسترس نیست" }).waitFor();
  assert.equal(await page.locator(".mapOrigin").isVisible(), false);
  await page.locator(".chooseLocation").click();
  await page.locator("#surface").tap({ position: { x: 98, y: 223 } });
  await page.keyboard.press("ArrowRight");
  await page.locator(".confirmLocation").click();
  await page.locator(".mapOrigin.manual").waitFor();
  assert.equal(await page.locator(".mapEventPlace b").count(), 2, "A manual location spans cities without geolocation");
  await page.context().grantPermissions(["geolocation"], { origin });
  await page.locator(".myLocation").click();
  await page.locator('.mapOrigin[aria-label="موقعیت من"]').waitFor();
  assert.equal(await page.locator(".mapEventInfo").first().getAttribute("href"), "/events/" + landscape.id);
  const firstDistance = await page.locator(".mapEventPlace b").first().innerText();
  assert.match(firstDistance, /۰٫۲ کیلومتر/);
  await page.locator(".chooseLocation").click();
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".mapEventPlace b").first().innerText(), firstDistance);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("hg.city"))), "شیراز");
  assert.equal(page.url(), origin + "/?map=events");
  const singleLine = credit => {
    const links = [...credit.querySelectorAll("a")];
    return links.length === 3 && links.every(link => link.getClientRects().length === 1 &&
      link.getBoundingClientRect().top === links[0].getBoundingClientRect().top &&
      link.getBoundingClientRect().right <= innerWidth) &&
      getComputedStyle(credit).backgroundColor === "rgba(0, 0, 0, 0)";
  };
  await page.locator(".live-map .credit").waitFor();
  assert.ok(await page.locator(".credit").evaluate(singleLine));

  await page.goto(origin + "/map");
  await page.locator(".el-map-result-list").waitFor();
  assert.equal(await page.locator(".el-map-origin").count(), 0, "Opening the map does not request location");
  await page.locator(".el-map-locate").click();
  await page.locator('.el-map-origin[aria-label="موقعیت من"]').waitFor();
  assert.ok(await page.locator(".maplibregl-ctrl-attrib").evaluate(singleLine));
  assert.equal(await page.locator(".el-map-result-list .el-event-image").first().getAttribute("href"), "/events/" + landscape.id);
  const nearest = page.locator(".el-map-drawer .el-event-distance").first();
  assert.match(await nearest.innerText(), /۰٫۲ کیلومتر/);
  await page.locator(".el-map-results-heading button").click();
  assert.match(await nearest.innerText(), /۰٫۲ کیلومتر/, "Fit-all keeps distances anchored to the device");
  await page.locator(".el-map-mode").click();
  await page.getByRole("button", { name: "انصراف", exact: true }).click();
  await page.locator('.el-map-origin[aria-label="موقعیت من"]').waitFor();
  assert.match(await nearest.innerText(), /۰٫۲ کیلومتر/);
  await page.locator(".el-map-mode").click();
  await page.locator(".el-map-canvas canvas").tap({ position: { x: 92, y: 200 } });
  await page.locator(".el-map-drawer-actions .el-text-action").click();
  await page.locator('.el-map-origin[data-manual="true"]').waitFor();
  assert.equal(page.url(), origin + "/map");
  console.log("PASS permission denial, precise and manual origins, distance ordering and transparent single-line credits on both maps");
  console.log("PASS merged discovery, responsive seven-mascot grid, header profile, topic toggles and inline search");
  assert.deepEqual(errors, []);
  console.log("PASS mobile/desktop RTL, full portrait and landscape viewers, zoom, focus, optimized media, caching and lazy loading");
} catch (error) { console.error(output.slice(-4000)); throw error; }
finally {
  await browser?.close();
  if (server.exitCode === null) { const stopped = new Promise(resolve => server.once("exit", resolve)); server.kill("SIGTERM"); await stopped; }
  db.close();
  fs.rmSync(directory, { recursive: true, force: true });
}
