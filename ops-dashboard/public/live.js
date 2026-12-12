import { dayKey, shiftDay } from './model.js';
import { action, empty, esc, fa, icon, iconAction, localDate, pill } from './ui.js';

export const liveSections = {
  events: {title:'رویدادها', icon:'calendar', description:'ایجاد، ویرایش، انتشار و مدیریت رویدادهای وب‌اپ هم‌قدم.', record:'رویداد', date:'زمان برگزاری', manage:'مدیریت پیشرفتهٔ رویدادها', related:'categories'},
  categories: {title:'دسته‌بندی‌ها', icon:'tag', description:'مدیریت دسته‌بندی‌های رویداد در وب‌اپ هم‌قدم.', record:'دسته‌بندی', related:'events'},
  hosts: {title:'برگزارکنندگان', icon:'users', description:'برگزارکنندگان و رویدادهای ثبت‌شدهٔ آن‌ها.', record:'برگزارکننده'},
  venues: {title:'مکان‌ها', icon:'map', description:'مکان‌های رویداد و نقاط ثبت‌شده در نقشهٔ هم‌قدم.', record:'مکان', manage:'باز کردن نقشه'},
  users: {title:'کاربران', icon:'user', description:'حساب‌های ثبت‌شده، رزروها و اطلاعات پروفایل کاربران هم‌قدم.', record:'کاربر', date:'تاریخ ثبت'},
  content: {title:'مجله', icon:'book', description:'ایجاد، ویرایش، انتشار و مدیریت نوشته‌های مجلهٔ هم‌قدم.', record:'مطلب', date:'تاریخ مطلب', manage:'پنل کامل مجله', related:'pages'},
  pages: {title:'صفحه‌های سایت', icon:'file', description:'صفحه‌های محتوایی وب‌اپ هم‌قدم.', record:'صفحه', date:'آخرین تغییر', manage:'مدیریت صفحه‌ها', related:'content'},
  tickets: {title:'پشتیبانی', icon:'headset', description:'پیام‌ها و درخواست‌های پشتیبانی کاربران سایت.', record:'درخواست', date:'زمان دریافت', manage:'صندوق پشتیبانی'},
  bookings: {title:'رزرو و بلیت', icon:'tag', description:'رزروهای رویداد و بلیت‌های ورود ثبت‌شده.', record:'رزرو یا بلیت', date:'زمان ثبت', manage:'مدیریت بلیت‌های ورود', related:'scans'},
  payments: {title:'پرداخت‌ها', icon:'activity', description:'سوابق پرداخت‌های ثبت‌شده در هم‌قدم.', record:'پرداخت', date:'زمان ثبت'},
  scans: {title:'سابقهٔ اسکن بلیت', icon:'check', description:'سوابق ثبت ورود از سامانهٔ اسکن بلیت.', record:'ثبت ورود', date:'زمان اسکن', manage:'سامانهٔ اسکن بلیت', related:'bookings'},
  visits: {title:'سابقهٔ بازدید', icon:'eye', description:'آمار روزانهٔ بازدید به تفکیک بخش سایت.', record:'بازدید', count:'روز', date:'روز', related:'analytics'}
};

const sourceOrigins = new Set([
  'https://hmghadam.app', 'https://web.hmghadam.app', 'https://stage.hmghadam.app',
  'https://blog-stage.hmghadam.app', 'https://scan.hmghadam.app', 'https://scan-stage.hmghadam.app'
]);
export const liveStatusNames = {
  published:'منتشرشده', draft:'پیش‌نویس', scheduled:'زمان‌بندی‌شده', active:'فعال', pending:'در انتظار',
  confirmed:'تأییدشده', checked_in:'ورود ثبت‌شده', used:'استفاده‌شده',
  issued:'صادرشده', reserved:'رزروشده', paid:'پرداخت‌شده',
  unpaid:'پرداخت‌نشده', succeeded:'موفق', failed:'ناموفق', refunded:'بازگشت وجه',
  new:'تازه', in_progress:'در حال پیگیری', resolved:'بسته‌شده'
};
const statusKeys = {
  'منتشرشده':'published', 'پیش‌نویس':'draft', 'زمان‌بندی‌شده':'scheduled', 'فعال':'active', 'در انتظار':'pending',
  'تازه':'open', 'در حال پیگیری':'in_progress', 'بسته‌شده':'resolved', 'لغوشده':'cancelled',
  'پروفایل تکمیل‌شده':'active', 'ثبت‌نام‌شده':'pending'
};
const link = (href, label, classes = 'button') => `<a class="${classes}" href="${esc(href)}"${href.startsWith('http') ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(label)}</a>`;

