import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../landing-site/webapp-v16/live.js", import.meta.url), "utf8");

const en = (s: string) => s.replace(/[۰-۹]/g, c => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)));

test("discovery reads current listings, original and cover art, and the viewer's real favorites", async () => {
  const now = Date.UTC(2026, 2, 20, 21); // After midnight in Tehran, on Nowruz.
  const event = {
    id: "active-1", published: true, title: "کنسرت", city: "تهران", category: "music",
    starts_at: now, ends_at: now + 3600000, lat: 35.7, lng: 51.4,
    image: "/api/media/original", card_image: "/api/media/cover", card_framing: { x: 30, y: 10, zoom: 1.5 },
  };
  const responses: Record<string, unknown> = {
    "/api/events": {
      viewerId: "viewer", serverNow: now, events: [
        event,
        { ...event, id: "active-2", card_image: null, card_framing: { x: 130, y: 0, zoom: 1 } },
        { ...event, id: "example", sample: true },
        { ...event, id: "draft", published: false },
        { ...event, id: "past-1", starts_at: now - 7200000, ends_at: now - 3600000 },
        { ...event, id: "../invalid" },
      ],
    },
    "/api/favorites": { ids: ["active-1", "past-1"] },
  };
  const requests: string[] = [];
  const load = runInNewContext(source + "\nwindow.liveCatalog", {
    window: { document: {} }, URL, AbortController, setTimeout, clearTimeout,
    en,
    fetch: async (path: string) => {
      requests.push(path);
      return Response.json(responses[path]);
    },
  });
  assert.deepEqual(requests, ["/api/events"], "the browser starts loading the feed before app.js");
  const { events, calendar, loadFavorites } = await load();
  assert.deepEqual(requests, ["/api/events"], "the first render reuses the request and skips optional data");
  const favorites = await loadFavorites();
  assert.deepEqual(requests, ["/api/events", "/api/favorites"]);
  assert.equal(events.length, 2);
  assert.equal(events[0].link, "/events/active-1");
  assert.match(events[0].src, /^\/api\/media\/original\?/);
  assert.match(events[0].cardSrc, /^\/api\/media\/cover\?/);
  assert.deepEqual({ ...events[0].framing }, { x: 30, y: 10, zoom: 1.5 });
  assert.equal(events[0].thumbIsOriginal, false);
  assert.equal(events[1].framing, null, "Invalid framing falls back to the default");
  assert.equal(events[1].thumbIsOriginal, true);
  assert.deepEqual([...events[0].coordinates], [35.7, 51.4]);
  assert.deepEqual([...favorites], ["active-1"]);
  assert.equal(calendar.months[0].first, calendar.today);
  assert.equal(calendar.months[0].length, 31);
  assert.equal(calendar.occurs(events[0], calendar.today), true);
  assert.equal(calendar.occurs(events[0], calendar.today + 1), false);
  assert.equal(events[0].nextDay, calendar.today);
  assert.equal(events[0].isNew, false, "Missing publication time does not imply a new listing");
});

test("a failed early feed is handled once and subsequent map refreshes use a fresh request", async () => {
  let attempts = 0;
  const { liveCatalog, readEventFeed } = runInNewContext(source + "\n({ liveCatalog: window.liveCatalog, readEventFeed })", {
    window: { document: {} }, URL, AbortController, setTimeout, clearTimeout, en,
    fetch: () => ++attempts === 1 ? new Response(null, { status: 503 }) : Response.json({ events: [] }),
  });
  await new Promise(resolve => setImmediate(resolve));
  await assert.rejects(liveCatalog(), /Catalog HTTP 503/);
  assert.equal(attempts, 1);
  await readEventFeed();
  assert.equal(attempts, 2);
});

test("only the temporary discovery batch is visible on the staging origin", () => {
  const location = { origin: "https://web.hmghadam.app" };
  const { tehranCalendar, toLiveEvent } = runInNewContext(source + "\n({ tehranCalendar, toLiveEvent })", {
    window: { location }, en,
  });
  const start = Date.UTC(2027, 0, 4, 15, 30);
  const calendar = tehranCalendar(start);
  const row = {
    id: "temp-discovery-202612-type4", published: 1, sample: 1, title: "[نمونه] ورزش", category: "sports",
    starts_at: start, ends_at: start + 7200000, image: "/webapp-v16/assets/type4.webp",
  };
  assert.equal(toLiveEvent(row, calendar), undefined);
  location.origin = "https://stage.hmghadam.app";
  assert.equal(toLiveEvent({ ...row, id: "another-sample" }, calendar), undefined);
  assert.equal(toLiveEvent({ ...row, image: "/other.png" }, calendar), undefined);
  assert.equal(toLiveEvent(row, calendar).src, row.image);
  assert.equal(toLiveEvent(row, tehranCalendar(start + 86400000)), undefined);
});

