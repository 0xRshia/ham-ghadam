import { channels, eventEffectiveStatus, recordLabels, recordStatuses, shiftDay, signalRecords, statusLabels, trackedEventLabels, activeEvents } from './model.js';
import { delta } from './metrics.js';
import { action, activityChart, brandMark, diffPill, empty, esc, fa, icon, iconAction, localDate, panelHead, pct, pill, safeImage, sourceName } from './ui.js';
import { liveBody, liveManage, liveSections, liveStatusNames, liveSummary, liveTable, workspaceSwitch } from './live.js';
import { dailyPanel } from './daily.js';

export const routes = {
  overview: {title:'نمای کلی', icon:'home'},
  ...liveSections,
  analytics: {title:'تحلیل و رشد', icon:'chart', description:'عملکرد کشف رویداد، مسیر کاربران و جست‌وجوهای بی‌نتیجه.'},
  audit: {title:'تاریخچهٔ تغییرات', icon:'history', description:'زمان، مسئول و نتیجهٔ تغییرات ثبت‌شده در پنل.'},
  settings: {title:'تنظیمات', icon:'settings', description:'هدف فعالیت، تعریف شاخص‌ها، دسترسی و منبع دادهٔ پنل.'}
};
const primaryNav = ['overview','events','hosts','content','analytics'];
const mobileNav = ['overview','events','analytics'];
const secondaryNav = ['bookings','scans','visits','venues','categories','users','tickets','payments','pages','audit','settings'];

function navLink(name, current, mobile = false) {
  const page = routes[name];
  return `<a href="#${name}" class="nav-link" ${current === name ? 'aria-current="page"' : ''}>
    ${mobile ? icon(page.icon, 24) : ''}<span>${page.title}</span></a>`;
}

export function sectionLinks(route) {
  return `<nav class="section-links" aria-label="همهٔ بخش‌های پنل">
    ${[...primaryNav,...secondaryNav].map(name => `<a href="#${name}" ${route === name ? 'aria-current="page"' : ''}>
      ${icon(routes[name].icon,19)}<span>${routes[name].title}</span></a>`).join('')}
  </nav>
  <div class="section-links-foot">
    ${action('حساب کاربری','data-action="account"','user','button subtle')}
    <a class="button subtle" href="/fast">مدیریت رویدادهای سایت</a>
    <a class="button subtle" href="https://hmghadam.app" target="_blank" rel="noopener noreferrer">وب‌سایت هم‌قدم</a>
  </div>`;
}

export function shell(ctx, main) {
  const {route,theme} = ctx;
  const moreActive = secondaryNav.includes(route);
  const mobileMoreActive = !mobileNav.includes(route);
  return `<div class="shell">
    <header class="site-header">
      <div class="header-inner wrap">
        <a class="brand" href="#overview" aria-label="هم‌قدم، نمای کلی">
          ${brandMark()}<span>پنل مدیریت</span>
        </a>
        <nav class="desktop-nav" aria-label="منوی اصلی">
          ${primaryNav.map(name => navLink(name,route)).join('')}
          <button type="button" class="nav-link" data-action="sections" ${moreActive ? 'data-current' : ''} aria-haspopup="dialog">
            <span>بیشتر</span>${icon('down',14)}</button>
        </nav>
        <div class="header-tools">
          ${iconAction('جست‌وجو در پنل','data-action="search" aria-keyshortcuts="Control+k Meta+k"','search')}
          ${iconAction(theme === 'dark' ? 'حالت روشن' : 'حالت تیره','data-action="theme"',theme === 'dark' ? 'sun' : 'moon')}
        </div>
      </div>
    </header>
    <main id="main" class="main-content wrap" tabindex="-1">${main}</main>
    <nav class="mobile-nav" aria-label="منوی اصلی">
      ${mobileNav.map(name => navLink(name,route,true)).join('')}
      <button type="button" class="nav-link" data-action="sections" ${mobileMoreActive ? 'data-current' : ''} aria-haspopup="dialog">
        ${icon('menu',24)}<span>بیشتر</span></button>
    </nav>
  </div>`;
}

