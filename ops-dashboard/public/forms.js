import { eventEffectiveStatus, imageNames, neighborhoods, recordLabels, recordStatuses, statusLabels, trackedEventLabels } from './model.js';
import { action, esc, fa, icon, localDate, pill, safeImage } from './ui.js';

const defaults = {events:'draft', hosts:'pending', venues:'active', content:'draft', users:'active', tickets:'open'};
const input = (label, name, extra = {}) => ({label,name,type:'text', ...extra});
const select = (label,name,options,extra={}) => ({label,name,type:'select',options,...extra});
const textarea = (label,name,extra={}) => ({label,name,type:'textarea',full:true,...extra});
const date = (label,name,extra={}) => input(label,name,{type:'date',dir:'ltr',...extra});
const urlInput = (label,name,extra={}) => input(label,name,{type:'url',dir:'ltr',placeholder:'https://…',...extra});
const choices = values => values.map(value=>[value,value]);
const relation = rows => [['','انتخاب نشده'],...rows.map(row=>[row.id,row.title])];
const statuses = kind => select('وضعیت', 'status', recordStatuses[kind].map(key=>[key,statusLabels[key]]),{required:true});
const schedule = input('زمان انتشار به وقت تهران','publishAt',{type:'datetime-local',dir:'ltr',schedule:true,full:true});
const featured = {label:'نمایش در منتخب‌ها', name:'featured',type:'checkbox',full:true};
const images = select('تصویر از کتابخانه','image', [['','تصویر پیش‌فرض'],...imageNames],{});
const imageUrl = urlInput('پیوند تصویر دلخواه', 'imageUrl');
const heading = input('عنوان', 'title', {required:true,full:true,max:130});

