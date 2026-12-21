import { icons } from "./icons.js";
import { venues, HG_ORIGIN } from "./catalogue.js";
const $ = (s) => document.querySelector(s),
  $$ = (s) => Array.from(document.querySelectorAll(s));
const esc = (s) =>
  String(s ?? "").replace(
    /[<>"'&]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const fa = (s) => String(s).replace(/[0-9]/g, (n) => "۰۱۲۳۴۵۶۷۸۹"[+n]);
const en = (s) => String(s ?? "").replace(/[۰-۹]/g, (n) => "۰۱۲۳۴۵۶۷۸۹".indexOf(n));
const norm = (s) => normalizeText(String(s ?? "")).replaceAll(" ", "");
const clamp = (x, low, hi) => Math.max(low, Math.min(x, hi));
const money = (v) => (v === 0 ? "رایگان" : Number.isFinite(v) ? v.toLocaleString("fa-IR") + " تومان" : "");
const prefersReduced = matchMedia("(prefers-reduced-motion: reduce)");
const modal = $("#modal"),
  sheet = $(".sheet");
Object.assign(icons, {
  menu: '<path d="M3 5.5h18M3 12h18M3 18.5h18"/>',
  enter: '<path d="M10 3H6q-3 0-3 3v12q0 3 3 3h4m4-14-5 5 5 5M9 12h13"/>',
  instagram:
    '<rect x="3" y="3" width="18" height="18" rx="5.5"/><circle cx="12" cy="12" r="4.25"/><circle cx="17.4" cy="6.8" r="1.15" fill="currentColor" stroke="none"/>',
  route: '<path d="M20 3 14 21l-3-8-8-3 17-7Z"/>',
});
function ico(k) {
  return '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">' + icons[k] + "</svg>";
}
$$("[data-icon]").forEach((i) => (i.outerHTML = ico(i.dataset.icon)));
const cats = [
  "موسیقی",
  "هنر و تجربه",
  "تئاتر و سینما",
  "کتاب و گفت‌وگو",
  "ورزش",
  "کافه‌گردی",
  "بازی و دورهمی",
  "شهرگردی",
];
const kinds = {
  live: "اجرای زنده",
  play: "تئاتر و نمایش",
  hands: "کارگاه و تجربه",
  show: "نمایشگاه و گالری",
  club: "کتاب و دورهمی",
  city: "گشت‌وگذار در شهر",
};
const fees = { free: "رایگان", paid: "با بلیت", unknown: "قیمت اعلام نشده", range: "بازهٔ دلخواه" };
const sortLabels = ["پیشنهاد هم‌قدم", "محبوب‌ترین", "بیشترین نظر"];
const plans = [
  {
    id: "p0",
    name: "قهوه و قدم‌زدن",
    src: "/hamghadam-landing/v13/weekend/WebP/small/06-walk.webp",
    venueId: "c1",
    time: "۱ تا ۲ ساعت",
    desc: "کریم‌خان",
  },
  {
    id: "p1",
    name: "گالری و کافه",
    src: "/hamghadam-landing/v13/weekend/WebP/small/07-gallery.webp",
    venueId: "c0",
    time: "۲ تا ۳ ساعت",
    desc: "گالری عصر",
  },
  {
    id: "p2",
    name: "شب بازی",
    src: "/hamghadam-landing/v13/weekend/WebP/small/08-cards.webp",
    venueId: "c5",
    time: "حدود ۲ ساعت",
    desc: "کافه بیستروپاپ",
  },
  {
    id: "p3",
    name: "شام دونفره",
    src: "/hamghadam-landing/v13/weekend/WebP/small/09-dinner.webp",
    venueId: "c3",
    time: "۱ تا ۲ ساعت",
    desc: "رستوران بنفشی",
  },
];
// Day numbers use midnight in Tehran. Intl supplies Persian month boundaries and leap years.
const dayMs = 86400000;
const localDay = (ms) => (Number.isFinite(ms) ? Math.floor((ms + 12600000) / dayMs) : null);
const today = localDay(Date.now());
const dayOfWeek = (day) => (day + 5) % 7; // Saturday first
const weekend = today + Math.max(0, 5 - dayOfWeek(today));
const weekendEnd = weekend + (dayOfWeek(weekend) === 6 ? 0 : 1);
const persian = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  timeZone: "Asia/Tehran",
  year: "numeric",
  month: "long",
  day: "numeric",
});
const clock = new Intl.DateTimeFormat("fa-IR", {
  timeZone: "Asia/Tehran",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
function dateParts(day) {
  return Object.fromEntries(persian.formatToParts(day * dayMs).map((p) => [p.type, p.value]));
}
const shortDate = (day) => {
  const p = dateParts(day);
  return p.day + " " + p.month;
};
const fullSpan = (f) => (f.from ? shortDate(f.from) + (f.to > f.from ? " تا " + shortDate(f.to) : "") : "");
const months = [];
let first = today - Number(en(dateParts(today).day)) + 1;
for (let i = 0; i < 13; i++) {
  const { month, year } = dateParts(first);
  let next = first + 29;
  while (dateParts(next).month === month) next++;
  months.push({ start: first, days: next - first, label: month + " " + year });
  first = next;
}
const lastDay = first - 1;
const monthIndex = (day) => months.findIndex((m) => day < m.start + m.days);

const data = new Map([...Object.values(venues), ...plans].map((e) => [e.id, e]));
const venueList = ["c4", "c2", "c5", "c1", "c3", "c7", "c0"].map((id) => data.get(id));
const events = [],
  eventCats = [];
function indexItem(e) {
  if (e.map) {
    const pair = new URL(e.map).searchParams.get("query")?.split(",").map(Number);
    if (pair?.length === 2 && pair.every(Number.isFinite) && Math.abs(pair[0]) <= 85 && Math.abs(pair[1]) <= 180) e.geo = pair;
  }
  if (e.rate) e.approval = en(e.rate).match(/\d+/g).map(Number);
  e.text = norm(
    [e.name, e.addr, e.kind, e.place, e.hours, e.date, kinds[e.kind], ...e.cats.map((n) => cats[n])].join(" "),
  );
}
venueList.forEach(indexItem);

function occurs(e, from, to) {
  if (!from) return true;
  if (!e.first && !e.last && !e.weekdays.length) return false;
  const end = Math.min(to || from, e.last ?? lastDay);
  for (let d = Math.max(from, e.first ?? from); d <= end; d++) {
    const weekday = (d + 4) % 7;
    if (e.dates.length && !e.dates.includes(d)) continue;
    if (e.weekdays.length && !e.weekdays.includes(weekday)) continue;
    if (!e.excluded.includes(weekday)) return true;
  }
  return false;
}

function liveEvent(row) {
  if (
    typeof row?.city !== "string" ||
    row.city.trim() !== "تهران" ||
    typeof row.id !== "string" ||
    !/^[\w-]{5,100}$/.test(row.id) ||
    typeof row.title !== "string" ||
    !row.title
  )
    return;
  const s = row.schedule || {};
  const dates = (s.dates || [])
    .map(localDay)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const start = dates[0] ?? localDay(s.range_start ?? row.starts_at);
  const end = dates.at(-1) ?? localDay(s.range_end ?? row.ends_at ?? row.endsAt);
  if (end && end < today) return;
  const title = row.title;
  const kind = /کارگاه|ورکشاپ|آموزش/.test(title)
    ? "hands"
    : /تئاتر|نمایش |فیلم|سینما/.test(title) && !title.includes("نمایشگاه")
      ? "play"
      : /نمایشگاه|گالری/.test(title)
        ? "show"
        : /گردش|پیاده‌روی|شهرگردی/.test(title)
          ? "city"
          : /دورهمی|نشست|باشگاه/.test(title) || ["games", "books"].includes(row.category)
            ? "club"
            : row.category === "music"
              ? "live"
              : "";
  const category = { music: 0, art: 1, books: 3, sports: 4, coffee: 5, games: 6 }[row.category];
  const extra = { play: 2, city: 7, hands: 1, show: 1 }[kind];
  const tags = [...new Set([category, extra].filter(Number.isInteger))];
  const media = [row.card_image, row.thumbnail, row.image, row.poster].find(
    (x) => typeof x === "string" && /\/api\/media\/[\w-]+$/.test(x),
  );
  const file = media?.match(/\/api\/media\/[\w-]+$/)?.[0];
  const original = file && HG_ORIGIN + file;
  const price = row.minimum_price || row.price;
  const e = {
    id: row.id,
    name: title,
    kind,
    cats: tags,
    first: start,
    last: end,
    dates,
    weekdays: s.weekdays || [],
    excluded: s.excluded_weekdays || [],
    place: row.venue || row.city,
    addr: row.address || "",
    link: "/events/" + row.id,
    src: original ? original + "?poster=1&w=640&v=1" : fallbackImage,
    original,
    framing: row.card_framing || row.framing,
    date: s.date_text || row.scheduleDate || fullSpan({ from: start, to: end }) || "زمان‌بندی در وب‌اپ",
    hours:
      s.time_text ||
      row.scheduleTime ||
      (row.starts_at ? clock.format(row.starts_at) + (row.ends_at ? " تا " + clock.format(row.ends_at) : "") : ""),
    // The discovery API also uses zero for an unspecified ticket price.
    priceToman: price > 0 ? price : /رایگان/.test(title) ? 0 : null,
  };
  e.time = e.hours.split(" تا ")[0];
  if (Number.isFinite(row.lat) && Number.isFinite(row.lng) && row.lat && row.lng)
    e.map = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(row.lat + "," + row.lng);
  indexItem(e);
  return e;
}
const fallbackImage = "/hamghadam-landing/v13/assets/fondogh-mark.png";
document.addEventListener(
  "error",
  (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || !img.src.startsWith(HG_ORIGIN + "/api/media/")) return;
    img.src = img.src.includes("?") ? img.src.split("?")[0] : fallbackImage;
  },
  true,
);

let feedState = "loading";
async function loadEvents() {
  // WebKit cancels pending requests before pagehide when a card opens the app.
  // Do not start another request from a document that is being unloaded.
  let leaving = false;
  const onLeave = () => { leaving = true; };
  window.addEventListener("beforeunload", onLeave, { once: true });
  try {
    await readEvents(() => leaving);
  } finally {
    window.removeEventListener("beforeunload", onLeave);
    if (leaving && feedState !== "ready") feedState = "interrupted";
  }
}
async function readEvents(leaving) {
  for (const path of ["/hamghadam-landing/events.json", "/api/landing-events"]) {
    if (leaving()) return;
    try {
      const response = await fetch(path, { credentials: "omit", signal: AbortSignal.timeout(12000) });
      if (!response.ok) continue;
      const result = await response.json();
      if (!Array.isArray(result.events)) continue;
      const rows = result.events.map(liveEvent).filter(Boolean);
      for (const e of rows) {
        if (data.has(e.id)) continue;
        data.set(e.id, e);
        events.push(e);
      }
      eventCats.push(...cats.map((_, i) => i).filter((i) => events.some((e) => e.cats.includes(i))));
      feedState = "ready";
      return;
    } catch {
      /* The independent blog feed can still be available. */
    }
  }
  feedState = "error";
}

const cleanEvents = () => ({ q: "", cat: "", price: "", kind: "", from: 0, to: 0, min: "", max: "" });
const cleanCafes = () => ({ q: "", type: "", sort: 0, rating: 0 });
let ef = cleanEvents(),
  cf = cleanCafes(),
  area = "",
  layer = "events",
  limit = 5,
  moreCafe = false,
  slide = 0,
  toastTimer,
  focusId = "",
  searching = false;
const key = "hamghadam.v13.bookmarks",
  record = (id) => data.get(String(id));
let saved = new Set();
try {
  saved = new Set(JSON.parse(localStorage.getItem(key) || "[]").filter((id) => typeof id === "string"));
} catch {}
const matchArea = (e) => !area || norm(e.place + " " + e.addr).includes(norm(area));
const matchQ = (e, q) =>
  !q ||
  normalizeText(q)
    .split(" ")
    .every((term) => e.text.includes(norm(term)));
function matchPrice(e, f) {
  const v = e.priceToman,
    has = Number.isFinite(v);
  if (!f.price) return true;
  if (f.price === "unknown") return !has;
  if (!has) return false;
  return f.price === "free"
    ? v === 0
    : f.price === "paid"
      ? v > 0
      : (!f.min || v >= +f.min) && (!f.max || v <= +f.max);
}
function getEvents(f = ef) {
  return events.filter(
    (e) =>
      matchArea(e) &&
      matchQ(e, f.q) &&
      (f.cat === "" || e.cats.includes(+f.cat)) &&
      (!f.kind || f.kind === e.kind) &&
      occurs(e, f.from, f.to) &&
      matchPrice(e, f),
  );
}
function getCafes(f = cf) {
  const arr = venueList.filter((e) => {
    return matchArea(e) && matchQ(e, f.q) && (!f.type || f.type === e.kind) && e.approval[0] >= f.rating;
  });
  if (f.sort === 1) arr.sort((a, b) => b.approval[0] - a.approval[0] || b.approval[1] - a.approval[1]);
  if (f.sort === 2) arr.sort((a, b) => b.approval[1] - a.approval[1]);
  return arr;
}
const cafeChanged = () => cf.type || cf.rating || cf.sort;
const eventChanged = () => ef.from || ef.kind || ef.cat !== "" || ef.price;
function note(msg) {
  const n = $("#notice");
  if (modal.open) sheet.append(n);
  else document.body.append(n);
  n.textContent = msg;
  n.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    n.hidden = true;
  }, 2600);
}
function activateSaved() {
  $$(".saved").forEach((b) => b.classList.toggle("has", saved.size > 0));
  $$("[data-save]").forEach((b) => {
    let on = saved.has(b.dataset.save);
    b.setAttribute("aria-pressed", String(on));
    b.title = on ? "حذف از ذخیره‌شده‌ها" : "ذخیره";
    b.setAttribute("aria-label", b.title + "، " + record(b.dataset.save).name);
  });
}
function toggleSaved(id) {
  const copy = new Set(saved);
  if (copy.has(id)) copy.delete(id);
  else copy.add(id);
  try {
    localStorage.setItem(key, JSON.stringify([...copy]));
  } catch {
    return note("ذخیره در این مرورگر امکان‌پذیر نیست.");
  }
  saved = copy;
  activateSaved();
  if (modal.open && modal.dataset.page === "saved") showSaved();
  note(copy.has(id) ? "در این مرورگر ذخیره شد." : "از ذخیره‌شده‌ها حذف شد.");
}
const mark = (e) =>
  '<button class="save" aria-pressed="' +
  saved.has(e.id) +
  '" data-save="' +
  e.id +
  '" aria-label="ذخیره، ' +
  esc(e.name) +
  '">' +
  ico("bookmark") +
  "</button>";
