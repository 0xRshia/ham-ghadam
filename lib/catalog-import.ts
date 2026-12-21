import { database } from "@/db";
import { categoryCopy } from "@/locales/fa";
import { fetchHostedPoster } from "./event-sheet-source";
import { sheetExactTimes, type FlexibleSchedule } from "./event-schedule";
import { normalizeExternalBookingUrl } from "./external-booking";
import { fastEvent, saveFastEvent, type SheetEventWrite } from "./fast-events";
import { ApiError, hash } from "./server";

/**
 * Events crawled by the data panel (data.hmghadam.com) from Davvvat and Jabama.
 * The host feeder (scripts/import-event-catalog.mjs) selects and de-duplicates
 * upcoming in-person events; this module validates each one and saves it through
 * the same trusted importer path as Google Sheet events. external_booking_url is
 * the payment, platform or contact page the feeder chose, or empty for free events.
 */
export const CATALOG_IMAGE_HOSTS = ["davvvat-dastyar-pjkyk.hs3.ir", "cdn.jabama.events", "zbcdn.cloud"] as const;
export const CATALOG_BATCH_LIMIT = 10;
const SOURCES = { davvvat: "دوات", jabama: "جاباما" } as const;
const DAY = 86_400_000;
const CATEGORY_IDS = new Set<string>(categoryCopy.map(category => category.id).filter(id => id !== "all"));
// The data panel's taxonomy folded into the site's built-in categories.
const CATEGORY_MAP: Record<string, string> = {
  music: "music", exhibition: "art", theater: "art", cinema: "art", comedy: "art", museum: "art", workshop: "art",
  culture: "books", business: "books", science: "books", games: "games", social: "games", food: "coffee", sports: "sports",
};

export type CatalogRecord = {
  external_id: string; source: keyof typeof SOURCES; source_url: string; page_url: string | null; image_url: string;
  title: string; description: string; category: string; city: string; venue: string; address: string; area: string;
  lat: number | null; lng: number | null; organizer: string; start_date: string; end_date: string;
  start_time: string; end_time: string; price: number;
};
export type CatalogResult = { external_id: string; status: "created" | "updated" | "unchanged" | "kept" | "failed"; event_id?: string; error?: string };

const plain = (value: unknown, max: number) => typeof value === "string"
  ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "";
const multiline = (value: unknown, max: number) => typeof value === "string"
  ? value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max) : "";