function sourceHref(value) {
  if (typeof value !== 'string' || /[\\\x00-\x1F\x7F]/.test(value)) return '';
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  try {
    const url = new URL(value);
    if (!url.username && !url.password && (
      sourceOrigins.has(url.origin) && url.protocol === 'https:' ||
      url.origin === globalThis.location?.origin && ['https:','http:'].includes(url.protocol) ||
      url.origin === 'http://localhost:9090' && url.protocol === 'http:' &&
        ['localhost','127.0.0.1','[::1]'].includes(globalThis.location?.hostname)
    )) return url.href;
  } catch {}
  return '';
}

function imageHref(value) {
  const local = sourceHref(value);
  if (local) return local;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {}
  return '';
}

export function liveManage(kind, result, label = liveSections[kind].manage, classes = 'button') {
  const href = sourceHref(result?.manageHref);
  return href ? link(href,label || 'باز کردن ابزار مدیریت',classes) : '';
}

function canInlineEdit(kind, caps = {}) {
  if (!caps.canManageSite) return false;
  if (['events','content','hosts'].includes(kind)) return true;
  if (['users','tickets'].includes(kind) && caps.canReadPrivate) return true;
  return false;
}

function rowActions(kind, row, caps = {}) {
  const items = [];
  const href = sourceHref(row.href);
  const inline = canInlineEdit(kind, caps);

  if (inline) {
    items.push(iconAction('ویرایش ' + row.title, `data-action="live-edit" data-kind="${kind}" data-id="${esc(row.id)}"`, 'edit', 'icon-button row-button'));
  }
  if (kind === 'events') {
    items.push(`<a class="icon-button row-button" href="/studio/?event=${esc(encodeURIComponent(row.id))}" target="_blank" rel="noopener noreferrer" title="ساخت پوستر در استودیو" aria-label="ساخت پوستر برای ${esc(row.title)}">${icon('image',17)}</a>`);
    if (caps.canEditFast) items.push(`<a class="icon-button row-button" href="/fast/events/${esc(encodeURIComponent(row.id))}/photos" title="ویرایش و قاب‌بندی عکس‌ها" aria-label="ویرایش عکس‌های ${esc(row.title)}">${icon('crop',17)}</a>`);
  }
  if (kind === 'events' && caps.canManageSite && !row.sheetManaged && Number.isSafeInteger(row.revision)) {
    const nextPublished = row.state !== 'published';
    items.push(`<button type="button" class="button row-chip" data-action="live-toggle-event" data-id="${esc(row.id)}" data-revision="${row.revision}" data-published="${nextPublished}">${nextPublished ? 'انتشار' : 'پیش‌نویس'}</button>`);
  }
  if (kind === 'events' && caps.canManageSite && row.canDelete && Number.isSafeInteger(row.revision)) {
    items.push(iconAction('حذف ' + row.title, `data-action="live-delete" data-kind="events" data-id="${esc(row.id)}" data-revision="${row.revision}" data-title="${esc(row.title)}"`, 'trash', 'icon-button row-button danger-icon'));
  }
  if (kind === 'content' && caps.canManageSite && Number.isSafeInteger(row.version)) {
    items.push(iconAction('حذف ' + row.title, `data-action="live-delete" data-kind="content" data-id="${esc(row.id)}" data-version="${row.version}" data-title="${esc(row.title)}"`, 'trash', 'icon-button row-button danger-icon'));
  }
  if (kind === 'categories' && caps.canManageSite && row.custom) {
    items.push(iconAction('حذف ' + row.title, `data-action="live-delete" data-kind="categories" data-id="${esc(row.id)}" data-title="${esc(row.title)}"${row.canDelete ? '' : ' disabled'}`, 'trash', 'icon-button row-button danger-icon'));
  }
  if (href && inline) {
    items.push(`<a class="icon-button row-button" href="${esc(href)}" target="_blank" rel="noopener noreferrer" title="مشاهده در سایت" aria-label="مشاهده ${esc(row.title)}">${icon('external',17)}</a>`);
  }
  return items.join('');
}

