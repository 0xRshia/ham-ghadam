import { shiftDay, trackedEventLabels } from './model.js';
import { action, esc, fa, localDate, pill } from './ui.js';

export function liveEventForm(ctx, event = null) {
  const categories = ctx.categoryItems ?? [];
  const organizers = ctx.organizers ?? [];
  const sheetManaged = Boolean(event?.sheet_managed);
  const locked = Boolean(event?.hasReservations);
  const startDate = event?.startDate || shiftDay(ctx.today, 1);
  const endDate = event?.endDate || startDate;
  const startTime = event?.startTime || '18:00';
  const endTime = event?.endTime || '20:00';
  const ro = sheetManaged ? ' disabled' : '';
  const locRo = sheetManaged || locked ? ' disabled' : '';

  return `<form id="live-event-form" data-id="${esc(event?.id ?? '')}" data-revision="${esc(event?.revision ?? '')}" data-sheet="${sheetManaged ? '1' : ''}">
    ${sheetManaged ? '<p class="form-hint">این رویداد از شیت همگام‌سازی می‌شود؛ می‌توانید دسته‌بندی، قیمت و پیوند خرید بیرونی آن را اینجا ویرایش کنید.</p>' : ''}
    ${locked && !sheetManaged ? '<p class="form-hint">برای این رویداد رزرو ثبت شده است؛ زمان، مکان و برگزارکننده قابل تغییر نیستند.</p>' : ''}
    <div class="form-grid">
      <label class="field full"><span>عنوان رویداد *</span>
        <input name="title" type="text" maxlength="160" required value="${esc(event?.title ?? '')}"${ro}>
      </label>
      <label class="field"><span>دسته‌بندی *</span>
        <select name="category" required>
          ${categories.map(cat => `<option value="${esc(cat.id)}" ${(event?.category === cat.id || event?.category === cat.label) ? 'selected' : ''}>${esc(cat.label)}</option>`).join('')}
        </select>
      </label>
      <label class="field"><span>شهر *</span>
        <input name="city" type="text" maxlength="60" required value="${esc(event?.city ?? 'تهران')}"${locRo}>
      </label>
      <label class="field"><span>نام مکان / محل برگزاری *</span>
        <input name="venue" type="text" maxlength="120" required value="${esc(event?.venue ?? '')}"${locRo}>
      </label>
      <label class="field"><span>ظرفیت (اختیاری)</span>
        <input name="capacity" type="number" dir="ltr" min="1" max="100000" value="${esc(event?.capacity ?? '')}"${ro}>
      </label>
      <label class="field full"><span>نشانی کامل</span>
        <input name="address" type="text" maxlength="300" value="${esc(event?.address ?? '')}"${locRo}>
      </label>
      <label class="field"><span>تاریخ شروع (میلادی) *</span>
        <input name="startDate" type="date" dir="ltr" required value="${esc(startDate)}"${locRo}>
      </label>
      <label class="field"><span>ساعت شروع *</span>
        <input name="startTime" type="time" dir="ltr" required value="${esc(startTime)}"${locRo}>
      </label>
      <label class="field"><span>تاریخ پایان (میلادی) *</span>
        <input name="endDate" type="date" dir="ltr" required value="${esc(endDate)}"${locRo}>
      </label>
      <label class="field"><span>ساعت پایان *</span>
        <input name="endTime" type="time" dir="ltr" required value="${esc(endTime)}"${locRo}>
      </label>
      <label class="field"><span>قیمت (تومان — ۰ برای رایگان)</span>
        <input name="price" type="number" dir="ltr" min="0" step="1000" value="${esc(event?.price ?? 0)}">
      </label>
      <label class="field"><span>قیمت قبل از تخفیف (اختیاری)</span>
        <input name="original_price" type="number" dir="ltr" min="0" step="1000" value="${esc(event?.original_price ?? '')}">
      </label>
      <label class="field full"><span>لینک خرید در سایت برگزارکننده (اختیاری)</span>
        <input name="external_booking_url" type="url" dir="ltr" placeholder="https://..." value="${esc(event?.external_booking_url ?? '')}">
        <small>اگر ثبت شود، دکمهٔ خرید کاربر را مستقیم به همین صفحه هدایت می‌کند.</small>
      </label>
      ${sheetManaged ? '' : `
      <label class="field"><span>برگزارکننده</span>
        <select name="organizer_id"${locRo}>
          <option value="">نام دلخواه پایین</option>
          ${organizers.map(o => `<option value="${esc(o.id)}" ${event?.organizer_id === o.id ? 'selected' : ''}>${esc(o.name)}${o.instagram_handle ? ' (@' + esc(o.instagram_handle) + ')' : ''}</option>`).join('')}
        </select>
      </label>
      <label class="field"><span>نام برگزارکننده (در صورت انتخاب‌نشدن)</span>
        <input name="organizer_name" type="text" maxlength="80" placeholder="مثلاً هم‌قدم" value="${esc(event?.organizer_name ?? '')}"${locRo}>
      </label>
      <label class="field full"><span>پیوند نقشه (Google Maps / نشان) *</span>
        <input name="maps_url" type="url" dir="ltr" required placeholder="https://maps.app.goo.gl/..." value="${esc(event?.maps_url ?? '')}"${locRo}>
      </label>
      <label class="field full"><span>پیوند اینستاگرام رویداد (اختیاری)</span>
        <input name="instagram_url" type="url" dir="ltr" placeholder="https://instagram.com/..." value="${esc(event?.instagram_url ?? '')}"${ro}>
      </label>
      <label class="field full"><span>توضیحات رویداد</span>
        <textarea name="description" rows="5" maxlength="10000"${ro}>${esc(event?.description ?? '')}</textarea>
      </label>
      <label class="check-row full">
        <input name="published" type="checkbox" ${(event ? event.published : true) ? 'checked' : ''}>
        انتشار عمومی در وب‌اپ هم‌قدم
      </label>`}
    </div>
    <div id="live-form-error" class="form-error" role="alert"></div>
    <div class="form-actions">
      <button type="submit" class="button primary">${event ? 'ذخیرهٔ تغییرات رویداد' : 'ایجاد رویداد در سایت'}</button>
      ${action('بستن','data-action="close"','','button subtle')}
      ${event ? `<a class="button" href="/studio/?event=${esc(encodeURIComponent(event.id))}" target="_blank" rel="noopener noreferrer">ساخت پوستر در استودیو</a>` : ''}
      ${event && ctx.capabilities?.canEditFast ? `<a class="button" href="/fast/events/${esc(encodeURIComponent(event.id))}">ویرایشگر کامل (تصاویر و سانس)</a>` : ''}
      ${event && ctx.capabilities?.canEditFast ? `<a class="button" href="/fast/events/${esc(encodeURIComponent(event.id))}/photos">ویرایش و قاب‌بندی عکس‌ها</a>` : ''}
      ${event && event.canDelete ? action('حذف رویداد',`data-action="live-delete" data-kind="events" data-id="${esc(event.id)}" data-revision="${esc(event.revision)}" data-title="${esc(event.title)}"`,'trash','button danger-subtle') : ''}
    </div>
  </form>`;
}