function stamp(e) {
  const until = (!e.first || e.first < today) && e.last;
  const day = until || e.first;
  if (!day || day < today) return "";
  const { day: number, month } = dateParts(day);
  return '<span class="day"><b>' + (until ? "<small>تا </small>" : "") + number + "</b>" + month + "</span>";
}
function meta(e) {
  return (
    '<span class="info-line">' +
    ico("pin") +
    "<span>" +
    esc(e.place) +
    "</span>" +
    (e.time ? "<em>" + esc(e.time) + "</em>" : "") +
    "</span>"
  );
}
function itemUrl(e) {
  return HG_ORIGIN + (e.venueId ? "/?idea=" + e.id.slice(1) : e.link);
}
function card(e, i = 9) {
  const plan = !!e.venueId,
    event = !plan && !e.venue;
  const media = event ? "poster" : "cover";
  const f = e.framing;
  const style =
    f && [f.x, f.y, f.zoom].every(Number.isFinite)
      ? ' style="object-position:' +
        clamp(f.x, 0, 100) +
        "% " +
        clamp(f.y, 0, 100) +
        "%;transform-origin:" +
        clamp(f.x, 0, 100) +
        "% " +
        clamp(f.y, 0, 100) +
        "%;transform:scale(" +
        clamp(f.zoom, 1, 4) +
        ')"'
      : "";
  return (
    '<article class="card"><a class="card-main" href="' + esc(itemUrl(e)) + '" data-item="' +
    e.id +
    '"><span class="' +
    media +
    '"><img src="' +
    esc(e.src) +
    '" alt=""' +
    style +
    ' loading="' +
    (i < 5 ? "eager" : "lazy") +
    '">' +
    (event ? stamp(e) : "") +
    "</span><h3>" +
    esc(e.name) +
    "</h3>" +
    (plan ? '<p class="date-caption">' + e.desc + " · <span>" + e.time + "</span></p>" : meta(e)) +
    (event && money(e.priceToman) ? "<small>" + money(e.priceToman) + "</small>" : "") +
    "</a>" +
    mark(e) +
    "</article>"
  );
}
function compact(e, mode = "saved", selected = false) {
  const hasMap = mode === "map",
    des = e.venueId ? e.time : e.place;
  const caption =
    esc(des) +
    (e.venueId || e.venue || !e.time ? "" : hasMap ? "<time>" + esc(e.time) + "</time>" : " · " + esc(e.time));
  return (
    '<article class="compact ' +
    (selected ? "chosen" : "") +
    '" data-row="' +
    e.id +
    '"><a class="tiny-img" href="' + esc(itemUrl(e)) + '" data-item="' +
    e.id +
    '" aria-label="جزئیات ' +
    esc(e.name) +
    '"><img loading="lazy" src="' +
    esc(e.src) +
    '" alt="">' +
    (hasMap && !e.venue ? stamp(e) : "") +
    "</a>" +
    '<div class="tiny-text"><a class="tiny-name" href="' + esc(itemUrl(e)) + '" data-item="' +
    e.id +
    '">' +
    esc(e.name) +
    "</a>" +
    (hasMap && e.geo
      ? '<button class="tiny-place" data-locate="' + e.id + '" title="مکان روی نقشه">'
      : '<span class="tiny-place">') +
    ico(e.venueId ? "time" : "pin") +
    "<span>" +
    caption +
    "</span>" +
    (hasMap && e.geo ? "</button>" : "</span>") +
    "</div>" +
    (hasMap && !e.venue && e.link
      ? '<a class="small-join" href="' +
        esc(HG_ORIGIN + e.link) +
        '" aria-label="شرکت در ' +
        esc(e.name) +
        '، باز کردن صفحهٔ رویداد">شرکت</a>'
      : hasMap
        ? '<a class="small-join" href="' + esc(itemUrl(e)) + '">جزئیات</a>'
        : mark(e)) +
    "</article>"
  );
}
function empty(kind) {
  if (kind === "events" && feedState === "loading") return '<p role="status">در حال دریافت رویدادها…</p>';
  if (kind === "events" && feedState === "error")
    return (
      '<div class="empty"><p>دریافت رویدادها ممکن نشد.</p><button class="text-btn" data-action="retry">تلاش دوباره</button> · <a href="' +
      HG_ORIGIN +
      '/events?view=all">تقویم رویدادها</a></div>'
    );
  const isCafe = kind === "places",
    free = !isCafe && ef.price === "free";
  return (
    '<div class="empty"><h3>' +
    (isCafe ? "مکانی پیدا نشد" : free ? "رویداد رایگان ثبت نشده" : "برنامه‌ای پیدا نشد") +
    "</h3><p>" +
    (free ? "برنامه‌هایی که قیمت ندارن، رایگان حساب نمی‌شن." : "یه محله یا فیلتر دیگه رو امتحان کن.") +
    '</p><button class="text-btn" data-reset="' +
    kind +
    '">حذف فیلترها</button></div>'
  );
}
const chip = (label, k) =>
  '<button class="tag" data-clear="' + k + '" title="حذف فیلتر">' + esc(label) + ico("x") + "</button>";
