import { icons } from "./icons.js";
import { venues, HG_ORIGIN } from "./catalogue.js";
import { eventMapTopic, openEventFilterDialog } from "./filters.js";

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
const motionOff = matchMedia("(prefers-reduced-motion: reduce)");
const glide = () => (motionOff.matches ? "instant" : "smooth");
const modal = $("#modal"),
  sheet = $(".sheet");

Object.assign(icons, {
  menu: '<path d="M3 5.5h18M3 12h18M3 18.5h18"/>',
  enter: '<path d="M10 3H6q-3 0-3 3v12q0 3 3 3h4m4-14-5 5 5 5M9 12h13"/>',
  instagram:
    '<rect x="3" y="3" width="18" height="18" rx="5.5"/><circle cx="12" cy="12" r="4.25"/><circle cx="17.4" cy="6.8" r="1.15" fill="currentColor" stroke="none"/>',
  install: '<path d="M8 16H5q-2 0-2-2V6q0-2 2-2h14q2 0 2 2v8q0 2-2 2h-3M12 9v12m-4-4 4 4 4-4"/>',
  user: '<circle cx="12" cy="7.5" r="4.2"/><path d="M4.5 21v-1.5q0-5 7.5-5t7.5 5V21"/>',
  up: '<path d="M12 20V4m-7 7 7-7 7 7"/>',
});
const ico = (k) => '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">' + icons[k] + "</svg>";
$$("[data-icon]").forEach((i) => (i.outerHTML = ico(i.dataset.icon)));
// The markup points at production. Keep staging visitors in the staging app.
for (const a of $$('a[href^="https://web.hmghadam.app/"]')) a.href = a.href.replace("https://web.hmghadam.app", HG_ORIGIN);

// Topics are shared by the print fan, tiles, category rows and filter sheet.
const topics = {
  music: { name: "موسیقی", row: "موسیقی و اجرای زنده" },
  cinema: { name: "تئاتر و سینما", row: "تئاتر و سینما" },
  workshops: { name: "کارگاه‌ها", row: "کارگاه‌ها و تجربه‌ها" },
  galleries: { name: "گالری", row: "نمایشگاه و گالری" },
  games: { name: "بازی و دورهمی", row: "بازی و دورهمی" },
  books: { name: "کتاب و گفت‌وگو", row: "کتاب و گفت‌وگو" },
  city: { name: "شهرگردی", row: "گشت‌وگذار در شهر" },
  art: { name: "هنر و تجربه", row: "هنر و تجربه" },
  sports: { name: "ورزش", row: "ورزش" },
  other: { name: "سایر رویدادها", row: "سایر رویدادها" },
};
const ROW_LIMIT = 15,
  PAGE = 20;
// Published links from the previous homepage used numbered categories and kinds.
const oldCats = ["music", "art", "cinema", "books", "sports", "", "games", "city"];
const oldKinds = { live: "music", play: "cinema", hands: "workshops", show: "galleries", club: "games", city: "city" };
const sorts = [["", "پیشنهادی"], ["new", "جدیدترین"], ["price", "کمترین قیمت"]];
const tickets = [["", "همهٔ قیمت‌ها"], ["paid", "با بلیت"], ["unknown", "قیمت اعلام نشده"]];

// Day numbers use midnight in Tehran. Intl supplies Persian month boundaries and leap years.
const dayMs = 86400000;
const localDay = (ms) => (Number.isFinite(ms) ? Math.floor((ms + 12600000) / dayMs) : null);
const today = localDay(Date.now());
const lastDay = today + 365;
const dayOfWeek = (day) => (day + 5) % 7; // Saturday first
const weekend = today + Math.max(0, 5 - dayOfWeek(today));
const weekendEnd = weekend + (dayOfWeek(weekend) === 6 ? 0 : 1);
const presets = {
  today: [today, today],
  tomorrow: [today + 1, today + 1],
  weekend: [weekend, weekendEnd],
  week: [today, today + 6],
};
const presetNames = { today: "امروز", tomorrow: "فردا", weekend: "آخر هفته", week: "۷ روز آینده" };
const persian = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", month: "long", day: "numeric" });
const weekdayName = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", weekday: "long" });
const clock = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dateParts = (day) => Object.fromEntries(persian.formatToParts(day * dayMs).map((p) => [p.type, p.value]));
const shortDate = (day) => {
  const p = dateParts(day);
  return p.day + " " + p.month;
};
const span = (from, to) => (from ? shortDate(from) + (to > from ? " تا " + shortDate(to) : "") : "");
const presetOf = (f) => Object.keys(presets).find((k) => presets[k][0] === f.from && presets[k][1] === f.to) || "";