function sourcePill(ctx) {
  return `<span class="source-label">${sourceName(ctx.state.settings.source)}</span>`;
}
function rangePicker(ctx) {
  return `<div class="segmented range" aria-label="بازهٔ آماری">${[7,14,30].map(days => `<button type="button" class="segment" data-action="range" data-days="${days}" aria-pressed="${ctx.range === days}">${fa(days)} روز</button>`).join('')}</div>`;
}
function dateSpan(ctx) {
  return localDate(shiftDay(ctx.today,1 - ctx.range)) + ' تا ' + localDate(ctx.today);
}
function statCard({label, value, note, difference = null}) {
  return `<div class="stat">
    <dt>${esc(label)}</dt>
    <dd><strong class="stat-value">${value == null ? '—' : fa(value)}</strong>
      <span class="stat-note">${difference === null ? '' : diffPill(difference)}${esc(note)}</span>
    </dd>
  </div>`;
}
function pendingList(items, max = 5) {
  return items.length ? `<ul class="queue-list">${items.slice(0,max).map(item =>
    `<li><button type="button" class="queue-item" data-action="edit" data-kind="${item.kind}" data-id="${esc(item.id)}">
      <span class="queue-copy"><strong>${esc(item.title)}</strong><small>${esc(item.note)}</small></span>
      ${item.severity === 'urgent' ? '<span class="queue-urgent">فوری</span>' : ''}
    </button></li>`).join('')}</ul>` :
    '<p class="quiet-empty">فعلاً موردی برای پیگیری نیست.</p>';
}
export { pendingList };
function statRow(ctx, detailed = false) {
  const {metrics: data, state} = ctx;
  const noData = !data || ctx.loadingAnalytics || Boolean(ctx.analyticsError) ||
    state.settings.source === 'imported' && !ctx.coverage?.count;
  const change = (a,b) => detailed && !noData ? delta(data[a],data[b]) : null;
  return `<dl class="stats" aria-label="شاخص‌های فعالیت">${[
    {label:'کاربران فعال امروز', value:noData ? null : data.today, note:detailed ? 'نسبت به دیروز' : 'از نیمه‌شب به وقت تهران', difference:change('today','yesterday')},
    {label:'کاربران با قصد شرکت', value:noData ? null : data.weekly, note:detailed ? 'نسبت به ۷ روز قبل' : '۷ روز گذشته', difference:change('weekly','weeklyPrevious')},
    {label:'ثبت‌نام‌های جدید', value:noData ? null : data.registrations, note:detailed ? 'نسبت به بازهٔ قبل' : fa(ctx.range)+' روز گذشته', difference:change('registrations','registrationsPrevious')}
  ].map(statCard).join('')}</dl>`;
}
export function chartOptions(ctx) {
  const detailed = ctx.route === 'analytics';
  return {
    target: detailed && ctx.state.settings.targetEnabled ? ctx.state.settings.target : 0,
    compare: detailed && ctx.compare,
    detailed
  };
}
function chartPanel(ctx) {
  const {target, compare, detailed} = chartOptions(ctx);
  const data = ctx.metrics;
  const noData = !data || ctx.state.settings.source === 'imported' && !ctx.coverage?.count;
  const legend = detailed ? `<div class="chart-legend">
    <span><i class="legend-line"></i> بازهٔ فعلی</span>
    <button type="button" data-action="compare" aria-pressed="${compare}"><i class="legend-line dashed"></i> بازهٔ قبلی</button>
    ${target ? '<span><i class="legend-line goal"></i> هدف روزانه</span>' : ''}
  </div>` : '';
  const dateIndex = data ? ctx.chartFocus ?? data.dates.length - 1 : 0;
  const chartLink = detailed
    ? iconAction('جدول داده‌های نمودار','data-action="chart-table"','list')
    : '<a class="text-link" href="#analytics">جزئیات آمار</a>';
  return `<section class="${detailed ? 'panel' : 'overview-section'} activity-panel">
    ${panelHead('روند کاربران فعال', detailed ? 'افراد یکتا بر اساس کنش‌های منتخب' : dateSpan(ctx), chartLink)}
    ${ctx.analyticsError ? empty('دریافت آمار انجام نشد',ctx.analyticsError,'warning',action('تلاش دوباره','data-action="refresh-metrics"')) :
      ctx.loadingAnalytics ? '<div class="chart-loading" role="status">در حال دریافت آمار…</div>' :
      noData ? empty('هنوز داده‌ای ثبت نشده', ctx.ingestEnabled ? 'با ثبت نخستین کنش بازدیدکنندگان، آمار اینجا نمایش داده می‌شود.' : '', 'chart', action('وارد کردن داده','data-action="import"','upload')) :
      `<div class="chart-information">
        <span><small id="chart-day">${localDate(data.dates[dateIndex])}</small><strong id="chart-number">${fa(data.daily[dateIndex])}</strong></span>
        ${legend}
      </div>
      <div id="chart" class="chart">${activityChart(data,target,compare,ctx.chartFocus)}</div>`}
  </section>`;
}
function eventTable(rows, state, compactMode = false) {
  if (!rows.length) return empty('رویدادی پیدا نشد', 'فیلترها را تغییر دهید یا یک رویداد جدید ثبت کنید.', 'calendar');
  return `<div class="table-wrap"><table class="data-table event-table responsive-table ${compactMode ? 'compact-events' : ''}"><thead><tr>
    <th scope="col">رویداد</th><th scope="col">زمان برگزاری</th><th scope="col">محل برگزاری</th>${compactMode ? '' : '<th scope="col">وضعیت</th><th scope="col">منتخب</th>'}<th scope="col"><span class="sr-only">عملیات</span></th></tr></thead>
    <tbody>${rows.map(record => {
      const venue = state.venues.find(item => item.id === record.venueId)?.title || '';
      return `<tr>
      <td><button class="record-link" type="button" data-action="edit" data-kind="events" data-id="${esc(record.id)}">
        <img src="${esc(safeImage(record.image))}" alt="" loading="lazy"><span><strong>${esc(record.title)}</strong><small>${esc(record.category)}</small><small class="mobile-record-meta">${localDate(record.date)}${venue ? ' · '+esc(venue) : ''}</small></span>
      </button></td>
      <td class="date-cell"><strong>${localDate(record.date)}</strong>${record.time ? `<small>${esc(record.time)}</small>` : ''}</td>
      <td>${esc(venue || '—')}</td>
      ${compactMode ? '' : `<td>${pill(record)}</td><td>${record.featured ? `<span class="featured-icon" title="منتخب">${icon('star',17)}</span>` : '—'}</td>`}
      <td class="table-action">${iconAction('ویرایش '+record.title,`data-action="edit" data-kind="events" data-id="${esc(record.id)}"`,'edit','icon-button row-button')}</td>
    </tr>`; }).join('')}</tbody></table></div>`;
}
function weekend(ctx) {
  const { weekend: items, weekendFrom:first, weekendTo:last } = ctx.liveSummary.result ?? {};
  if (!items) return '';
  const maximum = Math.max(1,...items.map(row=>row.total));
  return `<section class="panel weekend-panel">
    ${panelHead('پوشش آخر هفته',localDate(first)+' تا '+localDate(last))}
    <div class="bars">${items.map(({category,total},i) => `<div class="bar-row"><span>${esc(category)}</span>
      <div class="bar-track"><i class="bar tone-${i % 5}" style="width:${total / maximum * 100}%"></i></div><strong>${fa(total)}</strong></div>`).join('')}</div>
    ${items.some(row=>row.total) ? '' : '<p class="panel-footnote">برای این دو روز رویداد منتشرشده‌ای در فهرست نیست.</p>'}
  </section>`;
}

