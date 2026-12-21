import assert from "node:assert/strict";
import { test } from "node:test";
import { getLandingCatalog, landingCatalog } from "../lib/landing-events.ts";

const stage = "https://stage.hmghadam.app";
const now = Date.UTC(2026, 11, 12, 12);
const concert = {
  id: "concert", title: "کنسرت", city: "تهران", category: "music", venue: "تالار",
  starts_at: now, ends_at: now + 3600000, thumbnail: "/api/media/abc",
};

test("landing keeps public Tehran order, flexible schedules, categories and local dates", () => {
  const categories = [{ id: "music", label: "موسیقی" }, { id: "sports", label: "ورزشی" }];
  const result = landingCatalog({
    categories, viewerId: "private", history: [{ event_id: "test" }],
    events: [
      { ...concert, id: "past", ends_at: now },
      { ...concert, id: "other", city: "اصفهان" },
      { ...concert, price: 5000, private: "hidden", card_image: "/api/media/card", card_framing: { x: 30, y: 20, zoom: 1.5 } },
      { id: "weekly", city: "تهران", title: "ورزش", category: "sports", image: "javascript:bad",
        card_framing: { x: 120, y: 0, zoom: 1 }, schedule: { date_text: "هر هفته جمعه", time_text: "۱۰:۰۰ تا ۱۲:۰۰" } },
    ],
  }, stage, now);
  assert.deepEqual(result, {
    categories, calendar: stage + "/events?view=all",
    events: [
      { id: "concert", title: "کنسرت", city: "تهران", category: "music", venue: "تالار",
        href: stage + "/events/concert", poster: stage + "/api/media/card", framing: { x: 30, y: 20, zoom: 1.5 }, endsAt: concert.ends_at,
        badge: { day: "۲۱", month: "آذر" }, featuredLabel: "۵٬۰۰۰ تومان", soldOut: false, showScheduleDate: false,
        scheduleDate: "۲۱ آذر", scheduleTime: "۱۵:۳۰ تا ۱۶:۳۰" },
      { id: "weekly", title: "ورزش", city: "تهران", category: "sports", venue: "", href: stage + "/events/weekly",
        badge: { day: "", month: "زمان‌بندی" }, featuredLabel: "جزئیات", soldOut: false, showScheduleDate: true,
        poster: null, framing: null, endsAt: null, scheduleDate: "هر هفته جمعه", scheduleTime: "۱۰:۰۰ تا ۱۲:۰۰" },
    ],
  });
});

test("the stage landing reads stage anonymously and distinguishes outages from zero results", async t => {
  const original = process.env.BLOG_ORIGIN;
  process.env.BLOG_ORIGIN = "https://blog-stage.hmghadam.app";
  t.after(() => {
    if (original === undefined) delete process.env.BLOG_ORIGIN;
    else process.env.BLOG_ORIGIN = original;
  });
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ events: [] }));
  assert.deepEqual((await getLandingCatalog())?.events, []);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url, stage + "/api/events");
  assert.equal(options?.headers, undefined);
  fetch.mock.mockImplementation(async () => new Response(null, { status: 503 }));
  assert.equal(await getLandingCatalog(), null);
  assert.equal(landingCatalog({}, stage), null);
});


test("featured cards retain Tehran date ranges, explicit prices and sold-out state", () => {
  const result = landingCatalog({ events: [
    { ...concert, id: "multi", price: 0, starts_at: Date.UTC(2026, 11, 12, 20, 29), ends_at: Date.UTC(2026, 11, 12, 20, 31) },
    { ...concert, id: "sold", price: 5000, remaining: 0 },
    { ...concert, id: "weekly", starts_at: null, ends_at: null, schedule: { weekdays: [5], date_text: "هر هفته جمعه" } },
  ] }, stage, now);
  assert.deepEqual(result?.events[0].badge, { day: "۲۱–۲۲", month: "آذر" });
  assert.equal(result?.events[0].featuredLabel, "جزئیات");
  assert.equal(result?.events[1].featuredLabel, "تکمیل ظرفیت");
  assert.equal(result?.events[1].soldOut, true);
  assert.equal(result?.events[2].badge?.month, "هفتگی");
  assert.equal(result?.events[2].showScheduleDate, true);
});
