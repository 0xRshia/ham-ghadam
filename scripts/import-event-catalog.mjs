#!/usr/bin/env node
/**
 * Publish the data panel's upcoming Davvvat and Jabama events on the site.
 *
 * Reads the data panel's events.json array from stdin inside the app container,
 * keeps upcoming in-person events with a poster (see eventDestination for the button),
 * merges the same event listed on both platforms, skips events the site already
 * has, and sends the rest to POST /api/jobs/event-catalog in small batches.
 * After a complete run, the full list of selected ids unpublishes imported
 * events the catalogue no longer lists.
 *
 *   node scripts/import-event-catalog.mjs [--dry-run] [--keep-unlisted] < events.json
 */
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { bookingDestination, checkoutRank, samePlace, sourcePrice, sourceRange, titleMatch } from "./sync-booking-links.mjs";

// Platforms that take the order themselves on the event page.
const SELLING_PLATFORMS = new Set(["jabama"]);

const BATCH = 8;
const DAY = 86_400_000;
const IMAGE_HOSTS = new Set(["davvvat-dastyar-pjkyk.hs3.ir", "cdn.jabama.events", "zbcdn.cloud"]); // lib/catalog-import.ts
const SOURCE_HOSTS = { davvvat: ["davvvat.ir"], jabama: ["jabama.events"] };