export function liveBlogForm(post = null, journalOrigin = '') {
  const coverSrc = post?.coverImage && journalOrigin && post.coverImage.startsWith('/media/')
    ? journalOrigin + post.coverImage : '';
  const pubLocal = post?.publishedAt
    ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(post.publishedAt)).replace(' ', 'T')
    : '';
  return `<form id="live-blog-form" data-id="${esc(post?.id ?? '')}" data-version="${esc(post?.version ?? '')}" data-origin="${esc(journalOrigin)}">
    <div class="form-grid">
      <label class="field full"><span>عنوان مطلب *</span>
        <input name="title" type="text" maxlength="180" required value="${esc(post?.title ?? '')}">
      </label>
      <label class="field"><span>نامک (Slug) *</span>
        <input name="slug" type="text" dir="ltr" maxlength="140" required placeholder="weekend-events-tehran" value="${esc(post?.slug ?? '')}">
      </label>
      <label class="field"><span>نوع محتوا</span>
        <select name="kind" ${post ? 'disabled' : ''}>
          <option value="article" ${(post?.kind ?? 'article') === 'article' ? 'selected' : ''}>مقالهٔ مجله</option>
          <option value="page" ${post?.kind === 'page' ? 'selected' : ''}>صفحهٔ مجله</option>
        </select>
        ${post ? `<input type="hidden" name="kind" value="${esc(post.kind)}">` : ''}
      </label>
      <label class="field"><span>دسته‌بندی</span>
        <input name="category" type="text" maxlength="80" placeholder="مثلاً گزارش رویداد" value="${esc(post?.category ?? '')}">
      </label>
      <label class="field"><span>نویسنده</span>
        <input name="author" type="text" maxlength="100" placeholder="تحریریهٔ هم‌قدم" value="${esc(post?.author ?? 'تحریریهٔ هم‌قدم')}">
      </label>
      <label class="field"><span>وضعیت انتشار</span>
        <select name="status">
          <option value="draft" ${(post?.status ?? 'draft') === 'draft' ? 'selected' : ''}>پیش‌نویس</option>
          <option value="published" ${post?.status === 'published' ? 'selected' : ''}>منتشرشده</option>
        </select>
      </label>
      <label class="field"><span>زمان انتشار (اختیاری — وقت تهران)</span>
        <input name="publishedAtLocal" type="datetime-local" dir="ltr" value="${esc(pubLocal)}">
      </label>
      <label class="field full"><span>خلاصهٔ مطلب</span>
        <textarea name="excerpt" rows="2" maxlength="600">${esc(post?.excerpt ?? '')}</textarea>
      </label>
      <label class="field full"><span>متن مطلب (Markdown)</span>
        <textarea name="body" rows="10" maxlength="100000">${esc(post?.body ?? '')}</textarea>
      </label>
      <div class="field full">
        <span>تصویر جلد (اختیاری)</span>
        <input type="hidden" name="coverImage" value="${esc(post?.coverImage ?? '')}">
        <div class="media-upload-row">
          <input id="blog-cover-file" type="file" accept="image/jpeg,image/png,image/webp">
          <button type="button" class="button subtle" data-action="clear-blog-cover" ${post?.coverImage ? '' : 'hidden'}>حذف جلد</button>
        </div>
        <div id="blog-cover-preview">${coverSrc ? `<img class="blog-cover-thumb" src="${esc(coverSrc)}" alt="">` : ''}</div>
      </div>
      <label class="field full"><span>توضیح تصویر جلد (Alt — در صورت داشتن تصویر الزامی)</span>
        <input name="coverAlt" type="text" maxlength="300" value="${esc(post?.coverAlt ?? '')}">
      </label>
      <label class="check-row full">
        <input name="featured" type="checkbox" ${post?.featured ? 'checked' : ''}>
        نمایش در مطالب برگزیدهٔ مجله
      </label>
      <details class="editor-details full">
        <summary>تنظیمات سئو (اختیاری)</summary>
        <div class="form-grid">
          <label class="field full"><span>عنوان سئو</span><input name="seoTitle" type="text" maxlength="180" value="${esc(post?.seoTitle ?? '')}"></label>
          <label class="field full"><span>توضیحات سئو</span><textarea name="seoDescription" rows="2" maxlength="500">${esc(post?.seoDescription ?? '')}</textarea></label>
        </div>
      </details>
    </div>
    <div id="live-form-error" class="form-error" role="alert"></div>
    <div class="form-actions">
      <button type="submit" class="button primary">${post ? 'ذخیرهٔ تغییرات مطلب' : 'ایجاد مطلب در مجله'}</button>
      <button type="button" class="button" data-action="live-blog-publish-now">انتشار فوری</button>
      ${action('بستن','data-action="close"','','button subtle')}
      ${post ? action('حذف مطلب',`data-action="live-delete" data-kind="content" data-id="${esc(post.id)}" data-version="${esc(post.version)}" data-title="${esc(post.title)}"`,'trash','button danger-subtle') : ''}
    </div>
  </form>`;
}

