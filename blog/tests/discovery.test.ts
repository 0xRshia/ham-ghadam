import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../landing-site/webapp-v16/live.js", import.meta.url), "utf8");

test("discovery reads current listings, original and cover art, and the viewer's real favorites", async () => {
  const now = Date.UTC(2026, 2, 20, 21); // After midnight in Tehran, on Nowruz.
  const event = {
    id: "active-1", published: true, title: "کنسرت", city: "تهران", category: "music",
    starts_at: now, ends_at: now + 3600000, lat: 35.7, lng: 51.4,
    image: "/api/media/original", card_image: "/api/media/cover",
  };
  const responses: Record<string, unknown> = {
    "/api/events": {
      viewerId: "viewer", serverNow: now, events: [
        event,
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
    en: (s: string) => s.replace(/[۰-۹]/g, c => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))),
    fetch: async (path: string) => Response.json(responses[path]),
  });
  const { events, calendar, favorites } = await load();
  assert.equal(events.length, 1);
  assert.equal(events[0].link, "/events/active-1");
  assert.match(events[0].src, /^\/api\/media\/original\?/);
  assert.match(events[0].cardSrc, /^\/api\/media\/cover\?/);
  assert.deepEqual([...events[0].coordinates], [35.7, 51.4]);
  assert.deepEqual([...favorites], ["active-1"]);
  assert.equal(calendar.months[0].first, calendar.today);
  assert.equal(calendar.months[0].length, 31);
  assert.equal(calendar.occurs(events[0], calendar.today), true);
  assert.equal(calendar.occurs(events[0], calendar.today + 1), false);
});