function sourcePage(record) {
  try {
    const url = new URL(String(record.source_url ?? "").trim());
    return url.protocol === "https:" && SOURCE_HOSTS[record.source]?.includes(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

function posterUrl(value) {
  try {
    const url = new URL(String(value ?? ""));
    return url.protocol === "https:" && !url.username && !url.password && !url.port && IMAGE_HOSTS.has(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Where the event page's button goes, or null for no button:
 * free events go nowhere; a payment, Instagram or Telegram link from the source
 * is used as is; events sold on the platform itself go to its event page.
 */
export function eventDestination(record) {
  if (record.price?.is_free !== false) return null;
  return bookingDestination(record, { contact: true }) ?? (SELLING_PLATFORMS.has(record.source) ? sourcePage(record) : null);
}

const tehranToday = now => new Date(now + 210 * 60_000).toISOString().slice(0, 10);
const placeOf = record => ({ city: record.city, lat: record.latitude, lng: record.longitude, venue: record.venue, address: record.address });
const overlaps = (a, b) => a && b && a[0] <= b[1] + DAY / 2 && b[0] <= a[1] + DAY / 2;

/** Same event: distinctive title words, overlapping dates and the same place. */
export function sameEvent(a, b) {
  return titleMatch(a.title, b.title) >= 0.8 && overlaps(sourceRange(a), sourceRange(b)) && samePlace(placeOf(a), b);
}

/** Records worth publishing, one per real event, in the shape the job route expects. */
export function selectCatalogue(records, siteEvents, now = Date.now(), allowAlternatives = false) {
  const today = tehranToday(now);
  const skipped = { ended: 0, online: 0, incomplete: 0, duplicate: 0, onSite: 0 };
  const candidates = [];
  for (const record of records) {
    if (!record || !["davvvat", "jabama"].includes(record.source) || (record.status && !["published", "active"].includes(record.status))) { skipped.incomplete++; continue; }
    if ((record.end_date || record.start_date || "") < today) { skipped.ended++; continue; }
    if (record.schedule_type === "online" || !record.city) { skipped.online++; continue; }
    const page = eventDestination(record);
    const photos = Array.isArray(record.photos) ? record.photos : [];
    const primary = photos.find(photo => photo?.role === "cover") ?? photos[0];
    // Take alternatives from this exact record, before deduplication. Do not
    // substitute a venue logo, organizer portrait or another platform's image.
    const choices = allowAlternatives
      ? [primary, ...photos.filter(photo => photo?.role === "event" || photo?.role === "cover")]
      : [primary];
    const [image, ...alternatives] = [...new Set(choices.map(photo => posterUrl(photo?.url)).filter(Boolean))].slice(0, 3);
    const located = (typeof record.latitude === "number" && typeof record.longitude === "number") || record.address;
    if (!image || !record.title || !record.start_date || !located || !sourcePage(record)) { skipped.incomplete++; continue; }
    candidates.push({ record, page, image, alternatives });
  }
  // Ticket sellers first, so a merged duplicate keeps the page people can buy on.
  const rank = candidate => candidate.page ? checkoutRank(new URL(candidate.page).hostname) : Number.MAX_SAFE_INTEGER;
  candidates.sort((a, b) => rank(a) - rank(b)
    || String(a.record.event_id).localeCompare(String(b.record.event_id)));
  const selected = [];
  for (const candidate of candidates) {
    if (selected.some(other => sameEvent(other.record, candidate.record))) { skipped.duplicate++; continue; }
    if (siteEvents.some(event => titleMatch(event.title, candidate.record.title) >= 0.8 && overlaps(event.range, sourceRange(candidate.record))
      && samePlace(event, candidate.record))) { skipped.onSite++; continue; }
    selected.push(candidate);
  }
  return {
    skipped,
    records: selected.map(({ record, page, image, alternatives }) => ({
      external_id: record.event_id, source: record.source, source_url: sourcePage(record), page_url: page ?? "", image_url: image,
      ...(alternatives.length && { image_alternatives: alternatives }),
      title: record.title, description: record.description ?? "", category: record.categories?.[0]?.code ?? "", city: record.city,
      venue: record.venue ?? "", address: record.address ?? "", area: record.area ?? "", lat: record.latitude ?? null, lng: record.longitude ?? null,
      organizer: record.organizer?.name ?? "", start_date: record.start_date, end_date: record.end_date ?? record.start_date,
      start_time: record.start_time ?? "", end_time: record.end_time ?? "", price: sourcePrice(record) ?? 0,
    })),
  };
}

/** Published site events that were not imported, with the dates they run. */
export function siteEvents(db) {
  return db.prepare(`SELECT title,venue,address,city,lat,lng,starts_at,ends_at,schedule_json FROM events e
    WHERE published=1 AND sample=0 AND NOT EXISTS(SELECT 1 FROM event_catalog_links l WHERE l.event_id=e.id)`).all().map(event => {
    const schedule = event.schedule_json ? JSON.parse(event.schedule_json) : null;
    const days = schedule?.dates ?? [];
    const start = event.starts_at ?? schedule?.range_start ?? (days.length ? Math.min(...days) : null);
    const end = event.ends_at ?? (schedule?.range_end != null ? schedule.range_end + DAY : days.length ? Math.max(...days) + DAY : null);
    // Without known dates, only title and place decide.
    return { ...event, range: start !== null && end !== null ? [start, end] : [0, Number.MAX_SAFE_INTEGER] };
  });
}

async function post(url, secret, payload) {
  const response = await fetch(url, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(170_000),
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${result.error ?? "request failed"}`);
  return result;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const keepUnlisted = process.argv.includes("--keep-unlisted");
  const secret = process.env.CATALOG_IMPORT_SECRET ?? "";
  if (!process.env.DATABASE_PATH) throw new Error("DATABASE_PATH is required");
  if (!dryRun && secret.length < 32) throw new Error("CATALOG_IMPORT_SECRET must contain at least 32 characters");
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  const records = JSON.parse(input);
  if (!Array.isArray(records)) throw new Error("Expected the data panel events.json array on stdin");
  const db = new DatabaseSync(process.env.DATABASE_PATH, { readOnly: true });
  let selection;
  try {
    db.exec("PRAGMA busy_timeout=5000");
    selection = selectCatalogue(records, siteEvents(db), Date.now(), keepUnlisted);
  } finally {
    db.close();
  }
  console.log(JSON.stringify({ read: records.length, selected: selection.records.length, skipped: selection.skipped }));
  if (dryRun) return;
  const url = `http://127.0.0.1:${process.env.PORT || 3000}/api/jobs/event-catalog`;
  const totals = {};
  for (let index = 0; index < selection.records.length; index += BATCH) {
    const { results } = await post(url, secret, { records: selection.records.slice(index, index + BATCH) });
    for (const result of results) {
      totals[result.status] = (totals[result.status] ?? 0) + 1;
      if (result.status === "failed") console.log(JSON.stringify(result));
    }
  }
  // Staging poster collection is additive. Missing or removed source rows
  // must not cause this secondary job to unpublish existing staging events.
  if (keepUnlisted) {
    console.log(JSON.stringify(totals));
    return;
  }
  const retained = await post(url, secret, { retain: selection.records.map(record => record.external_id) });
  console.log(JSON.stringify({ ...totals, unpublished: retained.unpublished, imported_live: retained.active }));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch(error => {
    console.error(`Event catalogue import failed: ${error.message}`);
    process.exit(1);
  });
}