function spec(kind, ctx) {
  const {state, categories} = ctx;
  if (kind === 'events') return [
    heading, select('موضوع','category',choices(categories),{required:true}),statuses(kind),
    date('تاریخ شروع','date',{required:true}),date('تاریخ پایان','ends'),
    input('ساعت یا بازهٔ برگزاری','time',{placeholder:'۱۷:۰۰'}), select('برگزارکننده','hostId',relation(state.hosts)),
    select('محل برگزاری','venueId',relation(state.venues)), urlInput('پیوند رویداد','url'),
    input('نشانی','address',{full:true,max:300,hint:'با انتخاب مکان، نشانی ثبت‌شده پیشنهاد می‌شود.'}),
    schedule, images, imageUrl, textarea('توضیحات رویداد','description'),featured
  ];
  if (kind === 'hosts') return [
    heading,input('مسئول تماس','contact'),statuses(kind),
    input('راه ارتباطی','handle',{full:true,placeholder:'شماره، ایمیل یا شناسهٔ شبکهٔ اجتماعی'}),
    textarea('یادداشت داخلی','notes')
  ];
  if (kind === 'venues') return [
    heading, select('محله','neighborhood',[['','انتخاب نشده'],...choices(neighborhoods)]),statuses(kind),
    input('نشانی','address',{full:true,max:300}),
    input('عرض جغرافیایی','lat',{dir:'ltr',type:'number',step:'any',min:-90,max:90}),
    input('طول جغرافیایی','lng',{dir:'ltr',type:'number',step:'any',min:-180,max:180}),
    urlInput('پیوند مسیریابی','url',{full:true})
  ];
  if (kind === 'content') return [
    heading,input('موضوع','category'),statuses(kind),input('نویسنده','author'),
    input('شناسهٔ مطلب','slug',{dir:'ltr',pattern:'[a-z0-9]+(?:-[a-z0-9]+)*',placeholder:'weekend-in-tehran'}),
    date('تاریخ مطلب','date'),schedule,images,imageUrl,textarea('متن مطلب','description'),featured
  ];
  if (kind === 'users') return [
    heading,input('شناسهٔ کاربر در وب‌اپ','externalId',{dir:'ltr'}),statuses(kind),
    date('تاریخ ثبت','joined'),textarea('یادداشت داخلی','notes')
  ];
  return [
    heading, statuses(kind),select('اولویت','priority',[['normal','عادی'],['high','فوری']]),
    select('پروندهٔ کاربر','userId',relation(state.users)),date('تاریخ ثبت','date'),
    textarea('شرح درخواست','description'),textarea('یادداشت پیگیری','notes')
  ];
}
function field(def, values) {
  const {type,name,label,options,dir,required,full,schedule,hint} = def;
  const value = values[name] ?? '';
  const requiredAttr = required ? ' required' : '';
  const direction = dir ? ` dir="${dir}"` : '';
  if (type === 'checkbox') return `<label class="check-row full"><input name="${name}" type="checkbox" ${value ? 'checked' : ''}>${label}</label>`;
  let control;
  if (type === 'textarea') control = `<textarea name="${name}" rows="${name==='description' ? 5 : 3}" maxlength="16000"${requiredAttr}>${esc(value)}</textarea>`;
  else if (type === 'select') control = `<select name="${name}"${requiredAttr}>${options.map(([key,text])=>`<option value="${esc(key)}" ${String(value)===key?'selected':''}>${esc(text)}</option>`).join('')}</select>`;
  else control = `<input type="${type}" name="${name}" value="${esc(value)}"${requiredAttr}${direction}
      ${def.max && ['text','url'].includes(type) ? `maxlength="${def.max}"` : ''}
      ${def.placeholder ? `placeholder="${esc(def.placeholder)}"` : ''}
      ${def.pattern ? `pattern="${esc(def.pattern)}"` : ''}
      ${def.min !== undefined ? `min="${def.min}" max="${def.max}"` : ''}
      ${def.step ? `step="${def.step}"` : ''}>`;
  return `<label class="field ${full?'full':''}" ${schedule ? 'data-schedule' + (values.status!=='scheduled' ? ' hidden' : '') : ''}><span>${label}${required ? '<span aria-hidden="true"> *</span>' : ''}</span>${control}${hint ? `<small>${hint}</small>` : ''}</label>`;
}
export function formRecord(ctx,kind,old,initial) {
  const {state, categories} = ctx;
  const values = {
    date: ctx.today, joined: ctx.today, category:kind==='events'?categories[0]:'',
    status:defaults[kind], priority:'normal',
    ...(old ? {...old,status:eventEffectiveStatus(old)} : {}),
    ...initial
  };
  if (values.image?.startsWith('https://')) {
    values.imageUrl = values.image;
    values.image = '';
  }
  const impact = kind==='events' || kind==='content';
  const related = kind==='hosts' || kind==='venues' ? state.events.filter(row => row[kind==='hosts'?'hostId':'venueId']===old?.id) : [];
  return `<form id="record-form" data-kind="${kind}" data-id="${esc(old?.id ?? crypto.randomUUID())}">
    <div class="form-grid">${spec(kind,ctx).map(control=>field(control,values)).join('')}</div>
    ${impact ? `<details class="editor-details"><summary>پیش‌نمایش ${recordLabels[kind]}</summary><div id="record-preview">${preview(ctx,kind,values)}</div></details>` : ''}
    ${related.length ? `<details class="editor-details"><summary>${fa(related.length)} رویداد مرتبط</summary><div class="search-results">${related.map(item=>action(item.title,`data-action="edit" data-kind="events" data-id="${esc(item.id)}"`,'calendar','button')).join('')}</div></details>` : ''}
    <div id="record-error" class="form-error" role="alert"></div>
    <div class="form-actions"><button type="submit" class="button primary">ذخیرهٔ ${recordLabels[kind]}</button>
      ${action('بستن','data-action="close"','','button subtle')}
      ${old && kind==='events' && values.status==='review' ? action('تأیید و انتشار','data-action="editor-publish"','check') : ''}
      ${old && kind==='events' && ['published','scheduled'].includes(values.status) ? action('لغو رویداد','data-action="editor-cancel"') : ''}
      ${old && kind==='tickets' && values.status!=='resolved' ? action('علامت‌گذاری حل‌شده','data-action="editor-resolve"','check') : ''}
    </div>
  </form>`;
}
function link(value) {
  try {
    const url = new URL(value);
    return url.protocol==='https:' && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}
export function preview(ctx,kind,values) {
  const venue = ctx.state.venues.find(row => row.id===values.venueId);
  const mapUrl = link(venue?.url) || (venue?.lat && venue?.lng ? 'https://www.openstreetmap.org/?mlat='+encodeURIComponent(venue.lat)+'&mlon='+encodeURIComponent(venue.lng) : '');
  const webUrl = link(values.url);
  return `<div class="preview-card"><img src="${esc(safeImage(values.imageUrl || values.image))}" alt=""><div>
    <div class="preview-meta">${pill(values.status || 'draft')}${values.category ? `<span>${icon('tag',15)}${esc(values.category)}</span>` : ''}</div>
    <h3>${esc(values.title || 'عنوان '+recordLabels[kind])}</h3>
    <div class="preview-meta">${values.date ? `<span>${icon('calendar',15)} ${localDate(values.date)}${values.ends ? ' تا '+localDate(values.ends) : ''}${values.time ? ' · '+esc(values.time) : ''}</span>` : ''}
    ${venue || values.address ? `<span>${icon('pin',15)} ${esc(venue?.title || values.address)}</span>` : ''}</div>
    ${values.description ? `<p>${esc(values.description)}</p>` : ''}
    ${mapUrl || webUrl ? `<div class="preview-links">
      ${mapUrl ? `<a href="${esc(mapUrl)}" rel="noopener noreferrer" target="_blank" class="text-link">نمایش مسیر</a>` : ''}
      ${webUrl ? `<a href="${esc(webUrl)}" rel="noopener noreferrer" target="_blank" class="text-link">صفحهٔ رویداد</a>` : ''}
    </div>` : ''}</div></div>`;
}
export function importForm() {
  return `<form id="import-form">
    <p class="form-hint">فایل UTF-8 با قالب CSV یا JSON، حداکثر ۲۰۰۰ رویداد. شناسه‌ها باید مستعار و پایدار باشند.</p>
    <label class="field"><span>فایل رویدادهای تحلیلی</span><input type="file" name="events" accept=".csv,.json,text/csv,application/json" required></label>
    <label class="check-row"><input type="checkbox" name="useImported" checked> پس از ورود، آمار واردشده را نمایش بده</label>
    <div class="form-error" id="import-error" role="alert"></div>
    <details class="editor-details"><summary>ستون‌ها و نام کنش‌ها</summary>
      <p dir="ltr"><code>event_id,visitor_id,name,happened_at,channel,event_key,detail,traffic</code></p>
      <p>چهار ستون اول الزامی هستند. زمان باید شامل منطقهٔ زمانی باشد. مقدار <code>staff</code>، <code>test</code> و <code>bot</code> در ستون ترافیک نادیده گرفته می‌شود.</p>
      <ul>${Object.entries(trackedEventLabels).map(([key,label])=>`<li>${label} <code>${key}</code></li>`).join('')}</ul>
    </details>
    <div class="form-actions"><button type="submit" class="button primary">وارد کردن رویدادها</button>${action('دریافت نمونه CSV','data-action="import-template"','download')}</div>
  </form>`;
}