// Cafés are no longer promoted here, but cafés saved earlier stay in the list.
const data = new Map(Object.values(venues).map((e) => [e.id, e]));
const events = [];
const fallbackImage = "/hamghadam-landing/v13/assets/fondogh-mark.png";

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
  const dates = (s.dates || []).map(localDay).filter(Number.isFinite).sort((a, b) => a - b);
  const start = dates[0] ?? localDay(s.range_start ?? row.starts_at);
  const end = dates.at(-1) ?? localDay(s.range_end ?? row.ends_at ?? row.endsAt);
  if (end && end < today) return;
  const media = [row.card_image, row.thumbnail, row.image, row.poster].find(
    (x) => typeof x === "string" && /\/api\/media\/[\w-]+$/.test(x),
  );
  const file = media?.match(/\/api\/media\/[\w-]+$/)?.[0];
  const price = row.minimum_price || row.price;
  const hours =
    s.time_text ||
    row.scheduleTime ||
    (row.starts_at ? clock.format(row.starts_at) + (row.ends_at ? " تا " + clock.format(row.ends_at) : "") : "");
  const e = {
    id: row.id,
    name: row.title,
    topic: eventMapTopic(row.title, row.category) || (row.category === "sports" ? "sports" : "other"),
    first: start,
    last: end,
    dates,
    weekdays: s.weekdays || [],
    excluded: s.excluded_weekdays || [],
    place: row.venue || row.city,
    addr: row.address || "",
    link: "/events/" + row.id,
    media: file && HG_ORIGIN + file,
    src: file ? HG_ORIGIN + file + "?poster=1&w=384&v=1" : fallbackImage,
    framing: row.card_framing || row.framing,
    time: hours.split(" تا ")[0],
    created: Number(row.created_at) || 0,
    // The discovery API also uses zero for an unspecified ticket price.
    priceToman: price > 0 ? price : /رایگان/.test(row.title) ? 0 : null,
  };
  e.text = norm([e.name, e.addr, e.place, topics[e.topic].name, topics[e.topic].row].join(" "));
  e.areaText = norm(e.place + " " + e.addr);
  return e;
}
document.addEventListener(
  "error",
  ({ target }) => {
    if (!(target instanceof HTMLImageElement) || !target.src.startsWith(HG_ORIGIN + "/api/media/")) return;
    target.srcset = "";
    target.src = target.src.includes("?") ? target.src.split("?")[0] : fallbackImage;
  },
  true,
);

let feedState = "loading";
async function loadEvents() {
  // WebKit cancels pending requests before pagehide when a card opens the app.
  // Do not start another request from a document that is being unloaded.
  let leaving = false;
  const onLeave = () => { leaving = true; };
  addEventListener("beforeunload", onLeave, { once: true });
  try {
    await readEvents(() => leaving);
  } finally {
    removeEventListener("beforeunload", onLeave);
    if (leaving && feedState !== "ready") feedState = "interrupted";
  }
}
async function readEvents(leaving) {
  for (const path of ["/hamghadam-landing/events.json", "/api/landing-events"]) {
    if (leaving()) return;
    try {
      // Default credentials reuse the preloaded catalog. Nginx drops the headers.
      const response = await fetch(path, { signal: AbortSignal.timeout(12000) });
      if (!response.ok) continue;
      const result = await response.json();
      if (!Array.isArray(result.events)) continue;
      for (const e of result.events.map(liveEvent)) {
        if (!e || data.has(e.id)) continue;
        data.set(e.id, e);
        events.push(e);
      }
      feedState = "ready";
      return;
    } catch {
      /* The independent blog feed can still be available. */
    }
  }
  feedState = "error";
}

// Selection. "all" opens the full grid without choosing a topic.
const clean = () => ({ q: "", topic: "", sort: "", from: 0, to: 0, price: "", min: null, max: null });
let f = clean(),
  area = "",
  limit = PAGE,
  searching = false,
  chosen = "", // The topic whose time choices are open.
  slide = "cinema";

const inArea = (e, value = area) => !value || e.areaText.includes(norm(value));
function matches(e, filter) {
  const price = e.priceToman,
    known = price !== null;
  if (filter.topic && filter.topic !== "all" && filter.topic !== e.topic) return false;
  if (filter.price === "free" && price !== 0) return false;
  if (filter.price === "paid" && !(price > 0)) return false;
  if (filter.price === "unknown" && known) return false;
  if ((filter.min !== null || filter.max !== null) &&
    !(price > 0 && (filter.min === null || price >= filter.min) && (filter.max === null || price <= filter.max))) return false;
  return (
    inArea(e) &&
    occurs(e, filter.from, filter.to) &&
    (!filter.q || normalizeText(filter.q).split(" ").every((term) => e.text.includes(norm(term))))
  );
}
function select(filter = f) {
  const list = events.filter((e) => matches(e, filter));
  if (filter.sort === "new") list.sort((a, b) => b.created - a.created);
  if (filter.sort === "price") list.sort((a, b) => (a.priceToman ?? Infinity) - (b.priceToman ?? Infinity) || 0);
  return list;
}
const sheetFilters = () => Number(!!f.topic && f.topic !== "all") + Number(!!f.sort) + Number(!!f.from) + Number(!!f.price || f.min !== null || f.max !== null);
const showingResults = () => !!(f.topic || f.q || sheetFilters());

