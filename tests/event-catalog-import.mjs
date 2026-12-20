import assert from "node:assert/strict";
import { mock } from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { nodeSourceModules } from "./node-source-module.mjs";
import { eventDestination, sameEvent, selectCatalogue } from "../scripts/import-event-catalog.mjs";

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "hamghadam-catalog-import-"));
process.env.DATABASE_PATH = path.join(directory, "events.sqlite");
process.env.MEDIA_PATH = path.join(directory, "media");
process.env.CATALOG_IMPORT_SECRET = "catalog-import-tests-".repeat(3);
process.env.SEED_SAMPLE_EVENTS = "false";
process.env.TEMP_LOGIN_ENABLED = "false";
process.env.FAST_ADMIN_USERNAME = "catalog-import-tests";
const NOW = Date.parse("2026-12-11T09:00:00+03:30");
const poster = fs.readFileSync("tests/fixtures/event-sheet-poster.webp");
const originalFetch = globalThis.fetch;

function source(id, overrides = {}) {
  return {
    event_id: `davvvat:${id}`, source: "davvvat", source_url: `https://davvvat.ir/event/${id}/slug`, status: "published",
    title: "نمایش مرگ ایوان ایلیچ", description: "اقتباسی از داستان تولستوی.\n\nگروه عمارت هما.",
    categories: [{ code: "theater" }], city: "تهران", area: "خیابان حافظ", venue: null,
    address: "خیابان حافظ، خیابان نوفل لوشاتو، عمارت هما", latitude: 35.6966, longitude: 51.4061,
    start_date: "2026-12-14", end_date: "2026-12-14", start_time: "21:00", end_time: "22:00", schedule_type: "physical",
    price: { is_free: false, amount: null, text: "از ۵۰۰٬۰۰۰ تا ۵۵۰٬۰۰۰ تومان" }, booking_url: "https://www.tiwall.com/p/ivanilyich",
    organizer: { name: null }, photos: [{ url: `https://davvvat-dastyar-pjkyk.hs3.ir/dvvvt-img/${id}.webp`, role: "cover" }],
    ...overrides,
  };
}

// Selection: upcoming in-person events, one per real event, sellers preferred.
{
  const jabama = source("j1", {
    event_id: "jabama:00011111", source: "jabama", source_url: "https://jabama.events/events/00011111", booking_url: "https://jabama.events/events/00011111",
    title: "نمایش مرگ ایوان ایلیچ در عمارت هما", photos: [{ url: "https://cdn.jabama.events/p/1.webp" }], price: { is_free: false, amount: 520000, currency: "IRT" },
  });
  const listing = source("g1", { booking_url: "https://galleryinfo.ir/Event/fa/1" });
  assert.ok(sameEvent(source("a"), jabama));
  const { records, skipped } = selectCatalogue([
    listing, source("a"), jabama,
    source("online", { schedule_type: "online", city: null }),
    source("ended", { start_date: "2026-11-01", end_date: "2026-11-02" }),
    source("instagram", { title: "کارگاه سفال", booking_url: "https://www.instagram.com/clay", address: "رشت", latitude: 37.28, longitude: 49.58, city: "رشت" }),
    source("nophoto", { title: "کنسرت شب", photos: [] }),
    source("otherhost", { title: "کنسرت شب", photos: [{ url: "https://evil.example/poster.webp" }] }),
    source("onsite", { title: "خاطرات یک گالری", latitude: 35.7, longitude: 51.42 }),
  ], [{ title: "خاطرات یک گالری (نمایشگاه)", city: "تهران", lat: 35.7001, lng: 51.4201, venue: "", address: "", range: [NOW, NOW + 30 * 86_400_000] }], NOW);
  assert.deepEqual(records.map(record => record.external_id), ["jabama:00011111", "davvvat:instagram"]);
  assert.deepEqual(skipped, { ended: 1, online: 1, incomplete: 2, duplicate: 2, onSite: 1 });
  assert.equal(records[1].page_url, "https://www.instagram.com/clay");
  assert.equal(records[0].price, 520000);
  console.log("PASS catalogue selection merges platforms, prefers sellers and skips events the site has");
}

// Where the button goes: payment link, the platform's order page, the contact link, or nowhere for free events.
{
  const paid = { is_free: false, amount: 300000, currency: "IRT" };
  const ask = { is_free: false, amount: null, text: "جهت ثبت‌نام پیام دهید" };
  const jabama = { source: "jabama", source_url: "https://jabama.events/events/123" };
  assert.equal(eventDestination(source("x", { price: paid })), "https://www.tiwall.com/p/ivanilyich");
  assert.equal(eventDestination(source("x", { ...jabama, price: paid, booking_url: null })), "https://jabama.events/events/123");
  assert.equal(eventDestination(source("x", { ...jabama, price: paid, booking_url: "https://jabama.events/events/123" })), "https://jabama.events/events/123");
  assert.equal(eventDestination(source("x", { price: ask, booking_url: "https://www.instagram.com/clay" })), "https://www.instagram.com/clay");
  assert.equal(eventDestination(source("x", { price: ask, booking_url: "https://t.me/clayclub" })), "https://t.me/clayclub");
  assert.equal(eventDestination(source("x", { price: { is_free: true }, booking_url: "https://evand.com/events/free" })), null);
  assert.equal(eventDestination(source("x", { ...jabama, price: { is_free: true } })), null);
  assert.equal(eventDestination(source("x", { price: paid, booking_url: null })), null, "Davvvat does not sell tickets itself");
  assert.equal(eventDestination(source("x", { price: paid, booking_url: "https://maps.app.goo.gl/x" })), null);
  console.log("PASS button destinations follow payment, platform, contact and free rules");
}