const areaChip = () => (area ? chip(area, "area") : "");
function renderEvents() {
  const list = getEvents(),
    grid = $("#events");
  grid.innerHTML = list.length ? list.slice(0, limit).map(card).join("") : empty("events");
  grid.classList.toggle("expanded", limit > 5);
  $("#num-events").textContent = fa(list.length) + " رویداد";
  $("#more-events").innerHTML =
    list.length > limit && limit > 5
      ? '<button class="tool" data-action="more">نمایش بیشتر ' + ico("plus") + "</button>"
      : "";
  $('[data-action="all-events"]').textContent = limit === 5 ? "مشاهده همه" : "نمایش کمتر";
  $('[data-action="all-events"]').hidden = list.length <= 5;
  const exact = (from, to) => ef.from === from && (ef.to || ef.from) === to;
  const preset = !ef.from
    ? ""
    : exact(today, today)
      ? "today"
      : exact(today + 1, today + 1)
        ? "tomorrow"
        : exact(weekend, weekendEnd)
          ? "weekend"
          : "custom";
  $$("#quick button").forEach((b) =>
    b.setAttribute(
      "aria-pressed",
      b.dataset.when === "all"
        ? !eventChanged() && !ef.q && !area
        : b.dataset.when === "free"
          ? ef.price === "free"
          : b.dataset.when === preset,
    ),
  );
  $("#searchbar").hidden = !ef.q && !searching;
  if ($("#query").value !== ef.q) $("#query").value = ef.q;
  $("#applied").innerHTML =
    areaChip() +
    (ef.cat !== "" ? chip(cats[ef.cat], "cat") : "") +
    (ef.kind ? chip(kinds[ef.kind], "kind") : "") +
    (ef.price && ef.price !== "free"
      ? chip(
          ef.price === "range"
            ? [ef.min ? "از " + money(+ef.min) : "", ef.max ? "تا " + money(+ef.max) : ""].join(" ")
            : fees[ef.price],
          "price",
        )
      : "") +
    (preset === "custom" ? chip(fullSpan(ef), "from") : "") +
    (eventChanged() || ef.q ? '<button data-reset="events" class="text-btn">پاک کردن</button>' : "");
  for (const b of $$("[data-filter=events]")) b.classList.toggle("on", !!eventChanged());
}
function renderCafes() {
  const list = getCafes();
  $("#cafelist").innerHTML = list.length
    ? list
        .slice(0, moreCafe ? 100 : 4)
        .map((e) => card(e))
        .join("")
    : empty("places");
  $("#cafelist").classList.toggle("expanded", moreCafe);
  $('[data-action="all-cafes"]').hidden = list.length < 5;
  $('[data-action="all-cafes"]').textContent = moreCafe ? "نمایش کمتر" : "مشاهده همه";
  $("#cafe-applied").innerHTML =
    areaChip() +
    (cf.q ? chip(cf.q, "cq") : "") +
    (cf.type ? chip(cf.type, "type") : "") +
    (cf.rating ? chip(fa(cf.rating) + "٪ به بالا", "rating") : "") +
    (cf.sort ? chip(sortLabels[cf.sort], "sort") : "") +
    (cafeChanged() || cf.q ? '<button class="text-btn" data-reset="places">پاک کردن</button>' : "");
  for (const b of $$("[data-filter=places]")) b.classList.toggle("on", !!cafeChanged());
}
function renderOther() {
  $("#date-grid").innerHTML = plans.map((e) => card(e)).join("");
  $("#clublist").innerHTML =
    events
      .filter((e) => e.kind === "club")
      .slice(0, 3)
      .map((e) => compact(e, "club"))
      .join("") || empty("events");
}
function refresh(scrollList = true) {
  $("#current-area").textContent = area || "تهران";
  renderEvents();
  renderCafes();
  renderMap(scrollList);
  activateSaved();
  writeURL();
}
function reset(kind) {
  if (kind === "events") {
    ef = cleanEvents();
    searching = false;
    limit = 5;
  } else {
    cf = cleanCafes();
    moreCafe = false;
  }
  area = "";
  focusId = "";
  refresh();
}
function go(id) {
  if (modal.open) hide();
  if (location.hash !== "#" + id) history.pushState(null, "", "#" + id);
  document
    .getElementById(id)
    ?.scrollIntoView({ block: "start", behavior: prefersReduced.matches ? "instant" : "smooth" });
}

// Filters, saved items and details

