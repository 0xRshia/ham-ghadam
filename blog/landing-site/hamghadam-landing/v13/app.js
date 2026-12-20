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
    src: "/hamghadam-landing/v13/assets/date0.webp",
    venueId: "c1",
    time: "۱ تا ۲ ساعت",
    desc: "کریم‌خان",
    steps: [
      "از کافه سکوی ۹ و سه چهارم دو تا قهوه بگیرین.",
      "توی کریم‌خان قدم بزنین و هر کدوم یه سوژه برای عکس یادگاری پیدا کنین.",
    ],
    cost: "دو نوشیدنی، بسته به سفارش",
  },
  {
    id: "p1",
    name: "گالری و کافه",
    src: "/hamghadam-landing/v13/assets/date1.webp",
    venueId: "c0",
    time: "۲ تا ۳ ساعت",
    desc: "گالری عصر",
    steps: [
      "به گالری عصر برین و هر کدوم یک اثر انتخاب کنین. انتخابتون رو پیش خودتون نگه دارین.",
      "به خانه ۱۳۰۷ برین و سعی کنین انتخاب همدیگه رو حدس بزنین.",
    ],
    cost: "ورودی گالری در صورت وجود و سفارش کافه",
  },
  {
    id: "p2",
    name: "شب بازی",
    src: "/hamghadam-landing/v13/assets/date2.webp",
    venueId: "c5",
    time: "حدود ۲ ساعت",
    desc: "کافه بیستروپاپ",
    steps: [
      "یه بازی کارتی دونفره همراهتون ببرین و توی کافه بیستروپاپ سه دست بازی کنین.",
      "برنده دسر مشترک رو انتخاب می‌کنه و نفر دوم، بازی قرار بعدی رو.",
    ],
    cost: "بسته به سفارش کافه",
  },
  {
    id: "p3",
    name: "شام دونفره",
    src: "/hamghadam-landing/v13/assets/date3.webp",
    venueId: "c3",
    time: "۱ تا ۲ ساعت",
    desc: "رستوران بنفشی",
    steps: [
      "توی رستوران بنفشی دو غذای متفاوت انتخاب کنین و طعم هر دو رو امتحان کنین.",
      "هر کدوم اسم یه مقصد رو روی دستمال بنویسین و با هم برای سفر بعدی تصمیم بگیرین.",
    ],
    cost: "دو غذای اصلی، بسته به سفارش",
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
    if (pair?.length === 2 && pair.every(Number.isFinite)) e.geo = pair;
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
  for (const path of ["/hamghadam-landing/events.json", "/api/landing-events"]) {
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
    '<article class="card"><button class="card-main" data-item="' +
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
    "</button>" +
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
    '"><button class="tiny-img" data-item="' +
    e.id +
    '" aria-label="جزئیات ' +
    esc(e.name) +
    '"><img loading="lazy" src="' +
    esc(e.src) +
    '" alt="">' +
    (hasMap && !e.venue ? stamp(e) : "") +
    "</button>" +
    '<div class="tiny-text"><button class="tiny-name" data-item="' +
    e.id +
    '">' +
    esc(e.name) +
    "</button>" +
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
      ? '<a class="small-join" target="_blank" rel="noopener noreferrer" href="' +
        esc(HG_ORIGIN + e.link) +
        '" aria-label="شرکت در ' +
        esc(e.name) +
        '، باز کردن صفحهٔ رویداد">شرکت</a>'
      : hasMap
        ? '<button class="small-join" data-item="' + e.id + '">جزئیات</button>'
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
  put("item", modal.open && modal.dataset.page === "item" ? modal.dataset.item : "");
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
let lastTrigger,
  previousPage = "";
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
function display(page, title, body, bottom = "", itemId = "") {
  if (!modal.open) lastTrigger = document.activeElement;
  unmount();
  modal.dataset.page = page;
  modal.dataset.item = itemId;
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
      : '<div class="empty"><img src="/hamghadam-landing/v13/assets/admire.webp" alt=""><h3>هنوز چیزی ذخیره نکردی</h3><p>روی نشانک هر برنامه بزن تا اینجا پیداش کنی.</p><button class="text-btn" data-link="experiences">کشف رویدادها</button></div>',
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
function detail(e) {
  if (!e) return;
  if (modal.open) previousPage = modal.dataset.page;
  else previousPage = "";
  const plan = !!e.venueId,
    place = plan ? record(e.venueId) : e,
    venue = !!e.venue;
  const media =
    '<div class="detail-cover ' +
    (venue || plan ? "wide" : "") +
    '"><img src="' +
    esc(e.original || e.src) +
    '" alt="' +
    esc(e.name) +
    '"></div>';
  const row = (icon, title, sub = "") =>
    '<div class="detail-line">' +
    ico(icon) +
    "<div>" +
    esc(title) +
    (sub ? "<small>" + esc(sub) + "</small>" : "") +
    "</div></div>";
  const tools =
    '<div class="item-tools">' +
    mark(e) +
    '<button class="bare" data-action="share" aria-label="کپی لینک برنامه" title="کپی لینک">' +
    ico("share") +
    "</button></div>";
  let content = "",
    actions = "";
  if (plan) {
    content =
      media +
      '<div class="detail-cat"><span>' +
      ico("date") +
      " برنامهٔ دونفره</span>" +
      tools +
      "</div>" +
      '<ol class="timeline">' +
      e.steps.map((s) => "<li>" + esc(s) + "</li>").join("") +
      "</ol>" +
      row("time", e.time, "زمان پیشنهادی") +
      row("wallet", e.cost) +
      row("pin", place.name, place.addr);
    actions = '<button class="button" data-item="' + place.id + '">مشخصات ' + place.kind + "</button>";
  } else {
    content =
      '<div class="detail-primary ' +
      (venue ? "venue" : "") +
      '">' +
      media +
      '<div class="detail-summary"><div class="detail-cat"><span>' +
      esc(venue ? e.kind : kinds[e.kind] || "رویداد") +
      "</span>" +
      tools +
      "</div>" +
      (venue
        ? row("heart", e.rate)
        : row("calendar", e.date) +
          row("time", e.hours || e.time || "ساعت اعلام نشده") +
          row("wallet", money(e.priceToman) || "قیمت اعلام نشده")) +
      row("pin", e.place, e.addr) +
      "</div></div>" +
      (e.geo
        ? '<button class="text-btn" data-onmap="' + e.id + '">' + ico("map") + "نمایش روی نقشه</button>"
        : "") +
      '<p class="hint">قبل از رفتن ' +
      (venue ? "ساعت کاری رو با مجموعه" : "زمان و شرایط شرکت رو در وب‌اپ") +
      " بررسی کن.</p>";
    actions =
      '<a class="button" href="' +
      HG_ORIGIN +
      esc(e.link) +
      '" rel="noopener" target="_blank">' +
      (venue ? "صفحهٔ " + e.kind : "شرکت در رویداد") +
      "</a>";
  }
  const route =
    place.map ||
    "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent("تهران " + place.place + " " + place.addr);
  actions +=
    '<a class="button outline" href="' +
    esc(route) +
    '" rel="noopener noreferrer" target="_blank">' +
    ico("route") +
    "مسیریابی</a>";
  if (previousPage === "saved")
    content += '<button class="text-btn" data-action="saved">برگشت به ذخیره‌شده‌ها</button>';
  if (previousPage === "map")
    content += '<button class="text-btn" data-action="expand-map">برگشت به نقشه</button>';
  if (previousPage === "item" && record(modal.dataset.item)?.venueId)
    content +=
      '<button class="text-btn" data-item="' + esc(modal.dataset.item) + '">برگشت به برنامهٔ دونفره</button>';
  display("item", e.name, content, actions, e.id);
}
async function share() {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set("item", modal.dataset.item);
  try {
    await navigator.clipboard.writeText(url.href);
    note("لینک برنامه کپی شد.");
  } catch {
    if (!$("#copy-link"))
      $(".dialog-body").insertAdjacentHTML(
        "beforeend",
        '<label class="copy-label">لینک برنامه<input dir="ltr" id="copy-link" readonly></label>',
      );
    $("#copy-link").value = url.href;
    $("#copy-link").select();
    $("#copy-link").scrollIntoView({ block: "nearest" });
  }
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
  mapList = $("#maplist");
let mapItems = [],
  zoom = 1,
  center = [0.48, 0.57],
  transform = {},
  groups = [],
  pan = null,
  maskClick = false,
  frame = 0,
  follow = true,
  listTimer;
const point = ([lat, lon]) => [(312 + (lon - 51.395) * 3950) / 850, (333 - (lat - 35.711) * 4870) / 486];

// Group in map coordinates. Choosing a different cover or panning must not change a group's count.
function mapGroups(W, H) {
  const out = [];
  for (const e of mapItems) {
    const [u, v] = point(e.geo);
    const edge = v < 0 ? "شمال" : u < 0 ? "غرب" : v > 1 ? "جنوب" : u > 1 ? "شرق" : "";
    const x = clamp(u * W, 54, W - 52),
      y = clamp(v * H, edge ? 113 : 90, H - 42);
    const overlaps = (a, b) => out.find((q) => Math.abs(q.x - a) < 73 && Math.abs(q.y - b) < (e.venue ? 80 : 88));
    const hit = overlaps(x, y);
    if (hit && !e.venue && hit.edge === edge) {
      hit.items.push(e);
      continue;
    }
    let dx = 0,
      dy = 0;
    if (hit) {
      outer: for (let d = 8; d < 300; d += 8)
        for (const [i, j] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
          [1, 1],
          [-1, 1],
          [-1, -1],
          [1, -1],
        ]) {
          const a = x + i * d,
            b = y + j * d;
          if (a < 46 || a > W - 46 || b < 110 || b > H - 28 || overlaps(a, b)) continue;
          dx = i * d;
          dy = j * d;
          break outer;
        }
    }
    out.push({ x: x + dx, y: y + dy, dx, dy, items: [e], edge });
  }
  return out;
}
function posterMarkup(g, i) {
  const active = g.items.find((e) => e.id === focusId),
    e = active || g.items[0],
    n = g.items.length;
  const badge = e.venue && e.approval ? fa(e.approval[0]) + "٪" : n > 1 ? fa(n) : "";
  const label = esc(
    e.name +
      (e.venue && e.rate ? "، " + e.rate : "") +
      (n > 1 ? "، " + fa(n) + " رویداد" : "") +
      (g.edge ? "، " + g.edge + " محدوده" : ""),
  );
  const leader =
    g.dx || g.dy
      ? '<i style="width:' +
        Math.hypot(g.dx, g.dy) +
        "px;transform:rotate(" +
        Math.atan2(-g.dy, -g.dx) +
        'rad)"></i>'
      : "";
  const side = g.edge
    ? "<em>" + { شمال: "↑", غرب: "←", جنوب: "↓", شرق: "→" }[g.edge] + " " + g.edge + "</em>"
    : "";
  return (
    '<button class="pin ' +
    (e.venue ? "loc" : "posterPin") +
    (active ? " active" : "") +
    '" data-pin="' +
    i +
    '" aria-pressed="' +
    !!active +
    '" aria-label="' +
    label +
    '" title="' +
    label +
    '" style="left:' +
    g.x +
    "px;top:" +
    g.y +
    'px">' +
    leader +
    '<img src="' +
    esc(e.src) +
    '" alt="" draggable="false">' +
    (badge ? "<b>" + badge + "</b>" : "") +
    side +
    "</button>"
  );
}
function paintPins() {
  const w = viewport.clientWidth,
    h = viewport.clientHeight;
  if (!w || !h) return;
  const W = Math.max(1575 * zoom, w, (h * 850) / 486),
    H = (W * 486) / 850;
  groups = mapGroups(W, H);
  const selected = groups.find((g) => g.items.some((e) => e.id === focusId));
  const small = matchMedia("(max-width:790px)").matches;
  if (follow && selected) center = [selected.x / W, (selected.y - Math.min(38, h * 0.16)) / H];
  const x = clamp(w / 2 - W * center[0], w - W, 0),
    y = clamp(h / 2 - H * center[1], h - H, 0);
  center = [(w / 2 - x) / W, (h / 2 - y) / H];
  transform = { w, h, W, H, x, y };
  Object.assign(paper.style, { width: W + "px", height: H + "px", left: x + "px", top: y + "px" });
  const ring = selected
    ? '<div class="mapRing" aria-hidden="true" style="left:' +
      selected.x +
      "px;top:" +
      selected.y +
      "px;width:" +
      clamp(w * 0.83, 243, 375) * zoom +
      'px"></div>'
    : "";
  const restore = document.activeElement?.matches("#pins button:focus-visible");
  const visible = [];
  // Keep edge labels, badges and both tap targets clear of map controls.
  const ordered = selected ? [selected, ...groups.filter((g) => g !== selected)] : groups;
  for (const g of ordered) {
    const a = g.x + x,
      b = g.y + y;
    if (a < 0 || a > w || b < 0 || b > h + 6) continue;
    const top = g.edge ? 104 : g.items[0].venue ? 76 : 89;
    let px = clamp(a, 32, w - 43),
      py = clamp(b, top, h - (small ? 22 : 6));
    if (px < (small ? 79 : 91) && py < (small ? 167 : 181)) px = small ? 80 : 92;
    if (px > w - 83 && py > h - 65) px = w - 86;
    if (px < 134 && py > h - (small ? 41 : 24)) py = h - (small ? 42 : 25);
    if (visible.some((q) => Math.abs(q.x - px) < 70 && Math.abs(q.y - py) < 84)) continue;
    const shifted = { ...g, x: px - x, y: py - y };
    if (g.items[0].venue) {
      shifted.dx += px - a;
      shifted.dy += py - b;
    }
    visible.push({ x: px, y: py, markup: posterMarkup(shifted, groups.indexOf(g)) });
  }
  $("#pins").innerHTML = ring + visible.map((q) => q.markup).join("");
  if (restore) $("#pins .active")?.focus({ preventScroll: true });
  const hint = $("#map-hint");
  hint.hidden = !mapItems.length || visible.length > 0;
  if (!hint.hidden)
    hint.innerHTML = 'در این محدوده نشانی برای نمایش نداریم. <button data-action="reset-view">نمای کلی</button>';
  $('[data-zoom="-1"]').disabled = zoom <= 0.7;
  $('[data-zoom="1"]').disabled = zoom >= 3;
}
function queuePins() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(paintPins);
}
function placeCard(e) {
  const pager =
    mapItems.length > 1
      ? '<div class="place-pager"><button data-step="-1" aria-label="مکان قبلی">' +
        ico("right") +
        "</button><span>" +
        fa(mapItems.indexOf(e) + 1) +
        " از " +
        fa(mapItems.length) +
        '</span><button data-step="1" aria-label="مکان بعدی">' +
        ico("left") +
        "</button></div>"
      : "";
  return (
    '<article class="place-card"><div class="place-head"><button data-item="' +
    e.id +
    '" aria-label="جزئیات ' +
    esc(e.name) +
    '"><img alt="" src="' +
    esc(e.src) +
    '"></button><div><h3>' +
    esc(e.name) +
    '</h3><p title="' +
    esc(e.addr) +
    '">' +
    esc(e.addr) +
    "</p></div>" +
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
    '<button class="button" data-item="' +
    e.id +
    '">اطلاعات بیشتر</button></article>'
  );
}
function listMap(first = [], scroll = true) {
  clearTimeout(listTimer);
  const order = [...first, ...mapItems.filter((e) => !first.includes(e))];
  $("#map-count").textContent =
    fa(order.length) + (layer === "events" ? " رویداد" : " مکان") + (area ? " در " + area : "");
  mapList.classList.toggle("venue-mode", layer === "places");
  mapList.innerHTML = !order.length
    ? empty(layer)
    : layer === "places"
      ? placeCard(order[0])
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
  $('[data-action="map-reset"]').hidden = !((ev ? eventChanged() : cafeChanged()) || f.q || area);
  if (!mapItems.some((e) => e.id === focusId)) focusId = "";
  let chosen = record(focusId);
  if (!chosen) {
    chosen = mapItems[0];
    focusId = chosen?.id || "";
    zoom = 1;
    follow = true;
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
      const row = Array.from(mapList.children).find(
        (el) => el.getBoundingClientRect().bottom > r.top + el.offsetHeight / 2,
      );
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
function locate(id, detail = false) {
  const e = record(id);
  if (!e?.geo) return;
  if (detail) {
    hide();
    layer = e.venue ? "places" : "events";
    if (!(e.venue ? getCafes() : getEvents()).includes(e)) {
      if (e.venue) cf = cleanCafes();
      else ef = cleanEvents();
      if (!matchArea(e)) area = "";
    }
  }
  focusId = id;
  zoom = Math.max(1.7, zoom);
  follow = true;
  grip(false);
  if (detail) {
    refresh();
    go("places");
  } else {
    listMap([e]);
    paintPins();
  }
}
function chooseMapItem(e, near = []) {
  if (!e) return;
  focusId = e.id;
  follow = true;
  grip(false);
  listMap([e, ...near.filter((other) => other !== e)]);
  paintPins();
}
function pinClick(i) {
  if (maskClick) return;
  const g = groups[i];
  if (!g) return;
  const next = (g.items.findIndex((e) => e.id === focusId) + 1) % g.items.length;
  const distance = (q) => Math.hypot(q.x - g.x, q.y - g.y);
  const nearby = groups.filter((q) => q !== g).sort((a, b) => distance(a) - distance(b));
  chooseMapItem(g.items[next], [...g.items, ...nearby.flatMap((q) => q.items)]);
}
mapList.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-step]");
  if (!btn || !mapItems.length) return;
  const index = mapItems.findIndex((e) => e.id === focusId);
  chooseMapItem(mapItems[(index + Number(btn.dataset.step) + mapItems.length) % mapItems.length]);
  if (event.detail === 0)
    mapList.querySelector('[data-step="' + btn.dataset.step + '"]')?.focus({ preventScroll: true });
});
function resetMap() {
  focusId = "";
  renderMap();
}
function scaleMap(delta) {
  zoom = clamp(Math.round((zoom + delta * 0.3) * 10) / 10, 0.7, 3);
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
  follow = false;
  const [x, y] = moves[e.key];
  center[0] += x / transform.W;
  center[1] += y / transform.H;
  paintPins();
});
viewport.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button,a") || e.button !== 0 || !e.isPrimary) return;
  pan = { id: e.pointerId, x: e.clientX, y: e.clientY, start: [...center] };
  viewport.setPointerCapture(e.pointerId);
});
viewport.addEventListener("pointermove", (e) => {
  if (!pan || e.pointerId !== pan.id) return;
  let dx = e.clientX - pan.x,
    dy = e.clientY - pan.y;
  if (Math.abs(dx) + Math.abs(dy) < 5) return;
  maskClick = true;
  follow = false;
  center = [pan.start[0] - dx / transform.W, pan.start[1] - dy / transform.H];
  queuePins();
});
viewport.addEventListener("lostpointercapture", () => {
  pan = null;
  setTimeout(() => {
    maskClick = false;
  }, 100);
});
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
  if (!prefersReduced.matches) next.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 280 });
}
function explore() {
  if (slide === 1) return go("dates");
  if (slide === 4) return go("clubs");
  focusId = "";
  if (slide === 3) {
    layer = "places";
    cf = cleanCafes();
    cf.type = "کافه";
    moreCafe = true;
    refresh();
    go("cafes");
    return;
  }
  layer = "events";
  ef = cleanEvents();
  searching = false;
  if (slide === 0) ef.kind = "hands";
  else ef.cat = "6";
  limit = 10;
  refresh();
  go("experiences");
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
  share: share,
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
  "all-clubs": () => {
    layer = "events";
    ef = cleanEvents();
    ef.kind = "club";
    limit = 15;
    searching = false;
    focusId = "";
    refresh();
    go("experiences");
  },
  surprise: () => {
    let id = (lastPlan + 1 + Math.floor(Math.random() * (lastPlan === -1 ? 4 : 3))) % 4;
    lastPlan = id;
    detail(plans[id]);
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
  if (d.item) return detail(record(d.item));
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
  if (record(id)) detail(record(id));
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
  if (record(id)) detail(record(id));
});
start();