export function liveTable(kind, rows, compact = false, caps = {}) {
  const {record, date} = liveSections[kind];
  const time = row => row.date ? localDate(row.date) : '';
  const hour = row => row.date && kind !== 'visits' ? localDate(row.date,{day:undefined,month:undefined,hour:'2-digit',minute:'2-digit'}) : '';
  const details = row => kind === 'events' ? row.venue || row.detail : row.detail;
  const detailColumn = kind !== 'scans' && rows.some(row => row.detail);
  const dateColumn = rows.some(row => row.date || row.scheduleLabel);
  const statusColumn = !compact && rows.some(row => row.status);
  const inline = canInlineEdit(kind, caps);
  const hasActions = !compact && (inline || kind === 'events' || (kind === 'categories' && caps.canManageSite && rows.some(row => row.custom)));
  const detailLabel = {events:'محل برگزاری', hosts:'تعداد رویداد', content:'نویسنده', users:'فعالیت', categories:'تعداد رویداد', tickets:'خلاصهٔ پیام'}[kind] || 'جزئیات';
  const detail = detailColumn ? [detailLabel, row => esc(details(row) || '—')] : null;
  const eventHour = row => row.scheduleLabel || (hour(row) === '۰۰:۰۰' ? '' : hour(row));
  const historyDate = row => row.date ? localDate(row.date,{
    year:'numeric',
    ...(['visits','content'].includes(kind) ? {} : {hour:'2-digit',minute:'2-digit'}),
    ...(kind === 'scans' ? {second:'2-digit'} : {})
  }) : '';
  const dateCell = dateColumn ? [date || 'تاریخ', row => kind === 'events'
    ? `<strong>${esc(time(row) || row.scheduleLabel || '—')}</strong>${row.date && eventHour(row) ? `<small>${esc(eventHour(row))}</small>` : ''}`
    : esc(historyDate(row) || '—')] : null;
  const meta = kind === 'hosts' && rows.some(row => row.meta) ? ['اینستاگرام', row => esc(row.meta || '—')] : null;
  const columns = (kind === 'events' ? [dateCell,detail] : [meta,detail,dateCell]).filter(Boolean);
  return `<div class="table-wrap"><table class="data-table live-table"><thead><tr>
    <th scope="col">${record}</th>${columns.map(([label])=>`<th class="live-desktop-extra" scope="col">${label}</th>`).join('')}
    ${statusColumn ? '<th class="live-status" scope="col">وضعیت</th>' : ''}
    ${hasActions ? '<th class="table-action" scope="col"><span class="sr-only">عملیات</span></th>' : ''}
  </tr></thead><tbody>${rows.map(row => {
    const href = sourceHref(row.href);
    const image = imageHref(row.image);
    const content = `${image ? `<img src="${esc(image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<span><strong>${esc(row.title)}</strong>
      ${row.meta && !meta ? `<small><bdi>${esc(row.meta)}</bdi></small>` : ''}
      <small class="mobile-record-meta"><bdi>${esc([
        meta && row.meta,
        kind === 'events' ? [time(row),eventHour(row)].filter(Boolean).join(' · ') : historyDate(row),
        detailColumn && details(row)
      ].filter(Boolean).join(' · '))}</bdi></small>
    </span>`;
    const title = inline
      ? `<button type="button" class="record-link" data-action="live-edit" data-kind="${kind}" data-id="${esc(row.id)}">${content}</button>`
      : href ? `<a class="record-link" href="${esc(href)}"${href.startsWith('http') ? ' target="_blank" rel="noopener noreferrer"' : ''}>${content}</a>`
      : `<div class="record-link">${content}</div>`;
    const actionsHtml = hasActions ? rowActions(kind, row, caps) : '';
    const status = Object.hasOwn(statusKeys,row.status) ? statusKeys[row.status]
      : Object.hasOwn(liveStatusNames,row.status) && !['published','draft','scheduled','active','pending'].includes(row.status) ? liveStatusNames[row.status] : row.status;
    return `<tr><td>${title}</td>
    ${columns.map(([,value])=>`<td class="live-desktop-extra${value === dateCell?.[1] ? ' date-cell' : ''}">${value(row)}</td>`).join('')}
    ${statusColumn ? `<td class="live-status">${status ? pill(status) : '—'}</td>` : ''}
    ${hasActions ? `<td class="table-action"><div class="row-actions">${actionsHtml}</div></td>` : ''}</tr>`;
  }).join('')}</tbody></table></div>`;
}

function liveCalendar(start, rows, caps = {}) {
  return `<section class="event-calendar" aria-label="تقویم هفتگی">
    <div class="calendar-controls">${action('هفتهٔ قبل','data-action="live-calendar" data-offset="-7"','','text-link')}
      ${action('این هفته','data-action="live-calendar" data-offset="0"','','text-link')}
      <strong>${localDate(start)} تا ${localDate(shiftDay(start,6))}</strong>
      ${action('هفتهٔ بعد','data-action="live-calendar" data-offset="7"','','text-link')}</div>
    <div class="calendar-days">${Array.from({length:7},(_,i) => {
      const day = shiftDay(start,i);
      const events = rows.filter(row => (row.occurrences ?? [row.date]).some(date => date && dayKey(date) === day));
      return `<div class="calendar-day ${day === dayKey() ? 'current' : ''}">
        <time datetime="${day}">${localDate(day,{weekday:'long'})}</time>
        ${events.map(row=>{
          const content = `<strong>${esc(row.title)}</strong><small>${esc(row.status)}</small>`;
          if (caps.canManageSite) {
            return `<button type="button" class="calendar-item" data-action="live-edit" data-kind="events" data-id="${esc(row.id)}">${content}</button>`;
          }
          const href = sourceHref(row.href || row.editHref);
          return href ? `<a class="calendar-item" href="${esc(href)}">${content}</a>` : `<div class="calendar-item">${content}</div>`;
        }).join('')}
        ${events.length ? '' : '<small class="calendar-empty">بدون رویداد</small>'}</div>`;
    }).join('')}</div>
  </section>`;
}

function coverageNote(coverage) {
  if (!coverage) return '';
  const {first,last,label} = coverage;
  const date = day => localDate(day,{year:'numeric'});
  const time = first && last && first !== last
    ? `از ${date(first)} تا ${date(last)}` : first || last ? date(first || last) : '';
  return label || time ? `<p class="live-coverage">${esc([label,time].filter(Boolean).join(' · '))}</p>` : '';
}

export function liveBody(kind, {query='',result,error} = {}, calendarStart = '', caps = {}) {
  const {icon: glyph,record,count=record} = liveSections[kind];
  if (error || result?.unavailable) {
    const recovery = error?.status === 401
      ? link('/admin/login?next=%2Ffast%2Fops','ورود به پنل')
      : action('تلاش دوباره','data-action="refresh-live"');
    return empty('داده در دسترس نیست',error?.message || 'منبع این بخش در حال حاضر در دسترس نیست.','warning',recovery);
  }
  if (!result) return '<p class="chart-loading" role="status">در حال دریافت داده…</p>';

  const {rows,total,page,pageSize,restricted,coverage,privateCounts} = result;
  const pageCount = Math.max(1,Math.ceil(total/pageSize));
  const paginator = !restricted && pageCount > 1 ? `<nav class="toolbar" aria-label="صفحه‌بندی فهرست">
    <button type="button" class="button" data-action="live-page" data-page="${page - 1}" ${page === 1 ? 'disabled' : ''}>قبل</button>
    <span>صفحهٔ ${fa(page)} از ${fa(pageCount)}</span>
    <button type="button" class="button" data-action="live-page" data-page="${page + 1}" ${page >= pageCount ? 'disabled' : ''}>بعد</button>
  </nav>` : '';
  const data = restricted
    ? empty('دسترسی فهرست محدود است','جزئیات این بخش در حساب مدیر سایت قابل مشاهده است.','shield')
    : calendarStart ? liveCalendar(calendarStart,rows,caps) : rows.length ? liveTable(kind, rows, false, caps)
      : empty('رکوردی پیدا نشد',query ? 'عبارت دیگری را امتحان کنید.' : '',glyph);
  const editorial = kind === 'content' && privateCounts && (privateCounts.drafts > 0 || privateCounts.scheduled > 0)
    ? `<p class="live-coverage">${fa(privateCounts.drafts)} پیش‌نویس و ${fa(privateCounts.scheduled)} مطلب زمان‌بندی‌شده در مجله ثبت شده است.</p>`
    : '';
  return coverageNote(coverage) + editorial + data + `<div class="table-footer">
    <span id="live-result-heading" tabindex="-1">${fa(total)} ${count}</span>
    ${paginator}
  </div>`;
}

export function liveSummary({result,error} = {}) {
  if (error) return empty('خلاصهٔ داده دریافت نشد',error.message,'warning',action('تلاش دوباره','data-action="refresh-summary"'));
  if (!result) return '<p class="chart-loading" role="status">در حال دریافت خلاصهٔ داده…</p>';
  const items = [...Object.entries(liveSections).map(([kind,section]) => [kind,kind,section.icon,section.title]),
    ['historicalRequests','visits','history','درخواست صفحه در گزارش سرور']];
  return `<div class="live-links">${items.map(([key,kind,glyph,title]) => {
    const value = result.counts?.[key];
    return `<a href="#${kind}" class="live-section-link">${icon(glyph,19)}<span>${kind === 'visits' && key === kind ? 'بازدید ثبت‌شده از مرورگر' : title}</span>
      <strong>${typeof value === 'number' ? fa(value) : '—'}</strong></a>`;
  }).join('')}</div>`;
}
