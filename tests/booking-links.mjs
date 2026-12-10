import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  bookingDestination, checkoutRank, findBooking, sourcePrice, syncBookingLinks, titleMatch,
} from "../scripts/sync-booking-links.mjs";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-10T12:00:00+03:30");
const START = Date.parse("2026-12-12T18:00:00+03:30");

// Prices: exact amounts, Davvvat text ranges, rial and free events.
assert.equal(sourcePrice({ price: { is_free: false, amount: 2_700_000, currency: "IRT" } }), 2_700_000);
assert.equal(sourcePrice({ price: { is_free: false, amount: 27_000_000, currency: "IRR" } }), 2_700_000);
assert.equal(sourcePrice({ price: { is_free: false, amount: null, text: "از ۵۰۰٬۰۰۰ تا ۵۵۰٬۰۰۰ تومان" } }), 500_000);
assert.equal(sourcePrice({ price: { is_free: false, amount: null, text: "563.000 تومان" } }), 563_000);
assert.equal(sourcePrice({ price: { is_free: false, amount: null, text: "۲٬۵۰۰٬۰۰۰ ریال" } }), 250_000);
assert.equal(sourcePrice({ price: { is_free: true, amount: 0 } }), null);
assert.equal(sourcePrice({ price: { is_free: false, amount: null, text: "جهت ثبت‌نام پیام دهید" } }), null);
assert.equal(sourcePrice({ price: { is_free: false, amount: 500 } }), null, "Below the site's minimum price");

// Only real HTTPS checkout pages; contact and map links are never used.
assert.equal(bookingDestination({ booking_url: " https://www.tiwall.com/p/ivanilyich " }), "https://www.tiwall.com/p/ivanilyich");
for (const url of ["https://www.instagram.com/x", "https://t.me/x", "http://tiwall.com/p/x", "https://10.0.0.1/pay",
  "https://user:pw@tiwall.com/p/x", "https://tiwall.com:8443/p/x", "https://shop.local/x", "javascript:alert(1)", null]) {
  assert.equal(bookingDestination({ booking_url: url }), null, String(url));
}

// Titles ignore generic words, Arabic letter variants, ZWNJ and diacritics.
assert.equal(titleMatch("لی‌لا (نمایشگاه)", "نمایشگاه نقاشی لي لا"), 1);
assert.equal(titleMatch("فَراموشْتَـــن", "نمایشگاه انفرادی فراموشتن مریم حبیبی‌نیا"), 1);
assert.equal(titleMatch("نمایشگاه", "نمایشگاه گروهی"), 0, "Generic words alone never match");
assert.ok(titleMatch("خاک (نمایشگاه)", "نمایش پاسگاه") < 0.8);
assert.ok(checkoutRank("jabama.events") < checkoutRank("www.tiwall.com"));
assert.ok(checkoutRank("www.tiwall.com") < checkoutRank("galleryinfo.ir"));

const event = { id: "e1", title: "لی‌لا (نمایشگاه)", city: "تهران", venue: "گالری هما", address: "", lat: 35.7, lng: 51.4,
  starts_at: START, ends_at: START + 7 * DAY };
const source = (overrides = {}) => ({
  event_id: "davvvat:1", status: "published", title: "نمایشگاه نقاشی لی‌لا", city: "تهران", latitude: 35.7005, longitude: 51.4005,
  start_date: "2026-12-12", end_date: "2026-12-19", booking_url: "https://www.tiwall.com/p/leila",
  price: { is_free: false, amount: null, text: "۳۰۰٬۰۰۰ تومان" }, ...overrides,
});

assert.deepEqual(findBooking(event, [source()]), { url: "https://www.tiwall.com/p/leila", price: 300_000, source: "davvvat:1", title: "نمایشگاه نقاشی لی‌لا" });
assert.equal(findBooking(event, [source({ latitude: 35.72, longitude: 51.4 })]), null, "Over 1 km away is another place");
assert.equal(findBooking(event, [source({ city: "شیراز" })]), null);
assert.equal(findBooking(event, [source({ start_date: "2027-02-01", end_date: "2027-02-03" })]), null, "Dates must overlap");
assert.equal(findBooking(event, [source({ status: "cancelled" })]), null);
assert.equal(findBooking(event, [source({ booking_url: "https://www.instagram.com/leila" })]), null);
assert.equal(findBooking(event, [source({ price: { is_free: true } })]), null, "Free source events are not checkout pages");
assert.equal(findBooking({ ...event, starts_at: null }, [source()]), null);
// Without coordinates, the venue must appear in ours within the same city.
assert.ok(findBooking(event, [source({ latitude: null, longitude: null, venue: "گالری هما" })]));
assert.equal(findBooking(event, [source({ latitude: null, longitude: null, venue: "گالری دیگر" })]), null);
// One event on a ticket seller and an information site: the seller wins.
const listed = source({ event_id: "davvvat:2", booking_url: "https://galleryinfo.ir/Event/fa/1" });
const sold = source({ event_id: "jabama:3", booking_url: "https://jabama.events/events/3", price: { is_free: false, amount: 350_000, currency: "IRT" } });
assert.equal(findBooking(event, [listed, source(), sold]).url, "https://jabama.events/events/3");
// Two different pages on the same platform cannot be told apart.
assert.ok(findBooking(event, [source(), source({ booking_url: "https://www.tiwall.com/p/leila-2" })]).ambiguous);
// The same page listed twice keeps its lowest price.
assert.equal(findBooking(event, [source(), source({ price: { is_free: false, text: "۲۰۰٬۰۰۰ تومان" } })]).price, 200_000);

