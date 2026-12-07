import { channels, shiftDay, statusLabels, trackedEventLabels, activeEvents } from './model.js';
import { delta } from './metrics.js';
import { action, activityChart, brandMark, diffPill, empty, esc, fa, icon, iconAction, localDate, panelHead, pct } from './ui.js';
import { liveBody, liveManage, liveSections, liveStatusNames, liveSummary, liveTable } from './live.js';
import { dailyPanel } from './daily.js';

export const routes = {
  overview: {title:'نمای کلی', icon:'home'},
  ...liveSections,
  analytics: {title:'آمار و تحلیل', icon:'chart', description:'آمار واقعی کاربران، ثبت‌نام‌ها، بازدیدها و عملکرد کشف رویداد.'},
  audit: {title:'تاریخچهٔ تغییرات', icon:'history', description:'زمان، مسئول و نتیجهٔ تغییرات ثبت‌شده در پنل.'},
  settings: {title:'تنظیمات', icon:'settings', description:'هدف فعالیت، تعریف شاخص‌ها و تنظیمات پنل مدیریت.'}
};
const primaryNav = ['overview','events','content','users','analytics'];
const mobileNav = ['overview','events','content','analytics'];
const secondaryNav = ['tickets','categories','hosts','bookings','scans','visits','venues','payments','pages','audit','settings'];

function navLink(name, current, mobile = false) {
  const page = routes[name];
  return `<a href="#${name}" class="nav-link" ${current === name ? 'aria-current="page"' : ''}>
    ${mobile ? icon(page.icon, 24) : ''}<span>${page.title}</span></a>`;
}