export function liveUserForm(detail) {
  const { user, reservations = [], entryTickets = [], support = [] } = detail;
  const roles = [
    user.isAdmin ? '<span class="pill green"><i></i>مدیر سایت</span>' : '',
    user.isHost ? '<span class="pill blue"><i></i>برگزارکننده</span>' : '',
  ].filter(Boolean).join(' ');

  return `<div class="user-summary-box">
    <div class="user-summary-meta">
      <div><small>شمارهٔ همراه</small><strong dir="ltr">${esc(user.phone)}</strong></div>
      <div><small>موجودی کیف پول</small><strong>${fa(user.wallet_balance)} تومان</strong></div>
      <div><small>نشست‌های فعال</small><strong>${fa(user.active_sessions)}</strong></div>
      <div><small>تاریخ ثبت‌نام</small><strong>${localDate(user.created_at,{year:'numeric'})}</strong></div>
    </div>
    ${roles ? `<div class="user-roles">${roles}</div>` : ''}
  </div>
  <form id="live-user-form" data-id="${esc(user.id)}">
    <div class="form-grid">
      <label class="field"><span>نام و نام خانوادگی</span>
        <input name="name" type="text" maxlength="80" value="${esc(user.name ?? '')}">
      </label>
      <label class="field"><span>شمارهٔ همراه</span>
        <input name="phone" type="tel" dir="ltr" maxlength="20" required value="${esc(user.phone ?? '')}">
      </label>
      <label class="field full"><span>شهر</span>
        <input name="city" type="text" maxlength="60" value="${esc(user.city ?? '')}">
      </label>
      <label class="field full"><span>بیوگرافی</span>
        <textarea name="bio" rows="3" maxlength="500">${esc(user.bio ?? '')}</textarea>
      </label>
      <label class="check-row full">
        <input name="onboarding_completed" type="checkbox" ${user.onboarding_completed ? 'checked' : ''}>
        پروفایل تکمیل شده است
      </label>
    </div>
    <div id="live-form-error" class="form-error" role="alert"></div>
    <div class="form-actions">
      <button type="submit" class="button primary">ذخیرهٔ اطلاعات کاربر</button>
      ${user.active_sessions > 0 ? action('خروج از همهٔ دستگاه‌ها',`data-action="live-revoke-sessions" data-id="${esc(user.id)}"`,'','button danger-subtle') : ''}
      ${action('بستن','data-action="close"','','button subtle')}
    </div>
  </form>
  ${reservations.length ? `<details class="editor-details" open><summary>رزروهای رویداد (${fa(reservations.length)})</summary>
    <div class="detail-list">${reservations.map(r => `<div><span>${esc(r.title)} · ${fa(r.quantity)} نفر</span><strong>${fa(r.total)} تومان · ${esc(r.status)}</strong></div>`).join('')}</div></details>` : ''}
  ${entryTickets.length ? `<details class="editor-details" open><summary>بلیت‌های ورود (${fa(entryTickets.length)})</summary>
    <div class="detail-list">${entryTickets.map(t => `<div><span>${esc(t.attendee_name)}</span><strong>${localDate(t.issued_at,{year:'numeric'})}</strong></div>`).join('')}</div></details>` : ''}
  ${support.length ? `<details class="editor-details"><summary>پیام‌های پشتیبانی (${fa(support.length)})</summary>
    <div class="detail-list">${support.map(s => `<div><span>${esc(s.subject)}</span><strong>${localDate(s.created_at,{year:'numeric'})}</strong></div>`).join('')}</div></details>` : ''}`;
}

