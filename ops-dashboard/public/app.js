import { dayKey, eventEffectiveStatus, isDay, recordLabels, shiftDay, signalRecords } from './model.js';
import { demoMetrics } from './metrics.js';
import { action, activityChart, empty, esc, fa, icon, iconAction, localDate } from './ui.js';
import { analytics, analyticsHistory, audit, chartOptions, listBody, liveManager, overview, overviewQueue, pendingList, records, recordsFor, routes, sectionLinks, settings, shell, upcomingEvents, weekend } from './views.js';
import { formRecord, importForm, preview } from './forms.js';
import { liveBody, liveSections, liveSummary } from './live.js';
import { dailyContent, instagramForm, reportDate } from './daily.js';

const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const toast = document.querySelector('#notification');
const opsLogin = '/admin/login?next=%2Ffast%2Fops';
const mq = matchMedia('(prefers-color-scheme: dark)');
function preference(key, fallback) {
  try { return localStorage.getItem('hmghadam-ops.'+key) || fallback; }
  catch { return fallback; }
}
function remember(key, value) {
  try { localStorage.setItem('hmghadam-ops.'+key, String(value)); } catch {}
}
function route() {
  const name = location.hash.slice(1).split('?')[0];
  return Object.hasOwn(routes,name) ? name : 'overview';
}
function validDailyDay(day, today) {
  return isDay(day) && day >= '0001-01-01' && day <= today;
}
function requestedDailyDay(today) {
  const params = new URLSearchParams(location.hash.split('?')[1]);
  const day = params.get('day');
  return validDailyDay(day,today) ? day : today;
}
function weekStart(day) {
  const weekday = new Date(day+'T12:00:00Z').getUTCDay();
  return shiftDay(day,-((weekday+1)%7));
}
const ctx = {
  route: route(), state:null, revision:0, actor:{name:'مدیر هم‌قدم'}, today:dayKey(),
  range: [7,14,30].includes(Number(preference('range',7))) ? Number(preference('range',7)) : 7,
  compare: preference('compare','false') === 'true',
  theme:preference('theme',mq.matches?'dark':'light') === 'dark' ? 'dark' : 'light',
  eventView:'list', calendarStart:weekStart(dayKey()), filters:{}, pages:{},
  workspace:false, liveLists:{}, liveSummary:{},
  dailyDay:null, dailyStats:null, dailyError:'',
  metrics:null, coverage:null, chartFocus:null, loadingAnalytics:false, analyticsError:''
};
document.documentElement.dataset.theme = ctx.theme;
let toastTimer;
let metricsRequest = 0;
let liveSearchTimer;
let liveRequest = 0;
let summaryRequest = 0;
let dailyRequest = 0;
const demoCache = new Map();

async function api(path, payload) {
  const response = await fetch('/fast/ops' + path,payload === undefined ? undefined : {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)
  });
  const result = await response.json().catch(()=>({error:'پاسخ سرور قابل خواندن نبود.'}));
  if (!response.ok) throw Object.assign(new Error(result.error || 'خطای دریافت اطلاعات.'),{status:response.status});
  return result;
}
function showToast(message, error = false) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.className = 'toast show' + (error ? ' error' : '');
  toastTimer = setTimeout(()=>toast.classList.remove('show'),4000);
}
function formatError(error) {
  return error instanceof TypeError ? 'ارتباط با سرور برقرار نشد. دوباره تلاش کنید.' : error.message;
}
function render(focusMain = false) {
  if (!ctx.state) return;
  const showSources = document.querySelector('.live-sources')?.open;
  const pages = {overview,analytics,audit,settings};
  app.innerHTML = shell(ctx,(pages[ctx.route] ?? records)(ctx));
  if (showSources && ctx.route === 'overview') document.querySelector('.live-sources').open = true;
  if (focusMain) document.querySelector('#main')?.focus({preventScroll:true});
}
function renderResults() {
  const results = document.querySelector('#record-results');
  if (results) results.innerHTML = listBody(ctx);
}
function switchRoute() {
  const target = route();
  if (target === ctx.route) {
    if (target !== 'analytics') return;
    const day = requestedDailyDay(ctx.today);
    if (day !== ctx.dailyDay) {
      ctx.dailyDay = day;
      void refreshDaily();
    }
    return;
  }
  clearTimeout(liveSearchTimer);
  ctx.route = target;
  ctx.workspace = false;
  if (target === 'analytics') ctx.dailyDay = requestedDailyDay(ctx.today);
  hideDialog();
  render(true);
  void refreshSection();
  window.scrollTo({top:0});
  document.title = routes[target].title + ' | هم‌قدم';
}
window.addEventListener('hashchange',switchRoute);

