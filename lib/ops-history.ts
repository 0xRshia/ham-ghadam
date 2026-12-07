import { config, database } from "@/db";
import { dayKey, isDay, shiftDay } from "@/ops-dashboard/public/model.js";
import { selectedDays } from "@/ops-dashboard/public/metrics.js";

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

export async function opsRealAnalytics(db: DB, days: number, today: string) {
  const dates = selectedDays(days, today);
  const oldDates = selectedDays(days, shiftDay(today, -days));
  const startOld = startOfTehranDay(oldDates[0]);
  const startCurrent = startOfTehranDay(dates[0]);
  const endCurrent = startOfTehranDay(shiftDay(today, 1));

  const [archive, userRows, appScanRows, browserViewRows, totals] = await Promise.all([
    readArchive(),
    db.prepare("SELECT created_at FROM users WHERE created_at >= ? AND created_at < ?")
      .bind(startOld, endCurrent).all<{ created_at: number }>(),
    db.prepare(`SELECT t.checked_in_at FROM tickets t JOIN reservations r ON t.reservation_id = r.id
      JOIN events e ON e.id = r.event_id WHERE t.checked_in_at >= ? AND t.checked_in_at < ? AND e.sample = 0`)
      .bind(startOld, endCurrent).all<{ checked_in_at: number }>(),
    db.prepare(`SELECT day, COUNT(*) AS views, COUNT(DISTINCT visitor_id) AS visitors
      FROM ops_tracking_events WHERE day >= ? AND day <= ? AND name IN (${pageViews}) GROUP BY day`)
      .bind(oldDates[0], today).all<{ day: string; views: number; visitors: number }>(),
    db.prepare(`SELECT
        (SELECT COUNT(*) FROM users) AS totalUsers,
        (SELECT COUNT(*) FROM events WHERE sample=0) AS totalEvents,
        (SELECT COUNT(*) FROM events WHERE sample=0 AND published=1) AS publishedEvents,
        (SELECT COUNT(*) FROM entry_tickets) AS entryTickets,
        (SELECT COUNT(*) FROM reservations r JOIN events e ON e.id=r.event_id WHERE e.sample=0 AND r.payment_state<>'skipped_dev') AS reservations`)
      .first<{ totalUsers: number; totalEvents: number; publishedEvents: number; entryTickets: number; reservations: number }>(),
  ]);

  const regByDay = new Map<string, number>();
  for (const row of userRows.results) {
    const d = dayKey(new Date(row.created_at));
    regByDay.set(d, (regByDay.get(d) ?? 0) + 1);
  }

  const scanByDay = new Map<string, number>();
  for (const row of appScanRows.results) {
    const d = dayKey(new Date(row.checked_in_at));
    scanByDay.set(d, (scanByDay.get(d) ?? 0) + 1);
  }
  for (const ts of archive?.scans ?? []) {
    if (ts >= startOld && ts < endCurrent) {
      const d = dayKey(new Date(ts));
      scanByDay.set(d, (scanByDay.get(d) ?? 0) + 1);
    }
  }

  const browserByDay = new Map(browserViewRows.results.map(row => [row.day, row]));
  const sum = (list: string[], map: Map<string, number>) => list.reduce((acc, d) => acc + (map.get(d) ?? 0), 0);

  const dailyRegistrations = dates.map(d => regByDay.get(d) ?? 0);
  const previousRegistrations = oldDates.map(d => regByDay.get(d) ?? 0);
  const dailyScans = dates.map(d => scanByDay.get(d) ?? 0);
  const dailyViews = dates.map(d => {
    const live = browserByDay.get(d)?.views ?? 0;
    const archived = archive?.visits[d] ? archive.visits[d].event + archive.visits[d].journal : 0;
    return live + archived;
  });

  const registrations = sum(dates, regByDay);
  const registrationsPrevious = sum(oldDates, regByDay);
  const scansInPeriod = sum(dates, scanByDay);
  const scansPrevious = sum(oldDates, scanByDay);
  const viewsInPeriod = dailyViews.reduce((a, b) => a + b, 0);

  return {
    dates,
    dailyRegistrations,
    previousRegistrations,
    dailyScans,
    dailyViews,
    registrations,
    registrationsPrevious,
    scansInPeriod,
    scansPrevious,
    viewsInPeriod,
    totalUsers: totals?.totalUsers ?? 0,
    totalEvents: totals?.totalEvents ?? 0,
    publishedEvents: totals?.publishedEvents ?? 0,
    totalBookings: (totals?.reservations ?? 0) + (totals?.entryTickets ?? 0),
    totalScans: (archive?.scans.length ?? 0) + appScanRows.results.length,
    todayRegistrations: regByDay.get(today) ?? 0,
    yesterdayRegistrations: regByDay.get(shiftDay(today, -1)) ?? 0,
    todayScans: scanByDay.get(today) ?? 0,
    startCurrent,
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