export function sectionLinks(route, caps = {}) {
  return `<nav class="section-links" aria-label="همهٔ بخش‌های پنل">
    ${[...primaryNav,...secondaryNav].map(name => `<a href="#${name}" ${route === name ? 'aria-current="page"' : ''}>
      ${icon(routes[name].icon,19)}<span>${routes[name].title}</span></a>`).join('')}
  </nav>
  <div class="section-links-foot">
    ${action('حساب کاربری','data-action="account"','user','button subtle')}
    <a class="button subtle" href="/studio/" target="_blank" rel="noopener noreferrer">استودیوی پوستر رویداد</a>
    ${caps.canEditFast ? '<a class="button subtle" href="/fast">مدیریت پیشرفتهٔ رویدادها</a>' : ''}
    <a class="button subtle" href="https://scan.hmghadam.app/admin" target="_blank" rel="noopener noreferrer">اسکنر و بلیت‌های ورود</a>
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

function rangePicker(ctx) {
  return `<div class="segmented range" aria-label="بازهٔ آماری">${[7,14,30].map(days => `<button type="button" class="segment" data-action="range" data-days="${days}" aria-pressed="${ctx.range === days}">${fa(days)} روز</button>`).join('')}</div>`;
}
function dateSpan(ctx) {
  return localDate(shiftDay(ctx.today,1 - ctx.range)) + ' تا ' + localDate(ctx.today);
}
function statCard({label, value, note, difference = null, href = ''}) {
  const inner = `<dt>${esc(label)}</dt>
    <dd><strong class="stat-value">${value == null ? '—' : fa(value)}</strong>
      <span class="stat-note">${difference === null ? '' : diffPill(difference)}${esc(note)}</span>
    </dd>`;
  return href ? `<a class="stat stat-link" href="${href}">${inner}</a>` : `<div class="stat">${inner}</div>`;
}

export function overviewStats(ctx) {
  const counts = ctx.liveSummary.result?.counts;
  const real = ctx.real;
  const metrics = ctx.metrics;
  const activeToday = metrics?.today ?? null;
  const new7d = counts?.newUsers7d;
  const drafts = counts ? Math.max(0, counts.events - counts.publishedEvents) : 0;
  return `<dl class="stats overview-stats" aria-label="شاخص‌های کلیدی هم‌قدم">${[
    {
      label: 'کل کاربران ثبت‌نام‌شده',
      value: counts?.users ?? real?.totalUsers ?? null,
      note: typeof new7d === 'number' ? `${fa(new7d)} ثبت‌نام در ۷ روز اخیر` : 'حساب‌های واقعی سایت',
      href: '#users'
    },
    {
      label: 'رویدادهای منتشرشده',
      value: counts?.publishedEvents ?? real?.publishedEvents ?? null,
      note: counts ? `از ${fa(counts.events)} رویداد${drafts ? ` (${fa(drafts)} پیش‌نویس)` : ''}` : 'وب‌اپ هم‌قدم',
      href: '#events'
    },
    {
      label: 'بلیت‌ها و ورود ثبت‌شده',
      value: counts?.bookings ?? real?.totalBookings ?? null,
      note: typeof counts?.scans === 'number' ? `${fa(counts.scans)} اسکن تأییدشده` : 'رزرو و بلیت ورود',
      href: '#bookings'
    },
    {
      label: 'بازدیدکنندگان فعال امروز',
      value: ctx.loadingAnalytics ? null : activeToday,
      note: real ? `${fa(real.viewsInPeriod)} بازدید در ${fa(ctx.range)} روز اخیر` : 'از نیمه‌شب به وقت تهران',
      href: '#analytics'
    }
  ].map(statCard).join('')}</dl>`;
}

function analyticsStatRow(ctx) {
  const {metrics: data, real} = ctx;
  const loading = ctx.loadingAnalytics || Boolean(ctx.analyticsError);
  const diff = (a, b) => !loading && a != null && b != null ? delta(a, b) : null;
  return `<dl class="stats overview-stats" aria-label="شاخص‌های آماری">${[
    {
      label: 'ثبت‌نام‌های جدید (واقعی)',
      value: loading ? null : real?.registrations ?? data?.registrations ?? null,
      note: `در ${fa(ctx.range)} روز · کل کاربران ${real ? fa(real.totalUsers) : '—'}`,
      difference: diff(real?.registrations, real?.registrationsPrevious)
    },
    {
      label: 'کاربران فعال امروز',
      value: loading ? null : data?.today ?? null,
      note: 'نسبت به دیروز (بازدید و کنش)',
      difference: diff(data?.today, data?.yesterday)
    },
    {
      label: 'بازدید و درخواست صفحه',
      value: loading ? null : real?.viewsInPeriod ?? null,
      note: `${fa(ctx.range)} روز گذشته (مرورگر + سرور)`,
      difference: null
    },
    {
      label: 'اسکن و ورود تأییدشده',
      value: loading ? null : real?.scansInPeriod ?? null,
      note: `در ${fa(ctx.range)} روز · کل ${real ? fa(real.totalScans) : '—'}`,
      difference: diff(real?.scansInPeriod, real?.scansPrevious)
    }
  ].map(statCard).join('')}</dl>`;
}

export function activeChartSeries(ctx) {
  const metric = ctx.chartMetric || 'active';
  const metrics = ctx.metrics;
  const real = ctx.real;
  if (metric === 'registrations' && real) {
    return {
      title: 'روند ثبت‌نام کاربران (واقعی)',
      subtitle: 'تعداد کاربران جدید ثبت‌نام‌شده در پایگاه داده به تفکیک روز تهران',
      dates: real.dates,
      oldDates: metrics?.oldDates ?? real.dates,
      daily: real.dailyRegistrations,
      previous: real.previousRegistrations,
      allowTarget: false,
      hasData: true
    };
  }
  if (metric === 'views' && real) {
    return {
      title: 'روند بازدید و درخواست صفحات',
      subtitle: 'مجموع بازدیدهای ثبت‌شدهٔ مرورگر و درخواست‌های صفحات سایت در گزارش سرور',
      dates: real.dates,
      oldDates: metrics?.oldDates ?? real.dates,
      daily: real.dailyViews,
      previous: real.dailyViews.map(() => 0),
      allowTarget: false,
      hasData: true
    };
  }
  return {
    title: 'روند بازدیدکنندگان فعال',
    subtitle: 'افراد یکتا بر اساس بازدید و کنش‌های منتخب مرورگر',
    dates: metrics?.dates ?? [],
    oldDates: metrics?.oldDates ?? [],
    daily: metrics?.daily ?? [],
    previous: metrics?.previous ?? [],
    allowTarget: true,
    hasData: Boolean(metrics && ctx.coverage?.count)
  };
}

export function chartOptions(ctx) {
  const detailed = ctx.route === 'analytics';
  const series = activeChartSeries(ctx);
  return {
    target: detailed && series.allowTarget && ctx.state.settings.targetEnabled ? ctx.state.settings.target : 0,
    compare: detailed && ctx.compare && ctx.chartMetric !== 'views',
    detailed
  };
}

function chartPanel(ctx) {
  const {target, compare, detailed} = chartOptions(ctx);
  const series = activeChartSeries(ctx);
  const metricSwitch = detailed ? `<div class="segmented" role="group" aria-label="شاخص نمودار">
    <button type="button" class="segment" data-action="chart-metric" data-metric="registrations" aria-pressed="${ctx.chartMetric === 'registrations'}">ثبت‌نام‌ها</button>
    <button type="button" class="segment" data-action="chart-metric" data-metric="views" aria-pressed="${ctx.chartMetric === 'views'}">بازدیدها</button>
    <button type="button" class="segment" data-action="chart-metric" data-metric="active" aria-pressed="${ctx.chartMetric === 'active'}">افراد فعال</button>
  </div>` : '';
  const legend = detailed ? `<div class="chart-legend">
    <span><i class="legend-line"></i> بازهٔ فعلی</span>
    ${ctx.chartMetric !== 'views' ? `<button type="button" data-action="compare" aria-pressed="${compare}"><i class="legend-line dashed"></i> بازهٔ قبلی</button>` : ''}
    ${target ? '<span><i class="legend-line goal"></i> هدف روزانه</span>' : ''}
  </div>` : '';
  const dateIndex = series.dates.length ? (ctx.chartFocus ?? series.dates.length - 1) : 0;
  const chartLink = detailed
    ? `<div class="toolbar">${metricSwitch}${iconAction('جدول داده‌های نمودار','data-action="chart-table"','list')}</div>`
    : '<a class="text-link" href="#analytics">آمار کامل</a>';
  return `<section class="${detailed ? 'panel' : 'overview-section'} activity-panel">
    ${panelHead(series.title, detailed ? series.subtitle : dateSpan(ctx), chartLink)}
    ${ctx.analyticsError ? empty('دریافت آمار انجام نشد',ctx.analyticsError,'warning',action('تلاش دوباره','data-action="refresh-metrics"')) :
      ctx.loadingAnalytics ? '<div class="chart-loading" role="status">در حال دریافت آمار…</div>' :
      !series.hasData ? empty('هنوز داده‌ای در این بخش ثبت نشده', 'می‌توانید نمای «ثبت‌نام‌ها» یا «بازدیدها» را ببینید یا دادهٔ تحلیلی وارد کنید.', 'chart', action('وارد کردن داده','data-action="import"','upload')) :
      `<div class="chart-information">
        <span><small id="chart-day">${localDate(series.dates[dateIndex])}</small><strong id="chart-number">${fa(series.daily[dateIndex])}</strong></span>
        ${legend}
      </div>
      <div id="chart" class="chart">${activityChart(series,target,compare,ctx.chartFocus)}</div>`}
  </section>`;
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
  const summary = ctx.liveSummary.result;
  if (ctx.liveSummary.error) {
    return panelHead('نیازمند پیگیری') + empty('دریافت موارد پیگیری انجام نشد', ctx.liveSummary.error.message, 'warning', action('تلاش دوباره','data-action="refresh-summary"'));
  }
  if (!summary) {
    return panelHead('نیازمند پیگیری') + '<p class="chart-loading" role="status">در حال بررسی وضعیت سایت…</p>';
  }
  const { counts = {}, draftEvents = [], openSupportItems = [] } = summary;
  const items = [];
  if (counts.openSupport > 0) {
    items.push(`<li><a class="queue-item" href="#tickets"><span class="queue-copy"><strong>درخواست‌های باز پشتیبانی</strong><small>${fa(counts.openSupport)} پیام در انتظار پاسخ</small></span><span class="queue-urgent">پیگیری</span></a></li>`);
    for (const ticket of openSupportItems.slice(0, 2)) {
      items.push(`<li><button type="button" class="queue-item" data-action="live-edit" data-kind="tickets" data-id="${esc(ticket.id)}"><span class="queue-copy"><strong>${esc(ticket.title)}</strong><small>${esc(ticket.meta || 'پیام پشتیبانی')}</small></span>${icon('chevron',16)}</button></li>`);
    }
  }
  const draftCount = Math.max(0, (counts.events ?? 0) - (counts.publishedEvents ?? 0));
  if (draftCount > 0) {
    items.push(`<li><button type="button" class="queue-item" data-action="event-drafts"><span class="queue-copy"><strong>رویدادهای پیش‌نویس</strong><small>${fa(draftCount)} رویداد منتشرنشده</small></span>${icon('chevron',16)}</button></li>`);
    for (const ev of draftEvents.slice(0, 2)) {
      if (ctx.capabilities?.canManageSite) {
        items.push(`<li><button type="button" class="queue-item" data-action="live-edit" data-kind="events" data-id="${esc(ev.id)}"><span class="queue-copy"><strong>${esc(ev.title)}</strong><small>پیش‌نویس · ${esc(ev.category || '')}</small></span>${icon('edit',16)}</button></li>`);
      }
    }
  }
  if (counts.blogDrafts > 0) {
    items.push(`<li><button type="button" class="queue-item" data-action="blog-drafts"><span class="queue-copy"><strong>پیش‌نویس‌های مجله</strong><small>${fa(counts.blogDrafts)} مطلب آمادهٔ تکمیل یا انتشار</small></span>${icon('chevron',16)}</button></li>`);
  }
  return panelHead('نیازمند پیگیری', items.length ? 'موارد واقعی در انتظار اقدام روی سایت' : '') +
    (items.length ? `<ul class="queue-list">${items.slice(0, 6).join('')}</ul>` : '<p class="quiet-empty">همهٔ بخش‌ها مرتب هستند؛ موردی در صف پیگیری نیست.</p>');
}

export function upcomingEvents(ctx) {
  const {result,error} = ctx.liveSummary;
  if (error) return empty('دریافت رویدادها انجام نشد',error.message,'warning',action('تلاش دوباره','data-action="refresh-summary"'));
  if (!result) return '<p class="chart-loading" role="status">در حال دریافت رویدادها…</p>';
  return result.upcoming?.length ? liveTable('events',result.upcoming.slice(0,5),true,ctx.capabilities)
    : empty('رویداد پیش رو ثبت نشده است','','calendar');
}

export function overview(ctx) {
  const newEventBtn = ctx.capabilities?.canManageSite
    ? action('رویداد جدید','data-action="live-create" data-kind="events"','plus','button primary')
    : '';
  return `
    <div class="page-title overview-title">
      <div><h1>نمای کلی</h1><p>${localDate(ctx.today,{weekday:'long',year:'numeric'})}</p></div>
      <div class="toolbar">
        ${ctx.capabilities?.canManageSite ? action('مطلب مجله جدید','data-action="live-create" data-kind="content"','book','button') : ''}
        ${newEventBtn}
      </div>
    </div>
    <section class="overview-metrics" id="overview-stats" aria-label="خلاصهٔ فعالیت">${overviewStats(ctx)}</section>
    <div class="overview-grid">
      <section class="overview-section queue-panel" id="overview-queue">${overviewQueue(ctx)}</section>
      ${chartPanel(ctx)}
    </div>
    <section class="overview-section upcoming-section">
      ${panelHead('رویدادهای پیش رو','','<a class="text-link" href="#events">مدیریت همهٔ رویدادها</a>')}
      <div id="upcoming-events" aria-live="polite">${upcomingEvents(ctx)}</div>
    </section>
    <section class="panel live-sources-panel">
      ${panelHead('بخش‌های هم‌قدم','آمار زندهٔ پایگاه داده و دسترسی سریع به همهٔ بخش‌ها')}
      <div id="live-summary" aria-live="polite">${liveSummary(ctx.liveSummary)}</div>
    </section>`;
}

function analyticsBreakdown(ctx) {
  const {metrics: data, real} = ctx;
  if (!data) return '';
  const funnelLabels = ['بازدید لندینگ','ورود به کشف','بازدید جزئیات','اقدام برای شرکت'];
  const activityKeys = ['landing_view', 'journal_view', 'discovery_view', 'event_view', 'event_saved', 'directions_clicked', 'booking_started', 'booking_confirmed', 'attendance_confirmed'];
  const maxChannel = Math.max(1,...data.channels.map(row=>row.total));
  return `<div class="equal-grid">
    <section class="panel">${panelHead('مسیر کشف تا اقدام','افراد یکتا که مراحل را به‌ترتیب طی کرده‌اند')}
      <div class="bars">${funnelLabels.map((label,i) => `<div class="funnel-row">
        <div><span>${label}</span><strong>${fa(data.funnel[i])} <small>${pct(data.funnel[0] ? data.funnel[i] / data.funnel[0] * 100 : 0)}</small></strong></div>
        <div class="bar-track"><i class="bar tone-${i}" style="width:${data.funnel[0] ? data.funnel[i]/data.funnel[0]*100 : 0}%"></i></div></div>`).join('')}</div>
    </section>
    <section class="panel">${panelHead('کانال‌های جذب','افراد فعال هر کانال در این بازه')}
      <div class="bars">${data.channels.some(c => c.total > 0) ? data.channels.map(({key,total}, i) => `<div class="bar-row"><span>${esc(channels[key] ?? key)}</span><div class="bar-track"><i class="bar tone-${i%5}" style="width:${total / maxChannel * 100}%"></i></div><strong>${fa(total)}</strong></div>`).join('') : '<p class="panel-footnote">هنوز کانالی در این بازه ثبت نشده است.</p>'}</div>
    </section>
    <section class="panel">${panelHead('بازگشت کاربران و خلاصهٔ بازه','آمار واقعی کاربران و بازگشت')}
      <div class="detail-list">
        <div><span>کل کاربران سایت</span><strong>${real ? fa(real.totalUsers) : '—'}</strong></div>
        <div><span>ثبت‌نام امروز</span><strong>${real ? fa(real.todayRegistrations) : '—'}</strong></div>
        <div><span>افراد یکتای فعال در بازه</span><strong>${fa(data.activePeriod)}</strong></div>
        ${data.retention.map(row => `<div><span>بازگشت روز ${fa(row.days)}</span><strong>${row.cohort ? pct(row.returned/row.cohort*100) : '—'} <small>${fa(row.returned)} از ${fa(row.cohort)}</small></strong></div>`).join('')}
      </div>
    </section>
    <section class="panel">${panelHead('کنش‌ها و بازدیدهای ثبت‌شده','تعداد افراد یکتا به تفکیک کنش در بازهٔ انتخابی')}
      <div class="detail-list">${activityKeys.map(key=>`<div><span>${trackedEventLabels[key]}</span><strong>${fa(data.actions[key] || 0)}</strong></div>`).join('')}</div>
    </section>
    <section class="panel full">${panelHead('جست‌وجوهای بی‌نتیجه','تعداد افراد یکتا و عبارت‌های واردشده')}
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
  const timeInfo = ctx.coverage?.first && ctx.coverage?.last && ctx.coverage.first !== ctx.coverage.last
    ? 'داده‌های مرورگر از ' + localDate(ctx.coverage.first,{year:'numeric'}) + ' تا ' + localDate(ctx.coverage.last,{year:'numeric'})
    : ctx.coverage?.last ? 'آخرین روز ثبت دادهٔ مرورگر ' + localDate(ctx.coverage.last) : 'آمار مستقیم از پایگاه دادهٔ هم‌قدم';
  return titleBar('analytics',action('خروجی CSV','data-action="export-metrics"','download') + action('وارد کردن داده','data-action="import"','upload','button')) +
    `<div class="section-toolbar"><div class="range-info"><span class="source-label">دادهٔ زندهٔ سایت</span><span>${esc(timeInfo)}</span></div><div class="toolbar"><span class="date-range-label">${dateSpan(ctx)}</span>${rangePicker(ctx)}</div></div>` +
    analyticsStatRow(ctx) + dailyPanel(ctx) + chartPanel(ctx) + analyticsBreakdown(ctx) + `<div id="live-weekend">${weekend(ctx)}</div>
      <div class="toolbar history-links" id="analytics-history">${analyticsHistory(ctx)}</div>`;
}

