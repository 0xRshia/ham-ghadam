import catalog from "../public/data/venues.json" with { type: "json" };
import { faContent } from "@/locales/domain-fa";
import { categoryCopy } from "@/locales/fa";
import { parseContent } from "./content-shapes";
import { nextManualSession, nextScheduleDay, tehranDay, type ScheduledEvent } from "./event-schedule";
import { eventThumbnail } from "./events";
import { initialSiteContent } from "./initial-content";
import { digits, fa } from "./types";
import type { VenueCatalog } from "./venue-catalog";
import { filterVenues, INITIAL_VENUE_FILTERS } from "./venue-filters";

export const opsLiveKinds = ["events", "hosts", "venues", "users", "tickets", "bookings", "payments", "categories", "pages"] as const;
export type OpsLiveKind = (typeof opsLiveKinds)[number];

export type OpsLiveRow = {
  id: string;
  title: string;
  meta?: string;
  detail?: string;
  status?: string;
  date?: number;
  href?: string;
  image?: string;
  editHref?: string;
  state?: "published" | "draft";
  category?: string;
  venue?: string;
  city?: string;
  scheduleLabel?: string;
  occurrences?: number[];
  revision?: number;
  sheetManaged?: boolean;
  canDelete?: boolean;
  price?: number;
  external?: boolean;
  custom?: boolean;
  rawStatus?: string;
};

export type OpsLivePage = {
  rows: OpsLiveRow[];
  total: number;
  page: number;
  pageSize: number;
  restricted?: boolean;
  manageHref?: string;
};

export type OpsLiveOptions = {
  q?: string;
  page?: number;
  status?: string;
  category?: string;
  sort?: string;
  from?: string;
  to?: string;
  canReadPrivate: boolean;
  canEditFast?: boolean;
};

const pageSize = 20;
const mapVenues = (catalog as VenueCatalog).venues;
const builtInCategories = categoryCopy.filter(category => category.id !== "all");
const categoryLabels = JSON.stringify(Object.fromEntries(builtInCategories.map(category => [category.id, category.label])));

const realEvents = "e.sample=0";
const realReservations = `${realEvents} AND r.payment_state<>'skipped_dev'`;
const eventPayments = `${realReservations} AND r.total>0 AND r.payment_state<>'none'`;
const eventVenues = `SELECT TRIM(e.venue) title,TRIM(e.city) city,TRIM(e.address) address,
  COALESCE(MIN(CASE WHEN e.published=1 THEN e.id END),MIN(e.id)) event_id,
  MAX(e.published) published,COUNT(*) event_count
  FROM events e WHERE ${realEvents} AND TRIM(e.venue)<>'' GROUP BY TRIM(e.venue),TRIM(e.city),TRIM(e.address)`;
const organizers = `FROM organizers o
  LEFT JOIN events e ON o.id=COALESCE(e.organizer_id,e.host_id) AND ${realEvents}
  LEFT JOIN users u ON u.id=o.user_id`;

const supportStatuses: Record<string, string> = { new: faContent.newMessage, in_progress: faContent.inProgress, resolved: faContent.closed };
const bookingStatuses: Record<string, string> = {
  confirmed: "رزرو قطعی", hold: "در انتظار پرداخت", expired: "منقضی‌شده",
  failed: "ناموفق", cancelled: "لغوشده", paid_unfulfilled: "پرداخت‌شده، نیازمند پیگیری",
};
const paymentStatuses: Record<string, string> = {
  paid: "پرداخت‌شده", completed: "پرداخت‌شده", pending: "در انتظار پرداخت",
  requesting: "در حال آماده‌سازی درگاه", request_unknown: "نیازمند پیگیری",
  verification_pending: "در انتظار تأیید درگاه", not_verified: "تأییدنشده",
  request_failed: "ناموفق", failed: "ناموفق", cancelled: "لغوشده",
  paid_unfulfilled: "پرداخت‌شده، نیازمند پیگیری",
};

