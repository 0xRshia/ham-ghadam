#!/usr/bin/env node
/**
 * Point paid events at the ticket page their source platform sells them on.
 *
 * Reads the data panel's crawled catalogue (events.json, a JSON array) from stdin
 * and, for each upcoming published event, looks for one unambiguous source event
 * with the same title, overlapping dates and the same place. A confident match
 * sets `external_booking_url` and the lowest ticket price, so the event page's
 * buy button goes to that payment page.
 *
 * It never takes over an event an admin configured: events that already have a
 * link, a price, an original price, ticket tiers or reservations are skipped, and
 * an event whose auto-filled link or price is later edited is released for good.
 *
 *   node scripts/sync-booking-links.mjs [--dry-run] < events.json
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";

const MAX_URL_LENGTH = 2048; // lib/external-booking.ts MAX_EXTERNAL_BOOKING_URL_LENGTH
const MIN_PRICE = 1000; // lib/event-input.ts price bounds, in toman
const MAX_PRICE = 100_000_000;
const MAX_DISTANCE_KM = 1;
const MIN_TITLE_MATCH = 0.8;
const DAY = 86_400_000;
// Contact and map pages are not payment pages; those events keep Hamghadam's own flow.
const NOT_CHECKOUT = /(^|\.)(instagram\.com|t\.me|telegram\.me|telegram\.org|wa\.me|whatsapp\.com|eitaa\.com|rubika\.ir|ble\.ir|bale\.ai|linktr\.ee|google\.com|goo\.gl|neshan\.org|nshn\.ir|balad\.ir)$/i;
const VENUE_GENERIC = new Set(["گالری", "سالن", "خانه", "فرهنگسرا", "مرکز", "موزه", "کافه", "تالار", "پردیس", "سینما",
  "خیابان", "کوچه", "پلاک", "بلوار", "میدان", "تهران", "gallery", "hall", "cafe"]);
const CHECKOUT_PLATFORMS =["jabama.events", "tiwall.com", "evand.com", "eseminar.tv", "gishot.ir"];
// Words that describe the kind of event rather than which event it is.
const GENERIC = new Set(["نمایشگاه", "انفرادی", "گروهی", "نمایش", "کنسرت", "رویداد", "کارگاه", "دورهمی", "اجرای", "اجرا",
  "تئاتر", "ایونت", "آنلاین", "حضوری", "با", "و", "در", "از", "به", "برای", "the", "of", "and", "a"]);

export function normalizeText(value) {
  return String(value ?? "").normalize("NFKC")
    .replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/ة/g, "ه").replace(/[أإآ]/g, "ا")
    .replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[‌‍‎‏⁦-⁩]/g, " ")
    .toLowerCase();
}

export function tokens(value) {
  return new Set(normalizeText(value).split(/[^\p{L}\p{N}]+/u).filter(token => token.length > 1 && !GENERIC.has(token)));
}

/** Share of the shorter title's distinctive words found in the other title. */
export function titleMatch(a, b) {
  const left = tokens(a), right = tokens(b);
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const token of left) if (right.has(token)) shared++;
  return shared / Math.min(left.size, right.size);
}

