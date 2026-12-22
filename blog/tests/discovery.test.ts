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
    "/api/organizers": {},
  };
  const load = runInNewContext(source + "\nwindow.liveCatalog", {
    window: {}, URL, AbortController, setTimeout, clearTimeout,
    en,
    fetch: async (path: string) => Response.json(responses[path]),
  });
  const { events, calendar, favorites } = await load();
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

test("crowded map events share a group instead of being moved away", () => {
  const app = readFileSync(new URL("../landing-site/webapp-v16/app.js", import.meta.url), "utf8");
  const code = app.slice(app.indexOf("  function project("), app.indexOf("  function mapPage("));
  const mapPoints = runInNewContext(code + "\nmapPoints", { geo: (e: { at: number[] }) => e.at });
  // A dense center plus places beyond every side of the map image.
  const events = Array.from({ length: 300 }, (_, i) => ({ id: i, at: [35.62 + (i % 20) * .011, 51.2 + Math.floor(i / 20) * .026] }));
  for (const [w, h] of [[850, 486], [1140, 652], [2550, 1458]]) {
    const points = mapPoints(events, w, h);
    assert.equal(points.flatMap((p: { items: unknown[] }) => p.items).length, events.length, "Every event stays on the map");
    assert.ok(points.every((p: { dx: number; dy: number }) => !p.dx && !p.dy));
    for (const [i, a] of points.entries()) for (const b of points.slice(i + 1))
      assert.ok(Math.abs(a.x - b.x) >= 73 || Math.abs(a.y - b.y) >= 88, "Pins do not cover each other");
  }
});