// URLs carry the selection across the list, the map and copied detail links.
const locationFields = ["q", "cat", "kind", "price", "min", "max", "from", "to"];
function writeURL() {
  const p = new URLSearchParams(location.search);
  const put = (k, v) => (v !== "" && v !== false && v !== 0 ? p.set(k, v) : p.delete(k));
  for (const k of locationFields) put(k, ef[k]);
  put("area", area);
  put("map", layer === "places" ? "places" : "");
  put("cafe", cf.q);
  put("type", cf.type);
  put("sort", cf.sort);
  put("rating", cf.rating);
  p.delete("item");
  let s = location.pathname + (p.size ? "?" + p.toString() : "") + location.hash;
  if (s !== location.pathname + location.search + location.hash) history.replaceState(null, "", s);
}
function decode() {
  const p = new URLSearchParams(location.search),
    read = (k) => (p.get(k) || "").trim().slice(0, 100);
  ef = cleanEvents();
  cf = cleanCafes();
  searching = false;
  ef.q = read("q");
  area = read("area").slice(0, 35);
  layer = read("map") === "places" ? "places" : "events";
  if (/^[0-7]$/.test(read("cat"))) ef.cat = read("cat");
  if (Object.hasOwn(kinds, read("kind"))) ef.kind = read("kind");
  if (Object.hasOwn(fees, read("price"))) ef.price = read("price");
  for (let k of ["min", "max"]) if (/^\d{1,12}$/.test(read(k))) ef[k] = read(k);
  if (/^\d+$/.test(read("from")) && +read("from") >= today && +read("from") <= lastDay) {
    ef.from = +read("from");
    ef.to = clamp(parseInt(read("to"), 10) || ef.from, ef.from, lastDay);
  }
  cf.q = read("cafe");
  if (["کافه", "رستوران"].includes(read("type"))) cf.type = read("type");
  if (/^[0-2]$/.test(read("sort"))) cf.sort = +read("sort");
  if ([70, 80, 90].includes(+read("rating"))) cf.rating = +read("rating");
  const topic = location.hash.match(/^#topic-(art|music|games|books|coffee)$/)?.[1];
  if (topic === "coffee") {
    layer = "places";
    cf.type = "کافه";
  } else if (topic) ef.cat = { art: "1", music: "0", games: "6", books: "3" }[topic];
  limit = 5;
  moreCafe = false;
  return read("item");
}
let lastTrigger;
function unmount() {
  if (sheet.contains($("#notice"))) document.body.append($("#notice"));
  if (sheet.contains($("#map"))) {
    $("#places .shelf-head").after($("#map"));
    $("#map").classList.remove("full");
    requestAnimationFrame(paintPins);
  }
}
function hide() {
  if (!modal.open) return;
  unmount();
  modal.close();
  modal.dataset.page = "";
  writeURL();
  if (lastTrigger?.isConnected) lastTrigger.focus({ preventScroll: true });
}
modal.addEventListener("cancel", (e) => {
  e.preventDefault();
  hide();
});
modal.addEventListener("click", (e) => {
  if (e.target === modal) hide();
});
function display(page, title, body, bottom = "") {
  if (!modal.open) lastTrigger = document.activeElement;
  unmount();
  modal.dataset.page = page;
  sheet.innerHTML =
    '<header class="dialog-head"><h2 id="modal-title">' +
    esc(title) +
    '</h2><button class="bare" data-action="close" aria-label="بستن">' +
    ico("x") +
    "</button></header>" +
    '<div class="dialog-body">' +
    body +
    "</div>" +
    (bottom ? '<div class="dialog-bottom">' + bottom + "</div>" : "");
  if (!modal.open) modal.showModal();
  $(".dialog-head .bare").focus({ preventScroll: true });
  activateSaved();
  writeURL();
}
function showSaved() {
  const items = [...saved].reverse().map(record).filter(Boolean);
  display(
    "saved",
    "ذخیره‌شده‌ها",
    items.length
      ? '<div class="compact-list">' +
          items.map((e) => compact(e)).join("") +
          '</div><p class="hint">این فهرست در همین مرورگر ذخیره می‌شه.</p>'
      : '<div class="empty"><img src="/hamghadam-landing/v13/weekend/WebP/small/15-bookmark.webp" alt=""><h3>هنوز چیزی ذخیره نکردی</h3><p>روی نشانک هر برنامه بزن تا اینجا پیداش کنی.</p><button class="text-btn" data-link="experiences">کشف رویدادها</button></div>',
  );
}
function showMenu() {
  display(
    "menu",
    "هم‌قدم",
    '<nav class="menu-links"><button class="choose-neighbourhood" data-action="area">' +
      ico("pin") +
      " انتخاب محله در تهران</button>" +
      $(".links").innerHTML +
      '<a href="#hosts">برای میزبان‌ها</a><a href="#faq">سؤالات متداول</a></nav>',
  );
}
function chooseArea() {
  const common = [
    "انقلاب",
    "کریم‌خان",
    "تجریش",
    "فردوسی",
    "ولیعصر",
    "ایرانشهر",
    "گاندی",
    "جمالزاده",
    "نوفل لوشاتو",
    "ظفر",
  ];
  const words = ["", ...common].filter(
    (a) => !a || [...events, ...venueList].some((e) => norm(e.place + " " + e.addr).includes(norm(a))),
  );
  display(
    "area",
    "کجای تهران؟",
    '<label class="input">' +
      ico("search") +
      '<input type="search" id="area-search" placeholder="نام محله یا خیابان" value="' +
      esc(area) +
      '" aria-label="محله در تهران" maxlength="35"></label><div class="choices area-list">' +
      words
        .map(
          (a) =>
            '<button class="tag" data-area="' +
            a +
            '" aria-pressed="' +
            (a === area) +
            '">' +
            (a || "همهٔ تهران") +
            "</button>",
        )
        .join("") +
      '</div><p class="hint" id="area-info"></p>',
    '<button class="button" data-action="area-apply">دیدن برنامه‌ها</button>',
  );
  $("#area-search").addEventListener("input", areaCount);
  $("#area-search").addEventListener("keydown", (e) => {
    if (e.key === "Enter") applyArea();
  });
  areaCount();
}
function areaCount() {
  const val = norm($("#area-search").value);
  const count = (arr) => arr.filter((e) => norm(e.place + " " + e.addr).includes(val)).length;
  $("#area-info").textContent =
    fa(count(events)) + " رویداد و " + fa(count(venueList)) + " کافه و رستوران در این محدوده";
  $$("[data-area]").forEach((b) => b.setAttribute("aria-pressed", norm(b.dataset.area) === val));
}
function applyArea() {
  area = $("#area-search").value.trim();
  if (area === "تهران") area = "";
  ef = cleanEvents();
  cf = cleanCafes();
  limit = 5;
  moreCafe = false;
  searching = false;
  focusId = "";
  hide();
  layer = getEvents().length ? "events" : "places";
  refresh();
  go(layer === "places" && getCafes().length ? "cafes" : "experiences");
}
function datePreset(which, f) {
  if (which === "today") f.from = f.to = today;
  if (which === "tomorrow") f.from = f.to = today + 1;
  if (which === "weekend") {
    f.from = weekend;
    f.to = weekendEnd;
  }
  if (which === "all") f.from = f.to = 0;
}
let draft,
  filterMode,
  calendarIndex,
  fromMap = false,
  filterMapped = false;
function options(items, selected) {
  return items
    .map(
      ([id, label]) =>
        '<option value="' +
        esc(id) +
        '" ' +
        (String(id) === String(selected) ? "selected" : "") +
        ">" +
        esc(label) +
        "</option>",
    )
    .join("");
}
function select(name, label, choices, value) {
  return (
    '<label class="field">' +
    label +
    '<span><select name="' +
    name +
    '">' +
    options(choices, value) +
    "</select>" +
    ico("down") +
    "</span></label>"
  );
}
const choose = (k, v, label, on) =>
  '<button type="button" class="tag" data-choose="' +
  k +
  '" data-value="' +
  v +
  '" aria-pressed="' +
  on +
  '">' +
  label +
  "</button>";
function calendar() {
  const m = calendarIndex,
    { start, days, label } = months[m];
  let header =
    '<div class="cal-title"><button type="button" class="bare" data-month="-1" aria-label="ماه قبل" ' +
    (!m ? "disabled" : "") +
    ">" +
    ico("right") +
    "</button><b>" +
    label +
    '</b><button type="button" class="bare" data-month="1" aria-label="ماه بعد" ' +
    (m === months.length - 1 ? "disabled" : "") +
    ">" +
    ico("left") +
    "</button></div>";
  let html =
    '<div class="days">' +
    "ش ی د س چ پ ج"
      .split(" ")
      .map((d) => "<span>" + d + "</span>")
      .join("") +
    "<i></i>".repeat(dayOfWeek(start));
  for (let d = start; d < start + days; d++) {
    html +=
      '<button type="button" data-day="' +
      d +
      '" aria-label="' +
      shortDate(d) +
      '" aria-pressed="' +
      (d === draft.from || d === draft.to) +
      '" ' +
      (d < today ? "disabled" : "") +
      ' class="' +
      (draft.from && d > draft.from && d < draft.to ? "between" : "") +
      '">' +
      fa(d - start + 1) +
      "</button>";
  }
  return (
    header +
    html +
    '</div><div class="cal-footer"><button type="button" class="text-btn" data-choose="dates" data-value="all">حذف تاریخ</button><button type="button" class="text-btn" data-action="calendar">تأیید تاریخ</button></div>'
  );
}
function eventForm() {
  const choices = [
    choose("cat", "", "همهٔ دسته‌ها", draft.cat === ""),
    ...eventCats.map((i) => choose("cat", i, cats[i], draft.cat === String(i))),
  ];
  return (
    '<div class="field">تاریخ برگزاری<button type="button" class="date-field" data-action="calendar" aria-expanded="false">' +
    ico("calendar") +
    '<span id="date-label">' +
    (fullSpan(draft) || "همهٔ تاریخ‌ها") +
    "</span>" +
    ico("down") +
    '</button><div id="calendar" hidden></div></div>' +
    '<div class="choices">' +
    [
      ["today", "امروز"],
      ["tomorrow", "فردا"],
      ["weekend", "آخر هفته"],
    ]
      .map(([v, s]) => choose("dates", v, s, false))
      .join("") +
    "</div>" +
    '<fieldset><legend>دسته‌بندی</legend><div class="choices">' +
    choices.join("") +
    "</div></fieldset>" +
    select("price", "قیمت", [["", "همهٔ قیمت‌ها"], ...Object.entries(fees)], draft.price) +
    '<div id="range-box" class="ticket-range" ' +
    (draft.price !== "range" ? "hidden" : "") +
    '><label>از چند تومان<input name="min" type="text" inputmode="numeric" maxlength="12" value="' +
    esc(draft.min) +
    '"></label><label>تا چند تومان<input name="max" type="text" inputmode="numeric" maxlength="12" value="' +
    esc(draft.max) +
    '"></label></div>' +
    select("kind", "نوع رویداد", [["", "همهٔ رویدادها"], ...Object.entries(kinds)], draft.kind)
  );
}
function cafeForm() {
  return (
    select(
      "type",
      "نوع مکان",
      [
        ["", "کافه و رستوران"],
        ["کافه", "کافه"],
        ["رستوران", "رستوران"],
      ],
      draft.type,
    ) +
    select(
      "sort",
      "مرتب‌سازی",
      sortLabels.map((s, i) => [i, s]),
      draft.sort,
    ) +
    select(
      "rating",
      "درصد پسند",
      [
        ["0", "همهٔ امتیازها"],
        ["70", "۷۰٪ و بالاتر"],
        ["80", "۸۰٪ و بالاتر"],
        ["90", "۹۰٪ و بالاتر"],
      ],
      draft.rating,
    )
  );
}
function openFilter(kind, defaultValues = false, onMap = false) {
  if (!defaultValues) filterMapped = onMap;
  fromMap = (modal.open && modal.dataset.page === "map") || (defaultValues && fromMap);
  filterMode = kind;
  let ev = kind === "events";
  draft = defaultValues ? (ev ? cleanEvents() : cleanCafes()) : structuredClone(ev ? ef : cf);
  calendarIndex = monthIndex(draft.from || today);
  display(
    "filter",
    ev ? "فیلتر رویدادها" : "فیلتر کافه و رستوران",
    '<form id="filters">' + (ev ? eventForm() : cafeForm()) + '<p class="error" role="alert"></p></form>',
    '<button class="button" form="filters" type="submit" id="apply"></button><button class="button outline" data-action="clear-filter">بازنشانی</button>',
  );
  const form = $("#filters");
  form.addEventListener("input", (e) => {
    let { name, value } = e.target;
    if (!name) return;
    if (name === "min" || name === "max") {
      value = en(value).replace(/[^\d]/g, "");
      e.target.value = fa(value);
    }
    draft[name] = ["rating", "sort"].includes(name) ? Number(value) : value;
    draftCount();
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if ($("#apply").disabled) return;
    if (ev) {
      ef = { ...draft };
      if (ef.price !== "range") ef.max = ef.min = "";
      limit = 5;
    } else {
      cf = draft;
      moreCafe = true;
    }
    layer = kind;
    focusId = "";
    hide();
    refresh();
    if (fromMap) expandMap();
  });
  draftCount();
}
function draftCount() {
  const ev = filterMode === "events";
  let err = "";
  if (ev) {
    $("#date-label").textContent = fullSpan(draft) || "همهٔ تاریخ‌ها";
    $("#range-box").hidden = draft.price !== "range";
    if (draft.price === "range") {
      if (!draft.min && !draft.max) err = "حداقل یا حداکثر قیمت رو وارد کن.";
      if (draft.min && draft.max && +draft.min > +draft.max) err = "حداقل قیمت باید از حداکثر کمتر باشه.";
    }
    $$('.choices [data-choose="dates"]').forEach((b) => {
      let f = {};
      datePreset(b.dataset.value, f);
      b.setAttribute("aria-pressed", f.from === draft.from && f.to === (draft.to || draft.from));
    });
  }
  const results = ev ? getEvents(draft) : getCafes(draft);
  const n = filterMapped ? results.filter((item) => item.geo).length : results.length;
  $(".error").textContent = err;
  $("#apply").disabled = !!err;
  $("#apply").textContent = err ? "اعمال فیلترها" : "نمایش " + fa(n) + (ev ? " رویداد" : " مکان");
}
function chooseValue(k, v) {
  if (k === "dates") {
    datePreset(v, draft);
    calendarIndex = monthIndex(draft.from || today);
    $("#calendar").hidden = true;
    $(".date-field").setAttribute("aria-expanded", false);
  } else {
    draft.cat = v;
    $$('[data-choose="' + k + '"]').forEach((b) => b.setAttribute("aria-pressed", draft.cat === b.dataset.value));
  }
  draftCount();
}

// Tehran map and photo pins

const viewport = $("#viewport"),
  paper = $("#paper"),
  mapList = $("#maplist"),
  groupExit = document.createElement("button");
paper.after($("#pins"));
groupExit.className = "text-btn";
groupExit.textContent = "همهٔ نتایج";
groupExit.hidden = true;
groupExit.addEventListener("click", resetMap);
$("#map-count").after(groupExit);

let mapItems = [],
  groupItems = null,
  zoom = 1,
  center = [0.48, 0.57],
  transform = {},
  groups = [],
  frame = 0,
  follow = true,
  overview = false,
  listTimer,
  basemap;

// Coordinates use the bundled Tehran image as the unit rectangle. Web Mercator
// lets the live layer and the offline crop share one camera and one set of pins.
const degrees = 180 / Math.PI;
const northing = (lat) => degrees * Math.asinh(Math.tan(lat / degrees));
const west = 51.395 - 312 / 3950,
  north = northing(35.711) + 333 / 3950,
  spanX = 850 / 3950,
  spanY = 486 / 3950;
const point = ([lat, lon]) => [(lon - west) / spanX, (north - northing(lat)) / spanY];
function camera() {
  return {
    center: [west + center[0] * spanX, degrees * Math.atan(Math.sinh((north - center[1] * spanY) / degrees))],
    zoom: Math.log2((transform.W / spanX) * (360 / 512)),
  };
}
const mapWidth = 1575;
const minScale = () => basemap ? 0.15 :
  Math.max(viewport.clientWidth, viewport.clientHeight * spanX / spanY) / mapWidth;
const maxScale = () => basemap ? 24 : 3;

async function loadBasemap() {
  // Keep the static, pannable map visible until the first vector frame is ready.
  const container = document.createElement("div");
  container.className = "map-base";
  container.setAttribute("aria-hidden", "true");
  viewport.prepend(container);
  const osm = viewport.querySelector(".credit");
  const credit = document.createElement("div");
  credit.className = "credit";
  credit.dir = "ltr";
  osm.before(credit);
  osm.removeAttribute("class");
  credit.append(osm);
  const providers = document.createElement("span");
  providers.className = "map-sources";
  providers.innerHTML = '<a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a> · <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> · ';
  const style = () => "https://tiles.openfreemap.org/styles/" +
    (document.documentElement.dataset.theme === "dark" ? "dark" : "positron");
  const theme = new MutationObserver(() => map.setStyle(style()));
  let map;
  function fallback() {
    if (!container.isConnected) return;
    theme.disconnect();
    viewport.classList.remove("live-map");
    providers.remove();
    credit.prepend("نمای جایگزین تهران · ");
    basemap = null;
    container.remove();
    map?.remove();
    zoom = clamp(zoom, minScale(), maxScale());
    paintPins();
  }
  try {
    await import("./assets/vendor/maplibre-gl-5.24.0.js");
    const sdk = window.maplibregl;
    await sdk.setRTLTextPlugin(new URL("./assets/vendor/mapbox-gl-rtl-text-0.3.0.js", import.meta.url).href, false);
    if (!transform.W) paintPins();
    map = new sdk.Map({
      container, style: style(), ...camera(), interactive: false, attributionControl: false, renderWorldCopies: false,
    });
    map.on("style.load", () => {
      for (const layer of map.getStyle().layers) {
        if (layer.type === "symbol" && (/shield/i.test(layer.id) || layer.id === "highway_name_motorway"))
          map.setLayoutProperty(layer.id, "visibility", "none");
      }
    });
    // A missing tile leaves one patch empty. Keep the live map unless its style
    // fails to start, or none of the first tiles arrive.
    let started = false, tiles = 0, lostTiles = 0;
    map.on("sourcedata", ({ tile }) => { if (tile?.state === "loaded") tiles++; });
    map.on("error", ({ tile }) => {
      if (tile) lostTiles++;
      else if (!started) fallback();
    });
    map.once("webglcontextlost", fallback);
    map.once("load", () => {
      if (!container.isConnected) return;
      if (lostTiles && !tiles) return fallback();
      started = true;
      basemap = map;
      viewport.classList.add("live-map");
      credit.prepend(providers);
      paintPins();
    });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  } catch {
    fallback();
  }
}
const nearMap = new IntersectionObserver((entries) => {
  if (!entries.some((entry) => entry.isIntersecting)) return;
  nearMap.disconnect();
  loadBasemap();
}, { rootMargin: "240px" });
nearMap.observe(viewport);

// Clamp labels and hit areas before checking collisions. Merge overlapping
// groups again after their centroid moves so no visible result is discarded.
function mapGroups(w, h, W, H, x, y) {
  const out = [];
  const small = matchMedia("(max-width:790px)").matches;
  const bottom = h - (small ? 22 : 6);
  const foot = basemap ? 262 : 133;
  function place(group) {
    const top = group.edge ? 103 : group.items[0].venue ? 77 : 90;
    group.x = clamp(group.cx, 37, w - 44);
    group.y = clamp(group.cy, top, bottom);
    if (group.x < 87 && group.y < top + 95) group.x = 87;
    if (group.x > w - 87 && group.y > bottom - 65) group.x = w - 87;
    if (group.x < foot && group.y > bottom - 22) group.y = bottom - 22;
  }
  for (const e of mapItems) {
    const [u, v] = point(e.geo);
    const edge = basemap ? "" : v < 0 ? "شمال" : u < 0 ? "غرب" : v > 1 ? "جنوب" : u > 1 ? "شرق" : "";
    const cx = x + (basemap ? u : clamp(u, 0, 1)) * W,
      cy = y + (basemap ? v : clamp(v, 0, 1)) * H;
    if (cx < -1 || cx > w+1 || cy < -1 || cy > h+1) continue;
    const g = { cx, cy, edge, items: [e] };
    place(g);
    let i;
    while ((i = out.findIndex((q) => Math.abs(q.x - g.x) < 78 && Math.abs(q.y - g.y) < (q.edge || g.edge ? 110 : 92))) !== -1) {
      const [other] = out.splice(i, 1);
      const ratio = other.items.length / (other.items.length + g.items.length);
      g.cx += (other.cx - g.cx) * ratio;
      g.cy += (other.cy - g.cy) * ratio;
      g.items.unshift(...other.items);
      if (g.edge !== other.edge) g.edge = "";
      place(g);
    }
    out.push(g);
  }
  return out;
}
function representative(items) {
  return items.find((e) => e.id === focusId) || items.find((e) => e.src && e.src !== fallbackImage) || items[0];
}
function posterMarkup(g, i) {
  const e = representative(g.items),
    active = e.id === focusId,
    multi = g.items.length > 1;
  const badge = multi ? fa(g.items.length) : e.venue && e.approval ? fa(e.approval[0]) + "٪" : "";
  const label = esc(
    (multi ? "نمایش " + fa(g.items.length) + (e.venue ? " مکان" : " رویداد") + "، " : "") +
    e.name + (g.edge ? "، " + g.edge + " محدوده" : ""),
  );
  const dx = g.cx - g.x, dy = g.cy - g.y;
  const leader = Math.hypot(dx, dy) > 5
    ? '<i style="width:' + Math.hypot(dx, dy) + "px;transform:rotate(" + Math.atan2(dy, dx) + 'rad)"></i>' : "";
  const side = g.edge
    ? "<em>" + { شمال: "↑", غرب: "←", جنوب: "↓", شرق: "→" }[g.edge] + " " + g.edge + "</em>"
    : "";
  const tag = multi ? "button" : "a";
  const action = multi
    ? ' data-pin="' + i + '" aria-controls="maplist"'
    : ' href="' + esc(HG_ORIGIN + e.link) + '" draggable="false"';
  return (
    "<" + tag + action + ' data-key="' + esc(g.items[0].id) + '" class="pin ' +
    (e.venue ? "loc" : "posterPin") + (active ? " active" : "") +
    '" aria-label="' + label + '" title="' + label +
    '" style="left:' + g.x + "px;top:" + g.y + 'px">' +
    leader + '<img src="' + esc(e.src) + '" alt="" draggable="false">' +
    (badge ? "<b>" + badge + "</b>" : "") + side + "</" + tag + ">"
  );
}
// Open on every café at once, with space above for the photo pins.
function fitMap(w, h) {
  const at = mapItems.map((e) => point(e.geo)), tall = mapWidth * spanY / spanX;
  const [left, right] = [Math.min, Math.max].map((f) => f(...at.map((c) => c[0])));
  const [top, bottom] = [Math.min, Math.max].map((f) => f(...at.map((c) => c[1])));
  zoom = clamp(Math.min((w - 90) / (mapWidth * (right - left || 0.01)), (h - 105) / (tall * (bottom - top || 0.01))), minScale(), 1);
  center = [(left + right) / 2, (top + bottom) / 2 - 32 / (tall * zoom)];
}
// Reuse each pin while panning and selecting. Rebuilding them reloads every
// poster and cuts off the scale and colour transition.
function syncPins(html) {
  const layer = $("#pins"), next = document.createElement("template");
  next.innerHTML = html;
  const kept = new Map([...layer.children].map((el) => [el.dataset.key, el]));
  let at = layer.firstElementChild;
  for (const fresh of [...next.content.children]) {
    let el = kept.get(fresh.dataset.key);
    if (el?.tagName !== fresh.tagName) el = fresh;
    else {
      kept.delete(fresh.dataset.key);
      for (const { name } of [...el.attributes]) if (!fresh.hasAttribute(name)) el.removeAttribute(name);
      for (const { name, value } of fresh.attributes) if (el.getAttribute(name) !== value) el.setAttribute(name, value);
      const photo = el.querySelector("img"), freshPhoto = fresh.querySelector("img");
      if (photo && freshPhoto) {
        if (photo.getAttribute("src") !== freshPhoto.getAttribute("src")) photo.src = freshPhoto.getAttribute("src");
        for (const child of [...el.children]) if (child !== photo) child.remove();
        let before = true;
        for (const child of [...fresh.children]) {
          if (child === freshPhoto) before = false;
          else if (before) photo.before(child);
          else el.append(child);
        }
      }
    }
    if (el === at) at = at.nextElementSibling;
    else layer.insertBefore(el, at);
  }
  for (const el of kept.values()) el.remove();
}
function paintPins() {
  const w = viewport.clientWidth,
    h = viewport.clientHeight;
  if (!w || !h) return;
  zoom = clamp(zoom, minScale(), maxScale());
  if (overview && basemap) fitMap(w, h);
  const W = mapWidth * zoom;
  const H = W * spanY / spanX;
  const selected = record(focusId);
  if (follow && selected?.geo && !(overview && basemap)) {
    center = point(selected.geo);
    center[1] -= Math.min(38, h * 0.16) / H;
  }
  if (basemap) {
    center = [clamp(center[0], -1, 2), clamp(center[1], -1, 3)];
  } else {
    center = [clamp(center[0], w / (2 * W), 1 - w / (2 * W)), clamp(center[1], h / (2 * H), 1 - h / (2 * H))];
  }
  const x = w / 2 - W * center[0], y = h / 2 - H * center[1];
  const resize = w !== transform.w || h !== transform.h;
  transform = { w, h, W, H, x, y };
  if (basemap) {
    if (resize) basemap.resize();
    basemap.jumpTo(camera());
  }
  Object.assign(paper.style, { width: W + "px", height: H + "px", left: x + "px", top: y + "px" });
  groups = mapGroups(w, h, W, H, x, y);
  const chosen = groups.find((g) => g.items.includes(selected));
  const ring = chosen
    ? '<div class="mapRing" data-key="ring" aria-hidden="true" style="left:' +
      chosen.cx + "px;top:" + chosen.cy + "px;width:" +
      clamp(w * 0.83, 243, 375) * Math.min(1.5, zoom) + 'px"></div>'
    : "";
  const restore = document.activeElement?.matches("#pins .pin:focus-visible");
  syncPins(ring + groups.map(posterMarkup).join(""));
  if (restore && !document.activeElement?.closest("#pins")) ($("#pins .active") || viewport).focus({ preventScroll: true });
  const hint = $("#map-hint");
  hint.hidden = !mapItems.length || groups.length > 0;
  if (!hint.hidden)
    hint.innerHTML = 'در این محدوده نشانی برای نمایش نداریم. <button data-action="reset-view">نمای کلی</button>';
  $('[data-zoom="-1"]').disabled = zoom <= minScale();
  $('[data-zoom="1"]').disabled = zoom >= maxScale();
}
function queuePins() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(paintPins);
}
function placeCard(e, rows) {
  const href = esc(HG_ORIGIN + e.link);
  const pager =
    rows.length > 1
      ? '<div class="place-pager"><button data-step="-1" aria-label="مکان قبلی">' +
        ico("right") +
        "</button><span>" +
        fa(rows.indexOf(e) + 1) +
        " از " +
        fa(rows.length) +
        '</span><button data-step="1" aria-label="مکان بعدی">' +
        ico("left") +
        "</button></div>"
      : "";
  return (
    '<article class="place-card"><div class="place-head"><a href="' +
    href +
    '" aria-label="جزئیات ' +
    esc(e.name) +
    '"><img alt="" src="' +
    esc(e.src) +
    '"></a><a href="' + href + '"><h3>' +
    esc(e.name) +
    '</h3><p title="' +
    esc(e.addr) +
    '">' +
    esc(e.addr) +
    "</p></a>" +
    mark(e) +
    "</div>" +
    '<div class="place-tags">' +
    [e.kind, e.place]
      .filter(Boolean)
      .map((t) => "<span>" + esc(t) + "</span>")
      .join("") +
    "</div>" +
    '<div class="place-facts"><span>' +
    ico("heart") +
    esc(e.rate) +
    "</span>" +
    pager +
    "</div>" +
    '<a class="button" href="' +
    href +
    '">اطلاعات بیشتر</a></article>'
  );
}
function listMap(first = [], scroll = true) {
  clearTimeout(listTimer);
  const rows = groupItems || mapItems;
  const order = [...first, ...rows.filter((e) => !first.includes(e))];
  groupExit.hidden = !groupItems;
  $('[data-action="map-reset"]').hidden = !!groupItems || !(area ||
    (layer === "events" ? eventChanged() || ef.q : cafeChanged() || cf.q));
  $("#map-count").textContent =
    fa(order.length) + (layer === "events" ? " رویداد" : " مکان") + (area ? " در " + area : "");
  mapList.classList.toggle("venue-mode", layer === "places");
  mapList.innerHTML = !order.length
    ? empty(layer)
    : layer === "places"
      ? placeCard(order[0], rows)
      : order.map((e) => compact(e, "map", e.id === focusId)).join("");
  if (layer === "places") activateSaved();
  if (scroll) mapList.scrollTop = 0;
}
function renderMap(scroll = true) {
  const ev = layer === "events",
    f = ev ? ef : cf;
  mapItems = (ev ? getEvents() : getCafes()).filter((e) => e.geo);
  $("#map-filter").dataset.filter = layer;
  $("#map-filter").classList.toggle("on", !!(ev ? eventChanged() : cafeChanged()));
  $("#mapquery").placeholder = ev ? "نام رویداد یا محله" : "نام کافه، رستوران یا محله";
  if ($("#mapquery").value !== f.q) $("#mapquery").value = f.q;
  $$("[data-layer]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.layer === layer)));
  groupItems = null;
  if (!mapItems.some((e) => e.id === focusId)) focusId = "";
  let chosen = record(focusId);
  if (!chosen) {
    chosen = mapItems[0];
    focusId = chosen?.id || "";
    // The hand-picked cafés are much farther apart than the downtown events.
    overview = !ev && mapItems.length > 1;
    zoom = overview ? 0.22 : 1;
    follow = true;
    if (ev ? ef.q : cf.q) grip(false);
    center = [0.47, 0.56];
  }
  listMap(chosen ? [chosen] : [], scroll);
  paintPins();
}
mapList.addEventListener(
  "scroll",
  () => {
    clearTimeout(listTimer);
    if (layer !== "events") return;
    listTimer = setTimeout(() => {
      if (!mapList.clientHeight) return;
      const r = mapList.getBoundingClientRect();
      const row = mapList.scrollTop > 1 && mapList.scrollTop + mapList.clientHeight >= mapList.scrollHeight - 1
        ? mapList.lastElementChild
        : Array.from(mapList.children).find((el) => el.getBoundingClientRect().bottom > r.top + el.offsetHeight / 2);
      const item = record(row?.dataset.row);
      if (!item || item.id === focusId) return;
      follow = true;
      focusId = item.id;
      for (const el of mapList.children) el.classList.toggle("chosen", el === row);
      paintPins();
    }, 145);
  },
  { passive: true },
);
function expandMap() {
  display("map", "تهران روی نقشه", '<div id="map-holder"></div>');
  const m = $("#map");
  $("#map-holder").append(m);
  m.classList.add("full");
  paintPins();
}
function grip(closed) {
  $("#map").classList.toggle("folded", closed);
  $("#grip").setAttribute("aria-expanded", !closed);
}
function locate(id) {
  const e = record(id);
  if (!e?.geo || !mapItems.includes(e)) return;
  zoom = Math.max(1.7, zoom);
  chooseMapItem(e);
}
function chooseMapItem(e) {
  if (!e) return;
  focusId = e.id;
  follow = true;
  overview = false;
  grip(false);
  listMap([e]);
  paintPins();
}
function pinClick(i) {
  const group = groups[i];
  if (!group) return;
  const keyboard = document.activeElement?.matches("#pins .pin:focus-visible");
  groupItems = group.items;
  zoom = Math.min(zoom * 1.5, maxScale());
  chooseMapItem(representative(groupItems));
  if (keyboard) mapList.focus({ preventScroll: true });
}
mapList.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-step]");
  const rows = groupItems || mapItems;
  if (!btn || !rows.length) return;
  const index = rows.findIndex((e) => e.id === focusId);
  chooseMapItem(rows[(index + Number(btn.dataset.step) + rows.length) % rows.length]);
  if (event.detail === 0)
    mapList.querySelector('[data-step="' + btn.dataset.step + '"]')?.focus({ preventScroll: true });
});
function resetMap() {
  focusId = "";
  renderMap();
}
function scaleMap(delta) {
  if (overview && basemap) follow = false;
  overview = false;
  zoom = clamp(zoom * 1.5 ** delta, minScale(), maxScale());
  paintPins();
}
new ResizeObserver(queuePins).observe(viewport);
viewport.addEventListener("keydown", (e) => {
  if (e.target !== viewport) return;
  const moves = { ArrowRight: [60, 0], ArrowLeft: [-60, 0], ArrowDown: [0, 60], ArrowUp: [0, -60] };
  if (e.key === "+" || e.key === "-") {
    e.preventDefault();
    scaleMap(e.key === "+" ? 1 : -1);
  }
  if (!Object.hasOwn(moves, e.key)) return;
  e.preventDefault();
  follow = overview = false;
  const [x, y] = moves[e.key];
  center[0] += x / transform.W;
  center[1] += y / transform.H;
  paintPins();
});