const createButtons = {
  events: 'رویداد جدید',
  content: 'مطلب جدید',
  categories: 'دسته‌بندی جدید',
  hosts: 'برگزارکننده جدید'
};

const statusOptionsByRoute = {
  events: ['published','draft'],
  content: ['published','draft','scheduled'],
  tickets: ['new','in_progress','resolved']
};

export function records(ctx) {
  const {route} = ctx;
  const list = ctx.liveLists[route] ?? {};
  const caps = ctx.capabilities ?? {};
  const related = liveSections[route].related;
  const relatedLink = related ? `<a class="button" href="#${related}">${routes[related].title}</a>` : '';
  const createLabel = caps.canManageSite && Object.hasOwn(createButtons, route) ? createButtons[route] : '';
  const createBtn = createLabel ? action(createLabel, `data-action="live-create" data-kind="${route}"`, 'plus', 'button primary') : '';
  const statusOptions = statusOptionsByRoute[route];
  const eventControls = route === 'events';
  const searchPlaceholder = route === 'users' ? 'جست‌وجو با نام، شمارهٔ همراه یا شهر…'
    : route === 'content' ? 'جست‌وجو در عنوان، متن یا نامک…'
    : route === 'events' ? 'جست‌وجو در نام رویداد، مکان، شهر یا موضوع…'
    : 'جست‌وجو در فهرست…';

  return titleBar(route,
    action('خروجی CSV',`data-action="export-live" ${list.result?.restricted ? 'disabled' : ''}`,'download') +
    `<span id="live-manager">${liveManager(ctx)}</span>` +
    createBtn
  ) + `<section class="panel records-panel">
    <div class="table-controls" id="live-controls" ${list.result?.restricted ? 'hidden' : ''}>
      <label class="search-box">${icon('search',19)}<span class="sr-only">جست‌وجو در فهرست</span>
        <input type="search" id="live-search" maxlength="120" value="${esc(list.query || '')}" placeholder="${searchPlaceholder}">
      </label>
      ${statusOptions ? `<label class="select-filter">${icon('filter',17)}<span class="sr-only">فیلتر وضعیت</span>
        <select data-live-filter="status"><option value="">همهٔ وضعیت‌ها</option>${statusOptions.map(status => `<option value="${status}" ${list.status === status ? 'selected' : ''}>${liveStatusNames[status]}</option>`).join('')}</select></label>` : ''}
      ${eventControls ? `<label class="select-filter"><span class="sr-only">فیلتر دسته‌بندی</span>
        <select data-live-filter="category"><option value="">همهٔ موضوع‌ها</option>${ctx.categories.map(category => `<option ${list.category===category?'selected':''}>${esc(category)}</option>`).join('')}</select></label>
        <div class="segmented view-switch" role="group" aria-label="نمای رویدادها">
          <button type="button" class="segment" data-action="live-view" data-view="list" aria-label="نمای فهرست" aria-pressed="${!list.calendar}">${icon('list',19)}</button>
          <button type="button" class="segment" data-action="live-view" data-view="calendar" aria-label="نمای تقویم" aria-pressed="${!!list.calendar}">${icon('calendar',19)}</button>
        </div>` : ''}
    </div>
    <div id="live-results" aria-live="polite">${liveBody(route,list,list.calendar,caps)}</div>
  </section>
  ${relatedLink ? `<div class="toolbar history-links">${relatedLink}</div>` : ''}`;
}