const db = new DatabaseSync(process.env.DATABASE_PATH);
db.exec("PRAGMA foreign_keys=ON");
try {
  const { entries } = JSON.parse(fs.readFileSync("drizzle/meta/_journal.json", "utf8"));
  for (const entry of entries) db.exec(fs.readFileSync(`drizzle/${entry.tag}.sql`, "utf8"));
  const load = nodeSourceModules(path.join(directory, "modules"));
  const route = await load("app/api/jobs/event-catalog/route.ts");
  const publicEvents = await load("app/api/events/route.ts");
  let posterRequests = 0;
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(String(input));
    assert.equal(new Headers(options.headers).has("authorization"), false, "Poster hosts never receive the job secret");
    assert.ok(["davvvat-dastyar-pjkyk.hs3.ir", "cdn.jabama.events"].includes(url.hostname), url.href);
    posterRequests++;
    return new Response(poster, { headers: { "Content-Type": "image/webp" } });
  };
  const call = (payload, secret = process.env.CATALOG_IMPORT_SECRET) => route.POST(new Request("https://catalog.example.test/api/jobs/event-catalog", {
    method: "POST", headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" }, body: JSON.stringify(payload),
  }));
  const selected = selectCatalogue([source("a"), source("b", { title: "کنسرت گروه دریادلان", categories: [{ code: "music" }], start_date: "2026-12-20", end_date: "2026-12-27", end_time: "", price: { is_free: true } })], [], NOW).records;

  assert.equal((await call({ records: selected }, "wrong".repeat(10))).status, 401);
  assert.equal((await call({ records: selected, retain: [] })).status, 400);
  assert.equal((await call({ records: Array(11).fill(selected[0]) })).status, 400);
  let response = await call({ records: [...selected, { ...selected[0], external_id: "davvvat:bad", image_url: "https://evil.example/x.webp" },
    { ...selected[0], external_id: "davvvat:a:b:c" }] });
  assert.equal(response.status, 200);
  let { results } = await response.json();
  assert.deepEqual(results.map(result => result.status), ["created", "created", "failed", "failed"]);
  assert.match(results[2].error, /Poster host/);
  assert.match(results[3].error, /event id/);
  assert.equal(posterRequests, 2);

  // Listing and selection must evaluate the same fixed-date fixtures at the same instant.
  const clock = mock.method(Date, "now", () => NOW);
  let listed;
  try {
    const response = await publicEvents.GET(new Request("https://catalog.example.test/api/events"));
    assert.equal(response.status, 200);
    listed = (await response.json()).events;
  } finally {
    clock.mock.restore();
  }
  const theater = listed.find(event => event.id === results[0].event_id);
  const concert = listed.find(event => event.id === results[1].event_id);
  assert.ok(theater && concert, "Both upcoming imports should appear in the public catalog");
  assert.equal(theater.external_booking_url, "https://www.tiwall.com/p/ivanilyich");
  assert.equal(theater.price, 500000);
  assert.equal(theater.category, "art");
  assert.equal(theater.venue, "خیابان حافظ");
  assert.equal(theater.organizer_name, "خیابان حافظ");
  assert.equal(theater.starts_at, Date.parse("2026-12-14T21:00:00+03:30"));
  assert.equal(theater.ends_at, Date.parse("2026-12-14T22:00:00+03:30"));
  assert.equal(theater.schedule.date_text, "۲۳ آذر");
  assert.equal(theater.schedule.time_text, "۲۱:۰۰ تا ۲۲:۰۰");
  assert.ok(theater.image.startsWith("/api/media/"));
  assert.equal(concert.category, "music");
  assert.equal(concert.price, 0);
  assert.equal(concert.starts_at, null, "Multi-day events keep the flexible schedule");
  assert.equal(concert.schedule.date_text, "۲۹ آذر تا ۶ دی");
  assert.equal(concert.schedule.time_text, "۲۱:۰۰");
  assert.equal(concert.external_booking_url, null, "Free events have no button");

  // Unchanged records cost nothing; a changed source updates in place.
  ({ results } = await (await call({ records: selected })).json());
  assert.deepEqual(results.map(result => result.status), ["unchanged", "unchanged"]);
  assert.equal(posterRequests, 2);
  ({ results } = await (await call({ records: [{ ...selected[0], title: "مرگ ایوان ایلیچ (اجرای تمدیدی)" }] })).json());
  assert.deepEqual(results.map(result => result.status), ["updated"]);
  assert.equal(posterRequests, 2, "The same poster is not downloaded again");
  assert.equal(db.prepare("SELECT title FROM events WHERE id=?").get(theater.id).title, "مرگ ایوان ایلیچ (اجرای تمدیدی)");

  // An admin edit makes the event theirs.
  db.prepare("UPDATE events SET title='عنوان مدیر' WHERE id=?").run(theater.id);
  ({ results } = await (await call({ records: selected })).json());
  assert.deepEqual(results.map(result => result.status), ["kept", "unchanged"]);
  assert.equal(db.prepare("SELECT title FROM events WHERE id=?").get(theater.id).title, "عنوان مدیر");

  // Events the catalogue drops are unpublished, and return when listed again.
  assert.deepEqual(await (await call({ retain: [selected[0].external_id] })).json(), { unpublished: 1, active: 0 });
  assert.equal(db.prepare("SELECT published FROM events WHERE id=?").get(concert.id).published, 0);
  assert.equal(db.prepare("SELECT published FROM events WHERE id=?").get(theater.id).published, 1, "Admin-owned events are never unpublished");
  ({ results } = await (await call({ records: [selected[1]] })).json());
  assert.deepEqual(results.map(result => result.status), ["updated"]);
  assert.equal(db.prepare("SELECT published FROM events WHERE id=?").get(concert.id).published, 1);

  // A partial crawl cannot empty the site.
  const many = Array.from({ length: 24 }, (_, index) => selectCatalogue([source(`m${index}`, { title: `رویداد شماره ${index} گروه آزمایشی`, latitude: 35.6 + index / 100 })], [], NOW).records[0]);
  for (let index = 0; index < many.length; index += 8) await call({ records: many.slice(index, index + 8) });
  response = await call({ retain: many.slice(0, 5).map(record => record.external_id) });
  assert.equal(response.status, 409);
  assert.equal(db.prepare("SELECT COUNT(*) count FROM events WHERE published=1").get().count, 26);
  // Jabama theater listings use a two-part id.
  ({ results } = await (await call({ records: [{ ...selected[1], external_id: "jabama:theater:64327", source: "jabama",
    source_url: "https://jabama.events/events/theater/64327", title: "تئاتر دوبخشی آزمایشی" }] })).json());
  assert.deepEqual(results.map(result => result.status), ["created"]);
  console.log("PASS catalogue import publishes with posters and source pages, respects admin edits and partial crawls");
  const photo = name => "https://cdn.jabama.events/images/" + name;
  const raw = source("fallback", {
    title: "نمایشگاه پوستر آزمایشی",
    photos: [
      { role: "cover", url: photo("invalid.jpg") },
      { role: "organizer", url: photo("avatar.jpg") },
      { role: "event", url: "https://evil.example/wrong.webp" },
      { role: "event", url: photo("backup.webp") },
      { role: "event", url: photo("backup.webp") },
      { role: "event", url: photo("next.webp") },
    ],
  });
  assert.equal(selectCatalogue([raw], [], NOW).records[0].image_alternatives, undefined);
  const [fallback] = selectCatalogue([raw], [], NOW, true).records;
  assert.deepEqual(fallback.image_alternatives, [photo("backup.webp"), photo("next.webp")]);
  const fetched = [];
  globalThis.fetch = async input => {
    const url = String(input);
    fetched.push(url);
    if (url === photo("offline.jpg")) return new Response(null, { status: 503 });
    return new Response(url === photo("invalid.jpg") ? Buffer.concat([poster, Buffer.from("tail")]) : poster);
  };
  const save = async record => (await (await call({ records: [record] })).json()).results[0];
  const added = await save(fallback);
  assert.equal(added.status, "created", added.error);
  const linked = () => db.prepare("SELECT image_url FROM event_catalog_links WHERE event_id=?").get(added.event_id).image_url;
  assert.equal(linked(), photo("backup.webp"));
  assert.equal((await save(fallback)).status, "unchanged");
  assert.equal((await save({ ...fallback, image_alternatives: ["https://evil.example/image"] })).status, "failed");
  assert.deepEqual(fetched, [photo("invalid.jpg"), photo("backup.webp")]);
  assert.equal((await save({ ...fallback, image_url: photo("offline.jpg") })).status, "failed");
  assert.equal(linked(), photo("backup.webp"), "A temporary outage must not replace any image");
  assert.equal((await save({ ...fallback, image_alternatives: [photo("next.webp")] })).status, "updated");
  assert.equal(linked(), photo("next.webp"));
  console.log("PASS invalid poster recovery stays with the selected event, validates alternate files and keeps a stable image on refresh");
} finally {
  globalThis.fetch = originalFetch;
  db.close();
  fs.rmSync(directory, { recursive: true, force: true });
}