// Saved items
const key = "hamghadam.v13.bookmarks";
function readSaved(value) {
  try {
    return new Set(JSON.parse(value || "[]").filter((id) => typeof id === "string"));
  } catch {
    return new Set();
  }
}
let saved = new Set();
try {
  saved = readSaved(localStorage.getItem(key));
} catch { /* Storage can be blocked. */ }
let toastTimer;
function note(message) {
  const n = $("#notice");
  (modal.open ? sheet : document.body).append(n);
  n.textContent = message;
  n.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (n.hidden = true), 2600);
}
function paintSaved() {
  $$(".saved").forEach((b) => b.classList.toggle("has", saved.size > 0));
  for (const b of $$("[data-save]")) {
    const on = saved.has(b.dataset.save);
    b.setAttribute("aria-pressed", String(on));
    b.title = on ? "حذف از ذخیره‌شده‌ها" : "ذخیره";
  }
}
function toggleSaved(id) {
  const copy = new Set(saved);
  if (!copy.delete(id)) copy.add(id);
  try {
    localStorage.setItem(key, JSON.stringify([...copy]));
  } catch {
    return note("ذخیره در این مرورگر امکان‌پذیر نیست.");
  }
  saved = copy;
  if (modal.open && modal.dataset.page === "saved") showSaved();
  else paintSaved();
  note(copy.has(id) ? "در این مرورگر ذخیره شد." : "از ذخیره‌شده‌ها حذف شد.");
}

// Cards
const mark = (e) =>
  `<button type="button" class="save" aria-pressed="${saved.has(e.id)}" data-save="${esc(e.id)}" aria-label="ذخیرهٔ ${esc(e.name)}">${ico("bookmark")}</button>`;
const itemUrl = (e) => esc(HG_ORIGIN + e.link);
function stamp(e) {
  const until = (!e.first || e.first < today) && e.last;
  const day = until || e.first;
  if (!day || day < today) return "";
  const { day: number, month } = dateParts(day);
  return `<span class="day"><b>${until ? "<small>تا </small>" : ""}${number}</b>${month}</span>`;
}
const facts = (e) =>
  `<span class="info-line">${ico("pin")}<span>${esc(e.place)}</span>${e.time ? `<em>${esc(e.time)}</em>` : ""}</span>`;
function framing({ framing: p }) {
  if (!p || ![p.x, p.y, p.zoom].every(Number.isFinite)) return "";
  const at = clamp(p.x, 0, 100) + "% " + clamp(p.y, 0, 100) + "%";
  return ` style="object-position:${at};transform-origin:${at};transform:scale(${clamp(p.zoom, 1, 4)})"`;
}
const card = (e) =>
  `<article class="card"><a class="card-main" href="${itemUrl(e)}"><span class="poster"><img data-src="${esc(e.src)}"${e.media ? ` data-srcset="${esc(`${e.src} 384w, ${e.media}?poster=1&w=640&v=1 640w`)}" sizes="(max-width:590px) 44vw, (max-width:1180px) 28vw, 230px"` : ""} alt="" width="480" height="640" decoding="async"${framing(e)}>${stamp(e)}</span><h3>${esc(e.name)}</h3>${facts(e)}${money(e.priceToman) ? `<small>${money(e.priceToman)}</small>` : ""}</a>${mark(e)}</article>`;
const compact = (e) =>
  `<article class="compact"><a href="${itemUrl(e)}"><span class="tiny-img"><img src="${esc(e.src)}" alt="" loading="lazy" decoding="async"></span><span class="tiny-text"><b>${esc(e.name)}</b>${facts(e)}</span></a>${mark(e)}</article>`;

// Native lazy loading fetches several screens ahead, which queues dozens of
// posters before the visible ones. Load each poster shortly before it is needed.
const posters = new IntersectionObserver(
  (entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      posters.unobserve(target);
      if (target.dataset.srcset) target.srcset = target.dataset.srcset;
      target.src = target.dataset.src;
    }
  },
  { rootMargin: "420px 260px" },
);

