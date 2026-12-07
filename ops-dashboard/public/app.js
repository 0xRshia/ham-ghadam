import { dayKey, isDay, shiftDay } from './model.js';
import { action, activityChart, empty, esc, fa, icon, localDate } from './ui.js';
import {
  activeChartSeries, analytics, analyticsHistory, audit, chartOptions, liveManager, overview,
  overviewQueue, overviewStats, records, routes, sectionLinks, settings, shell, upcomingEvents, weekend
} from './views.js';
import {
  importForm, liveBlogForm, liveCategoryForm, liveEventForm, liveHostForm, liveSupportForm, liveUserForm
} from './forms.js';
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
  route: route(), state:null, revision:0, actor:{name:'مدیر هم‌قدم'}, capabilities:{}, today:dayKey(),
  categories:[], categoryItems:[], organizers:[],
  range: [7,14,30].includes(Number(preference('range',7))) ? Number(preference('range',7)) : 7,
  compare: preference('compare','false') === 'true',
  chartMetric: ['registrations','views','active'].includes(preference('chartMetric','registrations')) ? preference('chartMetric','registrations') : 'registrations',
  theme:preference('theme',mq.matches?'dark':'light') === 'dark' ? 'dark' : 'light',
  liveLists:{}, liveSummary:{},
  dailyDay:null, dailyStats:null, dailyError:'',
  metrics:null, real:null, coverage:null, chartFocus:null, loadingAnalytics:false, analyticsError:''
};
document.documentElement.dataset.theme = ctx.theme;
let toastTimer;
let metricsRequest = 0;
let liveSearchTimer;
let liveRequest = 0;
let summaryRequest = 0;
let dailyRequest = 0;

