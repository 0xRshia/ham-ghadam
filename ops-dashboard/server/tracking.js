import { activeEvents, channels, dayKey, eventNames, intentEvents, shiftDay } from '../public/model.js';
import { selectedDays } from '../public/metrics.js';

export function normalizeTracking(raw, today = dayKey()) {
  if (!Array.isArray(raw) || !raw.length || raw.length > 2000) throw new Error('هر فایل یا درخواست باید بین ۱ تا ۲۰۰۰ رویداد داشته باشد.');
  const result = [];
  let ignored = 0;
  const validKey = value => typeof value === 'string' && /^[a-zA-Z0-9._:-]{1,120}$/.test(value);
  for (const [i, entry] of raw.entries()) {
    const row = i + 1;
    if (!entry || typeof entry !== 'object') throw new Error('ردیف ' + row + ' معتبر نیست.');
    if (['bot', 'staff', 'test'].includes(entry.traffic)) { ignored++; continue; }
    if (!validKey(entry.event_id) || !validKey(entry.visitor_id)) {
      throw new Error('شناسهٔ رویداد یا بازدیدکننده در ردیف ' + row + ' معتبر نیست.');
    }
    const name = entry.name;
    const time = entry.happened_at;
    if (!eventNames.includes(name) || typeof time !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(time) ||
        !Number.isFinite(Date.parse(time)) || new Date(time).getTime() > Date.now() + 300000) {
      throw new Error('نام یا زمان رویداد در ردیف ' + row + ' معتبر نیست.');
    }
    const day = dayKey(time);
    if (day < shiftDay(today, -366)) throw new Error('زمان رویداد در ردیف ' + row + ' بیش از یک سال پیش است.');
    const detail = name === 'search_no_results' ? String(entry.detail ?? '').trim().slice(0, 100) : '';
    if (detail.includes('@') || /[0-9۰-۹٠-٩]{7,}/.test(detail.replace(/[\s-]/g, ''))) {
      throw new Error('ردیف ' + row + ' حاوی دادهٔ تماس در متن جست‌وجو است.');
    }
    result.push({
      event_id: entry.event_id, visitor_id: entry.visitor_id, name, day,
      happened_at: new Date(time).toISOString(),
      channel: Object.hasOwn(channels, entry.channel) ? entry.channel : 'other',
      event_key: validKey(entry.event_key) ? entry.event_key : '',
      detail
    });
  }
  return {result, ignored};
}

export async function insertTracking(db, rows) {
  if (!rows.length) return 0;
  const inserted = await db.prepare(`
    INSERT OR IGNORE INTO ops_tracking_events (event_id, day, happened_at, visitor_id, name, channel, event_key, detail)
    SELECT json_extract(value,'$.event_id'), json_extract(value,'$.day'), json_extract(value,'$.happened_at'),
      json_extract(value,'$.visitor_id'), json_extract(value,'$.name'), json_extract(value,'$.channel'),
      json_extract(value,'$.event_key'), json_extract(value,'$.detail')
    FROM json_each(?) RETURNING 1
  `).bind(JSON.stringify(rows)).all();
  return inserted.results.length;
}