function row(topic, list) {
  const id = "row-" + topic,
    small = list.length <= 3;
  return `<section class="event-row" aria-labelledby="${id}-name"><div class="shelf-head"><h3 id="${id}-name">${topics[topic].row}</h3><div class="row-tools"><button type="button" class="text-btn" data-open="${topic}" aria-label="دیدن همهٔ ${topics[topic].row}">دیدن همه${ico("left")}</button>${
    small
      ? ""
      : `<button type="button" class="round" data-scroll="-1" aria-controls="${id}" aria-label="رویدادهای قبلی">${ico("right")}</button><button type="button" class="round" data-scroll="1" aria-controls="${id}" aria-label="رویدادهای بعدی">${ico("left")}</button>`
  }</div></div><div id="${id}" class="${small ? "compact-row" : "event-rail rail"}">${list.slice(0, ROW_LIMIT).map(small ? compact : card).join("")}</div></section>`;
}
const waiting = () =>
  '<p class="sr" role="status">در حال دریافت رویدادها…</p><div class="event-row waiting" aria-hidden="true"><div class="shelf-head"><h3></h3></div><div class="event-rail">' +
  '<div class="card"><span class="poster"></span><h3></h3><i></i></div>'.repeat(6) +
  "</div></div>";
function empty() {
  if (feedState === "error")
    return `<div class="empty"><h3>رویدادها دریافت نشد</h3><p>اتصال اینترنتت رو ببین و دوباره امتحان کن.</p><button type="button" class="button" data-action="retry">تلاش دوباره</button> <a class="text-btn" href="${HG_ORIGIN}/events?view=all">تقویم رویدادها</a></div>`;
  const free = f.price === "free";
  return `<div class="empty"><h3>${free ? "رویداد رایگانی پیدا نشد" : "برنامه‌ای پیدا نشد"}</h3><p>${free ? "برنامه‌هایی که قیمت ندارن، رایگان حساب نمی‌شن." : "یه محله، زمان یا موضوع دیگه رو امتحان کن."}</p><button type="button" class="text-btn" data-action="reset">پاک کردن همه</button></div>`;
}
const chip = (label, k) =>
  `<button type="button" class="tag" data-clear="${k}" aria-label="حذف ${esc(label)}">${esc(label)}${ico("x")}</button>`;
function priceLabel() {
  if (f.min !== null && f.max !== null) return "از " + f.min.toLocaleString("fa-IR") + " تا " + money(f.max);
  if (f.min !== null) return "از " + money(f.min);
  if (f.max !== null) return "تا " + money(f.max);
  return f.price && f.price !== "free" ? tickets.find(([k]) => k === f.price)[1] : "";
}

function render() {
  const results = showingResults(),
    list = select(),
    preset = presetOf(f),
    box = $("#events");
  box.setAttribute("aria-busy", String(feedState === "loading"));
  if (feedState === "loading") box.innerHTML = waiting();
  else if (!list.length) box.innerHTML = empty();
  else if (results)
    box.innerHTML =
      `<div class="event-grid">${list.slice(0, limit).map(card).join("")}</div>` +
      (list.length > limit ? `<div class="more"><button type="button" class="tool" data-action="more">نمایش بیشتر${ico("plus")}</button></div>` : "");
  else
    box.innerHTML = Object.keys(topics)
      .map((topic) => [topic, list.filter((e) => e.topic === topic)])
      .filter(([, items]) => items.length)
      .map(([topic, items]) => row(topic, items))
      .join("");
  if (feedState === "ready") $("#num-events").textContent = fa(list.length) + " رویداد";
  $("#view-toggle").textContent = results ? "دسته‌بندی‌ها" : "مشاهده همه";
  for (const b of $$("#quick button")) b.setAttribute("aria-pressed", String(f.from ? b.dataset.when === preset : !b.dataset.when));
  $("#free").setAttribute("aria-checked", String(f.price === "free"));
  $("#searchbar").hidden = !f.q && !searching;
  $('[data-action="search"]').setAttribute("aria-expanded", String(!$("#searchbar").hidden));
  if ($("#query").value !== f.q) $("#query").value = f.q;
  $(".filters-btn").classList.toggle("on", sheetFilters() > 0);
  const chips = [
    area && chip(area, "area"),
    f.topic && f.topic !== "all" && chip(topics[f.topic].name, "topic"),
    f.sort && chip(sorts.find(([k]) => k === f.sort)[1], "sort"),
    f.from && (preset === "week" || !preset) && chip(presetNames[preset] || span(f.from, f.to), "from"),
    priceLabel() && chip(priceLabel(), "price"),
  ].filter(Boolean);
  $("#applied").innerHTML = chips.join("") + (chips.length ? '<button type="button" class="text-btn" data-action="reset">پاک کردن</button>' : "");
  $("#current-area").textContent = area || "تهران";
  $(".city").setAttribute("aria-label", "انتخاب محله، " + (area || "تهران"));
  paintTopic();
  paintSaved();
  $$(".event-rail.rail").forEach(watchRail);
  posters.disconnect();
  $$("#events img[data-src]").forEach((image) => posters.observe(image));
}