/** Instagram or Telegram pages where an organizer takes registrations by message. */
export function contactLink(url) {
  try {
    return /(^|\.)(instagram\.com|t\.me|telegram\.me)$/i.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

/**
 * Validated HTTPS booking page, using the same rules as the event page. Contact
 * pages (Instagram, Telegram) are only accepted with { contact: true }.
 */
export function bookingDestination(record, { contact = false } = {}) {
  if (typeof record?.booking_url !== "string") return null;
  const input = record.booking_url.trim();
  if (!/^https:\/\//i.test(input) || /[\s\\]/.test(input)) return null;
  try {
    const url = new URL(input);
    const host = url.hostname;
    if (url.username || url.password || url.port || !host.includes(".") || host.endsWith(".") ||
        /\.(localhost|local|internal)$/.test(host) || /^\d+(\.\d+){3}$/.test(host) || (NOT_CHECKOUT.test(host) && !(contact && contactLink(url.href))) ||
        url.href.length > MAX_URL_LENGTH) return null;
    return url.href;
  } catch {
    return null;
  }
}

/** Lowest ticket price in toman, or null for free or unreadable prices. */
export function sourcePrice(record) {
  const price = record?.price ?? {};
  if (price.is_free !== false) return null;
  let amount = null;
  let rial = price.currency === "IRR";
  if (typeof price.amount === "number" && Number.isFinite(price.amount) && price.amount > 0) amount = price.amount;
  else if (typeof price.text === "string") {
    const text = normalizeText(price.text);
    const numbers = [...text.matchAll(/\d{1,3}(?:[.,٬]\d{3})+|\d+/g)].map(match => Number(match[0].replace(/[.,٬]/g, "")));
    if (numbers.length) amount = Math.min(...numbers);
    rial = text.includes("ریال");
  }
  if (amount === null) return null;
  const toman = Math.round(rial ? amount / 10 : amount);
  return Number.isInteger(toman) && toman >= MIN_PRICE && toman <= MAX_PRICE ? toman : null;
}

function tehranDay(date, endOfDay) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const start = Date.parse(`${date}T00:00:00+03:30`);
  return Number.isFinite(start) ? start + (endOfDay ? DAY - 1 : 0) : null;
}

/** [first moment, last moment] the source event runs, or null when unknown. */
export function sourceRange(record) {
  const sessions = (Array.isArray(record?.sessions) ? record.sessions : [])
    .map(session => Date.parse(session?.startIso ?? "")).filter(Number.isFinite);
  const start = tehranDay(record?.start_date, false) ?? (sessions.length ? Math.min(...sessions) : null);
  const end = tehranDay(record?.end_date, true) ?? tehranDay(record?.start_date, true) ?? (sessions.length ? Math.max(...sessions) + DAY : null);
  return start === null || end === null ? null : [start, Math.max(start, end)];
}

function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(h));
}

const coordinates = (lat, lng) => typeof lat === "number" && typeof lng === "number" && Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng) ? { lat, lng } : null;

export function samePlace(event, record) {
  const city = normalizeText(event.city).trim(), sourceCity = normalizeText(record.city).trim();
  if (city && sourceCity && city !== sourceCity) return false;
  const here = coordinates(event.lat, event.lng), there = coordinates(record.latitude, record.longitude);
  if (here && there) return distanceKm(here, there) <= MAX_DISTANCE_KM;
  // Without coordinates on both sides, the source venue's name must appear in ours.
  const venueWords = value => new Set([...tokens(value)].filter(token => !VENUE_GENERIC.has(token)));
  const venue = venueWords(record.venue || record.address);
  if (!venue.size || !city || !sourceCity) return false;
  const ours = venueWords(`${event.venue ?? ""} ${event.address ?? ""}`);
  let shared = 0;
  for (const token of venue) if (ours.has(token)) shared++;
  return shared / venue.size >= 0.5;
}

/** The single checkout page for this event, `{ambiguous}` for conflicting pages, or null. */
export function findBooking(event, records) {
  if (typeof event.starts_at !== "number" || typeof event.ends_at !== "number") return null;
  const found = new Map();
  for (const record of records) {
    if (record?.status && !["published", "active"].includes(record.status)) continue;
    const url = bookingDestination(record);
    const price = sourcePrice(record);
    const range = sourceRange(record);
    if (!url || price === null || !range) continue;
    if (range[1] < event.starts_at - DAY / 2 || range[0] > event.ends_at + DAY / 2) continue;
    if (titleMatch(event.title, record.title) < MIN_TITLE_MATCH || !samePlace(event, record)) continue;
    const previous = found.get(url);
    if (!previous || price < previous.price) found.set(url, { url, price, source: record.event_id ?? null, title: record.title });
  }
  if (found.size <= 1) return found.values().next().value ?? null;
  // The same event is often listed on a ticket seller and an information site.
  const rank = item => checkoutRank(new URL(item.url).hostname);
  const best = Math.min(...[...found.values()].map(rank));
  const preferred = [...found.values()].filter(item => rank(item) === best);
  return preferred.length === 1 ? preferred[0] : { ambiguous: [...found.values()] };
}

