import { activeEvents, dayKey, defaultSettings, eventEffectiveStatus, imageNames, isDay, neighborhoods, recordLabels, recordStatuses, emptyWorkspace } from '../public/model.js';

const recordFields = {
  events: ['title', 'category', 'hostId', 'venueId', 'date', 'ends', 'time', 'status', 'image', 'featured', 'description', 'address', 'url', 'publishAt'],
  hosts: ['title', 'contact', 'handle', 'status', 'notes'],
  venues: ['title', 'neighborhood', 'address', 'lat', 'lng', 'url', 'status'],
  content: ['title', 'category', 'author', 'status', 'slug', 'date', 'image', 'featured', 'publishAt', 'description'],
  users: ['title', 'externalId', 'status', 'joined', 'notes'],
  tickets: ['title', 'userId', 'status', 'priority', 'date', 'description', 'notes']
};
const validId = /^[a-zA-Z0-9._:-]{1,120}$/;
const dates = new Set(['date', 'joined', 'ends']);
const longFields = new Set(['description', 'notes', 'address']);
const sqliteVersion = 'SELECT revision, payload FROM ops_workspace WHERE id = 1';

export async function getWorkspace(db) {
  let row = await db.prepare(sqliteVersion).first();
  if (!row) {
    await db.prepare('INSERT OR IGNORE INTO ops_workspace (id, revision, payload) VALUES (1, 0, ?)').bind(JSON.stringify(emptyWorkspace())).run();
    row = await db.prepare(sqliteVersion).first();
  }
  const state = JSON.parse(row.payload);
  // Ensure live site views are counted even on workspaces saved with the older default.
  if (state.settings?.source === 'demo') state.settings.source = 'imported';
  if (Array.isArray(state.settings?.tracked) && state.settings.tracked.length === 9 &&
      !state.settings.tracked.includes('landing_view') && state.settings.tracked.includes('event_view') &&
      state.settings.tracked.includes('search_no_results')) {
    state.settings.tracked = [...activeEvents];
  }
  return {revision: row.revision, state};
}