// Horizontal rows. Offsets are negative in RTL, so compare absolute distances.
function paintRail(rail) {
  const at = Math.abs(rail.scrollLeft),
    end = rail.scrollWidth - rail.clientWidth;
  for (const b of $$(`[data-scroll][aria-controls="${rail.id}"]`)) b.disabled = b.dataset.scroll === "1" ? at >= end - 3 : at <= 3;
}
const railSizes = new ResizeObserver((entries) => entries.forEach(({ target }) => paintRail(target)));
function watchRail(rail) {
  rail.addEventListener("scroll", () => paintRail(rail), { passive: true });
  railSizes.observe(rail);
}
watchRail($("#stories"));
document.addEventListener("journalfeed", () => {
  // Snapping follows the old first card when newer stories are inserted before it.
  const rail = $("#stories");
  rail.style.scrollSnapType = "none";
  rail.scrollLeft = 0;
  requestAnimationFrame(() => (rail.style.scrollSnapType = ""));
  settleCovers();
});
function settleCovers() {
  for (const cover of $$("#stories .issue-cover")) {
    const images = [...cover.querySelectorAll("img")];
    const done = () => cover.classList.toggle("settled", images.every((i) => i.complete));
    for (const image of images) for (const type of ["load", "error"]) image.addEventListener(type, done, { once: true });
    done();
  }
}
settleCovers();

// The URL carries the selection for reload, Back and sharing.
function url(hash = location.hash) {
  const p = new URLSearchParams(location.search);
  for (const k of ["kind", "map", "cafe", "type", "rating", "item"]) p.delete(k);
  const put = (k, v) => (v ? p.set(k, v) : p.delete(k));
  put("q", f.q);
  put("cat", f.topic);
  for (const k of ["sort", "price", "min", "max", "from", "to"]) put(k, f[k]);
  put("area", area);
  return location.pathname + (p.size ? "?" + p : "") + hash;
}
function readURL() {
  const p = new URLSearchParams(location.search),
    read = (k) => (p.get(k) || "").trim().slice(0, 100);
  f = clean();
  f.q = read("q");
  area = read("area").slice(0, 35);
  searching = false;
  limit = PAGE;
  const cat = /^[0-7]$/.test(read("cat")) ? oldCats[+read("cat")] : read("cat");
  if (cat === "all" || Object.hasOwn(topics, cat)) f.topic = cat;
  else if (Object.hasOwn(oldKinds, read("kind"))) f.topic = oldKinds[read("kind")];
  const linked = location.hash.match(/^#topic-(\w+)$/)?.[1];
  if (linked && Object.hasOwn(topics, linked)) f.topic = linked;
  if (sorts.some(([k]) => k === read("sort"))) f.sort = read("sort");
  if (["free", "paid", "unknown"].includes(read("price"))) f.price = read("price");
  for (const k of ["min", "max"]) if (f.price !== "free" && f.price !== "unknown" && /^\d{1,12}$/.test(en(read(k)))) f[k] = Number(en(read(k))) || null;
  const from = Number(read("from"));
  if (Number.isInteger(from) && from >= today && from <= lastDay) {
    f.from = from;
    f.to = clamp(parseInt(read("to"), 10) || from, from, lastDay);
  }
  return read("item");
}
/** Apply a selection. Deliberate choices get a history entry; typing replaces it. */
function commit(next, { push = true } = {}) {
  Object.assign(f, next);
  limit = PAGE;
  const target = url();
  if (target !== location.pathname + location.search + location.hash) history[push ? "pushState" : "replaceState"](null, "", target);
  render();
}
function reveal(id, focus) {
  document.getElementById(id).scrollIntoView({ block: "start", behavior: glide() });
  focus?.focus({ preventScroll: true });
}
const openResults = (next) => {
  commit({ ...clean(), ...next });
  reveal("experiences", $("#event-heading"));
};
function reset() {
  area = "";
  searching = false;
  commit(clean());
}

// Print fan, topic tiles and time choices share one selection.
const prints = $$(".polaroid");
function pick(topic, focus = false) {
  const index = prints.findIndex((p) => p.dataset.slide === topic);
  if (index < 0) return;
  slide = topic;
  prints.forEach((print, i) => {
    const at = ((index - i + 11) % 8) - 3,
      off = Math.abs(at) > 2;
    print.dataset.at = at;
    print.setAttribute("aria-pressed", String(!at));
    print.tabIndex = off ? -1 : 0;
    print.toggleAttribute("aria-hidden", off);
    if (off) print.setAttribute("aria-hidden", "true");
  });
  $("#poster-go").textContent = "دیدن " + topics[topic].name;
  if (focus) prints[index].focus({ preventScroll: true });
  if (chosen) choose(topic);
}
const turn = (by, focus) => {
  const index = prints.findIndex((p) => p.dataset.slide === slide);
  pick(prints[(index + by + prints.length) % prints.length].dataset.slide, focus);
};
function choose(topic) {
  chosen = topic;
  if (topic && topic !== slide) return pick(topic);
  paintTopic();
}
function paintTopic() {
  for (const b of $$("#topics button")) b.setAttribute("aria-pressed", String(b.dataset.topic === chosen));
  $("#timing").hidden = !chosen;
  if (!chosen) return;
  const count = (from, to) => (feedState === "ready" ? ` <span>${fa(select({ ...clean(), topic: chosen, from, to }).length)}</span>` : "");
  $("#times").innerHTML = [["today", ...presets.today], ["tomorrow", ...presets.tomorrow], ["weekend", ...presets.weekend], ["any", 0, 0]]
    .map(([k, from, to]) => `<button type="button" class="time" data-time="${k}">${presetNames[k] || "هر زمانی"}${count(from, to)}</button>`)
    .join("");
}
function askTime(topic) {
  choose(topic);
  reveal("discover", $("#timing-heading"));
}

let swipe = null,
  swiped = 0;
const fan = $("#fan");
fan.addEventListener("pointerdown", (e) => {
  if (e.isPrimary && e.button === 0) swipe = [e.clientX, e.clientY];
});
fan.addEventListener("pointercancel", () => (swipe = null));
addEventListener("pointerup", (e) => {
  if (!swipe) return;
  const dx = e.clientX - swipe[0],
    dy = e.clientY - swipe[1];
  swipe = null;
  if (Math.abs(dx) < 38 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
  turn(dx > 0 ? 1 : -1);
  swiped = performance.now() + 360;
});
fan.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") turn(1, true);
  else if (e.key === "ArrowRight") turn(-1, true);
  else if (e.key === "Home") pick(prints[0].dataset.slide, true);
  else if (e.key === "End") pick(prints.at(-1).dataset.slide, true);
  else return;
  e.preventDefault();
});

