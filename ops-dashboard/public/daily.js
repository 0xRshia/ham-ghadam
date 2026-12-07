import { action, empty, esc, fa, iconAction, localDate } from './ui.js';

export function reportDate(day) {
  return localDate(day, {weekday:'long'});
}

export function dailyPanel(ctx) {
  const day = ctx.dailyDay || ctx.today;
  const controls = `<div class="daily-controls" role="group" aria-label="انتخاب روز گزارش">
    ${iconAction('روز قبل', 'data-action="shift-daily" data-offset="-1"', 'chevron')}
    <label class="daily-input">
      <span class="sr-only">تاریخ گزارش (میلادی)</span>
      <input id="daily-date-input" type="date" dir="ltr" value="${esc(day)}" max="${esc(ctx.today)}">
    </label>
    ${iconAction('روز بعد', `data-action="shift-daily" data-offset="1"${day >= ctx.today ? ' disabled' : ''}`, 'chevron')}
  </div>`;
  return `<section class="panel daily-panel" aria-labelledby="daily-heading">
    <div class="panel-head"><div><h2 id="daily-heading">آمار روزانه</h2>
      <p><time id="daily-date-heading" datetime="${esc(day)}">${esc(reportDate(day))}</time> · به وقت تهران</p>
    </div>${controls}</div>
    <div id="daily-content" aria-live="polite">${dailyContent(ctx)}</div>
  </section>`;
}

function dailyStat(label, value, description = '') {
  return `<div><dt>${esc(label)}</dt><dd>${Number.isSafeInteger(value) ? fa(value) : '—'}</dd>
    ${description ? `<dd class="daily-note">${esc(description)}</dd>` : ''}</div>`;
}

function reportPeriod(report) {
  if (!report) return 'گزارشی ثبت نشده است.';
  const source = report.source === 'meta' ? 'گزارش Meta Insights' : 'گزارش Insights · ثبت دستی';
  const dates = report.from && report.to
    ? report.from === report.to ? localDate(report.from) : `${localDate(report.from)} تا ${localDate(report.to)}`
    : 'بازه مشخص نشده';
  return `${source} · ${dates}`;
}

export function dailyContent(ctx) {
  if (ctx.dailyError) return empty('آمار روز دریافت نشد',ctx.dailyError,'warning',action('تلاش دوباره','data-action="refresh-daily"'));
  const stats = ctx.dailyStats;
  if (!stats) return '<div class="chart-loading" role="status">در حال دریافت آمار روزانه…</div>';
  const { archived, browser, acceptedScans, registrations } = stats;
  const instagramReport = stats.instagramReport ?? ctx.state.instagramReport;
  const instagramAction = action(ctx.state.instagramReport ? 'ویرایش گزارش اینستاگرام' : 'ثبت گزارش اینستاگرام',
    'data-action="edit-instagram"','edit','text-link');
  return `<dl class="daily-stats">
    ${dailyStat('اسکن تأییدشدهٔ بلیت',acceptedScans)}
    ${dailyStat('ثبت‌نام در سایت',registrations)}
    ${dailyStat('درخواست صفحه در گزارش سرور',archived ? archived.event + archived.journal : null,
      archived ? `رویدادها ${fa(archived.event)} · مجله ${fa(archived.journal)}` : 'گزارش تاریخی برای این روز موجود نیست.')}
    ${dailyStat('بازدیدهای ثبت‌شدهٔ مرورگر',browser?.views,browser ? '' : 'دادهٔ مرورگر برای این روز موجود نیست.')}
  </dl>
  <div class="daily-instagram">
    <div class="daily-instagram-heading"><h3>اینستاگرام</h3>${instagramAction}</div>
    <dl class="daily-stats">
      ${dailyStat('بازدیدکنندهٔ یکتای سایت از اینستاگرام',browser?.instagramVisitors,browser ? '' : 'دادهٔ مرورگر برای این روز موجود نیست.')}
      ${dailyStat('کلیک روی لینک بیو',instagramReport?.bioLinkTaps,reportPeriod(instagramReport))}
    </dl>
  </div>`;
}

export function instagramForm(report, today) {
  return `<form id="instagram-form">
    <p class="form-hint">تعداد کلیک روی لینک بیو را از بخش Insights وارد کنید. اگر تاریخ آغاز و پایان گزارش را دارید، هر دو را ثبت کنید.</p>
    <label class="field">تعداد کلیک <input name="bioLinkTaps" type="number" min="0" step="1" required value="${esc(report?.bioLinkTaps)}"></label>
    <div class="form-grid">
      <label class="field">آغاز گزارش (میلادی)<input name="from" type="date" max="${esc(today)}" value="${esc(report?.from)}"></label>
      <label class="field">پایان گزارش (میلادی)<input name="to" type="date" max="${esc(today)}" value="${esc(report?.to)}"></label>
    </div>
    <p class="form-error" id="instagram-error" role="alert"></p>
    <div class="form-actions">
      <button class="button primary" type="submit">ذخیرهٔ گزارش</button>
      ${report ? action('پاک کردن گزارش','data-action="clear-instagram"','trash','button danger-subtle') : ''}
    </div>
  </form>`;
}