const liveList = kind => (ctx.liveLists[kind] ??= {query:'',page:1});
function livePath(kind, {query,status,category,calendar,page}) {
  const params = new URLSearchParams({page:String(page)});
  if (query?.trim()) params.set('q',query.trim());
  if (status) params.set('status',status);
  if (category) params.set('category',category);
  if (calendar) {
    params.set('from',calendar);
    params.set('to',shiftDay(calendar,7));
  }
  return '/api/live/'+kind+'?'+params;
}
function renderLiveResults(kind) {
  if (ctx.route !== kind || ctx.workspace) return;
  const list = liveList(kind);
  const results = document.querySelector('#live-results');
  if (!results) return;
  results.innerHTML = liveBody(kind,list,list.calendar);
  document.querySelector('#live-controls').hidden = Boolean(list.result?.restricted);
  document.querySelector('#live-manager').innerHTML = liveManager(ctx);
  const exportButton = document.querySelector('[data-action="export-live"]');
  exportButton.disabled = Boolean(list.result?.restricted);
}
async function refreshLive(kind = ctx.route) {
  clearTimeout(liveSearchTimer);
  const request = ++liveRequest;
  const list = liveList(kind);
  delete list.result;
  delete list.error;
  renderLiveResults(kind);
  try {
    const result = await api(livePath(kind,list));
    if (request !== liveRequest) return;
    list.result = result;
    list.page = result.page;
  } catch (error) {
    if (request !== liveRequest) return;
    list.error = {status:error.status,message:formatError(error)};
  }
  renderLiveResults(kind);
}
async function refreshSummary() {
  const request = ++summaryRequest;
  try {
    const result = await api('/api/live/summary');
    if (request !== summaryRequest) return;
    ctx.liveSummary = {result};
  } catch (error) {
    if (request !== summaryRequest) return;
    ctx.liveSummary = {error:{message:formatError(error)}};
  }
  const sections = {
    'live-summary': () => liveSummary(ctx.liveSummary),
    'overview-queue': () => overviewQueue(ctx),
    'upcoming-events': () => upcomingEvents(ctx.liveSummary),
    'live-weekend': () => weekend(ctx),
    'analytics-history': () => analyticsHistory(ctx)
  };
  for (const [id,view] of Object.entries(sections)) {
    const target = document.getElementById(id);
    if (target) target.innerHTML = view();
  }
}
function refreshSection() {
  if (!ctx.state) return;
  if (Object.hasOwn(liveSections,ctx.route) && !ctx.workspace) return refreshLive();
  if (ctx.route === 'analytics') return Promise.all([refreshSummary(),refreshDaily()]);
  if (ctx.route === 'overview') return refreshSummary();
}
function selectDailyDay(day) {
  if (!validDailyDay(day,ctx.today) || ctx.dailyDay === day) return;
  location.hash = 'analytics?day=' + day;
}
function renderDailyResults() {
  if (ctx.route !== 'analytics') return;
  const content = document.querySelector('#daily-content');
  if (!content) return;
  const date = document.querySelector('#daily-date-heading');
  date.dateTime = ctx.dailyDay;
  date.textContent = reportDate(ctx.dailyDay);
  const input = document.querySelector('#daily-date-input');
  input.value = ctx.dailyDay;
  const next = document.querySelector('[data-action="shift-daily"][data-offset="1"]');
  next.disabled = ctx.dailyDay >= ctx.today;
  if (next.disabled && next === document.activeElement) input.focus({preventScroll:true});
  content.innerHTML = dailyContent(ctx);
}
async function refreshDaily() {
  if (ctx.route !== 'analytics') return;
  const request = ++dailyRequest;
  const day = ctx.dailyDay;
  ctx.dailyStats = null;
  ctx.dailyError = '';
  renderDailyResults();
  try {
    const result = await api('/api/analytics/day?day=' + day);
    if (request !== dailyRequest) return;
    ctx.dailyStats = result;
  } catch (error) {
    if (request !== dailyRequest) return;
    ctx.dailyError = formatError(error);
  }
  renderDailyResults();
}
function renderMetrics() {
  if (ctx.route === 'overview' || ctx.route === 'analytics') render();
}
async function refreshMetrics() {
  if (!ctx.state) return;
  const id = ++metricsRequest;
  ctx.analyticsError = '';
  ctx.chartFocus = null;
  if (ctx.state.settings.source==='demo') {
    const key = [ctx.range, ctx.today, ...ctx.state.settings.tracked].join('|');
    if (!demoCache.has(key)) {
      if (demoCache.size >= 8) demoCache.clear();
      demoCache.set(key,demoMetrics(ctx.range,ctx.today,ctx.state.settings.tracked));
    }
    ctx.metrics = demoCache.get(key);
    ctx.coverage = null;
    ctx.loadingAnalytics = false;
    renderMetrics();
    return;
  }
  ctx.loadingAnalytics = true;
  ctx.metrics = null;
  ctx.coverage = null;
  renderMetrics();
  try {
    const fetched = await api('/api/analytics?days='+ctx.range);
    if (metricsRequest !== id) return;
    ctx.metrics = fetched.metrics;
    ctx.coverage = fetched.coverage;
  } catch (error) {
    if (metricsRequest !== id) return;
    ctx.analyticsError = formatError(error);
  }
  if (metricsRequest !== id) return;
  ctx.loadingAnalytics = false;
  renderMetrics();
}
async function load(FocusAfterError = false) {
  try {
    const payload = await api('/api/state');
    Object.assign(ctx,payload);
    ctx.calendarStart = weekStart(ctx.today);
    if (ctx.route === 'analytics') ctx.dailyDay = requestedDailyDay(ctx.today);
    render(FocusAfterError);
    await Promise.all([refreshSection(),refreshMetrics()]);
    if (FocusAfterError) document.querySelector('#main')?.focus();
  } catch (error) {
    const recovery = error.status === 401
      ? `<a class="button" href="${opsLogin}">ورود به پنل</a>`
      : action('تلاش دوباره','data-action="reload"');
    app.innerHTML = `<main class="boot" id="main" tabindex="-1">${empty('پنل در دسترس نیست',formatError(error),'warning',recovery)}</main>`;
  }
}
function showDialog(title, body, {hint='',drawer=false, autofocus} = {}) {
  dialog.classList.toggle('drawer',drawer);
  dialog.innerHTML = `<div class="dialog-head"><div><h2 id="dialog-title">${esc(title)}</h2>${hint ? `<p>${esc(hint)}</p>` : ''}</div>
    ${iconAction('بستن','data-action="close"','close')}</div><div class="dialog-body">${body}</div>`;
  if (!dialog.open) dialog.showModal();
  const focus = autofocus ? dialog.querySelector(autofocus) : dialog.querySelector('.dialog-head button');
  focus?.focus({preventScroll:true});
  if (drawer) dialog.scrollTop = 0;
}
function hideDialog() {
  if (dialog.open) dialog.close();
}
function edit(kind,id) {
  if (!Object.hasOwn(recordLabels,kind)) return;
  const old = id ? ctx.state[kind].find(record=>record.id===id) : null;
  if (id && !old) return showToast('رکورد مورد نظر پیدا نشد.',true);
  const title = old ? 'ویرایش '+recordLabels[kind] : recordLabels[kind]+' جدید';
  showDialog(title,formRecord(ctx,kind,old),{
    hint: old?.title || '', drawer:true, autofocus:'input[name="title"]'
  });
}
function formDataRecord(form) {
  const formData = new FormData(form);
  const record = Object.fromEntries(formData);
  record.id = form.dataset.id;
  record.featured = formData.has('featured');
  if (record.imageUrl?.trim()) record.image = record.imageUrl.trim();
  delete record.imageUrl;
  return record;
}
function updatePreview(form) {
  const target = form.querySelector('#record-preview');
  if (target && target.closest('details').open) target.innerHTML = preview(ctx,form.dataset.kind,formDataRecord(form));
}
function syncSchedule(form) {
  const wrap = form.querySelector('[data-schedule]');
  if (!wrap) return;
  const scheduled = form.elements.status.value === 'scheduled';
  wrap.hidden = !scheduled;
  wrap.querySelector('input').required = scheduled;
}
async function mutate(kind,record) {
  try {
    const result = await api('/api/record',{kind,record,revision:ctx.revision});
    Object.assign(ctx,result);
    return result;
  } catch (error) {
    if (error.status === 409) {
      const current = await api('/api/state');
      Object.assign(ctx,current);
      if (kind === 'settings') render();
      else renderResults();
      throw new Error('نسخهٔ تازه بارگیری شد. اطلاعات فرم را دوباره بررسی و ذخیره کنید.');
    }
    throw error;
  }
}
async function saveRecord(form, changes = {}) {
  const errorArea = form.querySelector('#record-error');
  errorArea.textContent = '';
  const buttons = [...form.querySelectorAll('button')];
  for (const button of buttons) button.disabled = true;
  try {
    await mutate(form.dataset.kind,{...formDataRecord(form),...changes});
    hideDialog();
    render();
    showToast('تغییرات ذخیره شد.');
  } catch (error) {
    errorArea.textContent = formatError(error);
    errorArea.scrollIntoView({block:'nearest'});
  } finally {
    for (const button of buttons) button.disabled = false;
  }
}
function csvCell(value) {
  let text = String(value ?? '');
  if (/^[\s\uFEFF]*[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"','""') + '"';
}
function csv(columns,rows) {
  return '\uFEFF'+[columns,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
function parseCsv(input) {
  const text = input.replace(/^\uFEFF/,'');
  const rows = [];
  let row = [], value = '', quoted = false, closed = false;
  for (let i=0;i<text.length;i++) {
    const ch = text[i];
    if (quoted) {
      if (ch==='"' && text[i+1]==='"') { value+='"'; i++; }
      else if (ch==='"') { quoted=false; closed=true; }
      else value+=ch;
    } else if (ch==='"' && !value && !closed) {
      quoted=true;
    } else if (ch===',' || ch==='\n' || ch==='\r') {
      row.push(value); value=''; closed=false;
      if (ch!==',') {
        if (ch==='\r' && text[i+1]==='\n') i++;
        if (row.some(Boolean)) rows.push(row);
        row=[];
      }
    } else {
      if (closed || ch==='"') throw new Error('نقل‌قول در فایل CSV نامعتبر است.');
      value+=ch;
    }
  }
  if (quoted) throw new Error('یکی از نقل‌قول‌های فایل CSV بسته نشده است.');
  if (row.length || value) { row.push(value); rows.push(row); }
  const header = (rows.shift() ?? []).map(field=>field.trim());
  if (!['event_id','visitor_id','name','happened_at'].every(key=>header.includes(key)) || header.length !== new Set(header).size) {
    throw new Error('ستون‌های الزامی در فایل CSV پیدا نشدند.');
  }
  return rows.map(values => {
    if (values.length!==header.length) throw new Error('تعداد ستون‌های یکی از ردیف‌ها با سرفصل فایل برابر نیست.');
    return Object.fromEntries(header.map((key,i)=>[key,values[i].trim()]));
  });
}
function download(name, text, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text],{type}));
  const link = document.createElement('a');
  link.href = url; link.download = name;
  document.body.append(link); link.click(); link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function exportMetrics() {
  const {metrics,coverage,state} = ctx;
  if (!metrics || state.settings.source==='imported' && !coverage?.count) {
    return showToast('هنوز داده‌ای برای خروجی گرفتن وجود ندارد.',true);
  }
  const target = state.settings.targetEnabled ? state.settings.target : '';
  download('hamghadam-dau-'+ctx.today+'.csv',csv(['date_tehran','daily_active_users','previous_period_date','previous_period_value','target','source'],
    metrics.dates.map((date,i)=>[date,metrics.daily[i],metrics.oldDates[i],metrics.previous[i],target,state.settings.source])));
  showToast('گزارش برای دریافت آماده شد.');
}
function exportRecords() {
  const rows = recordsFor(ctx,ctx.route);
  if (!rows.length) return showToast('رکوردی برای خروجی گرفتن وجود ندارد.',true);
  const keys = [...new Set(rows.flatMap(row=>Object.keys(row)))];
  download('hamghadam-'+ctx.route+'-'+ctx.today+'.csv', csv(keys,rows.map(row=>keys.map(key=>key==='status'?eventEffectiveStatus(row):row[key]))));
  showToast('خروجی فهرست آماده شد.');
}
async function exportLive(button) {
  const kind = ctx.route;
  const filters = {...liveList(kind)};
  button.disabled = true;
  try {
    const first = await api(livePath(kind,{...filters,page:1}));
    if (first.restricted || !first.rows.length) return showToast('رکوردی برای خروجی گرفتن وجود ندارد.',true);
    const rows = [...first.rows];
    const pages = Math.ceil(first.total/first.pageSize);
    for (let page=2; page<=pages; page++) {
      const result = await api(livePath(kind,{...filters,page}));
      if (result.restricted || result.page !== page) break;
      rows.push(...result.rows);
    }
    const columns = ['title','meta','detail','status','date'];
    download('hamghadam-'+kind+'-'+ctx.today+'.csv',csv(columns,rows.map(row => columns.map(key =>
      key === 'date' && Number.isFinite(row.date) ? new Date(row.date).toISOString() : row[key]))));
    showToast('خروجی فهرست آماده شد.');
  } finally {
    button.disabled = false;
  }
}
const trackingColumns = ['event_id','visitor_id','name','happened_at','channel','event_key','detail','traffic'];
async function doImport(form) {
  const feedback = form.querySelector('#import-error');
  feedback.textContent = '';
  const button = form.querySelector('[type=submit]');
  button.disabled = true;
  try {
    const file = form.elements.events.files?.[0];
    if (!file || file.size>1600000) throw new Error('فایل معتبر با اندازهٔ کمتر از ۱٫۶ مگابایت انتخاب کنید.');
    const text = await file.text();
    const raw = file.name.toLowerCase().endsWith('.json') ? JSON.parse(text.replace(/^\uFEFF/,'')) : parseCsv(text);
    const events = Array.isArray(raw) ? raw : raw?.events;
    if (!Array.isArray(events) || !events.length || events.length>2000) throw new Error('فایل باید بین ۱ تا ۲۰۰۰ رویداد داشته باشد.');
    const output = await api('/api/import',{events});
    const current = await api('/api/state');
    Object.assign(ctx,current);
    let sourceWarning = '';
    if (form.elements.useImported.checked && ctx.state.settings.source!=='imported') {
      try { await mutate('settings',{...ctx.state.settings,source:'imported'}); }
      catch { sourceWarning = ' منبع نما را از تنظیمات تغییر دهید.'; }
    }
    hideDialog();
    await refreshMetrics();
    showToast(`${fa(output.inserted)} ثبت شد؛ ${fa(output.duplicates)} تکراری و ${fa(output.ignored)} نادیده گرفته شد.${sourceWarning}`);
  } catch (error) {
    feedback.textContent = error instanceof SyntaxError ? 'محتوای فایل JSON معتبر نیست.' : formatError(error);
  } finally {
    button.disabled = false;
  }
}
async function saveInstagram(form) {
  const errorArea = form.querySelector('#instagram-error');
  errorArea.textContent = '';
  const { from, to, bioLinkTaps } = Object.fromEntries(new FormData(form));
  if (Boolean(from) !== Boolean(to) || from > to) {
    errorArea.textContent = 'تاریخ آغاز و پایان را با ترتیب درست ثبت کنید یا هر دو را خالی بگذارید.';
    return;
  }
  const submit = form.querySelector('[type=submit]');
  submit.disabled = true;
  try {
    await mutate('instagram',{bioLinkTaps:Number(bioLinkTaps),from:from || undefined,to:to || undefined});
    hideDialog();
    showToast('گزارش اینستاگرام ذخیره شد.');
    await refreshDaily();
  } catch (error) {
    errorArea.textContent = formatError(error);
  } finally {
    submit.disabled = false;
  }
}
function openSearch() {
  showDialog('جست‌وجو در پنل', `<label class="search-box search-dialog">${icon('search',19)}<span class="sr-only">عبارت جست‌وجو</span><input id="global-query" autocomplete="off" placeholder="نام رویداد، مکان، کاربر یا بخش…"></label><div id="global-results" class="search-results"></div>`,{autofocus:'#global-query'});
  searchResults('');
}
function searchResults(raw) {
  const q = raw.trim().toLocaleLowerCase('fa');
  function row(title,note,glyph,attrs) {
    return `<button type="button" class="queue-item" ${attrs}><span class="tile-icon neutral">${icon(glyph,17)}</span><span class="queue-copy"><strong>${esc(title)}</strong><small>${note}</small></span>${icon('chevron',16)}</button>`;
  }
  const pages = Object.entries(routes).filter(([,item])=>item.title.includes(q)).slice(0,q?5:6);
  const results = pages.map(([k,item])=>row(item.title,'بخش پنل',item.icon,`data-action="navigate" data-route="${k}"`));
  if (q) {
    for (const [kind,label] of Object.entries(recordLabels)) {
      for (const item of ctx.state[kind].filter(record=>[record.title,record.address,record.category,record.externalId].some(text=>text?.toLocaleLowerCase('fa').includes(q))).slice(0,4)) {
        results.push(row(item.title,label+' در فضای کاری',routes[kind].icon,`data-action="edit" data-kind="${kind}" data-id="${esc(item.id)}"`));
      }
    }
    for (const [kind,item] of Object.entries(liveSections)) {
      results.push(row('جست‌وجو در '+item.title,'دادهٔ سایت',item.icon,`data-action="search-live" data-route="${kind}"`));
    }
  }
  dialog.querySelector('#global-results').innerHTML = results.slice(0,16).join('') || empty('نتیجه‌ای پیدا نشد','عبارت دیگری را امتحان کنید.','search');
}
function chartFocus(index) {
  const metrics = ctx.metrics;
  if (!metrics || index<0 || index>=metrics.dates.length || Number.isNaN(index) || ctx.chartFocus===index) return;
  ctx.chartFocus = index;
  const {target, compare} = chartOptions(ctx);
  const chart = document.querySelector('#chart');
  if (!chart) return;
  chart.innerHTML = activityChart(metrics,target,compare,index);
  document.querySelector('#chart-number').textContent = fa(metrics.daily[index]);
  document.querySelector('#chart-day').textContent = localDate(metrics.dates[index]);
}
function chartTable() {
  if (!ctx.metrics || ctx.state.settings.source==='imported' && !ctx.coverage?.count) {
    return showToast('داده‌ای برای جدول در دسترس نیست.',true);
  }
  const info = ctx.metrics;
  showDialog('جدول کاربران فعال', `<div class="table-wrap"><table class="data-table"><thead><tr><th>روز</th><th>کاربران فعال</th><th>روز معادل قبلی</th><th>فعال در بازهٔ قبل</th></tr></thead><tbody>
    ${info.dates.map((date,i)=>`<tr><td>${localDate(date)}</td><td>${fa(info.daily[i])}</td><td>${localDate(info.oldDates[i])}</td><td>${fa(info.previous[i])}</td></tr>`).join('')}</tbody></table></div>
    <div class="form-actions">${action('دریافت CSV','data-action="export-metrics"','download')}</div>`);
}
function definitions() {
  showDialog('تعریف شاخص‌ها', `<dl class="metric-definitions">
    <dt>کاربران فعال امروز</dt><dd>افراد یکتا با دست‌کم یک کنش منتخب در روز تقویمی تهران.</dd>
    <dt>کاربران با قصد شرکت</dt><dd>افراد یکتا در هفت روز گذشته که رویدادی را ذخیره کرده‌اند، مسیریابی را باز کرده‌اند یا رزرو را آغاز یا تأیید کرده‌اند.</dd>
    <dt>ثبت‌نام‌های جدید</dt><dd>افراد یکتا با کنش ایجاد حساب در بازهٔ انتخابی.</dd>
    <dt>بازگشت روز یک و هفت</dt><dd>اعضای هر گروه ثبت‌نامی که دقیقاً در روز یکم یا هفتم بعد از ثبت‌نام فعال شده‌اند.</dd>
    <dt>مسیر کشف</dt><dd>افرادی که در بازهٔ انتخابی، بازدید لندینگ، کشف، جزئیات و اقدام برای شرکت را به‌ترتیب انجام داده‌اند.</dd>
  </dl>`);
}

function searchSection(kind, filters) {
  Object.assign(liveList(kind),filters,{page:1});
  hideDialog();
  if (ctx.route !== kind) {
    location.hash = kind;
    return;
  }
  ctx.workspace = false;
  render(true);
  return refreshLive(kind);
}

async function actionFrom(name, button) {
  const {kind,id,view,offset,days,page,route:destination} = button.dataset;
  switch (name) {
    case 'reload': return load(true);
    case 'close': return hideDialog();
    case 'create': return edit(kind,null);
    case 'edit': return edit(kind,id);
    case 'account': return showDialog('حساب مدیر',`<p><bdi>${esc(ctx.actor.name)}</bdi></p><div class="form-actions">${action('خروج از حساب','data-action="sign-out"')}</div>`);
    case 'sign-out': {
      const response = await fetch('/api/fast/session', {method:'DELETE'});
      if (!response.ok) throw new Error('خروج انجام نشد. دوباره تلاش کنید.');
      if (ctx.actor.signIn === 'account') {
        const account = await fetch('/api/auth/logout', {method:'POST'});
        if (!account.ok) throw new Error('خروج انجام نشد. دوباره تلاش کنید.');
      }
      location.replace(opsLogin);
      return;
    }
    case 'theme':
      ctx.theme = ctx.theme==='dark' ? 'light' : 'dark';
      remember('theme',ctx.theme); document.documentElement.dataset.theme=ctx.theme; render();
      return document.querySelector('[data-action="theme"]')?.focus({preventScroll:true});
    case 'sections': return showDialog('بخش‌های پنل',sectionLinks(ctx.route));
    case 'refresh-summary': return refreshSummary();
    case 'refresh-live': return refreshLive();
    case 'refresh-daily': return refreshDaily();
    case 'shift-daily': return selectDailyDay(shiftDay(ctx.dailyDay,Number(offset)));
    case 'edit-instagram': return showDialog('گزارش اینستاگرام',instagramForm(ctx.state.instagramReport,ctx.today),{
      autofocus:'input[name="bioLinkTaps"]'
    });
    case 'list-source':
      ctx.workspace = view === 'workspace';
      clearTimeout(liveSearchTimer);
      render();
      document.querySelector('[data-action="list-source"][aria-pressed="true"]')?.focus({preventScroll:true});
      if (!ctx.workspace) return refreshLive();
      return;
    case 'live-page': {
      const active = ctx.route;
      liveList(active).page = Number(page);
      await refreshLive(active);
      if (ctx.route === active && !ctx.workspace) document.querySelector('#live-result-heading')?.focus({preventScroll:true});
      return;
    }
    case 'live-view': {
      const list = liveList(ctx.route);
      list.calendar = view === 'calendar' ? weekStart(ctx.today) : '';
      list.page = 1;
      render();
      document.querySelector('[data-action="live-view"][aria-pressed="true"]')?.focus({preventScroll:true});
      return refreshLive();
    }
    case 'live-calendar': {
      const list = liveList(ctx.route);
      list.calendar = Number(offset) === 0 ? weekStart(ctx.today) : shiftDay(list.calendar,Number(offset));
      list.page = 1;
      await refreshLive();
      document.querySelector(`[data-action="live-calendar"][data-offset="${Number(offset)}"]`)?.focus({preventScroll:true});
      return;
    }
    case 'search-live': return searchSection(destination,{query:dialog.querySelector('#global-query').value});
    case 'event-drafts': return searchSection('events',{status:'draft',query:'',category:'',calendar:''});
    case 'range':
      ctx.range=Number(days); remember('range',ctx.range);
      await refreshMetrics();
      return document.querySelector('[data-action="range"][aria-pressed="true"]')?.focus({preventScroll:true});
    case 'compare':
      ctx.compare=!ctx.compare; remember('compare',ctx.compare); render();
      return document.querySelector('[data-action="compare"]')?.focus({preventScroll:true});
    case 'queue': return showDialog('نیازمند پیگیری',pendingList(signalRecords(ctx.state,ctx.today),100),{hint:'برای اقدام، رکورد مورد نظر را باز کنید.'});
    case 'search': return openSearch();
    case 'navigate': hideDialog(); location.hash=destination; return;
    case 'event-view':
      ctx.eventView=view; render();
      return document.querySelector('[data-action="event-view"][aria-pressed="true"]')?.focus({preventScroll:true});
    case 'calendar': ctx.calendarStart=Number(offset)===0?weekStart(ctx.today):shiftDay(ctx.calendarStart,Number(offset)); return renderResults();
    case 'page': ctx.pages[ctx.route]=Number(page); return renderResults();
    case 'editor-publish':
    case 'editor-resolve':
    case 'editor-cancel': {
      const form = dialog.querySelector('#record-form');
      if (!form || !form.reportValidity()) return;
      if (name==='editor-publish') return saveRecord(form,{status:'published'});
      if (name==='editor-resolve') return saveRecord(form,{status:'resolved'});
      return saveRecord(form,{status:'cancelled',featured:false});
    }
    case 'chart-table': return chartTable();
    case 'refresh-metrics': return refreshMetrics();
    case 'export-metrics': return exportMetrics();
    case 'export-records': return exportRecords();
    case 'export-live': return exportLive(button);
    case 'export-audit':
      return download('hamghadam-audit-'+ctx.today+'.csv',csv(['time','actor','action','kind','title'],ctx.state.audit.map(row=>[row.time,row.actor,row.action,row.kind,row.title])));
    case 'export-catalog': {
      const data = await api('/api/catalog');
      return download('hamghadam-catalog-'+ctx.today+'.json',JSON.stringify(data,null,2),'application/json');
    }
    case 'import': return showDialog('وارد کردن دادهٔ تحلیلی',importForm());
    case 'import-template':
      return download('hamghadam-tracking-template.csv',csv(trackingColumns,[[`sample-${Date.now()}`,'sample-visitor','event_view',new Date().toISOString(),'direct','listing-1','','test']]));
    case 'definitions': return definitions();
    default: return;
  }
}
document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (button && !button.disabled) actionFrom(button.dataset.action,button).catch(error=>showToast(formatError(error),true));
  if (event.target === dialog) {
    const box = dialog.getBoundingClientRect();
    if (event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom) hideDialog();
  }
  const section = event.target.closest('.section-links a');
  if (section) hideDialog();
  const point = event.target.closest('[data-chart-index]');
  if (point) chartFocus(Number(point.dataset.chartIndex));
});
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==='k' && ctx.state) {
    event.preventDefault(); openSearch();
  }
  if (event.key==='Enter' && event.target.id==='global-query') {
    event.preventDefault();
    dialog.querySelector('#global-results button')?.click();
  }
});
document.addEventListener('pointerover',event=>{
  const target = event.target.closest('[data-chart-index]');
  if (target) chartFocus(Number(target.dataset.chartIndex));
});
document.addEventListener('input',event=>{
  const target = event.target;
  if (target.id==='global-query') searchResults(target.value);
  if (target.id==='live-search' && !event.isComposing) {
    const kind = ctx.route;
    Object.assign(liveList(kind),{query:target.value,page:1});
    ++liveRequest;
    clearTimeout(liveSearchTimer);
    liveSearchTimer = setTimeout(()=>void refreshLive(kind),240);
  }
  if (target.dataset.filterInput==='search') {
    (ctx.filters[ctx.route] ??= {}).search=target.value;
    ctx.pages[ctx.route]=1; renderResults();
  }
  if (target.form?.id==='record-form' && target.tagName!=='SELECT') updatePreview(target.form);
});
document.addEventListener('toggle',event=>{
  if (event.target.matches?.('.editor-details') && event.target.open) {
    const form=event.target.closest('#record-form');
    if (form) updatePreview(form);
  }
},true);
document.addEventListener('change',event=>{
  const target = event.target;
  if (target.id === 'daily-date-input') {
    if (!target.value || !target.checkValidity()) target.value = ctx.dailyDay;
    else selectDailyDay(target.value);
    return;
  }
  if (target.dataset.liveFilter) {
    Object.assign(liveList(ctx.route),{[target.dataset.liveFilter]:target.value,page:1});
    void refreshLive();
  }
  if (target.dataset.filterInput && target.tagName==='SELECT') {
    (ctx.filters[ctx.route] ??= {})[target.dataset.filterInput]=target.value;
    ctx.pages[ctx.route]=1; renderResults();
  }
  const form = target.form;
  if (form?.id!=='record-form') return;
  if (target.name==='status') syncSchedule(form);
  if (target.name==='venueId') {
    const venue = ctx.state.venues.find(row=>row.id===target.value);
    const address = form.elements.address;
    if (address && venue?.address && !address.value) address.value=venue.address;
  }
  updatePreview(form);
});
document.addEventListener('submit',async event=>{
  const form = event.target;
  if (!['record-form','settings-form','import-form','instagram-form'].includes(form.id)) return;
  event.preventDefault();
  if (form.id==='record-form') return saveRecord(form);
  if (form.id==='import-form') return doImport(form);
  if (form.id==='instagram-form') return saveInstagram(form);
  const error = form.querySelector('#settings-error');
  error.textContent='';
  const submit = form.querySelector('[type=submit]');
  const fields = new FormData(form);
  submit.disabled=true;
  try {
    await mutate('settings',{target:Number(fields.get('target')),source:fields.get('source'),
      targetEnabled:fields.has('targetEnabled'),tracked:fields.getAll('tracked')});
    await refreshMetrics();
    showToast('تنظیمات ذخیره شد.');
  } catch (issue) {
    const currentError = document.querySelector('#settings-error');
    if (currentError) currentError.textContent=formatError(issue);
  } finally {
    submit.disabled=false;
  }
});

load();