// Dialogs
let trigger;
function hide() {
  if (!modal.open) return;
  if (sheet.contains($("#notice"))) document.body.append($("#notice"));
  modal.close();
  modal.dataset.page = "";
  if (trigger?.isConnected) trigger.focus({ preventScroll: true });
}
modal.addEventListener("cancel", (e) => {
  e.preventDefault();
  hide();
});
modal.addEventListener("click", (e) => {
  if (e.target === modal) hide();
});
function display(page, title, body, bottom = "") {
  if (!modal.open) trigger = document.activeElement;
  if (sheet.contains($("#notice"))) document.body.append($("#notice"));
  modal.dataset.page = page;
  sheet.innerHTML = `<header class="dialog-head"><h2 id="modal-title">${title}</h2><button type="button" class="bare" data-action="close" aria-label="بستن">${ico("x")}</button></header><div class="dialog-body">${body}</div>${bottom ? `<div class="dialog-bottom">${bottom}</div>` : ""}`;
  if (!modal.open) modal.showModal();
  $(".dialog-head .bare").focus({ preventScroll: true });
  paintSaved();
}
function showSaved() {
  const items = [...saved].reverse().map((id) => data.get(id)).filter(Boolean);
  display(
    "saved",
    "ذخیره‌شده‌ها",
    items.length
      ? `<div class="compact-list">${items.map(compact).join("")}</div><p class="hint">این فهرست در همین مرورگر ذخیره می‌شه.</p>`
      : `<div class="empty"><img src="/hamghadam-landing/v13/weekend/WebP/small/15-bookmark.webp" alt=""><h3>${feedState === "loading" && saved.size ? "در حال دریافت برنامه‌ها…" : "هنوز چیزی ذخیره نکردی"}</h3><p>روی نشانک هر برنامه بزن تا اینجا پیداش کنی.</p><a class="text-btn" href="#experiences">کشف رویدادها</a></div>`,
  );
}
function showMenu() {
  display(
    "menu",
    "هم‌قدم",
    `<nav class="menu-links" aria-label="منو"><button type="button" class="choose-neighbourhood" data-action="area">${ico("pin")}انتخاب محله در تهران</button>${$(".links").innerHTML}<a href="#hosts">برای میزبان‌ها</a><a href="#faq">قبل از رفتن</a></nav>`,
  );
}
function showInstall() {
  display(
    "install",
    "هم‌قدم روی گوشی‌ت",
    `<div class="steps"><p>اول وب‌اپ هم‌قدم رو توی مرورگر گوشی باز کن.</p><h3>آیفون</h3><p>در سافاری، از منوی اشتراک‌گذاری گزینه‌ی «افزودن به صفحه اصلی» <bdi>(Add to Home Screen)</bdi> رو انتخاب کن.</p><h3>اندروید</h3><p>در کروم، منوی سه‌نقطه رو باز کن و «افزودن به صفحه اصلی» یا «نصب برنامه» رو انتخاب کن.</p></div>`,
    `<a class="button" href="${HG_ORIGIN}/">باز کردن وب‌اپ هم‌قدم</a>`,
  );
}
const areas = ["انقلاب", "کریم‌خان", "تجریش", "فردوسی", "ولیعصر", "ایرانشهر", "جمالزاده", "نوفل لوشاتو", "ظفر"];
function chooseArea() {
  const known = areas.filter((a) => feedState !== "ready" || a === area || events.some((e) => inArea(e, a)));
  display(
    "area",
    "کجای تهران؟",
    `<label class="input">${ico("search")}<input type="search" id="area-search" placeholder="نام محله یا خیابان" value="${esc(area)}" aria-label="محله در تهران" maxlength="35" autocomplete="off"></label><div class="area-list" role="radiogroup" aria-label="محله‌ها">${["", ...known]
      .map((a) => `<label><input type="radio" name="area" value="${a}">${a || "همهٔ تهران"}</label>`)
      .join("")}</div><p class="hint" id="area-info" aria-live="polite"></p>`,
    '<button type="button" class="button" data-action="area-apply">دیدن برنامه‌ها</button>',
  );
  $("#area-search").addEventListener("input", countArea);
  $("#area-search").addEventListener("keydown", (e) => {
    if (e.key === "Enter") applyArea();
  });
  $(".area-list").addEventListener("change", (e) => {
    $("#area-search").value = e.target.value;
    countArea();
  });
  countArea();
}
const areaValue = () => {
  const value = $("#area-search").value.trim();
  return value === "تهران" ? "" : value;
};
function countArea() {
  const value = areaValue();
  $("#area-info").textContent =
    feedState === "ready" ? fa(events.filter((e) => inArea(e, value)).length) + " رویداد در این محدوده" : "در حال دریافت رویدادها…";
  for (const radio of $$('.area-list input')) radio.checked = norm(radio.value) === norm(value);
}
function applyArea() {
  area = areaValue();
  hide();
  commit({});
  reveal("experiences", $("#event-heading"));
}
async function share() {
  const payload = { title: "هم‌قدم", text: "این آخر هفته کجا بریم؟ رویدادها و دورهمی‌های تهران رو ببین.", url: "https://hmghadam.app/" };
  try {
    if (navigator.share) return await navigator.share(payload);
    await navigator.clipboard.writeText(payload.url);
    note("نشانی هم‌قدم کپی شد. برای دوستات بفرست.");
  } catch (error) {
    if (error.name !== "AbortError") note("نشانی سایت: hmghadam.app");
  }
}

