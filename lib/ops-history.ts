import { config, database } from "@/db";
import { dayKey, isDay, shiftDay } from "@/ops-dashboard/public/model.js";

type DB = ReturnType<typeof database>;
type Filters = { q: string; page: number };
type VisitCounts = { event: number; journal: number };
type Archive = { scans: number[]; visits: Record<string, VisitCounts> };

const pageSize = 20;
const scannerAdmin = "https://scan.hmghadam.app/admin";
const pageViews = "'landing_view', 'discovery_view', 'event_view', 'journal_view'";
const numbers = new Intl.NumberFormat("fa-IR");
const time = new Intl.DateTimeFormat("fa-IR", { timeStyle: "medium", timeZone: "Asia/Tehran" });

async function readArchive(): Promise<Archive | null> {
  const path = config().OPS_HISTORY_PATH;
  if (!path?.startsWith("/")) return null;
  try {
    const { readFile } = await import("node:fs/promises");
    const value: Archive = JSON.parse(await readFile(path, "utf8"));
    return Array.isArray(value?.scans) && value.visits && typeof value.visits === "object" ? value : null;
  } catch {
    return null;
  }
}

function startOfTehranDay(day: string) {
  let after = Date.parse(`${day}T12:00:00Z`);
  let before = after - 86_400_000;
  // Locate the civil day boundary using the time zone's historical offsets too.
  while (after - before > 1) {
    const middle = Math.floor((before + after) / 2);
    if (dayKey(new Date(middle)) < day) before = middle;
    else after = middle;
  }
  return after;
}

export async function opsDailyStats(db: DB, day: string) {
  const start = startOfTehranDay(day);
  const end = startOfTehranDay(shiftDay(day, 1));
  const [archive, scans, users, browser] = await Promise.all([
    readArchive(),
    db.prepare(`SELECT COUNT(*) AS total FROM tickets t JOIN reservations r ON t.reservation_id = r.id
      JOIN events e ON e.id = r.event_id WHERE t.checked_in_at >= ? AND t.checked_in_at < ? AND e.sample = 0`)
      .bind(start, end).first<{ total: number }>(),
    db.prepare("SELECT COUNT(*) AS total FROM users WHERE created_at >= ? AND created_at < ?")
      .bind(start, end).first<{ total: number }>(),
    db.prepare(`SELECT COUNT(CASE WHEN name IN (${pageViews}) THEN 1 END) AS views,
        COUNT(DISTINCT CASE WHEN name IN (${pageViews}) AND channel = 'instagram' THEN visitor_id END) AS instagramVisitors
      FROM ops_tracking_events WHERE day = ? GROUP BY day`)
      .bind(day).first<{ views: number; instagramVisitors: number }>(),
  ]);
  const archivedScans = archive?.scans.filter(timestamp => timestamp >= start && timestamp < end).length ?? 0;
  return {
    day,
    acceptedScans: (scans?.total ?? 0) + archivedScans,
    archived: archive?.visits[day] ?? null,
    browser,
    registrations: users?.total ?? 0,
  };
}

export async function opsHistoryCounts(db: DB) {
  const [archive, scans, visits] = await Promise.all([
    readArchive(),
    db.prepare(`SELECT COUNT(*) AS total FROM tickets t JOIN reservations r ON t.reservation_id = r.id
      JOIN events e ON e.id = r.event_id WHERE t.checked_in_at IS NOT NULL AND e.sample = 0`).first<{ total: number }>(),
    db.prepare(`SELECT COUNT(*) AS total FROM ops_tracking_events WHERE name IN (${pageViews})`).first<{ total: number }>(),
  ]);
  return {
    scans: (scans?.total ?? 0) + (archive?.scans.length ?? 0),
    visits: visits?.total ?? 0,
    historicalRequests: Object.values(archive?.visits ?? {}).reduce((sum, counts) => sum + counts.event + counts.journal, 0),
  };
}