export async function queryMetrics(db, days, today, tracked = [...activeEvents]) {
  const dates = selectedDays(days, today);
  const oldDates = selectedDays(days, shiftDay(today, -days));
  const start = dates[0];
  const active = JSON.stringify(tracked);
  const intent = JSON.stringify([...intentEvents]);
  const activeClause = 'name IN (SELECT value FROM json_each(?))';
  const counts = db.prepare(`
    SELECT day, COUNT(DISTINCT visitor_id) AS total FROM ops_tracking_events
    WHERE day BETWEEN ? AND ? AND ${activeClause} GROUP BY day
  `).bind(oldDates[0], today, active);
  const totals = db.prepare(`
    SELECT
      COUNT(DISTINCT CASE WHEN day >= ? AND ${activeClause} THEN visitor_id END) AS activePeriod,
      COUNT(DISTINCT CASE WHEN day >= ? AND name = 'account_created' THEN visitor_id END) AS registrations,
      COUNT(DISTINCT CASE WHEN day < ? AND name = 'account_created' THEN visitor_id END) AS registrationsPrevious,
      COUNT(DISTINCT CASE WHEN day >= ? AND name = 'booking_confirmed' THEN visitor_id END) AS bookings,
      COUNT(DISTINCT CASE WHEN day >= ? AND name = 'attendance_confirmed' THEN visitor_id END) AS attendance,
      COUNT(DISTINCT CASE WHEN day >= ? AND ${activeClause} THEN visitor_id END) AS weekly,
      COUNT(DISTINCT CASE WHEN day BETWEEN ? AND ? AND ${activeClause} THEN visitor_id END) AS weeklyPrevious
    FROM ops_tracking_events WHERE day BETWEEN ? AND ?
  `).bind(start, active, start, start, start, start, shiftDay(today,-6), intent, shiftDay(today,-13), shiftDay(today,-7), intent, oldDates[0], today);
  const funnel = db.prepare(`
    WITH landing AS (SELECT visitor_id, MIN(happened_at) AS time FROM ops_tracking_events WHERE day BETWEEN ? AND ? AND name = 'landing_view' GROUP BY visitor_id),
      discovered AS (SELECT t.visitor_id, MIN(t.happened_at) AS time FROM ops_tracking_events t JOIN landing l USING(visitor_id) WHERE t.day BETWEEN ? AND ? AND t.name = 'discovery_view' AND t.happened_at >= l.time GROUP BY t.visitor_id),
      viewed AS (SELECT t.visitor_id, MIN(t.happened_at) AS time FROM ops_tracking_events t JOIN discovered d USING(visitor_id) WHERE t.day BETWEEN ? AND ? AND t.name = 'event_view' AND t.happened_at >= d.time GROUP BY t.visitor_id),
      acted AS (SELECT t.visitor_id FROM ops_tracking_events t JOIN viewed v USING(visitor_id) WHERE t.day BETWEEN ? AND ? AND ${activeClause} AND t.happened_at >= v.time GROUP BY t.visitor_id)
    SELECT (SELECT COUNT(*) FROM landing) AS landing, (SELECT COUNT(*) FROM discovered) AS discovered,
      (SELECT COUNT(*) FROM viewed) AS viewed, (SELECT COUNT(*) FROM acted) AS acted
  `).bind(start, today, start, today, start, today, start, today, intent);
  const byChannel = db.prepare(`
    SELECT channel AS key, COUNT(DISTINCT visitor_id) AS total FROM ops_tracking_events
    WHERE day BETWEEN ? AND ? AND ${activeClause} GROUP BY channel ORDER BY total DESC
  `).bind(start,today,active);
  const actions = db.prepare('SELECT name, COUNT(DISTINCT visitor_id) AS total FROM ops_tracking_events WHERE day BETWEEN ? AND ? GROUP BY name').bind(start,today);
  const queries = db.prepare("SELECT detail AS term, COUNT(*) AS total FROM ops_tracking_events WHERE day BETWEEN ? AND ? AND name = 'search_no_results' AND detail <> '' GROUP BY detail ORDER BY total DESC LIMIT 10").bind(start,today);
  const retention = [1, 7].map(offset => db.prepare(`
    WITH cohorts AS (
      SELECT day, visitor_id FROM ops_tracking_events WHERE day BETWEEN ? AND ? AND name='account_created' GROUP BY day, visitor_id
    ), activity AS (
      SELECT day, visitor_id FROM ops_tracking_events WHERE day BETWEEN ? AND ? AND ${activeClause} GROUP BY day, visitor_id
    )
    SELECT ? AS days, COUNT(*) AS cohort, COUNT(a.visitor_id) AS returned FROM cohorts c
    LEFT JOIN activity a ON a.visitor_id = c.visitor_id AND a.day = date(c.day, ?)
  `).bind(start,shiftDay(today,-offset),start,today,active,offset,'+' + offset + ' days'));
  const [daily, sums, steps, sources, eventActions, terms, ...cohorts] = await db.batch([counts, totals, funnel, byChannel, actions, queries, ...retention]);
  const activity = new Map(daily.results.map(row => [row.day, row.total]));
  const step = steps.results[0];
  return {
    dates, oldDates,
    daily: dates.map(day => activity.get(day) ?? 0),
    previous: oldDates.map(day => activity.get(day) ?? 0),
    today: activity.get(today) ?? 0, yesterday: activity.get(shiftDay(today, -1)) ?? 0,
    ...sums.results[0],
    funnel: [step.landing,step.discovered,step.viewed,step.acted],
    channels: sources.results, actions: Object.fromEntries(eventActions.results.map(row => [row.name,row.total])),
    queries: terms.results, retention: cohorts.map(row => row.results[0])
  };
}