function openFilters() {
  const nearby = events.filter((e) => inArea(e));
  const dumbbell = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M8 12h8M5 7v10m3-12v14m8-14v14m3-12v10M2 10v4m20-4v4"/></svg>';
  const names = { "": "همه", cinema: "سینما و تئاتر", art: "هنر", books: "کتاب", games: "دورهمی", other: "سایر" };
  const present = ["workshops", "galleries", "music", "cinema", "art", "books", "games", "city", "sports", "other"].filter(
    (k) => k === f.topic || nearby.some((e) => e.topic === k),
  );
  const preset = presetOf(f);
  const days = (label) => [[0, label], ...Array.from({ length: 60 }, (_, i) => [today + i, weekdayName.format((today + i) * dayMs) + "، " + shortDate(today + i)])];
  const field = (label, name, options) =>
    `<label class="field">${label}<span><select name="${name}">${options.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select>${ico("down")}</span></label>`;
  // The sheet edits a draft; the landing keeps dates as an inclusive day range.
  const toFilter = (d) => {
    const [from, to] = d.when ? presets[d.when] : d.day ? [d.day, Math.max(d.day, Number(d.until) || 0)] : [0, 0];
    return { q: f.q, topic: d.topic || (f.topic === "all" ? "all" : ""), sort: d.sort, from, to, price: d.price, min: d.min, max: d.max };
  };
  const draft = { topic: f.topic === "all" ? "" : f.topic, sort: f.sort, when: preset, day: preset ? 0 : f.from, until: preset || f.to === f.from ? 0 : f.to, price: f.price, min: f.min, max: f.max };
  openEventFilterDialog({
    title: "فیلتر نتیجه‌ها",
    defaults: { topic: "", sort: "", when: "", day: 0, until: 0, price: "", min: null, max: null },
    filters: draft,
    topics: ["", ...present].map((k) => [k, names[k] || topics[k].name]),
    topicIcon: (k) => (k === "sports" ? dumbbell : `<i class="topic-icon" data-art="${k || "all"}"></i>`),
    sortOptions: sorts,
    prices: nearby.flatMap((e) => (e.priceToman > 0 ? [e.priceToman] : [])),
    city: area || "تهران",
    moreFields: (choices) =>
      `<details class="more-filters" ${draft.day || (draft.price && draft.price !== "free") ? "open" : ""}><summary>فیلترهای بیشتر</summary><div class="split">${field("از تاریخ", "day", days("انتخاب تاریخ"))}${field("تا تاریخ", "until", days("همون روز"))}</div>${choices("price", "وضعیت بلیت", [tickets[0], ["free", "رایگان"], ...tickets.slice(1)])}</details>`,
    count: (d) => select(toFilter(d)).length,
    apply: (d) => {
      commit(toFilter(d));
      reveal("experiences");
    },
  });
}