const isoDate = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00+03:30`)) ? value : "";
const clockText = (value: unknown) => typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : "";
const coordinate = (value: unknown, min: number, max: number) => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max && value !== 0 ? value : null;

function sourcePage(value: unknown, source: string) {
  const url = typeof value === "string" ? normalizeExternalBookingUrl(value) : null;
  const host = url ? new URL(url).hostname : "";
  return url && (host === `${source}.ir` || host === `${source}.events` || host.endsWith(`.${source}.ir`)) ? url : null;
}

function posterUrl(value: unknown) {
  if (typeof value === "string") {
    try {
      const url = new URL(value);
      if (url.protocol === "https:" && !url.port && !url.username && !url.password
        && (CATALOG_IMAGE_HOSTS as readonly string[]).includes(url.hostname)) return value.trim();
    } catch { /* Reject malformed input below. */ }
  }
  throw new ApiError(400, "Poster host is not allowed");
}

/** Validate one record from the feeder; throws ApiError(400) with the reason. */
export function catalogRecord(value: unknown): CatalogRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ApiError(400, "Expected a catalogue record object");
  const raw = value as Record<string, unknown>;
  const source = raw.source;
  if (source !== "davvvat" && source !== "jabama") throw new ApiError(400, "Unknown catalogue source");
  const externalId = plain(raw.external_id, 80);
  // Jabama theater listings carry a second segment, e.g. jabama:theater:64327.
  if (!new RegExp(`^${source}:[\\w-]{1,30}(?::[\\w-]{1,30})?$`).test(externalId)) throw new ApiError(400, "Invalid catalogue event id");
  const sourceUrl = sourcePage(raw.source_url, source);
  // An empty page means the event page shows no button (free events).
  const pageUrl = raw.page_url === "" || raw.page_url == null ? null : normalizeExternalBookingUrl(raw.page_url);
  if (!sourceUrl || pageUrl === undefined) throw new ApiError(400, "Missing a valid source page or an invalid booking page");
  const imageUrl = posterUrl(raw.image_url);
  const title = plain(raw.title, 120);
  const city = plain(raw.city, 80);
  const start = isoDate(raw.start_date), end = isoDate(raw.end_date) || start;
  if (!title || !city || !start || end < start) throw new ApiError(400, "Missing title, city or dates");
  const lat = coordinate(raw.lat, -90, 90), lng = coordinate(raw.lng, -180, 180);
  const address = plain(raw.address, 300), area = plain(raw.area, 120);
  const venue = plain(raw.venue, 120) || area || plain(address.split(/[،,]/)[0], 120) || city;
  if (!(lat !== null && lng !== null) && !address) throw new ApiError(400, "Missing a location");
  const price = raw.price === 0 || raw.price === null || raw.price === undefined ? 0 : Number(raw.price);
  if (!Number.isInteger(price) || (price !== 0 && (price < 1000 || price > 100_000_000))) throw new ApiError(400, "Invalid price");
  const category = plain(raw.category, 40);
  return {
    external_id: externalId, source, source_url: sourceUrl, page_url: pageUrl, image_url: imageUrl, title,
    description: multiline(raw.description, 4000), category, city, venue, address, area, lat: lat !== null && lng !== null ? lat : null,
    lng: lat !== null && lng !== null ? lng : null, organizer: plain(raw.organizer, 100) || venue || SOURCES[source],
    start_date: start, end_date: end, start_time: clockText(raw.start_time), end_time: clockText(raw.end_time), price,
  };
}

const persian = (value: string) => value.replace(/\d/g, digit => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
const dayFormat = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", day: "numeric" });
const monthFormat = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", month: "long" });
const yearFormat = new Intl.DateTimeFormat("en-US-u-ca-persian", { timeZone: "Asia/Tehran", year: "numeric" });
const dayStart = (date: string) => Date.parse(`${date}T00:00:00+03:30`);
const minutes = (clock: string) => clock ? Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3)) : null;

/** The event fields and display schedule for one validated record. */
export function catalogEventInput(record: CatalogRecord): Pick<SheetEventWrite, "input" | "schedule"> {
  const first = dayStart(record.start_date), last = dayStart(record.end_date);
  const noon = (day: number) => new Date(day + DAY / 2);
  const startMonth = monthFormat.format(noon(first)), endMonth = monthFormat.format(noon(last));
  const dateText = first === last ? `${dayFormat.format(noon(first))} ${startMonth}`
    : startMonth === endMonth ? `${dayFormat.format(noon(first))} تا ${dayFormat.format(noon(last))} ${endMonth}`
      : `${dayFormat.format(noon(first))} ${startMonth} تا ${dayFormat.format(noon(last))} ${endMonth}`;
  const start = minutes(record.start_time), end = minutes(record.end_time);
  const schedule: FlexibleSchedule = {
    kind: "flexible", date_text: dateText,
    time_text: start === null ? "" : persian(end !== null && end !== start ? `${record.start_time} تا ${record.end_time}` : record.start_time),
    year: Number(yearFormat.format(noon(first)).replace(/\D/g, "")),
    dates: first === last ? [first] : [], range_start: first === last ? null : first, range_end: first === last ? null : last,
    weekdays: [], excluded_weekdays: [], sessions: start === null ? [] : [{ weekdays: [], start, end: end !== start ? end : null }],
  };
  return {
    schedule,
    input: {
      title: record.title,
      description: record.description || (record.page_url ? `اطلاعات کامل و ثبت‌نام این رویداد در ${new URL(record.page_url).hostname} است.`
        : `${record.title} در ${record.venue}، ${record.city}.`),
      category: CATEGORY_IDS.has(CATEGORY_MAP[record.category] ?? "") ? CATEGORY_MAP[record.category] : "uncategorized",
      venue: record.venue, address: record.address, city: record.city,
      location: { url: null, lat: record.lat, lng: record.lng },
      ...sheetExactTimes(schedule), registrationEnd: null, price: record.price, originalPrice: null, capacity: null,
    },
  };
}

type LinkRow = { event_id: string; image_url: string; source_hash: string; revision: number; current_revision: number; published: number };

async function choosePoster(urls: string[], existing?: string) {
  for (const url of urls) {
    if (url === existing) return { url, file: null };
    try {
      return { url, file: await fetchHostedPoster(url, CATALOG_IMAGE_HOSTS) };
    } catch (error) {
      // Never swap the existing image because of a temporary network outage.
      if (!(error instanceof ApiError) || ![400, 413].includes(error.status) || url === urls.at(-1)) throw error;
    }
  }
  throw new ApiError(400, "Missing poster");
}

async function importRecord(value: unknown): Promise<CatalogResult> {
  const record = catalogRecord(value);
  const alternatives = (value as Record<string, unknown>).image_alternatives ?? [];
  if (!Array.isArray(alternatives) || alternatives.length > 2) throw new ApiError(400, "Invalid poster alternatives");
  const urls = [...new Set([record.image_url, ...alternatives.map(posterUrl)])];
  const db = database();
  const link = await db.prepare(`SELECT l.event_id,l.image_url,l.source_hash,l.revision,e.revision current_revision,e.published
    FROM event_catalog_links l JOIN events e ON e.id=l.event_id WHERE l.external_id=?`).bind(record.external_id).first<LinkRow>();
  // An admin edit, including unpublishing, makes the event theirs.
  if (link && link.current_revision !== link.revision) return { external_id: record.external_id, status: "kept", event_id: link.event_id };
  const sourceHash = await hash(JSON.stringify(record));
  // Keep the source hash stable when an unrelated gallery photo changes. A
  // cached alternative must still be in the exact event's current photo list.
  if (link && link.source_hash === sourceHash && link.published && urls.includes(link.image_url))
    return { external_id: record.external_id, status: "unchanged", event_id: link.event_id };
  const previous = link ? await fastEvent(link.event_id) : undefined;
  const { url, file: poster } = await choosePoster(urls, previous?.image ? link?.image_url : undefined);
  let savedId = previous?.id;
  await saveFastEvent({
    revision: previous?.revision, host_id: null, organizer_name: record.organizer, instagram_url: null,
    published: true, coverAction: poster ? "replace" : "keep", external_booking_url: record.page_url ?? "",
  }, poster ? [poster] : [], previous?.id, {
    ...catalogEventInput(record), before: [], after: eventId => {
      savedId = eventId;
      return [db.prepare(`INSERT INTO event_catalog_links(external_id,event_id,source,source_url,image_url,source_hash,revision,imported_at)
        VALUES(?1,?2,?3,?4,?5,?6,(SELECT revision FROM events WHERE id=?2),?7)
        ON CONFLICT(external_id) DO UPDATE SET event_id=excluded.event_id,source=excluded.source,source_url=excluded.source_url,
        image_url=excluded.image_url,source_hash=excluded.source_hash,revision=excluded.revision,imported_at=excluded.imported_at`)
        .bind(record.external_id, eventId, record.source, record.source_url, url, sourceHash, Date.now())];
    },
  });
  return { external_id: record.external_id, status: previous ? "updated" : "created", event_id: savedId };
}

export async function importCatalogRecords(records: unknown) {
  if (!Array.isArray(records) || records.length > CATALOG_BATCH_LIMIT) throw new ApiError(400, `Send at most ${CATALOG_BATCH_LIMIT} records per request`);
  const results: CatalogResult[] = [];
  for (const record of records) {
    const id = record && typeof record === "object" && typeof (record as { external_id?: unknown }).external_id === "string" ? (record as { external_id: string }).external_id : "";
    try {
      results.push(await importRecord(record));
    } catch (error) {
      results.push({ external_id: id, status: "failed", error: error instanceof Error ? error.message : "Import failed" });
    }
  }
  return results;
}

/** Unpublish imported events the catalogue no longer lists; admin-edited events stay as they are. */
export async function retainCatalogEvents(value: unknown) {
  if (!Array.isArray(value) || value.length > 5000 || !value.every(id => typeof id === "string" && id.length <= 80)) throw new ApiError(400, "Invalid retained catalogue ids");
  const keep = new Set(value as string[]);
  const db = database();
  const { results: active } = await db.prepare(`SELECT l.external_id,l.event_id,e.revision FROM event_catalog_links l JOIN events e ON e.id=l.event_id
    WHERE e.published=1 AND e.revision=l.revision`).all<{ external_id: string; event_id: string; revision: number }>();
  const stale = active.filter(row => !keep.has(row.external_id));
  // A partial crawl must not empty the site.
  if (active.length >= 20 && stale.length * 2 > active.length) throw new ApiError(409, `Refusing to unpublish ${stale.length} of ${active.length} imported events at once`);
  for (const row of stale) {
    await db.batch([
      db.prepare("UPDATE events SET published=0 WHERE id=? AND revision=?").bind(row.event_id, row.revision),
      // Clearing the hash republishes the event if the catalogue lists it again.
      // Only after the unpublish above applied; a concurrent admin edit keeps the event theirs.
      db.prepare(`UPDATE event_catalog_links SET source_hash='',revision=(SELECT revision FROM events WHERE id=?1)
        WHERE event_id=?1 AND revision=?2 AND EXISTS(SELECT 1 FROM events WHERE id=?1 AND published=0 AND revision>?2)`).bind(row.event_id, row.revision),
    ]);
  }
  return { unpublished: stale.length, active: active.length - stale.length };
}
