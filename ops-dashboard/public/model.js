export const timezone = 'Asia/Tehran';
export const neighborhoods = ['انقلاب', 'ایرانشهر', 'پاسداران', 'ولیعصر', 'یوسف‌آباد', 'ونک', 'تجریش', 'سایر'];
export const channels = {
  direct: 'مستقیم', instagram: 'اینستاگرام', search: 'جست‌وجو', telegram: 'تلگرام', referral: 'ارجاع', other: 'سایر'
};
export const eventNames = [
  'landing_view', 'journal_view', 'discovery_view', 'search_submitted', 'event_view', 'map_pin_opened',
  'event_saved', 'directions_clicked', 'booking_started', 'booking_confirmed',
  'attendance_confirmed', 'account_created', 'search_no_results'
];
export const activeEvents = new Set([
  'landing_view', 'journal_view', 'discovery_view', 'search_submitted', 'event_view', 'map_pin_opened',
  'event_saved', 'directions_clicked', 'booking_started', 'booking_confirmed', 'attendance_confirmed',
  'search_no_results'
]);
export const intentEvents = new Set(['event_saved', 'directions_clicked', 'booking_started', 'booking_confirmed']);
export const trackedEventLabels = {
  landing_view: 'بازدید لندینگ', journal_view: 'بازدید مجله', discovery_view: 'ورود به کشف',
  search_submitted: 'جست‌وجوی رویداد', event_view: 'بازکردن جزئیات رویداد',
  map_pin_opened: 'بازکردن نشان روی نقشه', event_saved: 'ذخیرهٔ رویداد',
  directions_clicked: 'مسیریابی', booking_started: 'شروع رزرو',
  booking_confirmed: 'رزرو تأییدشده', attendance_confirmed: 'حضور تأییدشده',
  account_created: 'ایجاد حساب', search_no_results: 'جست‌وجوی بی‌نتیجه'
};
export const statusLabels = {
  draft: 'پیش‌نویس', review: 'در انتظار بررسی', scheduled: 'زمان‌بندی‌شده', published: 'منتشرشده',
  cancelled: 'لغوشده', archived: 'بایگانی‌شده', active: 'فعال', pending: 'در انتظار',
  inactive: 'غیرفعال', suspended: 'محدود', open: 'باز', in_progress: 'در حال رسیدگی', resolved: 'حل‌شده'
};
export const statusTones = {
  published: 'green', active: 'green', review: 'orange', pending: 'orange', open: 'orange',
  scheduled: 'blue', in_progress: 'blue', cancelled: 'red', suspended: 'red', resolved: 'green',
  draft: 'gray', archived: 'gray', inactive: 'gray'
};
export const recordLabels = {
  events: 'رویداد', hosts: 'برگزارکننده', venues: 'مکان', content: 'مطلب', users: 'کاربر', tickets: 'درخواست'
};
export const recordStatuses = {
  events: ['draft', 'review', 'scheduled', 'published', 'cancelled', 'archived'],
  hosts: ['pending', 'active', 'inactive'],
  venues: ['pending', 'active', 'inactive'],
  content: ['draft', 'review', 'scheduled', 'published', 'archived'],
  users: ['active', 'suspended', 'inactive'],
  tickets: ['open', 'in_progress', 'resolved']
};
export const imageNames = [
  ['event-delgosha.webp', 'گالری دلگشا'], ['event-degareh.webp', 'خونه‌کار دگره'],
  ['event-ghaf.webp', 'نگارخانه قاف'], ['event-jan-ashya.webp', 'جان اشیا'],
  ['event-khateram.webp', 'خاطرم'], ['event-mansha.webp', 'منشا'],
  ['topic-art.webp', 'هنر و تجربه'], ['topic-music.webp', 'موسیقی'],
  ['topic-books.webp', 'کتاب و گفت‌وگو'], ['topic-games.webp', 'بازی و دورهمی'],
  ['topic-coffee.webp', 'قهوه و کافه'], ['journal-about.webp', 'دربارهٔ هم‌قدم'],
  ['journal-workshop.webp', 'کارگاه'], ['journal-courtyard-theatre.webp', 'تئاتر']
];
export const defaultSettings = {
  target: 1200, targetEnabled: true, source: 'imported', weekend: [4, 5],
  tracked: [...activeEvents], notes: ''
};

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, calendar: 'gregory', numberingSystem: 'latn' });
export function dayKey(value = new Date()) {
  const values = Object.fromEntries(dayFormat.formatToParts(new Date(value)).map(part => [part.type, part.value]));
  return [values.year, values.month, values.day].join('-');
}
export function shiftDay(day, offset) {
  const date = new Date(day + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}
export function isDay(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}
export function eventEffectiveStatus(record, now = new Date()) {
  return record.status === 'scheduled' && record.publishAt && Date.parse(record.publishAt + ':00+03:30') <= now.getTime()
    ? 'published' : record.status;
}
export function isUpcoming(record, today = dayKey()) {
  return eventEffectiveStatus(record) === 'published' && (record.ends || record.date) >= today;
}
export function signalRecords(state, today = dayKey()) {
  const signals = [];
  const add = (kind, record, title, note, severity) => signals.push({kind, id: record.id, title, note, severity});
  for (const event of state.events) {
    const status = eventEffectiveStatus(event);
    if (status === 'review') add('events', event, event.title, 'منتظر بررسی و انتشار', 'review');
    if (['review', 'scheduled', 'published'].includes(status) && (!event.address || !event.venueId) && (event.ends || event.date) >= today) {
      add('events', event, event.title, 'نشانی یا مکان کامل نیست', 'location');
    }
    if (status === 'cancelled' && event.featured) add('events', event, event.title, 'رویداد لغوشده هنوز در منتخب‌هاست', 'urgent');
  }
  for (const host of state.hosts.filter(record => record.status === 'pending')) {
    add('hosts', host, host.title, 'درخواست همکاری برگزارکننده', 'host');
  }
  for (const ticket of state.tickets.filter(record => record.status !== 'resolved')) {
    add('tickets', ticket, ticket.title, ticket.priority === 'high' ? 'درخواست پشتیبانی فوری' : 'درخواست پشتیبانی', ticket.priority === 'high' ? 'urgent' : 'ticket');
  }
  for (const record of state.content.filter(record => record.status === 'review')) {
    add('content', record, record.title, 'مطلب مجله منتظر بازبینی', 'review');
  }
  const scores = { urgent: 0, location: 1, review: 2, host: 3, ticket: 4 };
  return signals.sort((a, b) => scores[a.severity] - scores[b.severity]);
}
export function emptyWorkspace() {
  return {
    settings: { ...defaultSettings },
    events: [], hosts: [], venues: [], content: [], users: [], tickets: [], audit: []
  };
}