// Keep normal vertical page scrolling outside full-screen mode. A drag may
// start on a pin, but must never open the link on release.
const pointers = new Map();
let gesture;
function pointerState() {
  const [a, b = a] = pointers.values();
  const box = viewport.getBoundingClientRect();
  return {
    x: (a.x + b.x) / 2 - box.left - box.width / 2,
    y: (a.y + b.y) / 2 - box.top - box.height / 2,
    distance: Math.hypot(a.x - b.x, a.y - b.y),
  };
}
function startGesture() {
  const state = pointerState();
  gesture = {
    ...state, zoom, W: transform.W, H: transform.H,
    u: center[0] + state.x / transform.W,
    v: center[1] + state.y / transform.H,
    dragging: pointers.size > 1,
  };
}
viewport.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || e.target.closest(".zoom,.reset-view,.credit,#map-hint") || pointers.size >= 2) return;
  pointers.set(e.pointerId, {x: e.clientX, y: e.clientY});
  startGesture();
  if (pointers.size > 1 || !e.target.closest(".pin")) viewport.setPointerCapture(e.pointerId);
});
viewport.addEventListener("pointermove", (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, {x: e.clientX, y: e.clientY});
  const state = pointerState();
  if (!gesture.dragging && Math.hypot(state.x - gesture.x, state.y - gesture.y) < 6) return;
  if (!gesture.dragging || pointers.size > 1) {
    for (const id of pointers.keys()) viewport.setPointerCapture(id);
    gesture.dragging = true;
  }
  follow = overview = false;
  if (gesture.distance) zoom = clamp(gesture.zoom * state.distance / gesture.distance, minScale(), maxScale());
  const ratio = gesture.zoom / zoom;
  center = [gesture.u - state.x * ratio / gesture.W, gesture.v - state.y * ratio / gesture.H];
  queuePins();
});
function endGesture(e) {
  if (!pointers.delete(e.pointerId)) return;
  if (pointers.size) startGesture();
}
viewport.addEventListener("pointercancel", endGesture);
viewport.addEventListener("pointerup", endGesture);
viewport.addEventListener("pointerleave", (e) => {
  if (!viewport.hasPointerCapture(e.pointerId)) endGesture(e);
});
viewport.addEventListener("wheel", (e) => {
  if (!$("#map").classList.contains("full") || !e.deltaY) return;
  e.preventDefault();
  scaleMap(-clamp(e.deltaY * (e.deltaMode ? 0.15 : 0.008), -1, 1));
}, { passive: false });
let gripStart = 0,
  skipGrip = false;