const actions = {
  retry: () => {
    feedState = "loading";
    render();
    loadEvents().then(render);
  },
  prev: () => turn(-1),
  next: () => turn(1),
  explore: () => askTime(slide),
  "change-topic": () => {
    const tile = $(`#topics [data-topic="${chosen}"]`);
    choose("");
    tile.focus();
  },
  close: hide,
  menu: showMenu,
  area: chooseArea,
  "area-apply": applyArea,
  saved: showSaved,
  install: showInstall,
  share,
  filters: openFilters,
  reset,
  free: () => commit({ price: f.price === "free" ? "" : "free", min: null, max: null }),
  "all-events": () => openResults({ topic: "all" }),
  "toggle-view": () => {
    searching = false;
    commit(showingResults() ? clean() : { topic: "all" });
  },
  more: () => {
    const first = limit;
    limit += PAGE;
    render();
    $$(".event-grid .card-main")[first]?.focus({ preventScroll: true });
  },
  clubs: () => openResults({ topic: "games" }),
  search: () => {
    searching = $("#searchbar").hidden;
    if (!searching) return actions["end-search"]();
    render();
    $("#query").focus();
  },
  "end-search": () => {
    searching = false;
    commit({ q: "" });
    $('[data-action="search"]').focus();
  },
};
function clearOne(k) {
  if (k === "area") area = "";
  commit(k === "from" ? { from: 0, to: 0 } : k === "price" ? { price: "", min: null, max: null } : k === "area" ? {} : { [k]: "" });
  ($("#applied button") || $("#event-heading")).focus({ preventScroll: true });
}
document.addEventListener("click", (e) => {
  const link = e.target.closest('a[href^="#"]');
  if (link) {
    if (modal.open) hide();
    if (link.closest("#nav")) return;
    e.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, "", url(link.hash === "#top" ? "" : link.hash));
    return reveal(link.hash.slice(1));
  }
  const b = e.target.closest("button");
  if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.action) return actions[d.action]?.();
  if (d.save) return toggleSaved(d.save);
  if (d.slide) {
    if (e.detail && performance.now() < swiped) return;
    return d.slide === slide ? askTime(slide) : pick(d.slide);
  }
  if (d.topic) return askTime(d.topic);
  if (d.time) {
    const [from, to] = presets[d.time] || [0, 0];
    return openResults({ topic: chosen, from, to });
  }
  if (d.when !== undefined) {
    const [from, to] = presets[d.when] || [0, 0];
    return commit({ from, to });
  }
  if (d.open) return openResults({ topic: d.open });
  if (d.days) return openResults({ from: today, to: today + Number(d.days) - 1 });
  if (d.clear) return clearOne(d.clear);
  if (d.scroll) {
    const rail = document.getElementById(b.getAttribute("aria-controls"));
    rail.scrollBy({ left: -Number(d.scroll) * rail.clientWidth * 0.82, behavior: glide() });
  }
});
$("#query").addEventListener("input", (e) => commit({ q: e.target.value }, { push: false }));

let current = "";
function markSection() {
  const edge = Math.min(190, innerHeight * 0.34);
  const active = ["magazine", "clubs", "experiences", "discover"].find((id) => document.getElementById(id).getBoundingClientRect().top <= edge) || "top";
  if (active === current) return;
  current = active;
  for (const a of $$(".links a"))
    if (a.hash === "#" + active) a.setAttribute("aria-current", "location");
    else a.removeAttribute("aria-current");
}
async function start() {
  const item = readURL(),
    hash = location.hash,
    ready = loadEvents();
  render();
  markSection();
  if (hash === "#area") {
    history.replaceState(null, "", url(""));
    chooseArea();
  } else if (/^#(topic-|place-|places$|cafes$|dates$)/.test(hash)) {
    history.replaceState(null, "", url("#experiences"));
    reveal("experiences");
  }
  await ready;
  if (item && data.has(item)) return location.replace(HG_ORIGIN + data.get(item).link);
  render();
  if (modal.open && modal.dataset.page === "saved") showSaved();
  if (modal.open && modal.dataset.page === "area") countArea();
  // Rows are taller than their placeholder. Keep a linked section in place.
  const target = scrollY > 0 && location.hash.length > 1 && document.getElementById(location.hash.slice(1));
  if (target && target.compareDocumentPosition($("#events")) & Node.DOCUMENT_POSITION_PRECEDING) target.scrollIntoView({ behavior: "instant" });
}
addEventListener("scroll", markSection, { passive: true });
addEventListener("pageshow", () => {
  if (feedState === "interrupted") actions.retry();
});
addEventListener("storage", (e) => {
  if (e.key !== key) return;
  saved = readSaved(e.newValue);
  paintSaved();
});
addEventListener("popstate", () => {
  hide();
  readURL();
  render();
});
start();