function database() {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE events (id TEXT PRIMARY KEY, title TEXT, venue TEXT, address TEXT, city TEXT, lat REAL, lng REAL,
      starts_at INTEGER, ends_at INTEGER, price INTEGER NOT NULL DEFAULT 0, original_price INTEGER, external_booking_url TEXT,
      published INTEGER NOT NULL DEFAULT 1, sample INTEGER NOT NULL DEFAULT 0, revision INTEGER NOT NULL DEFAULT 1);
    CREATE TRIGGER events_edit_revision AFTER UPDATE OF external_booking_url,price ON events
      WHEN NEW.revision=OLD.revision BEGIN UPDATE events SET revision=OLD.revision+1 WHERE id=NEW.id; END;
    CREATE TABLE event_ticket_tiers (id TEXT PRIMARY KEY, event_id TEXT);
    CREATE TABLE reservations (id TEXT PRIMARY KEY, event_id TEXT);
    CREATE TABLE event_catalog_links (external_id TEXT PRIMARY KEY, event_id TEXT);`);
  const insert = db.prepare(`INSERT INTO events (id,title,venue,address,city,lat,lng,starts_at,ends_at,price,original_price,external_booking_url,published,sample)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const add = (id, values = {}) => {
    const row = { ...event, price: 0, original_price: null, external_booking_url: null, published: 1, sample: 0, ...values, id };
    insert.run(row.id, row.title, row.venue, row.address, row.city, row.lat, row.lng, row.starts_at, row.ends_at, row.price,
      row.original_price, row.external_booking_url, row.published, row.sample);
  };
  add("free");
  add("admin-link", { external_booking_url: "https://evand.com/events/mine" });
  add("admin-price", { price: 150_000 });
  add("admin-discount", { original_price: 400_000 });
  add("tiers");
  db.prepare("INSERT INTO event_ticket_tiers VALUES ('t','tiers')").run();
  add("reserved");
  db.prepare("INSERT INTO reservations VALUES ('r','reserved')").run();
  add("draft", { published: 0 });
  add("sample", { sample: 1 });
  add("ended", { starts_at: NOW - 9 * DAY, ends_at: NOW - DAY });
  add("imported");
  db.prepare("INSERT INTO event_catalog_links VALUES ('davvvat:1','imported')").run();
  return db;
}
const row = (db, id) => ({ ...db.prepare("SELECT price,external_booking_url,revision FROM events WHERE id=?").get(id) });

{
  const db = database();
  const dry = syncBookingLinks(db, [source()], {}, { now: NOW, dryRun: true });
  assert.deepEqual(dry.changes.map(c => [c.action, c.id]), [["linked", "free"]]);
  assert.deepEqual(row(db, "free"), { price: 0, external_booking_url: null, revision: 1 }, "Dry run writes nothing");
  assert.deepEqual(dry.state, {});

  // Only the free, unconfigured, upcoming public event is linked.
  let { changes, state } = syncBookingLinks(db, [source()], {}, { now: NOW });
  assert.deepEqual(changes.map(c => [c.action, c.id]), [["linked", "free"]]);
  assert.deepEqual(row(db, "free"), { price: 300_000, external_booking_url: "https://www.tiwall.com/p/leila", revision: 2 });
  for (const id of ["admin-link", "admin-price", "admin-discount", "tiers", "reserved", "draft", "sample", "ended", "imported"]) {
    assert.equal(row(db, id).revision, 1, `${id} must stay untouched`);
  }
  assert.equal(state.free.url, "https://www.tiwall.com/p/leila");

  // Unchanged source: nothing to do. New price at the source: the link follows it.
  assert.deepEqual(syncBookingLinks(db, [source()], state, { now: NOW + 1 }).changes, []);
  ({ changes, state } = syncBookingLinks(db, [source({ price: { is_free: false, text: "۳۵۰٬۰۰۰ تومان" } })], state, { now: NOW + 2 }));
  assert.deepEqual(changes.map(c => [c.action, c.price]), [["updated", 350_000]]);
  assert.equal(row(db, "free").price, 350_000);

  // A source that disappears leaves the working link in place.
  assert.deepEqual(syncBookingLinks(db, [], state, { now: NOW + 3 }).changes, []);
  assert.equal(row(db, "free").external_booking_url, "https://www.tiwall.com/p/leila");

  // An admin edit releases the event for good.
  db.prepare("UPDATE events SET price=420000 WHERE id='free'").run();
  ({ changes, state } = syncBookingLinks(db, [source()], state, { now: NOW + 4 }));
  assert.deepEqual(changes.map(c => [c.action, c.id]), [["released", "free"]]);
  assert.equal(state.free, undefined);
  assert.deepEqual(syncBookingLinks(db, [source()], state, { now: NOW + 5 }).changes, []);
  assert.equal(row(db, "free").price, 420_000);
}

{
  // Ambiguous matches are reported but never written.
  const db = database();
  const { changes, state } = syncBookingLinks(db, [source(), source({ booking_url: "https://www.tiwall.com/p/leila-2" })], {}, { now: NOW });
  assert.deepEqual(changes.map(c => c.action), ["ambiguous"]);
  assert.equal(row(db, "free").external_booking_url, null);
  assert.deepEqual(state, {});
}

{
  // State for events that are gone is forgotten after a month.
  const db = database();
  const { state } = syncBookingLinks(db, [], { gone: { url: "https://x.test/", price: 1000, updated_at: NOW - 40 * DAY },
    recent: { url: "https://x.test/", price: 1000, updated_at: NOW - DAY } }, { now: NOW });
  assert.deepEqual(Object.keys(state), ["recent"]);
}

console.log("PASS booking link sync: prices, checkout pages, matching, and admin-owned events");