test("the fortnight schedule skips excluded dates, includes day fourteen and respects Tehran day boundaries", () => {
  const { tehranCalendar, toLiveEvent } = runInNewContext(source + "\n({ tehranCalendar, toLiveEvent })", {
    window: {}, en,
  });
  const now = Date.UTC(2026, 2, 20, 21);
  const day = 86400000;
  const calendar = tehranCalendar(now);
  const { today } = calendar;
  const excluded = calendar.dayOfWeek(today);
  const event = toLiveEvent({
    id: "series-1", published: true, title: "کارگاه", created_at: now - 6 * day,
    schedule: { dates: [now, now + 13 * day, now + 14 * day], excluded_weekdays: [excluded] },
  }, calendar);
  assert.equal(event.nextDay, today + 13);
  assert.equal(calendar.nextOccurrence(event, today, today + 6), null);
  assert.equal(calendar.occurs(event, today + 13), true);
  assert.equal(event.isNew, true);
  const later = toLiveEvent({
    id: "later-1", published: true, title: "نمایش", created_at: now - 7 * day,
    starts_at: now + 14 * day, ends_at: now + 14 * day + 3600000,
  }, calendar);
  assert.equal(later.nextDay, null);
  assert.equal(later.isNew, false);
});

test("posters fill their frame and use the crop saved by an admin", () => {
  const code = readFileSync(new URL("../landing-site/webapp-v16/poster.js", import.meta.url), "utf8");
  const poster = runInNewContext(code + "\nwindow.Poster", {
    window: {}, URLSearchParams, location: { search: "" }, esc: String, ico: () => "",
    document: { documentElement: { style: { setProperty() {} } }, addEventListener() {} },
  });
  const plain = { src: "/a?w=640", thumbSrc: "/a?w=384", thumbIsOriginal: true };
  assert.match(poster.frame(plain), /data-mode="expand">/, "A resized thumbnail still extends to fill 3:4");
  const cover = { src: "/a", cardSrc: "/c", thumbSrc: "/c?w=384", framing: { x: 30, y: 10, zoom: 1.5 } };
  assert.match(poster.frame(cover), /data-mode="cover" data-box="false"><img[^>]*object-position:30% 10%;transform:scale\(1\.5\)/);
  assert.doesNotMatch(poster.crop(cover, false), /scale/, "Map pins cannot clip a zoomed photo");
  assert.equal(poster.crop(plain), "");
});

const mapCode = readFileSync(new URL("../landing-site/webapp-v16/discovery-map.js", import.meta.url), "utf8");
const { project, coordinates, frame, posterLayout, byDistance } = runInNewContext(mapCode + "\nwindow.DiscoveryMap", { window: {} });

test("nearby ranking uses the chosen point and keeps missing coordinates last", () => {
  const rows = [
    { id: "unknown", coordinates: null }, { id: "far", coordinates: [0, 1] },
    { id: "near", coordinates: [0, 0.1] }, { id: "same", coordinates: [0, 0] },
  ];
  const ranked = byDistance(rows, [0, 0]);
  assert.deepEqual(ranked.map((row: { id: string }) => row.id), ["same", "near", "far", "unknown"]);
  assert.equal(ranked[0].distance, 0);
  assert.ok(Math.abs(ranked[1].distance - 11.12) < 0.01);
  assert.equal(byDistance(rows, [0, 1])[0].id, "far");
  assert.equal(rows[0].id, "unknown");
  assert.ok(!("distance" in rows[0]), "A location is never written to the catalog");
});

test("map and catalog agree on valid coordinates, including zero and cities outside Tehran", () => {
  const { tehranCalendar, toLiveEvent } = runInNewContext(source + "\n({ tehranCalendar, toLiveEvent })", { window: {}, en });
  const calendar = tehranCalendar(Date.now());
  const event = { id: "active-1", published: true, title: "کنسرت", city: "شیراز" };
  for (const [lat, lng] of [[0, 0], [29.59, 52.58], [35.711, 51.395]]) {
    const item = toLiveEvent({ ...event, lat, lng }, calendar);
    assert.deepEqual([...item.coordinates], [lat, lng]);
    const [y, x] = coordinates(project(item.coordinates));
    assert.ok(Math.abs(lat - y) < 1e-8 && Math.abs(lng - x) < 1e-8);
  }
  for (const [lat, lng] of [[NaN, 1], [1, null], [91, 54], [35, -181]]) {
    assert.equal(toLiveEvent({ ...event, lat, lng }, calendar).coordinates, null);
  }
});