export { weekend };
export function liveManager(ctx) {
  const result = ctx.liveLists[ctx.route]?.result;
  return liveManage(ctx.route,result,undefined,'button');
}

const actionsFa = {create:'ایجاد',update:'ویرایش',delete:'حذف',settings:'به‌روزرسانی تنظیمات',import:'ورود آمار',new:'تازه',in_progress:'در حال پیگیری',resolved:'بسته‌شده'};
export function audit(ctx) {
  const rows = ctx.state.audit;
  return titleBar('audit',action('خروجی CSV','data-action="export-audit"','download'))+
    `<section class="panel">${rows.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>مورد</th><th>بخش</th><th>عملیات</th><th>مسئول</th><th>زمان</th></tr></thead><tbody>
      ${rows.map(entry => `<tr><td>${esc(entry.title)}</td>
      <td>${esc(routes[entry.kind]?.title ?? entry.kind)}</td>
      <td>${esc(actionsFa[entry.action] ?? statusLabels[entry.action] ?? entry.action)}</td><td><bdi>${esc(entry.actor)}</bdi></td><td>${localDate(entry.time,{year:'numeric',hour:'2-digit',minute:'2-digit'})}</td></tr>`).join('')}</tbody></table></div>` :
      empty('تغییری ثبت نشده','پس از اولین تغییر یا ورود آمار، سابقه اینجا دیده می‌شود.','history')}</section>`;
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
        <div class="form-error" id="settings-error" role="alert"></div>
        <div class="form-actions"><button type="submit" class="button primary">ذخیرهٔ تنظیمات</button></div>
      </form>
    </section>
    <div class="settings-side">
      <section class="panel">${panelHead('اتصال داده','آمار زندهٔ سایت')}
        <div class="settings-explainer"><p>${ctx.ingestEnabled ? 'دریافت خودکار آمار از صفحهٔ اصلی، مجله و وب‌اپ هم‌قدم فعال است.' : 'برای ثبت آمار مرورگر، توکن آمار را روی سرور فعال کنید یا فایل رویداد وارد کنید.'}</p><div class="toolbar">${action('وارد کردن داده','data-action="import"','upload')}${action('تعریف شاخص‌ها','data-action="definitions"','info')}</div></div>
      </section>
      <section class="panel">${panelHead('دسترسی پنل','نشست مدیریت هم‌قدم')}
        <div class="settings-explainer">
          <strong class="small-actor"><bdi>${esc(ctx.actor.name)}</bdi></strong>
          <p>${ctx.capabilities?.canManageSite ? 'دسترسی کامل مدیریت رویدادها، مجله، کاربران و پشتیبانی فعال است.' : 'دسترسی فقط‌خواندنی آمار و نمای کلی فعال است.'}</p>
        </div>
      </section>
    </div>
  </div>`;
}