export function overviewQueue(ctx) {
  const {counts={}} = ctx.liveSummary.result ?? {};
  const queue = signalRecords(ctx.state,ctx.today);
  const support = counts.openSupport > 0;
  const drafts = counts.events > counts.publishedEvents;
  return panelHead('نیازمند پیگیری', queue.length ? fa(queue.length)+' مورد در فضای کاری' : '',
    queue.length ? action('همهٔ موارد فضای کاری','data-action="queue"','','text-link') : '') +
    (support || drafts ? `<ul class="queue-list">
      ${support ? `<li><a class="queue-item" href="#tickets"><span class="queue-copy"><strong>درخواست‌های باز پشتیبانی</strong><small>${fa(counts.openSupport)} درخواست</small></span>${icon('chevron',16)}</a></li>` : ''}
      ${drafts ? `<li><button type="button" class="queue-item" data-action="event-drafts"><span class="queue-copy"><strong>پیش‌نویس رویدادها</strong><small>${fa(counts.events - counts.publishedEvents)} رویداد</small></span>${icon('chevron',16)}</button></li>` : ''}
    </ul>` : '') + (queue.length || (!support && !drafts) ? pendingList(queue,3) : '');
}

export function upcomingEvents({result,error}) {
  if (error) return empty('دریافت رویدادها انجام نشد',error.message,'warning',action('تلاش دوباره','data-action="refresh-summary"'));
  if (!result) return '<p class="chart-loading" role="status">در حال دریافت رویدادها…</p>';
  return result.upcoming?.length ? liveTable('events',result.upcoming.slice(0,4),true)
    : empty('رویداد پیش رو ثبت نشده است','','calendar');
}