export async function listOpsScans(db: DB, { q, page }: Filters) {
  const archive = await readArchive();
  const label = "اسکنر ورود";
  const source = `WITH admissions AS (
      SELECT t.id, e.title, t.checked_in_at AS date, 'app' AS source
      FROM tickets t JOIN reservations r ON t.reservation_id = r.id JOIN events e ON e.id = r.event_id
      WHERE t.checked_in_at IS NOT NULL AND e.sample = 0
      UNION ALL SELECT 'entry-' || key, '${label}', CAST(value AS INTEGER), 'scanner' FROM json_each(?1)
    )`;
  const query = `WHERE instr(lower(title), lower(?2)) > 0 OR instr(date(date / 1000, 'unixepoch', '+210 minutes'), ?2) > 0`;
  const timestamps = JSON.stringify(archive?.scans ?? []);
  const [window, events] = await Promise.all([
    db.prepare(`${source} SELECT COUNT(*) AS total, MIN(date) AS first, MAX(date) AS last FROM admissions`)
      .bind(timestamps).first<{ total: number; first: number | null; last: number | null }>(),
    db.prepare(`${source}
        SELECT title, date, source, COUNT(*) OVER() AS total FROM admissions ${query}
        ORDER BY date DESC, id DESC LIMIT ?3 OFFSET ?4`)
      .bind(timestamps, q, pageSize, (page - 1) * pageSize)
      .all<{ title: string; date: number; source: string; total: number }>(),
  ]);
  const coverage = {
    first: window?.first == null ? undefined : dayKey(new Date(window.first)),
    last: window?.last == null ? undefined : dayKey(new Date(window.last)),
    label: archive ? "اسکن‌های تأییدشده در سامانهٔ ورود و بلیت رویدادها" : "اسکن‌های تأییدشده در برنامهٔ رویدادها",
  };
  return {
    rows: events.results.map(({ title, date, source }, i) => ({
      id: `${source}-${page}-${i}`, title, date, status: "checked_in",
      meta: source === "scanner" ? "بلیت ورود" : "بلیت رویداد",
      detail: time.format(date),
    })),
    total: q ? events.results[0]?.total ?? 0 : window?.total ?? 0,
    page, pageSize, coverage, manageHref: archive ? scannerAdmin : undefined,
  };
}

export async function listOpsVisits(db: DB, { q, page }: Filters) {
  const [archive, views] = await Promise.all([
    readArchive(),
    db.prepare(`SELECT day, COUNT(*) AS total,
        SUM(name = 'landing_view') AS landing, SUM(name = 'journal_view') AS journal
      FROM ops_tracking_events WHERE name IN (${pageViews}) GROUP BY day ORDER BY day DESC`)
      .all<{ day: string; total: number; landing: number; journal: number }>(),
  ]);
  const browser = new Map(views.results.map(row => [row.day, row]));
  const days = [...new Set([...browser.keys(), ...Object.keys(archive?.visits ?? {})])].filter(isDay).sort().reverse();
  const rows = days.map(day => {
    const live = browser.get(day);
    const former = archive?.visits[day];
    return {
      id: day,
      title: live ? `${numbers.format(live.total)} بازدید ثبت‌شده` : "آمار از گزارش سرور",
      date: Date.parse(`${day}T12:00:00+03:30`),
      meta: live ? `صفحهٔ اصلی ${numbers.format(live.landing)}، مجله ${numbers.format(live.journal)}، برنامهٔ رویدادها ${numbers.format(live.total - live.landing - live.journal)}` : undefined,
      detail: former ? `درخواست ثبت‌شده در سرور: صفحات رویداد ${numbers.format(former.event)}، مطالب مجله ${numbers.format(former.journal)}` : undefined,
      href: undefined,
    };
  }).filter(row => !q || [row.id, row.title, row.meta, row.detail].some(value => value?.includes(q)));
  return {
    rows: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize,
    coverage: { first: days.at(-1), last: days[0],
      label: "گزارش‌های قدیمی تعداد درخواست‌های صفحات شناسایی‌شده را نشان می‌دهند. شمار بازدید مرورگر از زمان فعال‌سازی ثبت شده است." },
  };
}