function normalizeSearch(value: string) {
  let cleaned = digits(value).toLowerCase().replace(/[يى]/g, "ی").replace(/ك/g, "ک").replaceAll("\u200c", " ");
  if (/^\+989\d*$/.test(cleaned.replace(/[\s-]/g, ""))) {
    cleaned = "0" + cleaned.replace(/[\s-]/g, "").slice(3);
  } else if (/^00989\d*$/.test(cleaned.replace(/[\s-]/g, ""))) {
    cleaned = "0" + cleaned.replace(/[\s-]/g, "").slice(4);
  }
  return cleaned;
}

function joins(...values: (string | null | undefined | false)[]) {
  return values.filter(Boolean).join(" · ") || undefined;
}

function statusLabel(labels: Record<string, string>, status: string) {
  return Object.hasOwn(labels, status) ? labels[status] : "نامشخص";
}

type SqlParameter = string | number | null;

async function count(db: D1Database, sql: string, ...parameters: SqlParameter[]) {
  const query = db.prepare(sql);
  const result = await (parameters.length ? query.bind(...parameters) : query).first<{ total: number }>();
  return result?.total ?? 0;
}

type Pagination = { page: number; q: string; offset: number };

function fromMemory(rows: OpsLiveRow[], { page, q, offset }: Pagination): OpsLivePage {
  const results = q ? rows.filter(row => normalizeSearch([row.title, row.meta, row.detail].join(" ")).includes(q)) : rows;
  return { rows: results.slice(offset, offset + pageSize), total: results.length, page, pageSize };
}

async function sqlPage<T>(
  db: D1Database, { page, q, offset }: Pagination, sql: string, order: string,
  parameters: SqlParameter[] = [],
) {
  const search = "lower(replace(replace(replace(replace(search_text,'ي','ی'),'ى','ی'),'ك','ک'),char(8204),' '))";
  const source = `FROM (${sql}) WHERE instr(${search},?${parameters.length + 1})>0`;
  const values = [...parameters, q];
  const [total, result] = await Promise.all([
    count(db, `SELECT COUNT(*) total ${source}`, ...values),
    db.prepare(`SELECT * ${source} ORDER BY ${order} LIMIT ?${values.length + 1} OFFSET ?${values.length + 2}`)
      .bind(...values, pageSize, offset).all<T>(),
  ]);
  return { rows: result.results, total, page, pageSize };
}

function calendarDate(value: string | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const utcDay = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(utcDay) && new Date(utcDay).toISOString().slice(0, 10) === value
    ? tehranDay(utcDay) : null;
}

function calendarOccurrence(from: string, to: string, today: string) {
  return `CASE WHEN e.starts_at>=COALESCE(${from},0) AND e.starts_at<COALESCE(${to},9007199254740991)
  THEN e.starts_at
  WHEN json_valid(e.schedule_json) THEN (
    SELECT MIN(day) FROM (
      SELECT d.value day FROM json_each(e.schedule_json,'$.dates') d
      UNION ALL
      SELECT MAX(COALESCE(${from},${today}),COALESCE(json_extract(e.schedule_json,'$.range_start'),0))+d.value*86400000
      FROM json_each('[0,1,2,3,4,5,6]') d
      WHERE json_array_length(e.schedule_json,'$.dates')=0
      AND (json_array_length(e.schedule_json,'$.weekdays')>0 OR json_extract(e.schedule_json,'$.range_end') IS NOT NULL)
    ) days
    WHERE day>=COALESCE(${from},0) AND day<COALESCE(${to},9007199254740991)
    AND (json_extract(e.schedule_json,'$.range_end') IS NULL OR day<=json_extract(e.schedule_json,'$.range_end'))
    AND (json_array_length(e.schedule_json,'$.weekdays')=0 OR
      CAST(strftime('%w',(day+12600000)/1000,'unixepoch') AS INTEGER) IN (SELECT value FROM json_each(e.schedule_json,'$.weekdays')))
    AND CAST(strftime('%w',(day+12600000)/1000,'unixepoch') AS INTEGER) NOT IN (SELECT value FROM json_each(e.schedule_json,'$.excluded_weekdays'))
  ) END`;
}