export function overview(ctx) {
  return `
    <div class="page-title overview-title">
      <div><h1>نمای کلی</h1><p>${localDate(ctx.today,{weekday:'long',year:'numeric'})}</p></div>
      <a class="button primary" href="/fast/events/new">رویداد جدید</a>
    </div>
    <section class="overview-metrics" aria-label="خلاصهٔ فعالیت">
      ${ctx.state.settings.source === 'demo' ? '<p class="overview-data-note">آمار نمونه</p>' : ''}
      ${statRow(ctx)}
    </section>
    <div class="overview-grid">
      <section class="overview-section queue-panel" id="overview-queue">${overviewQueue(ctx)}</section>
      ${chartPanel(ctx)}
    </div>
    <section class="overview-section upcoming-section">
      ${panelHead('رویدادهای پیش رو','','<a class="text-link" href="#events">همهٔ رویدادها</a>')}
      <div id="upcoming-events" aria-live="polite">${upcomingEvents(ctx.liveSummary)}</div>
    </section>
    <details class="panel live-sources">
      <summary>داده‌های هم‌قدم</summary>
      <div id="live-summary" aria-live="polite">${liveSummary(ctx.liveSummary)}</div>
    </details>`;
}
function analyticsBreakdown(ctx) {
  const {metrics: data} = ctx;
  if (!data || ctx.state.settings.source === 'imported' && !ctx.coverage?.count) return '';
  const funnelLabels = ['بازدید لندینگ','ورود به کشف','بازدید جزئیات','اقدام برای شرکت'];
  const activityKeys = ['event_saved', 'directions_clicked', 'booking_started', 'booking_confirmed', 'attendance_confirmed'];
  const maxChannel = Math.max(1,...data.channels.map(row=>row.total));
  return `<div class="equal-grid">
    <section class="panel">${panelHead('مسیر کشف تا اقدام','افراد یکتا که مراحل را به‌ترتیب طی کرده‌اند')}
      <div class="bars">${funnelLabels.map((label,i) => `<div class="funnel-row">
        <div><span>${label}</span><strong>${fa(data.funnel[i])} <small>${pct(data.funnel[0] ? data.funnel[i] / data.funnel[0] * 100 : 0)}</small></strong></div>
        <div class="bar-track"><i class="bar tone-${i}" style="width:${data.funnel[0] ? data.funnel[i]/data.funnel[0]*100 : 0}%"></i></div></div>`).join('')}</div>
    </section>
    <section class="panel">${panelHead('کانال‌های جذب','افراد فعال هر کانال در این بازه')}
      <div class="bars">${data.channels.length ? data.channels.map(({key,total}, i) => `<div class="bar-row"><span>${esc(channels[key] ?? key)}</span><div class="bar-track"><i class="bar tone-${i%5}" style="width:${total / maxChannel * 100}%"></i></div><strong>${fa(total)}</strong></div>`).join('') : '<p class="panel-footnote">کانالی ثبت نشده است.</p>'}</div>
    </section>
    <section class="panel">${panelHead('بازگشت کاربران تازه','برگشت در روز دقیق پس از ثبت‌نام')}
      <div class="detail-list">${data.retention.map(row => `<div><span>بازگشت روز ${fa(row.days)}</span><strong>${row.cohort ? pct(row.returned/row.cohort*100) : '—'} <small>${fa(row.returned)} از ${fa(row.cohort)}</small></strong></div>`).join('')}
      <div><span>کاربران فعال یکتا در بازه</span><strong>${fa(data.activePeriod)}</strong></div></div>
    </section>
    <section class="panel">${panelHead('کنش‌های رویداد','تعداد افراد یکتا به تفکیک کنش')}
      <div class="detail-list">${activityKeys.map(key=>`<div><span>${trackedEventLabels[key]}</span><strong>${fa(data.actions[key] || 0)}</strong></div>`).join('')}</div>
    </section>
    <section class="panel full">${panelHead('جست‌وجوهای بی‌نتیجه','تعداد افراد یکتا و عبارت‌های فایل واردشده')}
      <div class="detail-list"><div><span>افراد با جست‌وجوی بی‌نتیجه</span><strong>${fa(data.actions.search_no_results || 0)}</strong></div></div>
      ${data.queries.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>عبارت جست‌وجو</th><th>تعداد</th></tr></thead><tbody>${data.queries.map(row=>`<tr><td>${esc(row.term)}</td><td>${fa(row.total)}</td></tr>`).join('')}</tbody></table></div>` : ''}
    </section>
  </div>`;
}
function titleBar(route, trailing = '') {
  return `<div class="page-title"><div><h1>${routes[route].title}</h1><p>${routes[route].description}</p></div>${trailing ? `<div class="toolbar">${trailing}</div>` : ''}</div>`;
}
export function analyticsHistory(ctx) {
  const {visits,historicalRequests,scans} = ctx.liveSummary.result?.counts ?? {};
  const visitNotes = [
    typeof visits === 'number' ? `${fa(visits)} بازدید مرورگر` : '',
    typeof historicalRequests === 'number' ? `${fa(historicalRequests)} درخواست صفحه در گزارش سرور` : ''
  ].filter(Boolean).join(' · ');
  return `<a class="button" href="#visits">سابقهٔ بازدید</a>
    ${visitNotes ? `<span class="history-link-note">${visitNotes}</span>` : ''}
    <a class="button" href="#scans">سابقهٔ اسکن بلیت</a>
    ${typeof scans === 'number' ? `<span class="history-link-note">${fa(scans)} ثبت ورود</span>` : ''}`;
}
export function analytics(ctx) {
  const timeInfo = ctx.state.settings.source === 'demo' ? '' :
    ctx.coverage?.first && ctx.coverage?.last && ctx.coverage.first !== ctx.coverage.last
      ? 'داده‌های ثبت‌شده از ' + localDate(ctx.coverage.first,{year:'numeric'}) + ' تا ' + localDate(ctx.coverage.last,{year:'numeric'})
      : ctx.coverage?.last ? 'آخرین روز ثبت داده ' + localDate(ctx.coverage.last) : 'هنوز داده‌ای دریافت نشده است.';
  return titleBar('analytics',action('خروجی CSV','data-action="export-metrics"','download') + action('وارد کردن داده','data-action="import"','','button primary')) +
    `<div class="section-toolbar"><div class="range-info">${sourcePill(ctx)}<span>${esc(timeInfo)}</span></div><div class="toolbar"><span class="date-range-label">${dateSpan(ctx)}</span>${rangePicker(ctx)}</div></div>` +
    statRow(ctx,true) + dailyPanel(ctx) + chartPanel(ctx) + analyticsBreakdown(ctx) + `<div id="live-weekend">${weekend(ctx)}</div>
      <div class="toolbar history-links" id="analytics-history">${analyticsHistory(ctx)}</div>`;
}

export function recordsFor(ctx, kind) {
  const filter = ctx.filters[kind] ?? {};
  const q = (filter.search ?? '').trim().toLocaleLowerCase('fa');
  return ctx.state[kind].filter(record => {
    const values = [record.title,record.category,record.address,record.neighborhood,record.slug,record.contact,record.handle,record.externalId,record.notes];
    return (!q || values.some(value => value?.toLocaleLowerCase('fa').includes(q))) &&
      (!filter.status || eventEffectiveStatus(record) === filter.status) &&
      (!filter.category || record.category === filter.category);
  }).sort((a,b) => kind === 'events' ?
    Number((b.ends || b.date) >= ctx.today) - Number((a.ends || a.date) >= ctx.today) ||
      ((a.ends || a.date) >= ctx.today ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)) :
    kind === 'content' || kind === 'tickets' ? (b.date || '').localeCompare(a.date || '') : a.title.localeCompare(b.title,'fa'));
}
function tableControls(ctx, kind) {
  const filter = ctx.filters[kind] ?? {};
  return `<div class="table-controls">
    <label class="search-box">${icon('search',19)}<span class="sr-only">جست‌وجو در فهرست</span><input data-filter-input="search" value="${esc(filter.search || '')}" placeholder="جست‌وجو در فهرست…"></label>
    <label class="select-filter">${icon('filter',17)}<span class="sr-only">فیلتر وضعیت</span><select data-filter-input="status"><option value="">همهٔ وضعیت‌ها</option>${recordStatuses[kind].map(status => `<option value="${status}" ${filter.status === status ? 'selected' : ''}>${statusLabels[status]}</option>`).join('')}</select></label>
    ${kind === 'events' ? `<label class="select-filter"><span class="sr-only">فیلتر موضوع</span><select data-filter-input="category"><option value="">همهٔ موضوع‌ها</option>${ctx.categories.map(category => `<option ${filter.category===category?'selected':''}>${esc(category)}</option>`).join('')}</select></label>
      <div class="segmented view-switch" aria-label="نمای رویدادها"><button type="button" class="segment" data-action="event-view" data-view="list" aria-label="نمای فهرست" aria-pressed="${ctx.eventView === 'list'}">${icon('list',19)}</button><button type="button" class="segment" data-action="event-view" data-view="calendar" aria-label="نمای تقویم" aria-pressed="${ctx.eventView === 'calendar'}">${icon('calendar',19)}</button></div>` : ''}
  </div>`;
}
function eventCalendar(ctx, rows) {
  const start = ctx.calendarStart;
  return `<section class="event-calendar" aria-label="تقویم هفتگی">
    <div class="calendar-controls">${action('هفتهٔ قبل','data-action="calendar" data-offset="-7"','','text-link')}${action('این هفته','data-action="calendar" data-offset="0"','','text-link')}
      <strong>${localDate(start)} تا ${localDate(shiftDay(start,6))}</strong>${action('هفتهٔ بعد','data-action="calendar" data-offset="7"','','text-link')}</div>
    <div class="calendar-days">${Array.from({length:7},(_,i) => {
      const key = shiftDay(start,i);
      const visible = rows.filter(row => row.date <= key && (row.ends || row.date) >= key);
      return `<div class="calendar-day ${key === ctx.today ? 'current' : ''}">
        <time datetime="${key}">${localDate(key,{weekday:'long'})}</time>
        ${visible.map(row=>`<button type="button" class="calendar-item" data-action="edit" data-kind="events" data-id="${esc(row.id)}"><strong>${esc(row.title)}</strong><small>${esc(row.time || statusLabels[row.status])}</small></button>`).join('')}
        ${visible.length ? '' : '<small class="calendar-empty">بدون رویداد</small>'}</div>`;
    }).join('')}</div>
  </section>`;
}
const headingColumns = {
  hosts: ['برگزارکننده','تماس','تعداد رویداد','وضعیت'],
  venues: ['مکان','محله','نشانی','وضعیت'],
  content: ['مطلب','نویسنده','تاریخ','وضعیت'],
  users: ['کاربر','شناسهٔ وب‌اپ','تاریخ ثبت','وضعیت'],
  tickets: ['درخواست','اولویت','تاریخ','وضعیت']
};
function recordTable(kind, rows, state) {
  if (!rows.length) return empty('رکوردی پیدا نشد','فیلتر را تغییر دهید یا یک رکورد جدید ثبت کنید.',routes[kind].icon);
  const field = (row) => {
    if (kind === 'hosts') return [row.handle || row.contact || '—', fa(state.events.filter(event => event.hostId === row.id).length), ''];
    if (kind === 'venues') return [row.neighborhood || '—',row.address || '—', ''];
    if (kind === 'content') return [row.author || 'تحریریهٔ هم‌قدم',localDate(row.date),row.category];
    if (kind === 'users') return [row.externalId || '—',localDate(row.joined),''];
    return [row.priority === 'high' ? 'فوری' : 'عادی', localDate(row.date), state.users.find(user => user.id === row.userId)?.title ?? ''];
  };
  return `<div class="table-wrap"><table class="data-table responsive-table"><thead><tr>${headingColumns[kind].map(label=>`<th scope="col">${label}</th>`).join('')}<th scope="col"><span class="sr-only">عملیات</span></th></tr></thead>
    <tbody>${rows.map(row=>{
      const [a,b,meta] = field(row);
      return `<tr><td><button type="button" class="record-link" data-action="edit" data-kind="${kind}" data-id="${esc(row.id)}">
          ${kind==='content' ? `<img src="${esc(safeImage(row.image))}" alt="" loading="lazy">` : ''}
          <span><strong>${esc(row.title)}</strong>${meta ? `<small>${esc(meta)}</small>` : ''}<small class="mobile-record-meta"><bdi>${esc(a)}</bdi>${b==='—'?'':' · '+esc(b)}</small></span></button></td>
        <td><bdi>${esc(a)}</bdi></td><td>${esc(b)}</td><td>${pill(row)}</td>
        <td class="table-action">${iconAction('ویرایش '+row.title,`data-action="edit" data-kind="${kind}" data-id="${esc(row.id)}"`,'edit','icon-button row-button')}</td></tr>`;
    }).join('')}</tbody></table></div>`;
}
export function listBody(ctx) {
  const kind = ctx.route;
  const rows = recordsFor(ctx,kind);
  if (kind === 'events' && ctx.eventView === 'calendar') return eventCalendar(ctx,rows);
  const size = 20;
  const count = Math.max(1,Math.ceil(rows.length/size));
  const page = Math.max(1,Math.min(count,ctx.pages[kind] ?? 1));
  const sliced = rows.slice((page-1)*size,page*size);
  return (kind === 'events' ? eventTable(sliced,ctx.state) : recordTable(kind,sliced,ctx.state)) +
    `<div class="table-footer"><span>${fa(rows.length)} ${recordLabels[kind]}</span>${count>1 ? `<div class="toolbar">
      <button class="button" data-action="page" data-page="${page-1}" type="button" ${page===1?'disabled':''}>قبل</button>
      <span>صفحهٔ ${fa(page)} از ${fa(count)}</span><button class="button" data-action="page" data-page="${page+1}" type="button" ${page===count?'disabled':''}>بعد</button>
    </div>` : ''}</div>`;
}
export function records(ctx) {
  const {route} = ctx;
  const switcher = Object.hasOwn(recordLabels,route) ? workspaceSwitch(ctx.workspace) : '';
  const related = liveSections[route].related;
  const relatedLink = related ? `<a class="button" href="#${related}">${routes[related].title}</a>` : '';
  if (!ctx.workspace) {
    const list = ctx.liveLists[route] ?? {};
    const eventControls = route === 'events';
    const showStatus = eventControls;
    const newEvent = eventControls ? '<a class="button primary" href="/fast/events/new">رویداد جدید</a>' : '';
    return titleBar(route,switcher + action('خروجی CSV',`data-action="export-live" ${list.result?.restricted ? 'disabled' : ''}`,'download') + newEvent +
      `<span id="live-manager">${liveManager(ctx)}</span>`) + `<section class="panel records-panel">
      <div class="table-controls" id="live-controls" ${list.result?.restricted ? 'hidden' : ''}>
        <label class="search-box">${icon('search',19)}<span class="sr-only">جست‌وجو در فهرست</span>
          <input type="search" id="live-search" maxlength="120" value="${esc(list.query || '')}" placeholder="جست‌وجو در فهرست…">
        </label>
        ${showStatus ? `<label class="select-filter">${icon('filter',17)}<span class="sr-only">فیلتر وضعیت</span>
          <select data-live-filter="status"><option value="">همهٔ وضعیت‌ها</option>${['published','draft'].map(status => `<option value="${status}" ${list.status === status ? 'selected' : ''}>${liveStatusNames[status]}</option>`).join('')}</select></label>` : ''}
        ${eventControls ? `<label class="select-filter"><span class="sr-only">فیلتر دسته‌بندی</span>
          <select data-live-filter="category"><option value="">همهٔ موضوع‌ها</option>${ctx.categories.map(category => `<option ${list.category===category?'selected':''}>${esc(category)}</option>`).join('')}</select></label>
          <div class="segmented view-switch" role="group" aria-label="نمای رویدادها">
            <button type="button" class="segment" data-action="live-view" data-view="list" aria-label="نمای فهرست" aria-pressed="${!list.calendar}">${icon('list',19)}</button>
            <button type="button" class="segment" data-action="live-view" data-view="calendar" aria-label="نمای تقویم" aria-pressed="${!!list.calendar}">${icon('calendar',19)}</button>
          </div>` : ''}
      </div>
      <div id="live-results" aria-live="polite">${liveBody(route,list,list.calendar)}</div>
    </section>
    ${relatedLink ? `<div class="toolbar history-links">${relatedLink}</div>` : ''}`;
  }
  return titleBar(route,switcher + action('خروجی CSV','data-action="export-records"','download')+action(recordLabels[route]+' جدید',`data-action="create" data-kind="${route}"`,'','button primary')) +
    '<p class="workspace-note">تغییرات فضای کاری در سایت منتشر نمی‌شوند.</p>' +
    `<section class="panel records-panel">${tableControls(ctx,route)}<div id="record-results">${listBody(ctx)}</div></section>`;
}

export { weekend };
export function liveManager(ctx) {
  const result = ctx.liveLists[ctx.route]?.result;
  return liveManage(ctx.route,result,undefined,ctx.route === 'content' ? 'button primary' : 'button');
}

const actionsFa = {create:'ایجاد',update:'ویرایش',settings:'به‌روزرسانی تنظیمات',import:'ورود آمار'};
export function audit(ctx) {
  const rows = ctx.state.audit;
  return titleBar('audit',action('خروجی CSV','data-action="export-audit"','download'))+
    `<section class="panel">${rows.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>مورد</th><th>عملیات</th><th>مسئول</th><th>زمان</th></tr></thead><tbody>
      ${rows.map(entry => `<tr><td>${entry.recordId ? `<button class="text-link" type="button" data-action="edit" data-kind="${esc(entry.kind)}" data-id="${esc(entry.recordId)}">${esc(entry.title)}</button>` : esc(entry.title)}</td>
      <td>${esc(actionsFa[entry.action] ?? statusLabels[entry.action] ?? entry.action)}</td><td><bdi>${esc(entry.actor)}</bdi></td><td>${localDate(entry.time,{hour:'2-digit',minute:'2-digit'})}</td></tr>`).join('')}</tbody></table></div>` :
      empty('تغییری ثبت نشده','پس از اولین ذخیره یا ورود آمار، سابقه اینجا دیده می‌شود.','history')}</section>`;
}
export function settings(ctx) {
  const data = ctx.state.settings;
  return titleBar('settings') + `<div class="settings-grid">
    <section class="panel settings-panel">${panelHead('کاربران فعال روزانه','تعریف DAU و هدف روزانهٔ تیم')}
      <form id="settings-form" class="settings-form">
        <label class="check-row"><input type="checkbox" name="targetEnabled" ${data.targetEnabled ? 'checked' : ''}> نمایش خط هدف روزانه روی نمودار</label>
        <label class="field"><span>هدف کاربران فعال در روز</span><input type="number" dir="ltr" name="target" min="1" max="10000000" value="${data.target}" required></label>
        <div class="field"><span>کنش‌هایی که کاربر را فعال می‌کنند</span><small>هر نفر در هر روز تهران یک‌بار شمرده می‌شود.</small>
          <div class="check-list">${[...activeEvents].map(key => `<label class="check-row"><input name="tracked" type="checkbox" value="${key}" ${data.tracked.includes(key) ? 'checked' : ''}>${trackedEventLabels[key]}</label>`).join('')}</div></div>
        <label class="field"><span>منبع آمار پیش‌فرض</span><select name="source"><option value="demo" ${data.source==='demo'?'selected':''}>دادهٔ نمونه</option><option value="imported" ${data.source==='imported'?'selected':''}>دادهٔ ثبت‌شده</option></select></label>
        <div class="form-error" id="settings-error" role="alert"></div>
        <div class="form-actions"><button type="submit" class="button primary">ذخیرهٔ تنظیمات</button></div>
      </form>
    </section>
    <div class="settings-side">
      <section class="panel">${panelHead('اتصال داده','آمار سایت')}
        <div class="settings-explainer"><p>${ctx.ingestEnabled ? 'دریافت خودکار آمار سایت فعال است.' : 'برای شروع، فایل رویدادهای تحلیلی را وارد کنید.'}</p><div class="toolbar">${action('وارد کردن داده','data-action="import"','upload')}${action('تعریف شاخص‌ها','data-action="definitions"','info')}</div></div>
      </section>
      <section class="panel">${panelHead('دسترسی پنل','نشست مدیریت هم‌قدم')}
        <div class="settings-explainer"><strong class="small-actor"><bdi>${esc(ctx.actor.name)}</bdi></strong></div>
      </section>
      <section class="panel">${panelHead('خروجی کاتالوگ فضای کاری','رویدادها و مطالب منتشرشده در فضای کاری')}
        <div class="settings-explainer"><p>خروجی JSON را برای بررسی یا انتقال به سیستم انتشار هم‌قدم دریافت کنید.</p>${action('دریافت کاتالوگ JSON','data-action="export-catalog"','download')}</div>
      </section>
    </div>
  </div>`;
}