test("fit-all retains outlying events and clusters keep their exact membership as the user zooms", () => {
  const events = Array.from({ length: 300 }, (_, i) => ({
    id: i, at: [35.62 + (i % 20) * .011, 51.2 + Math.floor(i / 20) * .026],
  }));
  const points = events.map((item) => ({ ...project(item.at), item }));
  const layout = posterLayout(points);
  let previous = 0;
  for (const [w, h] of [[160, 50], [850, 486], [2550, 1458]]) {
    const view = frame(points, w, h, true);
    const scale = 512 * 2 ** view.zoom;
    const pixels = points.map(({ x, y, item }) => ({ x: (x - view.x) * scale, y: (y - view.y) * scale, item }));
    assert.ok(pixels.every(({ x, y }) => Math.abs(x) <= w / 2 + 1e-6 && Math.abs(y) <= h / 2 + 1e-6));
    const box = { x: w / 2 + 104, y: h / 2 + 150, right: w + 150, top: 60, bottom: h + 151, controls: 220 };
    const groups = layout.onScreen(view, box, 51);
    assert.ok(groups.length > previous);
    previous = groups.length;
    const members = groups.flatMap((p: { items: unknown[] }) => p.items);
    assert.equal(members.length, events.length);
    assert.deepEqual(new Set(members), new Set(events));
    assert.ok(groups.some((g: { cover: unknown }) => g.cover === events[51]));
    for (const [i, a] of groups.entries()) for (const b of groups.slice(i + 1))
      assert.ok(Math.abs(a.x - b.x) >= 65 || Math.abs(a.y - b.y) >= 80, "Posters do not cover each other");
  }
  const initial = frame(points, 160, 50, false);
  assert.ok(events.includes(initial.lead), "A dense city opens on an event");
  const shared = points.slice(0, 3).map(({ item }) => ({ ...points[0], item }));
  const camera = frame(shared, 150, 150, true);
  const [pin] = posterLayout(shared).onScreen(camera, { x: 180, y: 200, right: 360, top: 60, bottom: 350, controls: 220 }, 1);
  assert.equal(pin.items.length, 3);
  assert.equal(pin.cover, events[1]);
  assert.equal(camera.zoom, 15);
});

test("dragging across the viewport and zoom controls moves whole groups without changing their covers or counts", () => {
  const camera = { ...project([35.70757, 51.41809]), zoom: 13 };
  const scale = 512 * 2 ** camera.zoom;
  const box = { x: 205, y: 205, right: 360, top: 60, bottom: 278, controls: 243 };
  const points = [-25, 0, 25].map(dx => ({ x: camera.x + dx / scale, y: camera.y, item: { id: dx } }));
  const layout = posterLayout(points);
  const [initial] = layout.onScreen(camera, box, 0);
  assert.equal(initial.items.length, 3);
  for (const [dx, dy] of [[105, 0], [-106, 0], [-153, 58], [0, 0]]) {
    const view = { ...camera, x: camera.x - dx / scale, y: camera.y - dy / scale };
    const [pin] = layout.onScreen(view, box, 0);
    assert.equal(pin.items, initial.items);
    assert.equal(pin.cover, points[1].item);
    assert.ok(Math.abs(pin.x - initial.x - dx) < 1e-6 && Math.abs(pin.y - initial.y - dy) < 1e-6);
  }
  assert.equal(layout.onScreen({ ...camera, x: camera.x - 140 / scale }, box, 0).length, 0);
  assert.equal(layout.onScreen(camera, box, 25)[0].cover, points[2].item);
  assert.equal(layout.onScreen({ ...camera, zoom: 15 }, box, 0).length, 3);
  assert.equal(posterLayout(points.slice(0, 2)).onScreen(camera, box, 0)[0].items.length, 2);
});

test("locating an event keeps its group above the results sheet on short phones", () => {
  const camera = { ...project([35.70757, 51.41809]), zoom: 13 };
  const box = { x: 175, y: 158, right: 296, top: 48, bottom: 192, controls: 221, width: 150, height: 42 };
  const points = [0, 70, 70, 70].map((dy, id) => ({ x: camera.x, y: camera.y + dy / (512 * 2 ** 13), item: { id } }));
  const layout = posterLayout(points);
  const target = layout.centered(camera, box, points[0].item);
  const [pin] = layout.onScreen(target, box, 0);
  assert.equal(pin.cover, points[0].item);
  assert.equal(pin.items.length, 4);
  assert.ok(pin.y <= box.bottom);
  const origin = { x: camera.x, y: camera.y - 21 / (512 * 2 ** 13) };
  const nearby = layout.nearby(origin, box);
  assert.equal(nearby.x, origin.x);
  assert.equal(nearby.y, origin.y);
  assert.equal(layout.onScreen(nearby, box, 0)[0].cover, points[0].item);
});