async function api(path, payload, method) {
  const resolvedMethod = method ?? (payload === undefined ? 'GET' : 'POST');
  const response = await fetch('/fast/ops' + path, {
    method: resolvedMethod,
    headers: payload === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: payload === undefined ? undefined : JSON.stringify(payload)
  });
  const result = await response.json().catch(()=>({error:'پاسخ سرور قابل خواندن نبود.'}));
  if (!response.ok) throw Object.assign(new Error(result.error || 'خطای دریافت اطلاعات.'),{status:response.status});
  return result;
}
function showToast(message, error = false) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.className = 'toast show' + (error ? ' error' : '');
  toastTimer = setTimeout(()=>toast.classList.remove('show'),4200);
}
function formatError(error) {
  return error instanceof TypeError ? 'ارتباط با سرور برقرار نشد. دوباره تلاش کنید.' : error.message;
}
function render(focusMain = false) {
  if (!ctx.state) return;
  const pages = {overview,analytics,audit,settings};
  app.innerHTML = shell(ctx,(pages[ctx.route] ?? records)(ctx));
  if (focusMain) document.querySelector('#main')?.focus({preventScroll:true});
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
  if (ctx.route !== kind) return;
  const list = liveList(kind);
  const results = document.querySelector('#live-results');
  if (!results) return;
  results.innerHTML = liveBody(kind,list,list.calendar,ctx.capabilities);
  const controls = document.querySelector('#live-controls');
  if (controls) controls.hidden = Boolean(list.result?.restricted);
  const mgr = document.querySelector('#live-manager');
  if (mgr) mgr.innerHTML = liveManager(ctx);
  const exportButton = document.querySelector('[data-action="export-live"]');
  if (exportButton) exportButton.disabled = Boolean(list.result?.restricted);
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
    'overview-stats': () => overviewStats(ctx),
    'live-summary': () => liveSummary(ctx.liveSummary),
    'overview-queue': () => overviewQueue(ctx),
    'upcoming-events': () => upcomingEvents(ctx),
    'live-weekend': () => weekend(ctx),
    'analytics-history': () => analyticsHistory(ctx)
  };
  for (const [id,view] of Object.entries(sections)) {
    const target = document.getElementById(id);
    if (target) target.innerHTML = view();
  }
}
async function refreshState() {
  const payload = await api('/api/state');
  Object.assign(ctx,payload);
}
function refreshSection() {
  if (!ctx.state) return;
  if (Object.hasOwn(liveSections,ctx.route)) return refreshLive();
  if (ctx.route === 'analytics') return Promise.all([refreshSummary(),refreshDaily()]);
  if (ctx.route === 'overview') return refreshSummary();
  if (ctx.route === 'audit') return refreshState().then(() => render());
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
  ctx.loadingAnalytics = true;
  renderMetrics();
  try {
    const fetched = await api('/api/analytics?days='+ctx.range);
    if (metricsRequest !== id) return;
    ctx.metrics = fetched.metrics;
    ctx.real = fetched.real;
    ctx.coverage = fetched.coverage;
  } catch (error) {
    if (metricsRequest !== id) return;
    ctx.analyticsError = formatError(error);
  }
  if (metricsRequest !== id) return;
  ctx.loadingAnalytics = false;
  renderMetrics();
}
async function load(focusAfterError = false) {
  try {
    const payload = await api('/api/state');
    Object.assign(ctx,payload);
    if (ctx.route === 'analytics') ctx.dailyDay = requestedDailyDay(ctx.today);
    render(focusAfterError);
    await Promise.all([refreshSection(),refreshMetrics()]);
    if (focusAfterError) document.querySelector('#main')?.focus();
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
    <button type="button" class="icon-button" data-action="close" title="بستن" aria-label="بستن">${icon('close',19)}</button></div><div class="dialog-body">${body}</div>`;
  if (!dialog.open) dialog.showModal();
  const focus = autofocus ? dialog.querySelector(autofocus) : dialog.querySelector('.dialog-head button');
  focus?.focus({preventScroll:true});
  if (drawer) dialog.scrollTop = 0;
}
function hideDialog() {
  if (dialog.open) dialog.close();
}

async function openLiveCreate(kind) {
  if (kind === 'events') {
    await refreshState();
    return showDialog('رویداد جدید', liveEventForm(ctx, null), {
      hint: 'رویداد مستقیماً در پایگاه دادهٔ وب‌اپ هم‌قدم ثبت می‌شود.',
      drawer: true, autofocus: 'input[name="title"]'
    });
  }
  if (kind === 'content') {
    const origin = ctx.liveLists.content?.result?.journalOrigin || '';
    return showDialog('مطلب جدید در مجله', liveBlogForm(null, origin), {
      hint: 'مطلب مستقیماً در مجلهٔ هم‌قدم ذخیره و منتشر می‌شود.',
      drawer: true, autofocus: 'input[name="title"]'
    });
  }
  if (kind === 'categories') {
    return showDialog('افزودن دسته‌بندی رویداد', liveCategoryForm(), { autofocus: 'input[name="label"]' });
  }
  if (kind === 'hosts') {
    return showDialog('افزودن برگزارکننده', liveHostForm(null), { autofocus: 'input[name="name"]' });
  }
}

async function openLiveEdit(kind, id) {
  showDialog('در حال بارگیری…', '<p class="chart-loading" role="status">در حال دریافت اطلاعات از سرور…</p>', { drawer: true });
  try {
    const data = await api(`/api/live/${kind}/${encodeURIComponent(id)}`);
    if (kind === 'events') {
      ctx.categoryItems = data.categories;
      ctx.organizers = data.organizers;
      return showDialog('ویرایش رویداد', liveEventForm(ctx, data.event), {
        hint: data.event.title, drawer: true, autofocus: 'input[name="title"]'
      });
    }
    if (kind === 'content') {
      return showDialog('ویرایش مطلب مجله', liveBlogForm(data.post, data.journalOrigin || ''), {
        hint: data.post.title, drawer: true, autofocus: 'input[name="title"]'
      });
    }
    if (kind === 'users') {
      return showDialog(data.user.name?.trim() || 'پروندهٔ کاربر', liveUserForm(data), {
        hint: data.user.phone, drawer: true, autofocus: 'input[name="name"]'
      });
    }
    if (kind === 'tickets') {
      return showDialog('جزئیات پیام پشتیبانی', liveSupportForm(data.ticket), {
        hint: data.ticket.subject, drawer: true, autofocus: 'select[name="status"]'
      });
    }
    if (kind === 'hosts') {
      return showDialog('ویرایش برگزارکننده', liveHostForm(data.host), {
        hint: data.host.name, drawer: true, autofocus: 'input[name="name"]'
      });
    }
  } catch (error) {
    hideDialog();
    showToast(formatError(error), true);
  }
}

async function mutateWorkspace(kind,record) {
  try {
    const result = await api('/api/record',{kind,record,revision:ctx.revision});
    Object.assign(ctx,result);
    return result;
  } catch (error) {
    if (error.status === 409) {
      await refreshState();
      render();
      throw new Error('نسخهٔ تازه بارگیری شد. دوباره ذخیره کنید.');
    }
    throw error;
  }
}

async function submitLiveEvent(form) {
  const err = form.querySelector('#live-form-error');
  err.textContent = '';
  const buttons = [...form.querySelectorAll('button')];
  for (const b of buttons) b.disabled = true;
  try {
    const id = form.dataset.id;
    const isSheet = form.dataset.sheet === '1';
    const fd = new FormData(form);
    const payload = Object.fromEntries(fd);
    if (!isSheet) payload.published = fd.has('published');
    if (id) payload.revision = Number(form.dataset.revision);
    if (payload.original_price === '') payload.original_price = null;
    if (payload.capacity === '') payload.capacity = null;
    await api(id ? `/api/live/events/${encodeURIComponent(id)}` : '/api/live/events', payload, id ? 'PUT' : 'POST');
    hideDialog();
    showToast(id ? 'تغییرات رویداد در سایت ذخیره شد.' : 'رویداد جدید در سایت ایجاد شد.');
    await Promise.all([refreshSummary(), ctx.route === 'events' ? refreshLive('events') : Promise.resolve()]);
  } catch (error) {
    err.textContent = formatError(error);
    err.scrollIntoView({block:'nearest'});
  } finally {
    for (const b of buttons) b.disabled = false;
  }
}

async function submitLiveBlog(form, publishNow = false) {
  const err = form.querySelector('#live-form-error');
  err.textContent = '';
  const buttons = [...form.querySelectorAll('button')];
  for (const b of buttons) b.disabled = true;
  try {
    const id = form.dataset.id;
    const fd = new FormData(form);
    const pubLocal = String(fd.get('publishedAtLocal') || '').trim();
    const publishedAt = publishNow ? '' : pubLocal ? pubLocal + ':00+03:30' : '';
    const post = {
      kind: String(fd.get('kind') || 'article'),
      status: publishNow ? 'published' : String(fd.get('status') || 'draft'),
      slug: String(fd.get('slug') || '').trim(),
      title: String(fd.get('title') || '').trim(),
      excerpt: String(fd.get('excerpt') || '').trim(),
      body: String(fd.get('body') || '').trim(),
      author: String(fd.get('author') || '').trim(),
      category: String(fd.get('category') || '').trim(),
      coverImage: String(fd.get('coverImage') || '').trim(),
      coverAlt: String(fd.get('coverAlt') || '').trim(),
      seoTitle: String(fd.get('seoTitle') || '').trim(),
      seoDescription: String(fd.get('seoDescription') || '').trim(),
      canonicalUrl: '',
      ogTitle: '',
      ogDescription: '',
      ogImage: '',
      noIndex: false,
      featured: fd.has('featured'),
      publishedAt,
      ...(id ? { version: Number(form.dataset.version) } : {})
    };
    await api(id ? `/api/live/content/${encodeURIComponent(id)}` : '/api/live/content', { post, publishNow }, id ? 'PUT' : 'POST');
    hideDialog();
    showToast(publishNow ? 'مطلب در مجله منتشر شد.' : id ? 'تغییرات مطلب در مجله ذخیره شد.' : 'مطلب جدید در مجله ثبت شد.');
    await Promise.all([refreshSummary(), ctx.route === 'content' ? refreshLive('content') : Promise.resolve()]);
  } catch (error) {
    err.textContent = formatError(error);
    err.scrollIntoView({block:'nearest'});
  } finally {
    for (const b of buttons) b.disabled = false;
  }
}

async function submitLiveUser(form) {
  const err = form.querySelector('#live-form-error');
  err.textContent = '';
  const buttons = [...form.querySelectorAll('button')];
  for (const b of buttons) b.disabled = true;
  try {
    const id = form.dataset.id;
    const fd = new FormData(form);
    await api(`/api/live/users/${encodeURIComponent(id)}`, {
      name: String(fd.get('name') || ''),
      phone: String(fd.get('phone') || ''),
      city: String(fd.get('city') || ''),
      bio: String(fd.get('bio') || ''),
      onboarding_completed: fd.has('onboarding_completed'),
    }, 'PATCH');
    hideDialog();
    showToast('اطلاعات کاربر در سایت ذخیره شد.');
    if (ctx.route === 'users') await refreshLive('users');
  } catch (error) {
    err.textContent = formatError(error);
  } finally {
    for (const b of buttons) b.disabled = false;
  }
}

async function submitLiveSupport(form) {
  const err = form.querySelector('#live-form-error');
  err.textContent = '';
  const submit = form.querySelector('[type=submit]');
  submit.disabled = true;
  try {
    const id = form.dataset.id;
    const status = new FormData(form).get('status');
    await api(`/api/live/tickets/${encodeURIComponent(id)}`, { status }, 'PATCH');
    hideDialog();
    showToast('وضعیت پیام پشتیبانی به‌روزرسانی شد.');
    await Promise.all([refreshSummary(), ctx.route === 'tickets' ? refreshLive('tickets') : Promise.resolve()]);
  } catch (error) {
    err.textContent = formatError(error);
  } finally {
    submit.disabled = false;
  }
}

async function submitLiveCategory(form) {
  const err = form.querySelector('#live-form-error');
  err.textContent = '';
  const submit = form.querySelector('[type=submit]');
  submit.disabled = true;
  try {
    const label = String(new FormData(form).get('label') || '').trim();
    await api('/api/live/categories', { label }, 'POST');
    hideDialog();
    showToast('دسته‌بندی جدید اضافه شد.');
    await Promise.all([refreshState(), refreshSummary(), ctx.route === 'categories' ? refreshLive('categories') : Promise.resolve()]);
  } catch (error) {
    err.textContent = formatError(error);
  } finally {
    submit.disabled = false;
  }
}

async function submitLiveHost(form) {
  const err = form.querySelector('#live-form-error');
  err.textContent = '';
  const submit = form.querySelector('[type=submit]');
  submit.disabled = true;
  try {
    const id = form.dataset.id;
    const fd = new FormData(form);
    const payload = { name: String(fd.get('name') || '').trim(), instagram_handle: String(fd.get('instagram_handle') || '').trim() };
    await api(id ? `/api/live/hosts/${encodeURIComponent(id)}` : '/api/live/hosts', payload, id ? 'PATCH' : 'POST');
    hideDialog();
    showToast(id ? 'برگزارکننده به‌روزرسانی شد.' : 'برگزارکنندهٔ جدید ثبت شد.');
    await Promise.all([refreshState(), refreshSummary(), ctx.route === 'hosts' ? refreshLive('hosts') : Promise.resolve()]);
  } catch (error) {
    err.textContent = formatError(error);
  } finally {
    submit.disabled = false;
  }
}

async function handleBlogCoverUpload(input) {
  const file = input.files?.[0];
  if (!file) return;
  const form = input.closest('#live-blog-form');
  const err = form.querySelector('#live-form-error');
  err.textContent = '';
  input.disabled = true;
  try {
    const response = await fetch('/fast/ops/api/live/content/media', {
      method: 'POST',
      headers: { 'Content-Type': file.type || 'application/octet-stream', Accept: 'application/json' },
      body: await file.arrayBuffer(),
    });
    const result = await response.json().catch(() => ({ error: 'بارگذاری تصویر انجام نشد.' }));
    if (!response.ok) throw new Error(result.error || 'بارگذاری تصویر انجام نشد.');
    form.elements.coverImage.value = result.url;
    if (!form.elements.coverAlt.value.trim()) form.elements.coverAlt.value = form.elements.title.value.trim() || 'تصویر جلد مطلب';
    form.querySelector('#blog-cover-preview').innerHTML = `<img class="blog-cover-thumb" src="${esc(result.previewUrl)}" alt="">`;
    form.querySelector('[data-action="clear-blog-cover"]').hidden = false;
    showToast('تصویر جلد بارگذاری شد.');
  } catch (error) {
    err.textContent = formatError(error);
  } finally {
    input.disabled = false;
    input.value = '';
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
  const series = activeChartSeries(ctx);
  if (!series.dates.length) return showToast('هنوز داده‌ای برای خروجی گرفتن وجود ندارد.',true);
  download(`hamghadam-${ctx.chartMetric}-${ctx.today}.csv`, csv(
    ['date_tehran','value','previous_period_date','previous_period_value'],
    series.dates.map((date,i)=>[date,series.daily[i],series.oldDates[i] ?? '',series.previous[i] ?? '']),
  ));
  showToast('گزارش برای دریافت آماده شد.');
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
    await refreshState();
    hideDialog();
    await refreshMetrics();
    showToast(`${fa(output.inserted)} ثبت شد؛ ${fa(output.duplicates)} تکراری و ${fa(output.ignored)} نادیده گرفته شد.`);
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
    await mutateWorkspace('instagram',{bioLinkTaps:Number(bioLinkTaps),from:from || undefined,to:to || undefined});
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
  showDialog('جست‌وجو در پنل', `<label class="search-box search-dialog">${icon('search',19)}<span class="sr-only">عبارت جست‌وجو</span><input id="global-query" autocomplete="off" placeholder="نام رویداد، مطلب مجله، کاربر، شماره یا بخش…"></label><div id="global-results" class="search-results"></div>`,{autofocus:'#global-query'});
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
    for (const [kind,item] of Object.entries(liveSections)) {
      results.push(row('جست‌وجو در '+item.title,'دادهٔ زندهٔ سایت',item.icon,`data-action="search-live" data-route="${kind}"`));
    }
  }
  dialog.querySelector('#global-results').innerHTML = results.slice(0,16).join('') || empty('نتیجه‌ای پیدا نشد','عبارت دیگری را امتحان کنید.','search');
}

function chartFocus(index) {
  const series = activeChartSeries(ctx);
  if (!series.dates.length || index<0 || index>=series.dates.length || Number.isNaN(index) || ctx.chartFocus===index) return;
  ctx.chartFocus = index;
  const {target, compare} = chartOptions(ctx);
  const chart = document.querySelector('#chart');
  if (!chart) return;
  chart.innerHTML = activityChart(series,target,compare,index);
  document.querySelector('#chart-number').textContent = fa(series.daily[index]);
  document.querySelector('#chart-day').textContent = localDate(series.dates[index]);
}
function chartTable() {
  const series = activeChartSeries(ctx);
  if (!series.dates.length) return showToast('داده‌ای برای جدول در دسترس نیست.',true);
  showDialog('جدول ' + series.title, `<div class="table-wrap"><table class="data-table"><thead><tr><th>روز</th><th>مقدار</th><th>بازهٔ قبلی</th></tr></thead><tbody>
    ${series.dates.map((date,i)=>`<tr><td>${localDate(date)}</td><td>${fa(series.daily[i])}</td><td>${ctx.chartMetric === 'views' ? '—' : fa(series.previous[i] ?? 0)}</td></tr>`).join('')}</tbody></table></div>
    <div class="form-actions">${action('دریافت CSV','data-action="export-metrics"','download')}</div>`);
}
function definitions() {
  showDialog('تعریف شاخص‌ها', `<dl class="metric-definitions">
    <dt>ثبت‌نام‌های جدید (واقعی)</dt><dd>تعداد حساب‌های واقعی ایجادشده در پایگاه دادهٔ هم‌قدم در بازهٔ انتخابی.</dd>
    <dt>کاربران فعال امروز</dt><dd>افراد یکتا با دست‌کم یک بازدید یا کنش منتخب در روز تقویمی تهران.</dd>
    <dt>بازدید و درخواست صفحه</dt><dd>مجموع بازدیدهای ثبت‌شده از مرورگر و درخواست‌های صفحات سایت در گزارش سرور.</dd>
    <dt>اسکن و ورود تأییدشده</dt><dd>تعداد بلیت‌های رویداد و بلیت‌های ورود که اسکن و تأیید شده‌اند.</dd>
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
  render(true);
  return refreshLive(kind);
}

async function actionFrom(name, button) {
  const {kind,id,view,offset,days,page,route:destination,revision,version,published,title,metric} = button.dataset;
  switch (name) {
    case 'reload': return load(true);
    case 'close': return hideDialog();
    case 'live-create': return openLiveCreate(kind);
    case 'live-edit': return openLiveEdit(kind, id);
    case 'live-toggle-event': {
      const next = published === 'true';
      button.disabled = true;
      try {
        await api(`/api/live/events/${encodeURIComponent(id)}`, { published: next, revision: Number(revision) }, 'PATCH');
        showToast(next ? 'رویداد در سایت منتشر شد.' : 'رویداد به حالت پیش‌نویس تغییر یافت.');
        await Promise.all([refreshSummary(), refreshLive('events')]);
      } finally {
        button.disabled = false;
      }
      return;
    }
    case 'live-delete': {
      const label = title || id;
      if (!window.confirm(`آیا از حذف «${label}» مطمئن هستید؟ این تغییر مستقیماً روی سایت اعمال می‌شود.`)) return;
      button.disabled = true;
      try {
        const body = kind === 'events' ? { revision: Number(revision) }
          : kind === 'content' ? { version: Number(version), title: label }
          : undefined;
        await api(`/api/live/${kind}/${encodeURIComponent(id)}`, body, 'DELETE');
        hideDialog();
        showToast(`«${label}» حذف شد.`);
        await Promise.all([refreshState(), refreshSummary(), ctx.route === kind ? refreshLive(kind) : Promise.resolve()]);
      } finally {
        button.disabled = false;
      }
      return;
    }
    case 'live-blog-publish-now': {
      const form = dialog.querySelector('#live-blog-form');
      if (!form || !form.reportValidity()) return;
      return submitLiveBlog(form, true);
    }
    case 'clear-blog-cover': {
      const form = dialog.querySelector('#live-blog-form');
      if (!form) return;
      form.elements.coverImage.value = '';
      form.elements.coverAlt.value = '';
      form.querySelector('#blog-cover-preview').innerHTML = '';
      button.hidden = true;
      return;
    }
    case 'live-revoke-sessions': {
      if (!window.confirm('همهٔ نشست‌های فعال این کاربر بسته شود؟ کاربر باید دوباره وارد شود.')) return;
      button.disabled = true;
      try {
        const res = await api(`/api/live/users/${encodeURIComponent(id)}`, { revokeSessions: true }, 'PATCH');
        showToast(`${fa(res.revokedSessions ?? 0)} نشست فعال بسته شد.`);
        await openLiveEdit('users', id);
      } finally {
        button.disabled = false;
      }
      return;
    }
    case 'clear-instagram': {
      if (!window.confirm('گزارش دستی کلیک لینک بیوی اینستاگرام پاک شود؟')) return;
      await mutateWorkspace('instagram', { clear: true });
      hideDialog();
      showToast('گزارش اینستاگرام پاک شد.');
      return refreshDaily();
    }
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
    case 'sections': return showDialog('بخش‌های پنل',sectionLinks(ctx.route, ctx.capabilities));
    case 'refresh-summary': return refreshSummary();
    case 'refresh-live': return refreshLive();
    case 'refresh-daily': return refreshDaily();
    case 'shift-daily': return selectDailyDay(shiftDay(ctx.dailyDay,Number(offset)));
    case 'edit-instagram': return showDialog('گزارش اینستاگرام',instagramForm(ctx.state.instagramReport,ctx.today),{
      autofocus:'input[name="bioLinkTaps"]'
    });
    case 'live-page': {
      const active = ctx.route;
      liveList(active).page = Number(page);
      await refreshLive(active);
      if (ctx.route === active) document.querySelector('#live-result-heading')?.focus({preventScroll:true});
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
    case 'blog-drafts': return searchSection('content',{status:'draft',query:''});
    case 'range':
      ctx.range=Number(days); remember('range',ctx.range);
      await refreshMetrics();
      return document.querySelector('[data-action="range"][aria-pressed="true"]')?.focus({preventScroll:true});
    case 'chart-metric':
      ctx.chartMetric = metric; remember('chartMetric', metric); ctx.chartFocus = null;
      render();
      return document.querySelector('[data-action="chart-metric"][aria-pressed="true"]')?.focus({preventScroll:true});
    case 'compare':
      ctx.compare=!ctx.compare; remember('compare',ctx.compare); render();
      return document.querySelector('[data-action="compare"]')?.focus({preventScroll:true});
    case 'search': return openSearch();
    case 'navigate': hideDialog(); location.hash=destination; return;
    case 'chart-table': return chartTable();
    case 'refresh-metrics': return refreshMetrics();
    case 'export-metrics': return exportMetrics();
    case 'export-live': return exportLive(button);
    case 'export-audit':
      return download('hamghadam-audit-'+ctx.today+'.csv',csv(['time','actor','action','kind','title'],ctx.state.audit.map(row=>[row.time,row.actor,row.action,row.kind,row.title])));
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
  if (target.form?.id === 'live-blog-form' && target.name === 'title' && !target.form.dataset.id) {
    const slugField = target.form.elements.slug;
    if (slugField && !slugField.dataset.touched) {
      slugField.value = target.value.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 100);
    }
  }
  if (target.form?.id === 'live-blog-form' && target.name === 'slug') {
    target.dataset.touched = '1';
  }
});
document.addEventListener('change',event=>{
  const target = event.target;
  if (target.id === 'daily-date-input') {
    if (!target.value || !target.checkValidity()) target.value = ctx.dailyDay;
    else selectDailyDay(target.value);
    return;
  }
  if (target.id === 'blog-cover-file') {
    void handleBlogCoverUpload(target);
    return;
  }
  if (target.dataset.liveFilter) {
    Object.assign(liveList(ctx.route),{[target.dataset.liveFilter]:target.value,page:1});
    void refreshLive();
  }
});
document.addEventListener('submit',async event=>{
  const form = event.target;
  const handled = ['live-event-form','live-blog-form','live-user-form','live-support-form','live-category-form','live-host-form','settings-form','import-form','instagram-form'];
  if (!handled.includes(form.id)) return;
  event.preventDefault();
  if (form.id==='live-event-form') return submitLiveEvent(form);
  if (form.id==='live-blog-form') return submitLiveBlog(form, false);
  if (form.id==='live-user-form') return submitLiveUser(form);
  if (form.id==='live-support-form') return submitLiveSupport(form);
  if (form.id==='live-category-form') return submitLiveCategory(form);
  if (form.id==='live-host-form') return submitLiveHost(form);
  if (form.id==='import-form') return doImport(form);
  if (form.id==='instagram-form') return saveInstagram(form);
  const error = form.querySelector('#settings-error');
  error.textContent='';
  const submit = form.querySelector('[type=submit]');
  const fields = new FormData(form);
  submit.disabled=true;
  try {
    await mutateWorkspace('settings',{target:Number(fields.get('target')),source:'imported',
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