export async function opsEventDaysCounts(db: D1Database, days: string[]) {
  const starts = days.map(day => calendarDate(day)).filter(start => start !== null);
  if (!starts.length) return [];
  const { results } = await db.prepare(`SELECT e.category,COUNT(DISTINCT e.id) total
    FROM events e, json_each(?1) selected
    WHERE ${realEvents} AND e.published=1
    AND (${calendarOccurrence("selected.value", "selected.value+86400000", "selected.value")}) IS NOT NULL
    GROUP BY e.category`).bind(JSON.stringify(starts)).all<{ category: string; total: number }>();
  return results;
}

function eventOccurrences(event: ScheduledEvent, from: number, to: number) {
  const days: number[] = [];
  const until = Math.min(to, from + 93 * 86_400_000);
  let cursor = from;
  while (cursor < until) {
    const day = nextScheduleDay(event, cursor);
    if (day === null || day < cursor || day >= until) break;
    days.push(day);
    cursor = tehranDay(day) + 86_400_000;
  }
  return days;
}

function safeImage(image: string | null) {
  if (!image) return undefined;
  if (/^\/(?![/\\])/.test(image) && !/[\u0000-\u001f\u007f\\]/.test(image)) return image;
  try {
    const url = new URL(image);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {
    return undefined;
  }
}

async function eventList(db: D1Database, pagination: Pagination, options: OpsLiveOptions): Promise<OpsLivePage> {
  const label = "COALESCE(c.label,b.value,e.category)";
  const today = tehranDay(Date.now());
  const from = calendarDate(options.from) ?? (options.sort === "upcoming" ? today : null);
  const to = calendarDate(options.to);
  const calendar = from !== null || to !== null;
  const params = [categoryLabels, options.status === "published" ? "1" : options.status === "draft" ? "0" : "all", options.category?.trim().slice(0, 120) || "all"];
  const values = calendar ? [...params, from, to, today] : params;
  const result = await sqlPage<{
    id: string; title: string; category: string; city: string; venue: string; published: number;
    price: number; revision: number; starts_at: number | null; ends_at: number | null; occurrence: number | null;
    schedule_json: string | null; schedule_label: string | null; external: number; image: string | null;
    sheet_managed: number; has_reservations: number; has_reviews: number;
  }>(db, pagination, `SELECT * FROM (SELECT e.id,e.title,${label} category,e.city,e.venue,e.published,e.price,e.revision,e.starts_at,e.ends_at,e.created_at,
    ${calendar ? calendarOccurrence("?4", "?5", "?6") : "e.starts_at"} occurrence, e.schedule_json,
    CASE WHEN json_valid(e.schedule_json) THEN NULLIF(trim(
      COALESCE(json_extract(e.schedule_json,'$.date_text'),'') || ' ' || COALESCE(json_extract(e.schedule_json,'$.time_text'),'')
    ),'') END schedule_label, ${eventThumbnail} image,
    e.external_booking_url IS NOT NULL external,
    EXISTS(SELECT 1 FROM event_sheet_links s WHERE s.event_id=e.id) sheet_managed,
    EXISTS(SELECT 1 FROM reservations r WHERE r.event_id=e.id) has_reservations,
    EXISTS(SELECT 1 FROM event_reviews rv WHERE rv.event_id=e.id) has_reviews,
    e.title||' '||e.city||' '||e.venue||' '||e.address||' '||${label} search_text
    FROM events e LEFT JOIN event_categories c ON c.id=e.category LEFT JOIN json_each(?1) b ON b.key=e.category
    WHERE ${realEvents} AND (?2='all' OR e.published=CAST(?2 AS INTEGER))
    AND (?3='all' OR e.category=?3 OR ${label}=?3)) listed ${calendar ? "WHERE occurrence IS NOT NULL" : ""}`,
  calendar ? "occurrence,id" : "created_at DESC,id DESC", values);
  return { ...result, manageHref: options.canEditFast ? "/fast" : undefined, rows: result.rows.map(row => {
    const id = encodeURIComponent(row.id);
    const schedule = parseContent<ScheduledEvent["schedule"]>(row.schedule_json, null);
    const occurrences = schedule && from !== null && to !== null ? eventOccurrences({ ...row, schedule }, from, to) : undefined;
    const start = schedule?.source === "manual" && row.occurrence !== null
      ? nextManualSession(schedule, row.occurrence)?.start ?? row.occurrence : row.occurrence;
    const priceLabel = row.price > 0 ? `${fa(row.price)} ${faContent.toman}` : "رایگان";
    return {
      id: row.id, title: row.title, category: row.category, venue: row.venue, city: row.city,
      meta: joins(row.category, priceLabel, row.external ? "خرید بیرونی" : null, row.sheet_managed ? "شیت" : null),
      detail: joins(row.venue, row.city),
      status: row.published ? faContent.published : faContent.draft, state: row.published ? "published" : "draft",
      date: start ?? undefined, scheduleLabel: row.schedule_label ?? undefined,
      occurrences: occurrences?.length ? occurrences : undefined,
      image: row.published || options.canEditFast ? safeImage(row.image) : undefined,
      href: row.published ? `/events/${id}` : undefined,
      editHref: options.canEditFast ? `/fast/events/${id}` : undefined,
      revision: row.revision,
      sheetManaged: Boolean(row.sheet_managed),
      canDelete: !row.sheet_managed && !row.has_reservations && !row.has_reviews,
      price: row.price,
      external: Boolean(row.external),
    };
  }) };
}

async function hostList(db: D1Database, pagination: Pagination): Promise<OpsLivePage> {
  const name = "COALESCE(NULLIF(TRIM(u.name),''),NULLIF(TRIM(o.name),''),'برگزارکننده')";
  const result = await sqlPage<{ id: string; title: string; instagram_handle: string | null; events: number; published: number }>(
    db, pagination, `SELECT o.id,${name} title,o.instagram_handle,COUNT(e.id) events,COALESCE(SUM(e.published),0) published,
    ${name}||' '||COALESCE('@'||o.instagram_handle,'') search_text ${organizers} GROUP BY o.id`, "published DESC,events DESC,id",
  );
  return { ...result, rows: result.rows.map(row => ({
    id: row.id, title: row.title, meta: row.instagram_handle ? "@" + row.instagram_handle : undefined,
    detail: `${fa(row.events)} رویداد · ${fa(row.published)} منتشرشده`,
    href: row.published ? `/organizers/${encodeURIComponent(row.id)}` : undefined,
  })) };
}

async function venueList(db: D1Database, pagination: Pagination): Promise<OpsLivePage> {
  const result = await sqlPage<{
    title: string; city: string; address: string; event_id: string; event_count: number; published: number;
  }>(db, pagination, `SELECT *,title||' '||city||' '||address search_text FROM (${eventVenues})`, "event_count DESC,title,event_id");
  const places = pagination.q ? filterVenues(mapVenues, { ...INITIAL_VENUE_FILTERS, query: pagination.q }) : mapVenues;
  const start = Math.max(0, pagination.offset - result.total);
  const nextPlaces = places.slice(start, start + pageSize - result.rows.length);
  return {
    ...result, total: result.total + places.length, manageHref: "/map?layer=places",
    rows: [
      ...result.rows.map(row => ({
        id: "event:" + row.event_id, title: row.title, meta: row.city,
        detail: row.address || undefined, status: `محل ${fa(row.event_count)} رویداد`,
        href: row.published ? `/events/${encodeURIComponent(row.event_id)}` : undefined,
      })),
      ...nextPlaces.map(venue => ({
        id: "map:" + venue.id, title: venue.name,
        meta: venue.kinds.map(kind => kind === "cafe" ? "کافه" : "رستوران").join(" و "),
        detail: venue.address, status: "ثبت‌شده در نقشه", href: `/cafes/${encodeURIComponent(venue.id)}`,
      })),
    ],
  };
}

async function userList(db: D1Database, pagination: Pagination, canReadPrivate: boolean): Promise<OpsLivePage> {
  if (!canReadPrivate) return {
    rows: [], total: await count(db, "SELECT COUNT(*) total FROM users"), page: pagination.page, pageSize, restricted: true,
  };
  const result = await sqlPage<{
    id: string; name: string; contact: string; city: string | null; created_at: number;
    onboarding_completed: number | null; reservations_count: number; entry_tickets_count: number;
  }>(db, pagination, `SELECT u.id,u.name,u.phone contact,p.city,u.created_at,p.onboarding_completed,
    (SELECT COUNT(*) FROM reservations r JOIN events e ON e.id=r.event_id WHERE r.user_id=u.id AND ${realReservations}) reservations_count,
    (SELECT COUNT(*) FROM entry_tickets et WHERE et.phone=u.phone) entry_tickets_count,
    u.name||' '||u.phone||' '||COALESCE(p.city,'') search_text
    FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id`, "created_at DESC,id DESC");
  return { ...result, rows: result.rows.map(row => ({
    id: row.id,
    title: row.name.trim() || "کاربر بدون نام",
    meta: joins(row.contact, row.city),
    detail: joins(
      row.reservations_count > 0 ? `${fa(row.reservations_count)} رزرو` : null,
      row.entry_tickets_count > 0 ? `${fa(row.entry_tickets_count)} بلیت ورود` : null,
    ) || "بدون رزرو",
    status: row.onboarding_completed ? "پروفایل تکمیل‌شده" : "ثبت‌نام‌شده",
    date: row.created_at,
  })) };
}

async function supportList(db: D1Database, pagination: Pagination, options: OpsLiveOptions): Promise<OpsLivePage> {
  const manageHref = "/admin/contact";
  if (!options.canReadPrivate) return {
    rows: [], total: await count(db, "SELECT COUNT(*) total FROM contact_messages"), page: pagination.page, pageSize, restricted: true, manageHref,
  };
  const statusFilter = ["new", "in_progress", "resolved"].includes(options.status ?? "") ? options.status! : "all";
  const result = await sqlPage<{
    id: string; subject: string; sender_name: string; contact_ref: string | null; excerpt: string; status: string; created_at: number;
  }>(db, pagination, `SELECT id,subject,name sender_name,COALESCE(phone,email,'') contact_ref,substr(message,1,120) excerpt,status,created_at,
    subject||' '||name||' '||COALESCE(phone,'')||' '||COALESCE(email,'')||' '||message search_text
    FROM contact_messages WHERE (?1='all' OR status=?1)`, "created_at DESC,id DESC", [statusFilter]);
  return { ...result, manageHref, rows: result.rows.map(row => ({
    id: row.id,
    title: row.subject,
    meta: joins(row.sender_name, row.contact_ref),
    detail: row.excerpt || undefined,
    status: statusLabel(supportStatuses, row.status),
    rawStatus: row.status,
    date: row.created_at,
  })) };
}

async function bookingList(db: D1Database, pagination: Pagination): Promise<OpsLivePage> {
  const result = await sqlPage<{
    id: string; source: string; title: string; status: string; created_at: number;
    quantity: number; issued: number; checked_in: number; event_id: string | null; published: number;
    attendee: string | null;
  }>(db, pagination, `SELECT 'reservation:'||r.rowid id,'reservation' source,e.title,
    CASE WHEN r.status='hold' AND r.expires_at<=?1 THEN 'expired' ELSE r.status END status,r.created_at,
    r.quantity,(SELECT COUNT(*) FROM tickets WHERE reservation_id=r.id) issued,
    (SELECT COUNT(*) FROM tickets WHERE reservation_id=r.id AND checked_in_at IS NOT NULL) checked_in,e.id event_id,e.published,
    r.attendee_name attendee,
    e.title||' '||COALESCE(r.attendee_name,'')||' رزرو بلیت' search_text
    FROM reservations r JOIN events e ON e.id=r.event_id WHERE ${realReservations}
    UNION ALL SELECT 'entry:'||rowid,'entry','بلیت ورود: '||attendee_name,'issued',issued_at,1,1,0,NULL,0,attendee_name,
    'بلیت ورود '||attendee_name||' '||phone FROM entry_tickets`,
  "created_at DESC,id DESC", [Date.now()]);
  return { ...result, manageHref: "https://scan.hmghadam.app/admin", rows: result.rows.map(row => ({
    id: row.id, title: row.title, date: row.created_at,
    meta: row.source === "entry" ? "بلیت ورود" : `رزرو رویداد · ${fa(row.quantity)} نفر`,
    detail: row.source === "entry" ? undefined : `${fa(row.issued)} بلیت صادرشده · ${fa(row.checked_in)} ورود ثبت‌شده`,
    status: row.source === "entry" ? "صادرشده" : statusLabel(bookingStatuses, row.status),
    href: row.event_id && row.published ? `/events/${encodeURIComponent(row.event_id)}` : undefined,
  })) };
}

async function paymentList(db: D1Database, pagination: Pagination): Promise<OpsLivePage> {
  const result = await sqlPage<{
    id: string; title: string; source: string; status: string; amount: number; created_at: number;
  }>(db, pagination, `SELECT 'event:'||r.rowid id,e.title,'پرداخت رویداد' source,
    CASE WHEN r.status='paid_unfulfilled' THEN r.status ELSE r.payment_state END status,r.total amount,r.created_at,
    e.title||' پرداخت رویداد' search_text FROM reservations r JOIN events e ON e.id=r.event_id WHERE ${eventPayments}
    UNION ALL SELECT 'wallet:'||rowid,'شارژ کیف پول','کیف پول',status,amount,created_at,'شارژ کیف پول'
    FROM wallet_transactions WHERE kind='top_up'
    UNION ALL SELECT 'mansha:'||sequence,item_name,'عمارت منشأ',status,amount_toman,created_at,
    item_name||' عمارت منشأ' FROM mansha_orders`, "created_at DESC,id DESC");
  return { ...result, rows: result.rows.map(row => ({
    id: row.id, title: row.title, meta: row.source, date: row.created_at,
    detail: `${fa(row.amount)} ${faContent.toman}`, status: statusLabel(paymentStatuses, row.status),
  })) };
}

async function categoryList(db: D1Database, pagination: Pagination): Promise<OpsLivePage> {
  const [{ results: custom }, { results: usage }] = await Promise.all([
    db.prepare("SELECT id,label,created_at FROM event_categories ORDER BY created_at,id")
      .all<{ id: string; label: string; created_at: number }>(),
    db.prepare(`SELECT category, COUNT(*) total FROM events e WHERE ${realEvents} GROUP BY category`)
      .all<{ category: string; total: number }>(),
  ]);
  const counts = new Map(usage.map(row => [row.category, row.total]));
  const totalFor = (id: string, label: string) => (counts.get(id) ?? 0) + (id === label ? 0 : counts.get(label) ?? 0);
  return { ...fromMemory([
    ...builtInCategories.map(row => ({
      id: row.id, title: row.label, detail: `${fa(totalFor(row.id, row.label))} رویداد`,
      status: "پیش‌فرض", custom: false, canDelete: false,
    })),
    ...custom.map(row => {
      const used = totalFor(row.id, row.label);
      return {
        id: row.id, title: row.label, detail: `${fa(used)} رویداد`,
        status: "افزوده‌شده", date: row.created_at, custom: true, canDelete: used === 0,
      };
    }),
  ], pagination) };
}

async function pageList(db: D1Database, pagination: Pagination): Promise<OpsLivePage> {
  const { results } = await db.prepare("SELECT key,content,updated_at FROM site_content").all<{ key: string; content: string; updated_at: number }>();
  const saved = new Map(results.map(row => [row.key, row]));
  return { ...fromMemory(initialSiteContent.map(({ key, content }) => {
    const row = saved.get(key);
    const effective = parseContent<{ title: string }>(row?.content, content);
    return { id: key, title: effective.title, status: faContent.published, date: row?.updated_at, href: `/${key}` };
  }), pagination), manageHref: "/admin/content" };
}

export async function listOpsLive(db: D1Database, kind: OpsLiveKind, options: OpsLiveOptions): Promise<OpsLivePage> {
  const page = options.page && Number.isSafeInteger(options.page) && options.page >= 1 ? Math.min(100000, options.page) : 1;
  const q = normalizeSearch((options.q ?? "").trim().slice(0, 120));
  const pagination = { page, q, offset: (page - 1) * pageSize };
  switch (kind) {
    case "events": return eventList(db, pagination, options);
    case "hosts": return hostList(db, pagination);
    case "venues": return venueList(db, pagination);
    case "users": return userList(db, pagination, options.canReadPrivate);
    case "tickets": return supportList(db, pagination, options);
    case "bookings": return bookingList(db, pagination);
    case "payments": return paymentList(db, pagination);
    case "categories": return categoryList(db, pagination);
    case "pages": return pageList(db, pagination);
  }
}

export async function opsLiveCounts(db: D1Database) {
  const now = Date.now();
  const weekAgo = now - 7 * 86_400_000;
  const monthAgo = now - 30 * 86_400_000;
  const [events, hosts, venues, users, newUsers7d, newUsers30d, support, bookings, entryTickets, payments, revenue, categories] = await Promise.all([
    db.prepare(`SELECT COUNT(*) total,COUNT(CASE WHEN published=1 THEN 1 END) published FROM events e WHERE ${realEvents}`)
      .first<{ total: number; published: number }>(),
    count(db, "SELECT COUNT(*) total FROM organizers"),
    count(db, `SELECT COUNT(*) total FROM (${eventVenues})`),
    count(db, "SELECT COUNT(*) total FROM users"),
    count(db, "SELECT COUNT(*) total FROM users WHERE created_at>=?", weekAgo),
    count(db, "SELECT COUNT(*) total FROM users WHERE created_at>=?", monthAgo),
    db.prepare("SELECT COUNT(*) total,COUNT(CASE WHEN status IN ('new','in_progress') THEN 1 END) open FROM contact_messages")
      .first<{ total: number; open: number }>(),
    db.prepare(`SELECT COUNT(DISTINCT r.id) reservations,COUNT(t.id) issued,
      COUNT(CASE WHEN t.checked_in_at IS NOT NULL THEN 1 END) checked_in FROM reservations r
      JOIN events e ON e.id=r.event_id LEFT JOIN tickets t ON t.reservation_id=r.id WHERE ${realReservations}`)
      .first<{ reservations: number; issued: number; checked_in: number }>(),
    count(db, "SELECT COUNT(*) total FROM entry_tickets"),
    count(db, `SELECT (SELECT COUNT(*) FROM reservations r JOIN events e ON e.id=r.event_id WHERE ${eventPayments})
      +(SELECT COUNT(*) FROM wallet_transactions WHERE kind='top_up')+(SELECT COUNT(*) FROM mansha_orders) total`),
    db.prepare(`SELECT COALESCE((SELECT SUM(r.total) FROM reservations r JOIN events e ON e.id=r.event_id WHERE ${eventPayments} AND r.payment_state IN ('paid','completed')),0)
      +COALESCE((SELECT SUM(amount) FROM wallet_transactions WHERE kind='top_up' AND status IN ('paid','completed')),0)
      +COALESCE((SELECT SUM(amount_toman) FROM mansha_orders WHERE status IN ('paid','completed')),0) total`)
      .first<{ total: number }>(),
    count(db, "SELECT COUNT(*) total FROM event_categories"),
  ]);
  return {
    events: events?.total ?? 0,
    publishedEvents: events?.published ?? 0,
    hosts,
    venues: venues + mapVenues.length,
    users,
    newUsers7d,
    newUsers30d,
    tickets: support?.total ?? 0,
    openSupport: support?.open ?? 0,
    bookings: (bookings?.reservations ?? 0) + entryTickets,
    reservations: bookings?.reservations ?? 0,
    issuedTickets: bookings?.issued ?? 0,
    checkedInTickets: bookings?.checked_in ?? 0,
    entryTickets,
    payments,
    paidRevenueToman: revenue?.total ?? 0,
    categories: categories + builtInCategories.length,
    pages: initialSiteContent.length,
  };
}