$("#grip").addEventListener("pointerdown", (e) => {
  gripStart = e.clientY;
  e.currentTarget.setPointerCapture(e.pointerId);
});
$("#grip").addEventListener("pointerup", (e) => {
  if (Math.abs(e.clientY - gripStart) < 15) return;
  grip(e.clientY > gripStart);
  skipGrip = true;
  setTimeout(() => (skipGrip = false), 350);
});

// Navigation and gestures

function pick(n) {
  const nodes = $$(".polaroid");
  slide = (n + nodes.length) % nodes.length;
  nodes.forEach((b, i) => {
    const at = ((slide - i + 7) % 5) - 2;
    b.classList.toggle("wraparound", Math.abs(+b.dataset.at - at) > 2);
    b.dataset.at = at;
    b.setAttribute("aria-pressed", String(i === slide));
  });
  const next = $("#poster-go span");
  next.textContent = nodes[slide].dataset.go;
  if (!prefersReduced.matches) next.animate?.([{ opacity: 0.25 }, { opacity: 1 }], { duration: 280 });
}
function explore() {
  const destinations = ["group=hands", "page=date", "group=games", "page=cafe", "group=club"];
  location.assign(HG_ORIGIN + "/?" + destinations[slide]);
}
let touchStart = null,
  ignored = 0;