export function liveSupportForm(ticket) {
  return `<div class="user-summary-box">
    <div class="user-summary-meta">
      <div><small>فرستنده</small><strong>${esc(ticket.name)}</strong></div>
      <div><small>شماره / ایمیل</small><strong dir="ltr">${esc(ticket.phone || ticket.email || '—')}</strong></div>
      <div><small>زمان دریافت</small><strong>${localDate(ticket.created_at,{year:'numeric',hour:'2-digit',minute:'2-digit'})}</strong></div>
      <div><small>وضعیت فعلی</small><div>${pill(ticket.status === 'new' ? 'open' : ticket.status)}</div></div>
    </div>
  </div>
  <div class="support-body"><strong>${esc(ticket.subject)}</strong><p>${esc(ticket.message)}</p></div>
  <form id="live-support-form" data-id="${esc(ticket.id)}">
    <label class="field"><span>تغییر وضعیت پیگیری</span>
      <select name="status">
        <option value="new" ${ticket.status === 'new' ? 'selected' : ''}>تازه</option>
        <option value="in_progress" ${ticket.status === 'in_progress' ? 'selected' : ''}>در حال پیگیری</option>
        <option value="resolved" ${ticket.status === 'resolved' ? 'selected' : ''}>بسته‌شده</option>
      </select>
    </label>
    <div id="live-form-error" class="form-error" role="alert"></div>
    <div class="form-actions">
      <button type="submit" class="button primary">ذخیرهٔ وضعیت</button>
      ${action('بستن','data-action="close"','','button subtle')}
    </div>
  </form>`;
}