/** Lower is better: platforms that run the checkout themselves come first. */
export function checkoutRank(host) {
  const index = CHECKOUT_PLATFORMS.findIndex(domain => host === domain || host.endsWith(`.${domain}`));
  return index === -1 ? CHECKOUT_PLATFORMS.length : index;
}

export function syncBookingLinks(db, records, state, { now = Date.now(), dryRun = false } = {}) {
  const managed = { ...state };
  const changes = [];
  const events = db.prepare(`SELECT id,title,venue,address,city,lat,lng,starts_at,ends_at,price,original_price,external_booking_url,revision
    FROM events e WHERE published=1 AND sample=0 AND ends_at>?
      -- Imported catalogue events already carry the destination the importer chose.
      AND NOT EXISTS(SELECT 1 FROM event_catalog_links l WHERE l.event_id=e.id) ORDER BY starts_at`).all(now);
  const sells = db.prepare(`SELECT EXISTS(SELECT 1 FROM event_ticket_tiers WHERE event_id=?1)
    OR EXISTS(SELECT 1 FROM reservations WHERE event_id=?1) AS internal`);
  const update = db.prepare(`UPDATE events SET external_booking_url=?, price=? WHERE id=? AND revision=?`);
  const live = new Set(events.map(event => event.id));
  for (const id of Object.keys(managed)) if (!live.has(id) && managed[id].updated_at < now - 30 * DAY) delete managed[id];
  for (const event of events) {
    const mine = managed[event.id];
    if (mine && (event.external_booking_url !== mine.url || event.price !== mine.price)) {
      delete managed[event.id]; // An admin changed it; their choice wins from now on.
      changes.push({ action: "released", id: event.id, title: event.title });
      continue;
    }
    if (!mine && (event.external_booking_url || event.price > 0 || event.original_price !== null || sells.get(event.id).internal)) continue;
    const match = findBooking(event, records);
    if (!match) continue;
    if (match.ambiguous) {
      changes.push({ action: "ambiguous", id: event.id, title: event.title, candidates: match.ambiguous.map(item => item.url) });
      continue;
    }
    if (mine && mine.url === match.url && mine.price === match.price) continue;
    const change = { action: mine ? "updated" : "linked", id: event.id, title: event.title, url: match.url, price: match.price, source: match.source };
    if (!dryRun) {
      if (Number(update.run(match.url, match.price, event.id, event.revision).changes) !== 1) continue; // Edited concurrently.
      managed[event.id] = { url: match.url, price: match.price, source: match.source, updated_at: now };
    }
    changes.push(change);
  }
  return { changes, state: managed };
}

function readState(file) {
  if (!existsSync(file)) return {};
  const value = JSON.parse(readFileSync(file, "utf8"));
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const database = process.env.DATABASE_PATH;
  if (!database) throw new Error("DATABASE_PATH is required");
  const stateFile = process.env.BOOKING_LINKS_STATE_PATH || path.join(path.dirname(database), "booking-links.json");
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  const records = JSON.parse(input);
  if (!Array.isArray(records)) throw new Error("Expected the data panel events.json array on stdin");
  const db = new DatabaseSync(database, { readOnly: dryRun });
  try {
    db.exec("PRAGMA busy_timeout=5000");
    const { changes, state } = syncBookingLinks(db, records, readState(stateFile), { dryRun });
    if (!dryRun) {
      const pending = `${stateFile}.${process.pid}`;
      writeFileSync(pending, JSON.stringify(state, null, 2) + "\n");
      renameSync(pending, stateFile);
    }
    for (const change of changes) console.log(JSON.stringify(change));
    console.log(`${dryRun ? "Dry run: " : ""}${changes.filter(c => c.action === "linked" || c.action === "updated").length} payment links set, ` +
      `${changes.filter(c => c.action === "ambiguous").length} ambiguous, ${records.length} source events read`);
  } finally {
    db.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch(error => {
    console.error(`Booking link sync failed: ${error.message}`);
    process.exit(1);
  });
}
