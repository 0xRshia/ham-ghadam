import { activeEvents, channels, dayKey, intentEvents, shiftDay } from './model.js';

export const ranges = [7, 14, 30];
export const num = new Intl.NumberFormat('fa-IR');
export function compact(value) {
  return new Intl.NumberFormat('fa-IR', {notation: 'compact', maximumFractionDigits: 1}).format(value);
}
export function delta(current, previous) {
  return previous > 0 ? Math.round((current - previous) / previous * 100) : null;
}
export function selectedDays(days, today = dayKey()) {
  return Array.from({length: days}, (_, i) => shiftDay(today, i - days + 1));
}
function hash(n) {
  return Math.imul(n ^ 750147, 2654435761) >>> 0;
}
const demoQueries = ['کنسرت تهران', 'کارگاه سفال', 'بازی گروهی', 'معرفی کتاب', 'جشنواره غذا'];
let cachedDemo;
export function demoMetrics(days, today, picked) {
  if (!cachedDemo || cachedDemo.today !== today) {
    const rows = [];
    for (let offset = -61; offset <= 0; offset++) {
      const day = shiftDay(today, offset);
      const weekday = new Date(day + 'T12:00:00Z').getUTCDay();
      const ordinal = 62 + offset;
      const count = 1100 + ordinal * 8 + [20, 0, 100, 145, 300, 240, 110][weekday] + hash(ordinal) % 119;
      for (let j = 0; j < count; j++) {
        const bucket = hash(j * 13 + ordinal * 301);
        const visitor = 'demo-' + ((j * 17 + ordinal * 137) % 4351);
        const channel = ['instagram', 'instagram', 'direct', 'search', 'telegram', 'referral'][bucket % 6];
        const append = (name, time, detail = '') => rows.push({visitor_id: visitor, day, happened_at: day + 'T' + time + ':00Z', channel, name, detail});
        append('landing_view', '08:00');
        if (bucket % 100 > 12) append('discovery_view', '08:03');
        if (bucket % 100 > 28) append('event_view', '08:08');
        if (bucket % 11 < 4) append('search_submitted', '08:05');
        if (bucket % 19 === 2) append('search_no_results', '08:06', demoQueries[bucket % demoQueries.length]);
        if (bucket % 100 > 76) append(['event_saved', 'directions_clicked', 'booking_started'][bucket % 3], '08:14');
        if (bucket % 100 > 94) append('booking_confirmed', '08:17');
        if (bucket % 71 === 18) append('attendance_confirmed', '17:00');
        if (bucket % 47 < 4) append('account_created', '08:04');
      }
    }
    cachedDemo = {today, rows};
  }
  return summarizeMetrics(cachedDemo.rows, days, today, picked);
}
function union(sets) {
  return new Set(sets.flatMap(set => [...(set ?? [])]));
}
function intersect(sets) {
  return [...(sets[0] ?? [])].filter(id => sets.slice(1).every(set => set?.has(id)));
}
export function summarizeMetrics(rows, days, today, picked = [...activeEvents]) {
  const dates = selectedDays(days, today);
  const oldDates = selectedDays(days, shiftDay(today, -days));
  const start = dates[0];
  const active = new Set(picked);
  const peopleByDay = new Map();
  const intentByDay = new Map();
  const newByDay = new Map();
  const confirmedByDay = new Map();
  const attendanceByDay = new Map();
  const funnelPeople = new Map();
  const channelPeople = new Map();
  const actionPeople = new Map();
  const queries = new Map();
  function add(map, key, visitor) {
    if (!map.has(key)) map.set(key, new Set());
    map.get(key).add(visitor);
  }
  for (const row of rows) {
    const {day, name, channel, detail, visitor_id: visitor, happened_at: time} = row;
    if (active.has(name)) add(peopleByDay, day, visitor);
    if (intentEvents.has(name)) add(intentByDay, day, visitor);
    if (name === 'account_created') add(newByDay, day, visitor);
    if (name === 'booking_confirmed') add(confirmedByDay, day, visitor);
    if (name === 'attendance_confirmed') add(attendanceByDay, day, visitor);
    if (day < start || day > today) continue;
    if (active.has(name)) add(channelPeople, channel, visitor);
    add(actionPeople, name, visitor);
    if (name === 'search_no_results' && detail) queries.set(detail, (queries.get(detail) ?? 0) + 1);
    const step = name === 'landing_view' ? 0 : name === 'discovery_view' ? 1 : name === 'event_view' ? 2 : intentEvents.has(name) ? 3 : -1;
    if (step < 0) continue;
    if (!funnelPeople.has(visitor)) funnelPeople.set(visitor, [[], [], [], []]);
    funnelPeople.get(visitor)[step].push(time);
  }
  const funnel = [0, 0, 0, 0];
  for (const steps of funnelPeople.values()) {
    let last = '';
    for (let i = 0; i < steps.length; i++) {
      const time = steps[i].sort().find(item => item >= last);
      if (!time) break;
      funnel[i]++;
      last = time;
    }
  }
  const count = (map, list) => union(list.map(d => map.get(d))).size;
  const retention = [1, 7].map(offset => {
    const eligible = dates.filter(day => shiftDay(day, offset) <= today);
    let cohort = 0;
    let returned = 0;
    for (const day of eligible) {
      const registered = newByDay.get(day);
      cohort += registered?.size ?? 0;
      returned += intersect([registered, peopleByDay.get(shiftDay(day, offset))]).length;
    }
    return {days: offset, cohort, returned};
  });
  const targets = selectedDays(7, today);
  const priorTargets = selectedDays(7, shiftDay(today, -7));
  return {
    dates, oldDates,
    daily: dates.map(day => peopleByDay.get(day)?.size ?? 0),
    previous: oldDates.map(day => peopleByDay.get(day)?.size ?? 0),
    today: peopleByDay.get(today)?.size ?? 0, yesterday: peopleByDay.get(shiftDay(today, -1))?.size ?? 0,
    weekly: count(intentByDay, targets), weeklyPrevious: count(intentByDay, priorTargets),
    registrations: count(newByDay, dates), registrationsPrevious: count(newByDay, oldDates),
    activePeriod: count(peopleByDay, dates),
    bookings: count(confirmedByDay, dates), attendance: count(attendanceByDay, dates),
    funnel, retention,
    channels: Object.keys(channels).map(key => ({key, total: channelPeople.get(key)?.size ?? 0})).sort((a, b) => b.total - a.total),
    actions: Object.fromEntries([...actionPeople].map(([key, set]) => [key, set.size])),
    queries: [...queries].map(([term, total]) => ({term, total})).sort((a, b) => b.total - a.total).slice(0, 10)
  };
}
