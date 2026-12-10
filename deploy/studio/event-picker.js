(function(){
  'use strict';
  const picker = document.getElementById('hgEventPicker');
  if (!picker) return;
  if (location.protocol === 'file:') {
    picker.hidden = true;
    return;
  }

  const searchEl = document.getElementById('hgEventSearch');
  const selectEl = document.getElementById('hgEventSelect');
  const loadBtn = document.getElementById('hgLoadEvent');
  const reloadBtn = document.getElementById('hgReloadEvents');
  const countEl = document.getElementById('hgEventCount');
  const statusEl = document.getElementById('hgEventStatus');
  const viewLink = document.getElementById('hgViewEventLink');

  const faDigits = v => String(v ?? '').replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
  const faPrice = n => new Intl.NumberFormat('fa-IR').format(n);
  const clip = (s, max) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

  const fmtWeekday = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', weekday: 'long' });
  const fmtDay = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', day: 'numeric' });
  const fmtMonth = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', month: 'long' });
  const fmtYear = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', year: 'numeric' });
  const fmtDayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', calendar: 'gregory', numberingSystem: 'latn' });
  const fmtClock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

  let allEvents = [];
  let categoryMap = {};
  let loadingPoster = false;

  function setStatus(text, tone = '') {
    statusEl.textContent = text;
    if (tone) statusEl.dataset.tone = tone;
    else delete statusEl.dataset.tone;
  }

  function normSearch(s) {
    return String(s ?? '').toLowerCase()
      .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replaceAll('\u200c', ' ').trim();
  }

  function mapEventToStudio(ev) {
    const startMs = typeof ev.starts_at === 'number' && Number.isFinite(ev.starts_at) ? ev.starts_at : null;
    const endMs = typeof ev.ends_at === 'number' && Number.isFinite(ev.ends_at) ? ev.ends_at : null;
    const sched = ev.schedule && typeof ev.schedule === 'object' ? ev.schedule : null;

    let day = '', date = '', year = '', hours = '';
    if (startMs) {
      const startDate = new Date(startMs);
      const startKey = fmtDayKey.format(startDate);
      const endDate = endMs ? new Date(endMs) : null;
      const endKey = endDate ? fmtDayKey.format(endDate) : startKey;
      year = fmtYear.format(startDate);
      const sClock = fmtClock.format(startDate);
      const eClock = endDate ? fmtClock.format(endDate) : '';

      if (startKey === endKey || !endDate) {
        day = fmtWeekday.format(startDate);
        date = fmtDay.format(startDate) + ' ' + fmtMonth.format(startDate);
        if (sClock && sClock !== '00:00') {
          hours = eClock && eClock !== sClock && eClock !== '00:00'
            ? faDigits(sClock) + ' تا ' + faDigits(eClock)
            : faDigits(sClock);
        }
      } else {
        const sMonth = fmtMonth.format(startDate);
        const eMonth = fmtMonth.format(endDate);
        // A single weekday beside a date range reads as the only open day.
        day = '';
        date = sMonth === eMonth
          ? fmtDay.format(startDate) + ' تا ' + fmtDay.format(endDate) + ' ' + eMonth
          : fmtDay.format(startDate) + ' ' + sMonth + ' تا ' + fmtDay.format(endDate) + ' ' + eMonth;
        if (sched && sched.time_text) {
          hours = faDigits(sched.time_text);
        } else if (sClock && sClock !== '00:00') {
          hours = eClock && eClock !== sClock && eClock !== '00:00'
            ? faDigits(sClock) + ' تا ' + faDigits(eClock)
            : faDigits(sClock);
        }
      }
      if (sched && sched.date_text && !date) date = faDigits(sched.date_text);
    } else if (sched) {
      if (sched.date_text) date = faDigits(sched.date_text);
      if (sched.time_text) hours = faDigits(sched.time_text);
    }

    const catLabel = ev.category_label || categoryMap[ev.category] || ev.category || '';
    const price = typeof ev.minimum_price === 'number' ? ev.minimum_price : (typeof ev.price === 'number' ? ev.price : 0);
    const admission = price > 0 ? faPrice(price) + ' تومان' : 'ورود آزاد';
    // Venues are entered as "Persian | English"; drop empty segments and stray spaces.
    const venue = String(ev.venue || '').split('|').map(part => part.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | ');
    const city = String(ev.city || '').trim();
    const loc = [venue, city && !venue.includes(city) ? city : ''].filter(Boolean).join('، ');

    return {
      title: clip(ev.title || 'رویداد هم‌قدم', 84),
      kind: clip(catLabel, 56),
      day: clip(day, 18),
      date: clip(date, 28),
      year: clip(year, 8),
      hours: clip(hours, 34),
      admission: clip(admission, 26),
      location: clip(loc, 78),
      web: clip(location.host || 'web.hmghadam.app', 65),
    };
  }

  async function fetchPosterBlob(url) {
    if (!url) return null;
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (['image/png', 'image/jpeg', 'image/webp'].includes(blob.type)) return blob;
    // Normalize unexpected image MIME types via canvas so posterFromFile accepts it.
    const objUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise((ok, fail) => {
        const el = new Image();
        el.onload = () => ok(el);
        el.onerror = fail;
        el.src = objUrl;
      });
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d').drawImage(img, 0, 0);
      return await new Promise(ok => c.toBlob(b => ok(b), 'image/webp', 0.92));
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  }

  async function fetchFullEvent(id, cached) {
    if (cached && cached._full) return cached;
    try {
      const r = await fetch('/api/events/' + encodeURIComponent(id), { credentials: 'same-origin' });
      if (r.ok) {
        const d = await r.json();
        const ev = d.event || d;
        if (ev && ev.id) return { ...cached, ...ev, _full: true };
      }
    } catch {}
    try {
      const r = await fetch('/fast/ops/api/live/events/' + encodeURIComponent(id), { credentials: 'same-origin' });
      if (r.ok) {
        const d = await r.json();
        if (d.event && d.event.id) return { ...cached, ...d.event, _full: true };
      }
    } catch {}
    return cached || null;
  }

  async function applySelectedEvent(id, updateUrl = true) {
    if (!id || loadingPoster) return;
    loadingPoster = true;
    loadBtn.disabled = true;
    selectEl.disabled = true;
    setStatus('در حال دریافت اطلاعات و پوستر رویداد…');
    try {
      const cached = allEvents.find(e => e.id === id);
      const ev = await fetchFullEvent(id, cached);
      if (!ev) {
        setStatus('این رویداد پیدا نشد یا دسترسی به آن محدود است.', 'err');
        return;
      }
      const fields = mapEventToStudio(ev);
      const imgUrl = ev.image || ev.thumbnail || '';
      let posterBlob = null;
      let posterNote = '';
      if (imgUrl) {
        try {
          posterBlob = await fetchPosterBlob(imgUrl);
        } catch {
          posterNote = ' (پوستر بارگذاری نشد؛ می‌توانید دستی انتخاب کنید)';
        }
      }
      await window.HamghadamStudio.setEvent(fields, posterBlob);
      if (updateUrl) {
        const u = new URL(location.href);
        u.searchParams.set('event', ev.id);
        history.replaceState(null, '', u.pathname + u.search + u.hash);
      }
      if (ev.published !== 0 && ev.published !== false && ev.state !== 'draft') {
        viewLink.href = '/events/' + encodeURIComponent(ev.id);
        viewLink.textContent = 'صفحهٔ رویداد';
      } else {
        viewLink.href = '/fast/ops#events';
        viewLink.textContent = 'پنل رویدادها';
      }
      setStatus('رویداد «' + ev.title + '» ' + (posterBlob ? 'با پوستر ' : '') + 'بارگذاری شد.' + posterNote, 'ok');
    } catch (err) {
      setStatus('بارگذاری رویداد انجام نشد: ' + (err && err.message ? err.message : 'خطای نامشخص'), 'err');
    } finally {
      loadingPoster = false;
      selectEl.disabled = false;
      loadBtn.disabled = !selectEl.value;
    }
  }

  function renderOptions(preserveId) {
    const q = normSearch(searchEl.value);
    const currentVal = preserveId ?? selectEl.value;
    const filtered = q
      ? allEvents.filter(ev => normSearch([ev.title, ev.venue, ev.city, ev.category_label, categoryMap[ev.category], ev.category].join(' ')).includes(q))
      : allEvents;
    selectEl.replaceChildren();
    const first = document.createElement('option');
    first.value = '';
    first.textContent = filtered.length
      ? '— یک رویداد انتخاب کنید (' + faDigits(filtered.length) + ') —'
      : 'هیچ رویدادی با این جست‌وجو پیدا نشد';
    selectEl.append(first);

    for (const ev of filtered) {
      const opt = document.createElement('option');
      opt.value = ev.id;
      const cat = ev.category_label || categoryMap[ev.category] || ev.category || '';
      const draftTag = (ev.published === 0 || ev.published === false || ev.state === 'draft') ? ' [پیش‌نویس]' : '';
      const loc = ev.venue ? ' · ' + ev.venue : '';
      opt.textContent = ev.title + draftTag + (cat ? ' — ' + cat : '') + loc;
      if (ev.id === currentVal) opt.selected = true;
      selectEl.append(opt);
    }
    countEl.textContent = faDigits(allEvents.length) + ' رویداد';
    loadBtn.disabled = !selectEl.value;
  }

  async function loadEventCatalog() {
    reloadBtn.disabled = true;
    setStatus('در حال دریافت فهرست رویدادهای هم‌قدم…');
    const byId = new Map();
    try {
      const pubRes = await fetch('/api/events', { credentials: 'same-origin', cache: 'no-store' });
      if (pubRes.ok) {
        const pub = await pubRes.json();
        if (Array.isArray(pub.categories)) {
          for (const c of pub.categories) {
            if (c && c.id && c.label) categoryMap[c.id] = c.label;
          }
        }
        const list = Array.isArray(pub.events) ? pub.events : [];
        for (const ev of list) {
          if (ev && ev.id) byId.set(ev.id, { ...ev, _full: true });
        }
      }
      // If signed into admin/ops, also include all drafts and past events.
      try {
        for (let page = 1; page <= 4; page++) {
          const opsRes = await fetch('/fast/ops/api/live/events?page=' + page, { credentials: 'same-origin', cache: 'no-store' });
          if (!opsRes.ok) break;
          const ops = await opsRes.json();
          if (!Array.isArray(ops.rows) || !ops.rows.length) break;
          for (const row of ops.rows) {
            if (row && row.id && !byId.has(row.id)) {
              byId.set(row.id, {
                id: row.id,
                title: row.title,
                category: row.category || '',
                category_label: row.category || '',
                venue: row.venue || '',
                city: row.city || '',
                starts_at: row.date || null,
                price: typeof row.price === 'number' ? row.price : 0,
                image: row.image || '',
                published: row.state === 'published' ? 1 : 0,
                state: row.state,
                _full: false,
              });
            }
          }
          if (page * (ops.pageSize || 20) >= (ops.total || 0)) break;
        }
      } catch {}

      allEvents = [...byId.values()];
      const requestedId = new URLSearchParams(location.search).get('event') || '';
      renderOptions(requestedId);
      setStatus(allEvents.length ? 'رویداد مورد نظر را انتخاب کنید تا متن و پوستر آن وارد استودیو شود.' : 'رویدادی در سایت پیدا نشد.');
      if (requestedId) {
        await window.ready;
        await applySelectedEvent(requestedId, false);
      }
    } catch {
      setStatus('دریافت فهرست رویدادها انجام نشد.', 'err');
    } finally {
      reloadBtn.disabled = false;
    }
  }

  searchEl.addEventListener('input', () => renderOptions());
  selectEl.addEventListener('change', () => {
    loadBtn.disabled = !selectEl.value;
    if (selectEl.value) void applySelectedEvent(selectEl.value, true);
  });
  loadBtn.addEventListener('click', () => {
    if (selectEl.value) void applySelectedEvent(selectEl.value, true);
  });
  reloadBtn.addEventListener('click', () => { void loadEventCatalog(); });

  void loadEventCatalog();
})();