export async function publishedCatalog(db) {
  const {state} = await getWorkspace(db);
  const venues = new Map(state.venues.map(record => [record.id, record]));
  const hosts = new Map(state.hosts.map(record => [record.id, record.title]));
  const events = state.events.filter(record => eventEffectiveStatus(record) === 'published').map(record => {
    const {id, title, category, date, ends, time, image, featured, description, address, url, hostId, venueId} = record;
    const venue = venues.get(venueId);
    return {
      id, title, category, date, ends, time, image, featured, description, address, url, host: hosts.get(hostId),
      venue: venue ? {title: venue.title, neighborhood: venue.neighborhood, lat: venue.lat, lng: venue.lng} : null
    };
  });
  const content = state.content.filter(record => eventEffectiveStatus(record) === 'published').map(record => {
    const {slug, title, category, author, date, image, featured, description} = record;
    return {slug, title, category, author, date, image, featured, description};
  });
  return {generatedAt: new Date().toISOString(), events, content};
}
function assert(condition, message) {
  if (!condition) throw Object.assign(new Error(message), {status: 400});
}
function isHttps(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}
function checkedRecord(kind, data, state, categories) {
  assert(data && typeof data === 'object' && typeof data.id === 'string' && validId.test(data.id), 'شناسهٔ رکورد معتبر نیست.');
  const result = {id: data.id};
  for (const field of recordFields[kind]) {
    const value = data[field];
    if (field === 'featured') {
      result[field] = value === true;
      continue;
    }
    assert(typeof (value ?? '') === 'string', 'یکی از فیلدهای فرم معتبر نیست.');
    const text = (value ?? '').trim();
    assert(text.length <= (longFields.has(field) ? 16000 : field === 'url' || field === 'image' ? 1000 : 240), 'یکی از فیلدهای فرم بیش از حد طولانی است.');
    if (dates.has(field) && text) assert(isDay(text), 'تاریخ‌ها باید معتبر باشند.');
    if (field === 'url' && text) assert(isHttps(text), 'پیوند باید با https آغاز شود.');
    if (field === 'image' && text) assert(imageNames.some(([key]) => key === text) || isHttps(text), 'تصویر باید از کتابخانه یا یک نشانی HTTPS باشد.');
    result[field] = text;
  }
  assert(result.title && result.title.length <= 130, 'عنوان را بین ۱ تا ۱۳۰ نویسه وارد کنید.');
  assert(recordStatuses[kind].includes(result.status), 'وضعیت رکورد معتبر نیست.');
  if (result.hostId) assert(state.hosts.some(row => row.id === result.hostId), 'برگزارکننده پیدا نشد.');
  if (result.venueId) assert(state.venues.some(row => row.id === result.venueId), 'مکان پیدا نشد.');
  if (result.userId) assert(state.users.some(row => row.id === result.userId), 'کاربر پیدا نشد.');
  if (kind === 'events') {
    assert(result.date && categories.includes(result.category), 'تاریخ و موضوع رویداد را وارد کنید.');
    assert(!result.ends || result.ends >= result.date, 'تاریخ پایان باید بعد از شروع باشد.');
    if (['scheduled', 'published'].includes(result.status)) {
      assert(result.venueId && result.address, 'برای انتشار، مکان و نشانی رویداد الزامی است.');
    }
  }
  if (kind === 'content' && result.slug) {
    assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(result.slug), 'شناسهٔ مطلب را با حروف انگلیسی کوچک، عدد یا خط تیره وارد کنید.');
    assert(!state.content.some(row => row.slug === result.slug && row.id !== result.id), 'این شناسه از قبل برای یک مطلب استفاده شده است.');
  }
  if (kind === 'content' && ['scheduled', 'published'].includes(result.status)) {
    assert(result.slug && result.description, 'برای انتشار مطلب، شناسه و متن الزامی است.');
  }
  if (kind === 'events' || kind === 'content') {
    if (result.status === 'scheduled') {
      assert(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(result.publishAt) && Number.isFinite(Date.parse(result.publishAt + ':00+03:30')), 'زمان انتشار را به وقت تهران وارد کنید.');
      assert(Date.parse(result.publishAt + ':00+03:30') > Date.now(), 'زمان انتشار باید در آینده باشد.');
      if (kind === 'events') assert(result.publishAt.slice(0, 10) <= (result.ends || result.date), 'زمان انتشار باید پیش از پایان رویداد باشد.');
    } else result.publishAt = '';
  }
  if (kind === 'venues') {
    assert(!result.neighborhood || neighborhoods.includes(result.neighborhood), 'محله معتبر نیست.');
    assert(Boolean(result.lat) === Boolean(result.lng), 'عرض و طول جغرافیایی را با هم وارد کنید.');
    if (result.lat) assert(Number.isFinite(Number(result.lat)) && Math.abs(Number(result.lat)) <= 90 && Number.isFinite(Number(result.lng)) && Math.abs(Number(result.lng)) <= 180, 'مختصات مکان معتبر نیست.');
  }
  if (kind === 'users' && result.externalId) {
    assert(validId.test(result.externalId), 'شناسهٔ وب‌اپ باید با نویسه‌های انگلیسی و اعداد نوشته شود.');
    assert(!state.users.some(row => row.externalId === result.externalId && row.id !== result.id), 'این شناسه پیش‌تر ثبت شده است.');
  }
  if (kind === 'tickets') assert(['normal', 'high'].includes(result.priority), 'اولویت درخواست معتبر نیست.');
  return result;
}
function checkedSettings(data) {
  assert(data && typeof data === 'object', 'تنظیمات معتبر نیست.');
  const target = Number(data.target);
  assert(Number.isSafeInteger(target) && target >= 1 && target <= 10000000, 'هدف باید عددی بین ۱ تا ۱۰٬۰۰۰٬۰۰۰ باشد.');
  assert(['demo', 'imported'].includes(data.source), 'منبع آمار معتبر نیست.');
  const tracked = Array.isArray(data.tracked) ? [...new Set(data.tracked)] : [];
  assert(tracked.length && tracked.every(name => activeEvents.has(name)), 'حداقل یک کنش معتبر را برای DAU انتخاب کنید.');
  return {...defaultSettings, target, targetEnabled: data.targetEnabled === true, tracked, source: data.source};
}
function checkedInstagramReport(record) {
  assert(record && typeof record === 'object', 'گزارش اینستاگرام معتبر نیست.');
  if (record.clear === true) return null;
  const {bioLinkTaps, from = '', to = ''} = record;
  assert(Number.isSafeInteger(bioLinkTaps) && bioLinkTaps >= 0, 'تعداد کلیک‌های بیو باید یک عدد صحیح و نامنفی باشد.');
  assert(from === '' && to === '' || isDay(from) && isDay(to) && from <= to && to <= dayKey(),
    'هر دو تاریخ بازه را به‌ترتیب وارد کنید یا هر دو را خالی بگذارید.');
  return {bioLinkTaps, source:'manual', ...(from ? {from, to} : {})};
}
export function activity(state, actor, action, kind, id, label) {
  return [{
    id: crypto.randomUUID(), time: new Date().toISOString(), actor, action, kind, recordId: id, title: label
  }, ...state.audit].slice(0, 400);
}
async function saveWorkspace(db, state, revision) {
  const payload = JSON.stringify(state);
  if (new TextEncoder().encode(payload).byteLength > 1_500_000) {
    throw Object.assign(new Error('فضای ذخیره‌سازی این پنل پر شده است.'), {status: 413});
  }
  return db.prepare(`
    UPDATE ops_workspace SET revision = revision + 1, payload = ?
    WHERE id = 1 AND revision = ? RETURNING revision
  `).bind(payload, revision).first();
}