export function liveCategoryForm() {
  return `<form id="live-category-form">
    <label class="field full"><span>نام دسته‌بندی جدید *</span>
      <input name="label" type="text" maxlength="60" required placeholder="مثلاً عکاسی یا طبیعت‌گردی">
      <small>این دسته‌بندی بلافاصله در صفحهٔ رویدادها و فرم ثبت رویداد فعال می‌شود.</small>
    </label>
    <div id="live-form-error" class="form-error" role="alert"></div>
    <div class="form-actions">
      <button type="submit" class="button primary">افزودن دسته‌بندی</button>
      ${action('بستن','data-action="close"','','button subtle')}
    </div>
  </form>`;
}

export function liveHostForm(host = null) {
  return `<form id="live-host-form" data-id="${esc(host?.id ?? '')}">
    <div class="form-grid">
      <label class="field full"><span>نام برگزارکننده *</span>
        <input name="name" type="text" maxlength="80" required value="${esc(host?.name ?? '')}">
      </label>
      <label class="field full"><span>شناسهٔ اینستاگرام (بدون @ — اختیاری)</span>
        <input name="instagram_handle" type="text" dir="ltr" maxlength="60" placeholder="hamghadam.app" value="${esc(host?.instagram_handle ?? '')}">
      </label>
    </div>
    <div id="live-form-error" class="form-error" role="alert"></div>
    <div class="form-actions">
      <button type="submit" class="button primary">${host ? 'ذخیرهٔ برگزارکننده' : 'افزودن برگزارکننده'}</button>
      ${action('بستن','data-action="close"','','button subtle')}
    </div>
  </form>`;
}

export function importForm() {
  return `<form id="import-form">
    <p class="form-hint">فایل UTF-8 با قالب CSV یا JSON، حداکثر ۲۰۰۰ رویداد. شناسه‌ها باید مستعار و پایدار باشند.</p>
    <label class="field"><span>فایل رویدادهای تحلیلی</span><input type="file" name="events" accept=".csv,.json,text/csv,application/json" required></label>
    <div class="form-error" id="import-error" role="alert"></div>
    <details class="editor-details"><summary>ستون‌ها و نام کنش‌ها</summary>
      <p dir="ltr"><code>event_id,visitor_id,name,happened_at,channel,event_key,detail,traffic</code></p>
      <p>چهار ستون اول الزامی هستند. زمان باید شامل منطقهٔ زمانی باشد. مقدار <code>staff</code>، <code>test</code> و <code>bot</code> در ستون ترافیک نادیده گرفته می‌شود.</p>
      <ul>${Object.entries(trackedEventLabels).map(([key,label])=>`<li>${label} <code>${key}</code></li>`).join('')}</ul>
    </details>
    <div class="form-actions"><button type="submit" class="button primary">وارد کردن رویدادها</button>${action('دریافت نمونه CSV','data-action="import-template"','download')}</div>
  </form>`;
}