$("#fan").addEventListener("pointerdown", (e) => {
  if (e.isPrimary && e.button === 0) touchStart = [e.clientX, e.clientY];
});
$("#fan").addEventListener("pointercancel", () => (touchStart = null));
window.addEventListener("pointerup", (e) => {
  if (!touchStart) return;
  let dx = e.clientX - touchStart[0],
    dy = e.clientY - touchStart[1];
  touchStart = null;
  if (Math.abs(dx) > 38 && Math.abs(dx) > Math.abs(dy) * 1.25) {
    pick(slide + (dx > 0 ? 1 : -1));
    ignored = performance.now() + 360;
  }
});
$("#fan").addEventListener("keydown", (e) => {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
  e.preventDefault();
  pick(e.key === "Home" ? 0 : e.key === "End" ? 4 : slide + (e.key === "ArrowLeft" ? 1 : -1));
  $('.polaroid[data-at="0"]').focus({ preventScroll: true });
});
function when(value, pressed) {
  layer = "events";
  focusId = "";
  limit = 5;
  if (value === "all") return reset("events");
  if (value === "free") {
    ef.price = pressed ? "" : "free";
    ef.min = ef.max = "";
  } else datePreset(pressed ? "all" : value, ef);
  refresh();
}
function clearOne(k) {
  if (k === "area") area = "";
  else if (k === "from") ef.from = ef.to = 0;
  else if (k === "price") ef.price = ef.min = ef.max = "";
  else if (k === "cq") cf.q = "";
  else if (Object.hasOwn(ef, k)) ef[k] = "";
  else if (Object.hasOwn(cf, k)) cf[k] = cleanCafes()[k];
  focusId = "";
  refresh();
}
function toggleCalendar() {
  const c = $("#calendar");
  c.hidden = !c.hidden;
  $(".date-field").setAttribute("aria-expanded", !c.hidden);
  if (!c.hidden) {
    c.innerHTML = calendar();
    c.scrollIntoView({ block: "nearest", behavior: "instant" });
  }
}
function selectDay(d) {
  if (!draft.from || draft.to || d < draft.from) {
    draft.from = d;
    draft.to = 0;
  } else draft.to = d;
  $("#calendar").innerHTML = calendar();
  draftCount();
  $('[data-day="' + d + '"]').focus({ preventScroll: true });
}
let lastPlan = -1;
const actions = {
  retry: () => {
    feedState = "loading";
    refresh();
    loadEvents().then(() => {
      renderOther();
      refresh();
    });
  },
  prev: () => pick(slide - 1),
  next: () => pick(slide + 1),
  explore: explore,
  close: () => {
    let keep = modal.dataset.page === "filter" && fromMap;
    hide();
    if (keep) expandMap();
  },
  menu: showMenu,
  area: chooseArea,
  "area-apply": applyArea,
  saved: showSaved,
  "all-events": () => {
    limit = limit === 5 ? 15 : 5;
    renderEvents();
    activateSaved();
  },
  more: () => {
    limit += 15;
    renderEvents();
    activateSaved();
  },
  "all-cafes": () => {
    layer = "places";
    moreCafe = !moreCafe;
    refresh();
  },
  "all-clubs": () => location.assign(HG_ORIGIN + "/?group=club"),
  surprise: () => {
    let id = (lastPlan + 1 + Math.floor(Math.random() * (lastPlan === -1 ? 4 : 3))) % 4;
    lastPlan = id;
    location.assign(itemUrl(plans[id]));
  },
  search: () => {
    searching = true;
    $("#searchbar").hidden = false;
    $("#query").focus();
  },
  "end-search": () => {
    searching = false;
    ef.q = "";
    refresh();
    $('[data-action="search"]').focus();
  },
  "expand-map": expandMap,
  "reset-view": resetMap,
  "map-reset": () => reset(layer),
  grip: () => {
    if (!skipGrip) grip(!$("#map").classList.contains("folded"));
  },
  calendar: toggleCalendar,
  "clear-filter": () => openFilter(filterMode, true),
};
document.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (a) {
    const target = a.hash.slice(1);
    if (modal.open) hide();
    if (target === "cafes" || target === "experiences") {
      layer = target === "cafes" ? "places" : "events";
      focusId = "";
      renderMap();
      writeURL();
    }
    if (target === "places" && a.closest(".hero-tools")) {
      layer = slide === 3 ? "places" : "events";
      if (slide === 3) {
        cf = cleanCafes();
        cf.type = "کافه";
      }
      if (slide === 2 || slide === 4) {
        ef = cleanEvents();
        if (slide === 2) ef.cat = "6";
        else ef.kind = "club";
      }
      refresh();
    }
    return;
  }
  const b = e.target.closest("button");
  if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.action) return actions[d.action]?.();
  if (d.link) return go(d.link);
  if (d.save) return toggleSaved(d.save);
  if (d.slide !== undefined) {
    if (e.detail && performance.now() < ignored) return;
    return +d.slide === slide ? explore() : pick(Number(d.slide));
  }
  if (d.when) return when(d.when, b.getAttribute("aria-pressed") === "true");
  if (d.area !== undefined) {
    $("#area-search").value = d.area;
    areaCount();
    return;
  }
  if (d.reset) return reset(d.reset);
  if (d.clear) return clearOne(d.clear);
  if (d.filter) return openFilter(d.filter, false, b.id === "map-filter");
  if (d.choose) return chooseValue(d.choose, d.value);
  if (d.month) {
    calendarIndex += Number(d.month);
    $("#calendar").innerHTML = calendar();
    return;
  }
  if (d.day) return selectDay(Number(d.day));
  if (d.layer) {
    layer = d.layer;
    focusId = "";
    grip(false);
    refresh();
    return;
  }
  if (d.zoom) return scaleMap(Number(d.zoom));
  if (d.pin !== undefined) return pinClick(Number(d.pin));
  if (d.locate) return locate(d.locate);
  if (d.onmap) return locate(d.onmap, true);
});
$("#query").addEventListener("input", (e) => {
  ef.q = e.target.value;
  layer = "events";
  focusId = "";
  limit = 5;
  refresh();
});
$("#mapquery").addEventListener("input", (e) => {
  (layer === "events" ? ef : cf).q = e.target.value;
  focusId = "";
  refresh();
});
let current = "";
function markSection() {
  const id =
    ["places", "cafes", "dates", "experiences"].find(
      (id) => document.getElementById(id).getBoundingClientRect().top <= Math.min(190, innerHeight * 0.34),
    ) || "top";
  const active = $("#clubs").getBoundingClientRect().top <= 150 ? "clubs" : id;
  if (active === current) return;
  current = active;
  $$(".links a").forEach((a) =>
    a.hash === "#" + active ? a.setAttribute("aria-current", "location") : a.removeAttribute("aria-current"),
  );
}
async function start() {
  const ready = loadEvents();
  const id = decode(),
    h = location.hash;
  if (id) await ready;
  renderOther();
  refresh();
  if (record(id)) return location.replace(itemUrl(record(id)));
  if (h.startsWith("#topic-")) go(h === "#topic-coffee" ? "cafes" : "experiences");
  if (h.startsWith("#place-")) go("places");
  markSection();
  if (!id) {
    await ready;
    renderOther();
    refresh(false);
    if (modal.open && modal.dataset.page === "saved") showSaved();
    if (modal.open && modal.dataset.page === "filter") draftCount();
  }
}
window.addEventListener("scroll", markSection, { passive: true });
window.addEventListener("pageshow", () => {
  if (feedState === "interrupted") actions.retry();
});
window.addEventListener("storage", (e) => {
  if (e.key === key) {
    try {
      saved = new Set(JSON.parse(e.newValue || "[]").filter((id) => typeof id === "string"));
      activateSaved();
    } catch {}
  }
});
window.addEventListener("popstate", () => {
  if (modal.open) {
    unmount();
    modal.close();
  }
  let id = decode();
  refresh();
  if (record(id)) return location.replace(itemUrl(record(id)));
});
start();