export async function updateWorkspace(db, actor, command, categories) {
  assert(command && typeof command === 'object', 'درخواست معتبر نیست.');
  const current = await getWorkspace(db);
  if (command.revision !== current.revision) {
    throw Object.assign(new Error('پنل به‌روزرسانی شده است. وضعیت تازه را بررسی و دوباره ذخیره کنید.'), {status: 409});
  }
  const state = current.state;
  const {kind, record} = command;
  if (kind === 'settings') {
    state.settings = checkedSettings(record);
    state.audit = activity(state, actor, 'settings', kind, '', 'تنظیمات آمار و هدف');
  } else if (kind === 'instagram') {
    const nextReport = checkedInstagramReport(record);
    if (nextReport === null) delete state.instagramReport;
    else state.instagramReport = nextReport;
    state.audit = activity(state, actor, 'update', 'analytics', '', nextReport ? 'گزارش کلیک لینک بیوی اینستاگرام' : 'حذف گزارش کلیک لینک بیوی اینستاگرام');
  } else {
    assert(Object.hasOwn(recordLabels, kind), 'بخش مورد نظر پیدا نشد.');
    const value = checkedRecord(kind, record, state, categories);
    const old = state[kind].find(item => item.id === value.id);
    assert(old || state[kind].length < 2500, 'ظرفیت این بخش به سقف رسیده است.');
    state[kind] = old ? state[kind].map(item => item.id === value.id ? value : item) : [value, ...state[kind]];
    const action = !old ? 'create' : old.status !== value.status ? value.status : 'update';
    state.audit = activity(state, actor, action, kind, value.id, value.title);
  }
  const result = await saveWorkspace(db, state, current.revision);
  if (!result) throw Object.assign(new Error('نسخهٔ جدیدتری ذخیره شده است. دوباره تلاش کنید.'), {status: 409});
  return {state, revision: result.revision};
}
export async function recordImport(db, actor, count) {
  if (!count) return;
  await recordOpsAudit(db, actor, 'import', 'analytics', '', count + ' رویداد آماری');
}
export async function recordOpsAudit(db, actor, action, kind, id, label) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const {state, revision} = await getWorkspace(db);
    state.audit = activity(state, actor, action, kind, id, label);
    if (await saveWorkspace(db, state, revision)) return;
  }
}
