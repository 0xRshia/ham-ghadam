"use strict";
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const main = $("#main"),
  header = $("#header"),
  sheet = $("#sheet"),
  nav = $("#nav");
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[x],
  );
const fa = (n) => String(n).replace(/\d/g, (n) => "۰۱۲۳۴۵۶۷۸۹"[n]);
const en = (s) => s.replace(/[۰-۹]/g, (c) => "۰۱۲۳۴۵۶۷۸۹".indexOf(c));
const norm = (s) =>
  (s || "")
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\s\u200c\u064B-\u065F]/g, "");
const guestFavorites = "hmghadam:favorite-events"; // Shared with the event detail and account pages.
const read = (k, v) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? v;
  } catch {
    return v;
  }
};
const save = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};
const icons = {
  bolt: '<path d="M13.5 2 4 13h7l-.5 9L20 10h-7Z"/>',
  music:
    '<path d="M9 17V5l12-3v13M9 9l12-3"/><ellipse cx="5.5" cy="17.8" rx="3.5" ry="2.8"/><ellipse cx="17.5" cy="15.2" rx="3.5" ry="2.8"/>',
  brush: '<path d="M9 13C12 8 19 1 21 3s-5 9-10 12m-2-2c-6-1-4 5-7 7 6 2 11-1 9-5Z"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 4v16M17 4v16M3 9h4m10 0h4M3 15h4m10 0h4M7 12h10"/>',
  book: '<path d="M2 5q5-2 10 1 5-3 10-1v14q-5-2-10 1-5-3-10-1Zm10 1v14"/>',
  sport: '<path d="M5 7v10M2 10v4m17-7v10m3-7v4M5 12h14M8 5v14m8-14v14"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="5"/><path stroke-width="3" d="M8 8h.1m7.9 0h.1m-4.1 4h.1M8 16h.1m7.9 0h.1"/>',
  target:
    '<circle cx="12" cy="12" r="8"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3"/><circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/>',
  ticket:
    '<path d="M4 5h16q1 0 1 1v3a3 3 0 0 0 0 6v3q0 1-1 1H3V15a3 3 0 0 0 0-6V6q0-1 1-1Z"/><path d="M15 5v2m0 4v2m0 4v2"/>',
  enlarge: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  arrow: '<path d="M2 12h19m-8-7 8 7-8 7"/>',
  cafe: '<path d="M3 9h14v5q0 6-7 6t-7-6zm14 1h1a3 3 0 1 1 0 6h-1M2 21h18M6 2q-1 1 0 2t0 2m4-4q-1 1 0 2t0 2m4-4q-1 1 0 2t0 2"/>',
  date: '<rect x="3" y="4.5" width="18" height="17" rx="5"/><path d="M7.5 2v5m9-5v5M12 12c-2-3-6-.3-3.7 2.4L12 18l3.7-3.6C18 11.7 14 9 12 12Z"/>',
  calendar:
    '<rect x="3" y="4.5" width="18" height="17" rx="4"/><path d="M7 2v5m10-5v5M3 10h18M8 14h.2m3.8 0h.2m3.8 0h.2m-8.2 3.5h.2m3.8 0h.2"/>',
  pin: '<path d="M20 10c0 5.2-6.4 11.5-8 11.5S4 15.2 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/>',
  pinSolid:
    '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M12 1.4a9.1 9.1 0 0 0-9.1 9.1c0 5.2 7.4 11.8 9.1 11.8s9.1-6.6 9.1-11.8A9.1 9.1 0 0 0 12 1.4Zm0 5.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 1 1 0-7Z"/>',
  heart: '<path d="M12 21C10 20 2 14 2 8.7a5.5 5.5 0 0 1 10-3.2 5.5 5.5 0 0 1 10 3.2C22 14 14 20 12 21Z"/>',
  bookmark: '<path d="M5 6q0-3 3-3h8q3 0 3 3v15l-7-5-7 5z"/>',
  filter: '<path d="M2 7h10m6 0h4M2 17h4m6 0h10"/><circle cx="15" cy="7" r="3"/><circle cx="9" cy="17" r="3"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M3 6h1m-1 6h1m-1 6h1"/>',
  bell: '<path d="M18.8 9a6.8 6.8 0 0 0-13.6 0c0 4-1.4 5-1.9 6.4S3.6 18 5 18h14c1.5 0 2.2-1.2 1.7-2.6S18.8 13 18.8 9ZM10 21q2 2 4 0"/>',
  moon: '<path d="M21.6 13.8A9.65 9.65 0 0 1 10.2 2.4a9.65 9.65 0 1 0 11.4 11.4Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  x: '<path d="m6 6 12 12M6 18 18 6"/>',
  tick: '<path d="m4 12 5 5L20 6"/>',
  reviewStar:
    '<path fill="currentColor" stroke="currentColor" stroke-width="2" d="M12 2.2 15 8.4 21.9 9.4 17 14.3 18.1 21.1 12 17.9 5.9 21.1 7 14.3 2.1 9.4 9 8.4Z"/>',
  star: '<path d="M9 3c1 7 2 8 8 9-6 1-7 2-8 9-1-7-2-8-8-9 6-1 7-2 8-9Z" fill="currentColor" stroke="none"/><path d="M18 1q.5 4 5 5-4.5 1-5 5-.5-4-5-5 4.5-1 5-5Zm0 14q.5 3 4 4-3.5.5-4 4-.5-3.5-4-4 3.5-1 4-4Z" fill="currentColor" stroke="none"/>',
  time: '<circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l4 2"/>',
  trash: '<path d="M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7"/>',
  wallet:
    '<path d="M20 11V9q0-2-2-2H5a2 2 0 0 1 0-4h12M3 5v13a3 3 0 0 0 3 3h12q2 0 2-2v-2"/><rect x="14" y="11" width="8" height="6" rx="2"/>',
  share: '<path d="M12 15V2M7 7l5-5 5 5M5 10H3v11h18V10h-2"/>',
};
function ico(name, size = 22) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}
function ib(name, label, cmd, cls = "circle") {
  return `<button class="${cls}" aria-label="${label}" title="${label}" data-do="${cmd}">${ico(name)}</button>`;
}
async function start() {
  const [{ catalog, calendar, events, picks, signedIn, loadFavorites, watchOrganizers }, { connectNavigation, navigationPaths }, mapFilters] =
    await Promise.all([window.liveCatalog(), import("./navigation.js"), import("./filters.js")]);
  for (const [key, path] of Object.entries(navigationPaths)) icons[key] = `<path d="${path}"/>`;
  const dock = connectNavigation(nav);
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
  const serviceOrigin = esc(new URL(siteConfig.appOrigin).origin);
  const eventLink = (url) => esc(url);
  const all = Object.values(catalog),
    cities = [...new Set(all.map((e) => e.city))];
  const pageTitles = { home: "خانه", date: "دیت نایت", map: "نقشه" };
  const tabs = [
    ["go:home", pageTitles.home, "home"],
    ["search", "جست‌وجو", "search"],
    ["go:map", pageTitles.map, "map"],
    ["profile", "پروفایل", "user"],
  ];
  let banners = [];
  const ideas = [
    ["قهوه و قدم‌زدن", "یک قهوه در کافهٔ سکوی ۹ و سه‌چهارم", "قدم‌زدن در محله و گرفتن یک عکس یادگاری", "c1"],
    ["گالری و کافه", "گشت‌وگذار در گالری‌های مرکز شهر", "صحبت دربارهٔ نمایشگاه در خانه ۱۳۰۷", "c0"],
    ["شب بازی", "یک دور بازی در کافه بیستروپاپ", "سفارش یک دسر دونفره", "c5"],
    ["شام دونفره", "شام در رستوران بنفشی", "انتخاب مقصد سفر بعدی با هم", "c3"],
  ];
  let organizers;
  const following = new Set();
  const observePeople = watchOrganizers((rows) => {
    organizers = rows;
    rows.forEach((o, i) => { if (o.following) following.add(i); });
    // Navigation may have replaced the page while the request was in flight.
    const slot = $("#organizerSlot");
    if (slot) {
      slot.outerHTML = people();
      syncRails();
    }
  });
  const prices = Object.fromEntries(
    all.filter((e) => Number.isFinite(e.priceToman)).map((e) => [e.id, e.priceToman.toLocaleString("fa-IR")]),
  );

  const idsFor = (kind) => events.filter((e) => e.kind === kind).map((e) => e.id);
  const sections = {
    soon: ["رویدادهای پیش رو", []],
    picks: ["پیشنهاد برای تو", picks],
    live: ["موسیقی و اجرای زنده", idsFor("live")],
    play: ["تئاتر و سینما", idsFor("play")],
    hands: ["کارگاه‌ها و تجربه‌ها", idsFor("hands")],
    show: ["نمایشگاه و گالری", idsFor("show")],
    club: ["کتاب و دورهمی", idsFor("club")],
    city: ["گشت‌وگذار در شهر", idsFor("city")],
    games: ["بازی و دورهمی", events.filter((e) => e.cats.includes(6)).map((e) => e.id)],
    art: ["هنر و تجربه", []],
    cafes: [
      "کافه‌ها و رستوران‌ها",
      Object.values(catalog)
        .filter((e) => e.venue)
        .map((e) => e.id),
    ],
    week: ["هفت روز آینده", []],
    schedule: ["برنامه‌ی ۱۴ روز آینده", []],
    all: ["همهٔ رویدادها", []],
    hearts: ["ذخیره‌شده‌ها", []],
  };

  const loc = read("hg.city", "");
  let showWelcome = !cities.includes(loc) && loc !== "همهٔ شهرها";
  const readList = (key) => {
    const value = read(key, []);
    return Array.isArray(value) ? value : [];
  };
  let city = cities.includes(loc) || loc === "همهٔ شهرها" ? loc : "تهران",
    dark = document.documentElement.dataset.theme === "night",
    liked = new Set([
      ...readList("hg.likes").filter((id) => catalog[id]?.venue || (!signedIn && catalog[id])),
      ...(signedIn ? [] : readList(guestFavorites).filter((id) => catalog[id])),
    ]),
    plans = readList("hg.v16.plans").filter(
      (p) =>
        p &&
        typeof p.name === "string" &&
        (!p.day || (Number.isInteger(+p.day) && +p.day > 0 && +p.day < 100000)) &&
        /^(new|[0-3])$/.test(p.i),
    ),
    slide = 0;
  let favoritesStatus = signedIn ? "idle" : "ready";
  async function ensureFavorites() {
    if (favoritesStatus !== "idle") return;
    favoritesStatus = "loading";
    try {
      const ids = await loadFavorites();
      liked = new Set([...ids, ...liked]);
      favoritesStatus = "ready";
      const count = $("#favoriteCount");
      if (count) count.textContent = `(${fa(liked.size)})`;
    } catch {
      favoritesStatus = "failed";
    }
    if (current === "browse" && group === "hearts") showResults();
  }
  const pageSize = 24;
  const initialResults = {
    topic: "", sort: "", when: "", day: 0, time: "", rating: "", price: "", min: null, max: null,
  };
  let current = "home",
    group = "",
    resultFilters = { ...initialResults },
    limit = pageSize,
    query = "",
    lastPage = "home",
    lastFocus,
    toastTimer;
  const atCity = (e) => city === "همهٔ شهرها" || e.city === city;
  const ordered = (ids) => ids.map((id) => catalog[id]).filter(Boolean);
  const onDay = (e, n) => calendar.occurs(e, n);
  const datesAhead = (n) =>
    Array.from({ length: n }, (_, i) => [calendar.today + i, calendar.label(calendar.today + i)]);

  function inTopic(e, key) {
    if (key === "art") return e.category === "art" && !e.kind;
    return key.startsWith("cat") ? e.cats.includes(Number(key.slice(3))) : e.kind === key;
  }
  function groupItems(g) {
    if (g === "hearts") return ordered([...liked].reverse());
    const pool = events.filter(atCity);
    if (g === "soon" || g === "all") return pool;
    if (g === "week") return pool.filter((e) => Number.isInteger(e.nextDay) && e.nextDay < calendar.today + 7);
    if (g === "schedule") return pool.filter((e) => Number.isInteger(e.nextDay)).sort((a, b) => a.nextDay - b.nextDay);
    if (g.startsWith("cat")) return pool.filter((e) => inTopic(e, g));
    if (g === "search") return pool;
    if (g === "art") return pool.filter((e) => inTopic(e, g));
    const set = ordered(sections[g][1]).filter(atCity);
    if (g === "picks" && !set.length) return pool;
    return set;
  }
  function groupName(g) {
    return g === "search" ? "جست‌وجو" : g.startsWith("cat") ? cats[+g.slice(3)] : sections[g][0];
  }
  function toast(msg) {
    let el = $("#message");
    el.textContent = msg;
    el.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("visible"), 2200);
  }
  function theme() {
    document.documentElement.dataset.theme = dark ? "night" : "day";
    $('meta[name="theme-color"]').content = dark ? "#111827" : "#ffffff";
  }
  function activeTab() {
    if (sheet.open && $("#eventSearch")) return "search";
    if (current === "browse" && group === "search") return "search";
    return "go:" + (current === "browse" ? lastPage : current);
  }
  function navBar() {
    dock.reveal();
    const active = activeTab();
    if (!nav.children.length)
      nav.innerHTML =
        '<span class="lens"></span>' +
        tabs
          .map(
            ([action, title, icon]) =>
              `<button aria-label="${title}" data-do="${action}">${ico(icon, 24)}<span>${title}</span></button>`,
          )
          .join("");
    const index = tabs.findIndex(([action]) => action === active);
    nav.querySelector(".lens").hidden = index < 0;
    nav.style.setProperty("--active", index);
    $$("#nav button, .deskBar nav button").forEach((b) => b.setAttribute("aria-current", b.dataset.do === active ? "page" : "false"));
  }
  const profileButton = () => ib("user", "پروفایل", "profile", "avatar");
  function renderHeader() {
    cityMenu?.hide();
    const headMark = MotionUI.mark(header);
    const active = activeTab();
    const logo = `<button class="wordmark" data-do="go:home"><img src="assets/logo.svg" alt="هم‌قدم"></button>`;
    const themeButton = ib(dark ? "sun" : "moon", dark ? "حالت روشن" : "حالت تیره", "theme", "circle theme-btn");
    const cityButton = `<button data-do="city" class="location"><small>قرار بعدی در</small><span>${esc(city)}${ico("down", 15)}</span></button>`;
    const navLinks = tabs
      .map(
        ([action, name, icon]) =>
          `<button data-do="${action}" ${active === action ? 'aria-current="page"' : ""}>${ico(icon, 20)}${name}</button>`,
      )
      .join("");
    header.dataset.page = current;
    header.innerHTML = `<div class="deskBar">
   ${logo}<nav aria-label="منوی اصلی">${navLinks}</nav>
   <div class="deskTools"><button data-do="city" class="deskCity" aria-expanded="false">${ico("pin", 18)}${esc(activeCity())}${ico("down", 15)}</button>${themeButton}</div>
 </div>
 <div class="identity">${logo}<span></span>${cityButton}</div>
 <div class="tools">${ib("bell", "اعلان‌ها", "notices", "circle alert-btn")}${themeButton}<a href="${serviceOrigin}/wallet" aria-label="کیف پول" class="circle">${ico("wallet")}</a></div>
 <div class="searchbox"><button class="openSearch" data-do="search" aria-haspopup="dialog">${ico("search", 22)}<span>${esc(query || "نام برنامه، دسته‌بندی یا مکان")}</span></button><button class="adjust" data-do="filters" aria-label="فیلترها">${ico("filter", 21)}</button></div>`;
    MotionUI.fadeMark(header, headMark);
  }
  function cityWelcome() {
    const counts = new Map();
    for (const e of events) counts.set(e.city, (counts.get(e.city) || 0) + 1);
    const places = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fa"));
    const steps = [
      ["pin", "شهرت را انتخاب کن", "هر وقت خواستی از بالای صفحه شهر دیگری را انتخاب کن."],
      ["calendar", "برنامه‌ی این هفته را ببین", "با دسته‌بندی و تاریخ جست‌وجو کن یا رویدادهای شهرت را روی نقشه ببین."],
      ["heart", "برنامه‌ات را ذخیره کن", "در صفحهٔ رویداد روی قلب بزن تا آن را در ذخیره‌شده‌های پروفایلت پیدا کنی."],
    ];
    return `<section class="cityWelcome">
      <h1>حوصله‌ت سر رفته؟</h1>
      <p>ببین اطرافت چه خبره؛ کنسرت، تئاتر، نمایشگاه، کارگاه و تجربه‌های شهری</p>
      <form id="cityLookup">
        <label>${ico("search", 19)}<input type="search" aria-label="جست‌وجوی شهر یا رویداد" autocomplete="off" maxlength="160" placeholder="شهر یا رویداد مورد نظرت رو بنویس"></label>
        <div id="matches" aria-live="polite" hidden></div>
      </form>
      <div class="cityChoices" id="cityChoices">${places
        .map(
          ([name, count]) =>
            `<button data-do="setCity:${esc(name)}"><b>${esc(name)}</b><small>${fa(count)} رویداد</small></button>`,
        )
        .join("")}</div>
      ${places.length > 6 ? `<button class="moreCities" data-do="moreCities" aria-expanded="false" aria-controls="cityChoices"><span>نمایش همه شهرها</span>${ico("down", 16)}</button>` : ""}
      ${!places.length ? '<p role="status">فعلاً رویدادی برای نمایش نداریم.</p>' : ""}
    </section>
    <section class="cityGuide"><h2>هم‌قدم چطور کار می‌کند</h2>
      <div>${steps.map(([icon, title, copy], i) => `<article><span>${ico(icon)}</span><h3>${fa(i + 1)}. ${title}</h3><p>${copy}</p></article>`).join("")}</div>
    </section>`;
  }
  function lookup(value) {
    const term = norm(value);
    const results = $("#matches");
    results.hidden = !term;
    if (!term) return;
    const locations = cities
      .filter((name) => norm(name).includes(term))
      .map((name) => `<button type="button" data-do="setCity:${esc(name)}">${ico("pin", 16)}${esc(name)}</button>`);
    const listings = events
      .filter((e) => matchesQuery(e, term))
      .slice(0, 8)
      .map(
        (e) =>
          `<a href="${eventLink(e.link)}">${esc(e.name)}<small>${esc([rowTopic(e), e.city].filter(Boolean).join(" · "))}</small></a>`,
      );
    results.innerHTML = locations.join("") + listings.join("") || "<p>شهر یا رویدادی با این اسم پیدا نشد.</p>";
  }

  function hero() {
    const [img, title, g] = banners[slide];
    return `<div class="hero slide${slide}" aria-label="پیشنهاد ویژه" aria-roledescription="اسلایدر" role="region">
      <button class="heroTap" data-art="${img}" aria-label="${title}" data-do="browse:${g}">
        <picture>
          <source media="(max-width: 650px)" srcset="assets/banner-${img}-mobile.webp" width="1484" height="1060">
          <img src="assets/banner-${img}-desktop.webp" width="2000" height="667" alt="" fetchpriority="high">
        </picture>
        <strong>${title}${ico("left", 16)}</strong>
      </button></div>
      <div class="dots" aria-label="انتخاب بنر">${banners.map(([, label], i) => `<button aria-pressed="${i === slide}" aria-label="${label}" data-do="slide:${i}"></button>`).join("")}</div>`;
  }
  function switchSlide(n) {
    const sec = $("#banner");
    if (!sec) return;
    const dest = (n + banners.length) % banners.length;
    if (dest === slide) return;
    slide = dest;
    MotionUI.banner(sec, hero());
  }
  main.addEventListener("animationiteration", (e) => {
    if (e.animationName !== "bannerProgress" || MotionUI.off() || sheet.open) return;
    if (e.target.getBoundingClientRect().bottom > 0) switchSlide(slide + 1);
  });
  function heading(title, g = "", stars = false, slider = false) {
    return `<div class="heading"><h2>${stars ? ico("star", 24) : ""}${title}</h2><div class="more">${g ? `<button class="see" data-do="${g.includes(":") ? g : "browse:" + g}">${g === "all" ? "همهٔ رویدادها" : g === "go:date" ? "دیت نایت" : "مشاهدهٔ همه"}${ico("left", 15)}</button>` : ""}${slider ? `<div class="arrows">${ib("right", "موارد قبلی", "rail:1")}${ib("left", "موارد بعدی", "rail:-1")}</div>` : ""}</div></div>`;
  }
  function likeButton(e) {
    return `<button class="like" data-do="like:${e.id}" aria-pressed="${liked.has(e.id)}" aria-label="ذخیرهٔ ${esc(e.name)}">${ico("heart", 19)}${ico("heart", 19)}</button>`;
  }
  function dateBadge(date) {
    if (!date) return "";
    const m = String(date)
      .trim()
      .match(/^([۰-۹0-9]+)(?:\s+([^\s]+))?\s+تا\s+([۰-۹0-9]+)\s+([^\s]+)$/);
    const day = String(date)
      .trim()
      .match(/^([۰-۹0-9]+)\s+([^\s]+)$/);
    const first = m ? (m[2] && m[2] !== m[4] ? m[1] + " " + m[2] : m[1] + " تا " + m[3]) : day ? day[1] : date;
    const end = m ? (m[2] && m[2] !== m[4] ? "تا " + m[3] + " " + m[4] : m[4]) : day?.[2] || "";
    const type = m ? (m[2] && m[2] !== m[4] ? "cross" : "range") : day ? "single" : "other";
    return `<span class="cornerDate ${type}" dir="rtl"><b>${esc(first)}</b>${end ? "<span>" + esc(end) + "</span>" : ""}</span>`;
  }
  function priceText(e) {
    return (
      e.priceLabel ||
      (e.priceToman === 0 ? "رایگان" : prices[e.id] ? (e.priceFrom ? "از " : "") + prices[e.id] + " تومان" : "")
    );
  }
  function rowTopic(e) {
    return String(e.topic || cats[e.cats?.[0]] || "").trim();
  }
  function reviewStats(e) {
    const count = e.reviewCount,
      avg = e.rating;
    if (!Number.isInteger(count) || count < 1 || !Number.isFinite(avg) || avg < 1 || avg > 5) return null;
    const score = avg.toLocaleString("fa-IR", { maximumFractionDigits: 1 });
    const votes = count.toLocaleString("fa-IR");
    return { score, votes, label: `امتیاز ${score} از ۵ بر اساس ${votes} نظر` };
  }
  function eventCopy(e, layout, place) {
    const row = layout !== "shelf",
      topic = row ? rowTopic(e) : "",
      rating = row && reviewStats(e);
    const tag = topic ? `<span class="rowTopic" title="${esc(topic)}">${esc(topic)}</span>` : "";
    const reviews = rating
      ? `<span class="eventRating" dir="ltr" title="${rating.label}">${ico("reviewStar", 15)}<bdi>${rating.score}</bdi><span>(${rating.votes})</span></span>`
      : "";
    const eyebrow = tag || reviews ? `<span class="rowHeader">${tag}${reviews}</span>` : "";
    const title = row ? e.name : e.shortName || e.name;
    const time = e.time ? `<bdi dir="ltr">${esc(e.time)}</bdi>` : "";
    const where = place ? `<span class="address" title="${place}">${place}</span>` : "";
    const when = layout === "row" && e.date ? `<span class="address" title="${esc(e.date)}">${esc(e.date)}</span>` : "";
    const meta = [when, time, where].filter(Boolean).join('<i aria-hidden="true"></i>');
    const charge = priceText(e);
    return `<span class="caption"><span class="eventHead">${eyebrow}<strong title="${esc(e.full || e.name)}">${esc(title)}</strong>
 <span class="eventMeta">${meta}</span></span><span class="eventFoot ${charge ? "hasPrice" : ""}">${charge ? esc(charge) : "اطلاعات بیشتر"}</span></span>`;
  }
  function illustratedEvent(e, layout = "shelf", action = false) {
    const discovery = layout === "shelf";
    const address = [e.city !== city ? e.city : "", e.place].filter(Boolean).join("، ");
    const media = Poster.frame(e, e.posterMode, discovery ? dateBadge(e.date) : "");
    const label = esc(
      [
        discovery ? null : rowTopic(e),
        e.full || e.name,
        e.date,
        address,
        e.time,
        discovery ? null : reviewStats(e)?.label,
        priceText(e),
      ]
        .filter(Boolean)
        .join("، "),
    );
    const plan = action
      ? `<button class="linkbtn" data-do="planItem:${e.id}">${ico("plus", 17)}قرار در این رویداد</button>`
      : "";
    return `<article class="eventPrint ${discovery ? "posterCard" : "rowPrint"} ${layout === "agenda" ? "onDay" : ""}">
 <div class="printCore"><a href="${eventLink(e.link)}" class="openPrint" data-do="detail:${e.id}" aria-label="${label}">${media}${eventCopy(e, layout, esc(address))}</a></div>${plan}</article>`;
  }
  function card(e, action = false, compact = false) {
    if (!e.venue) return illustratedEvent(e, compact ? "row" : "shelf", action);
    const place = esc((e.city !== city ? e.city + "، " : "") + e.place);
    const link = action
      ? `<button class="linkbtn" data-do="planItem:${e.id}">${ico("plus", 17)}${e.venue ? "قرار در این مکان" : "قرار در این رویداد"}</button>`
      : "";
    const title = `<strong title="${esc(e.full)}">${esc(e.name)}</strong>`;
    const art = `<span class="art"><img src="${e.src}" alt="" loading="lazy"></span>`;
    return `<article class="tile venue"><a href="${eventLink(e.link)}" class="item" data-do="detail:${e.id}">${art}${title}<span class="meta"><span>${place}</span></span><span class="meta">${esc(e.rate)}</span></a>${likeButton(e)}${link}</article>`;
  }
  function rail(g, action = false, title = "", selection) {
    const list = selection || groupItems(g);
    if (!list.length) return "";
    return `<section class="section">${heading(title || groupName(g), g, false, list.length > 3)}<div class="rail">${list
      .slice(0, 12)
      .map((e) => card(e, action))
      .join("")}</div></section>`;
  }
  function dateCard(i, compact = false) {
    const d = ideas[i];
    return `<article class="idea ${compact ? "mini" : ""}"><button data-do="plan:${i}" class="ideaTop art${i}"><img loading="lazy" src="assets/idea${i}.webp" alt=""><b>${d[0]}</b></button>
 ${!compact ? `<div class="itinerary"><span>${d[1]}</span><span>${d[2]}</span></div><button class="planSelect" aria-label="انتخاب برنامهٔ ${d[0]}" data-do="plan:${i}">انتخاب برنامه${ico("left", 16)}</button>` : ""}</article>`;
  }
  function dateRow(compact, ids = [0, 1, 2, 3]) {
    return `<section class="section ideaSection">${heading(compact ? "ایده‌های قرار دونفره" : "ایده‌های قرار", compact ? "go:date" : "", false, ids.length > 3)}<div class="dateRail rail">${ids.map((i) => dateCard(i, compact)).join("")}</div></section>`;
  }
  function people() {
    if (!organizers) return '<div id="organizerSlot"></div>';
    if (!organizers.length) return "";
    return `<section class="section people">${heading("چه کسانی را دنبال کنی؟", "", false, true)}<div class="rail">${organizers
      .map((o, i) => {
        const avatar = [o.avatar_url, o.cover_image].find((url) =>
          /^\/api\/(?:organizer-media|profile-media|media)\/[\w-]+$/.test(url),
        );
        const photo = avatar ? avatar + "?w=192&v=1" : "assets/fandogh-face.webp";
        return `<article class="person"><a href="/organizers/${encodeURIComponent(o.id)}"><img src="${esc(photo)}" alt="" loading="lazy"><b>${esc(o.name)}</b><small>${fa(Number(o.event_count))} رویداد</small></a><button class="follow" data-do="follow:${i}" aria-pressed="${following.has(i)}">${following.has(i) ? "دنبال می‌کنی" : "دنبال کردن"}</button></article>`;
      })
      .join("")}</div></section>`;
  }
  const homeTopicLinks = {
    all: ["all", "همه"], hands: ["workshops", "کارگاه‌ها"], show: ["galleries", "گالری"],
    cat0: ["music", "موسیقی"], cat2: ["cinema", "تئاتر و سینما"], art: ["art", "هنر و تجربه"],
    cat3: ["books", "کتاب و گفت‌وگو"], cat6: ["games", "بازی و دورهمی"], cat7: ["city", "شهرگردی"],
  };
  const topics = [...Object.keys(homeTopicLinks).filter(key => key !== "all"), "cat4"];
  const collectionTopics = { live: "cat0", play: "cat2", club: "cat3", city: "cat7" };
  function topicIcon(key, size) {
    if (key === "cat4") return ico("sport", size);
    const [image] = homeTopicLinks[collectionTopics[key] || key || "all"];
    return `<img src="/map-discovery/${image}.webp" width="${size}" height="${size}" alt="">`;
  }
  function filterTopicLabel(key) {
    if (key === "cat4" || key in collectionTopics) return groupName(key);
    const [image] = homeTopicLinks[key];
    return mapFilters.mapTopics.find(([id]) => id === image)[1];
  }
  function homeTopics() {
    return `<section class="homeTopics">
      <div><h2>دلت چی می‌خواد؟</h2><a href="/?group=all">${ico("list", 16)}همهٔ رویدادها</a></div>
      <ul>${Object.entries(homeTopicLinks).map(([group, [, label]]) => `<li><a href="/?group=${group}" class="${group === "all" ? "allTopics" : ""}">
        <span>${topicIcon(group, 64)}</span><b>${label}</b>
      </a></li>`).join("")}</ul>
    </section>`;
  }
  function availableTopics() {
    const local = groupItems("all");
    return topics.map(key => ({ key, count: local.filter(event => inTopic(event, key)).length }))
      .filter(topic => topic.count);
  }
  function categoryGrid() {
    const categories = availableTopics().map(({ key, count }) =>
      `<a href="/?q=&amp;category=${key}">
        <span><strong>${groupName(key)}</strong><small>${fa(count)} رویداد</small></span>
        ${topicIcon(key, 48)}
      </a>`,
    );
    if (!categories.length) return "";
    return `<section class="topicIndex"><h2>دسته‌بندی‌ها</h2><div>${categories.join("")}</div></section>`;
  }
  function eventTile(e, compact = false, day = 0) {
    const where = [e.city !== city && e.place !== e.city ? e.city : "", e.place].filter(Boolean).join("، ");
    const date = day
      ? calendar.short(day)
      : e.first && e.first === e.last
        ? calendar.parts(e.first).weekday + " " + calendar.short(e.first)
        : e.date;
    const when = [date, e.time].filter(Boolean).join(" · ");
    const charge = priceText(e);
    const rating = reviewStats(e);
    const topic = e.isNew ? "جدید" : rowTopic(e);
    const details = compact
      ? `<span class="listingInfo"><span>${esc(topic)}</span>${rating ? `<span class="listingScore" dir="ltr" aria-label="${rating.label}">${ico("reviewStar", 13)} ${rating.score} (${rating.votes})</span>` : ""}</span>
         <h3>${esc(e.name)}</h3><p>${esc([when, where].filter(Boolean).join(" · "))}</p>
         <strong>${esc(charge || "جزئیات")}</strong>`
      : `<h3>${esc(e.name)}</h3><p>${esc(where)}</p><p>${esc(when)}</p>`;
    return `<article class="listing${compact ? " listingRow" : ""}">
      <a href="${eventLink(e.link)}" data-do="detail:${e.id}">
        ${Poster.frame(e)}<div class="listingBody">${details}</div>
      </a>${group === "hearts" ? likeButton(e) : ""}</article>`;
  }
  function collection(key, items) {
    if (!items.length) return "";
    const arrows = ib("right", "موارد قبلی", "rail:1") + ib("left", "موارد بعدی", "rail:-1");
    return `<section class="collection">
      <div class="collectionTitle"><h2>${groupName(key)}</h2>
        <a href="/?group=${key}">دیدن همه${ico("left", 14)}</a><div class="arrows">${arrows}</div>
      </div>
      <div class="rail">${items
        .slice(0, 12)
        .map((e) => eventTile(e))
        .join("")}</div>
    </section>`;
  }
  function home() {
    if (showWelcome) return cityWelcome();
    const local = groupItems("all");
    if (!local.length) return empty("فعلاً رویدادی در این شهر نداریم", "انتخاب شهر", "city");
    const weekly = groupItems("week");
    const pool = weekly.length ? weekly : local;
    banners = [
      ["calendar", "برنامه‌ی ۱۴ روز آینده", "schedule"],
      ["theatre", "تئاتر و سینما", "play"],
      ["workshop", "کارگاه و تجربه", "hands"],
    ].filter(([, , key]) => groupItems(key).length);
    if (!banners.length) banners.push(["calendar", "رویدادهای شهر", "all"]);
    if (slide >= banners.length) slide = 0;
    const shelves = eventTypes.map((key) =>
      collection(
        key,
        pool.filter((e) => e.kind === key),
      ),
    );
    const other = pool.filter((e) => !e.kind);
    return `<div class="weekly">
      <section id="banner">${hero()}</section>
      ${homeTopics()}
      <div class="weeklyTitle"><h1>${weekly.length ? "این هفته چه خبر؟" : "رویدادهای پیش رو"}</h1>
        <a href="/?group=${weekly.length ? "week" : "all"}">${fa(pool.length)} رویداد و تجربه</a>
      </div>
      ${shelves.join("")}${collection("soon", other)}
      <div class="browseLinks"><a href="/?group=all">مشاهده رویدادهای بیشتر</a>
        <a href="/?group=schedule">${ico("calendar", 18)} برنامه‌ی ۱۴ روز آینده</a></div>
      ${["تهران", "همهٔ شهرها"].includes(city) ? people() : ""}
    </div>`;
  }
  function titleBar(t, actions = profileButton()) {
    return `<div class="pageTitle">${ib("arrow", "بازگشت", "back")}<h1>${t}</h1><div>${actions}</div></div>`;
  }
  function datePage() {
    return (
      titleBar("دیت نایت") +
      `<div class="actions dateTools"><button class="primary" data-do="plan:new">${ico("plus")}ساخت قرار</button><button class="secondary" data-do="lists">${ico("bookmark")}فهرست‌های من</button></div>` +
      dateRow(false) +
      rail("soon", true) +
      rail("show", true)
    );
  }
  function empty(t, b, c, mood = "surprised") {
    const h = mood === "tearful" ? 173 : 216;
    return `<div class="empty" role="status"><img class="emptyFace" src="assets/fandogh-${mood}.svg" width="284" height="${h}" alt=""><h3>${t}</h3><button class="secondary" data-do="${c}">${b}</button></div>`;
  }
  const sortOptions = [
    ["", "پیشنهادی"],
    ["recent", "جدیدترین"],
    ["price", "کمترین قیمت"],
  ];
  function browsePage() {
    return '<div class="catalogPage"><div id="browseTools"></div><div id="results"></div></div>';
  }
  function matchesQuery(e, term) {
    return norm(
      [e.name, e.place, e.addr, e.city, sections[e.kind]?.[0], ...e.cats.map((n) => cats[n])].join(" "),
    ).includes(term);
  }
  let recentSearches = [];
  function openSearch(value = "") {
    const recent = recentSearches.length
      ? `<section class="recentSearches"><h2>${ico("time", 16)}جست‌وجوهای اخیر</h2>
        <button data-do="clearRecent">پاک کردن</button><div>${recentSearches.map((text) =>
          `<button data-do="repeatSearch">${esc(text)}</button>`).join("")}</div></section>`
      : "";
    openDialog(
      "دنبال چه می‌گردی؟",
      `<form id="eventSearch" role="search">
        <label>${ico("search", 18)}<input type="search" id="q" name="q" maxlength="160" autocomplete="off" enterkeyhint="search"
          aria-label="جست‌وجو" placeholder="نام برنامه، دسته‌بندی یا مکان" value="${esc(value)}"></label>
        <button type="button" class="clearQuery" data-do="clearQuery" aria-label="پاک کردن جست‌وجو">${ico("x", 17)}</button>
        <button type="submit">برو ${ico("left", 15)}</button>
      </form>
      <div class="searchContent">
        <div id="searchTopics">${recent}${categoryGrid()}</div>
        <div id="searchSuggestions" aria-live="polite"></div>
      </div>`,
      "جست‌وجوی سراسری در " + city,
    );
    searchSuggestions(value);
    if (matchMedia("(pointer: fine)").matches) $("#q").focus({ preventScroll: true });
  }
  function searchSuggestions(value) {
    const term = norm(value);
    $("#searchTopics").hidden = !!term;
    $("#eventSearch [type=submit]").disabled = !term;
    $(".clearQuery").hidden = !value;
    const matches = term
      ? groupItems("search").filter((e) => matchesQuery(e, term))
      : groupItems("picks");
    const rows = matches.slice(0, 6).map((e) => {
      const meta = [rowTopic(e), e.place].filter(Boolean).join(" · ");
      return `<a href="${eventLink(e.link)}">
        <span><img src="${esc(e.thumbSrc || e.src)}" alt=""${Poster.crop(e)}></span>
        <div><strong>${esc(e.name)}</strong><small>${esc(meta)}</small></div>
        <b>${esc(priceText(e))}</b></a>`;
    });
    $("#searchSuggestions").innerHTML = rows.length
      ? `<h2 class="suggestions">${ico("star", 18)}${term ? "پیشنهادهای مرتبط" : "پیشنهاد برای شروع"}</h2>${rows.join("")}`
      : `<p>${term ? "نتیجه‌ای پیدا نشد. نام دیگری را امتحان کن." : "فعلاً پیشنهادی برای این شهر نداریم."}</p>`;
    $(".searchContent").scrollTop = 0;
  }
  function submitSearch(value) {
    const text = value.trim();
    const term = norm(text);
    if (!term) return;
    recentSearches = [text, ...recentSearches.filter((item) => norm(item) !== term)].slice(0, 5);
    if (current !== "browse") priorY = scrollY;
    browse("search", text);
  }
  function matchingResults(filters) {
    const term = norm(query);
    const { topic, day, when, time, rating, price } = filters;
    const offsets = mapFilters.mapDayOffsets(when, calendar.dayOfWeek(calendar.today));
    // A topic link can switch to any other topic in the draft. Keep other collections scoped.
    const pool = groupItems(inCategory() || !group ? "all" : group);
    return pool.filter((e) => {
      if (term && !matchesQuery(e, term)) return false;
      if (topic && !inTopic(e, topic)) return false;
      if (day && !onDay(e, day)) return false;
      if (offsets && !calendar.occurs(e, calendar.today + offsets[0], calendar.today + offsets[1])) return false;
      if (time && (!e.time || parseInt(en(e.time), 10) < 18 !== (time === "early"))) return false;
      if (rating === "high" && !(reviewStats(e) && e.rating >= 4)) return false;
      if (rating === "new" && !e.isNew) return false;
      if (price === "unknown") return !Number.isFinite(e.priceToman);
      if (price === "paid" && !(e.priceToman > 0)) return false;
      return mapFilters.inMapPriceRange(e.priceToman, filters);
    });
  }
  function filtered() {
    const list = matchingResults(resultFilters);
    if (resultFilters.sort === "recent") list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    if (resultFilters.sort === "price")
      list.sort((a, b) => (a.priceToman ?? Number.MAX_SAFE_INTEGER) - (b.priceToman ?? Number.MAX_SAFE_INTEGER));
    return list;
  }
  function scheduleStrip() {
    const days = datesAhead(14).map(([n, label], i) => {
      const { weekday, day, month } = calendar.parts(n);
      return `<button data-do="day:${n}" aria-pressed="${resultFilters.day === n}" aria-label="${weekday} ${label}">
        ${["امروز", "فردا"][i] || weekday}<b>${day}</b><small>${month}</small></button>`;
    });
    return `<div class="dayStrip" aria-label="برنامه‌ی ۱۴ روز آینده"><button data-do="day:0" aria-pressed="${!resultFilters.day}"><b>همه</b>۱۴ روز پیش رو</button>${days.join("")}</div>`;
  }
  function resultToolbar(count, active, category) {
    const options = topicOptions(category);
    const chips = options.map(
      (key) => `<button data-do="narrow:${key}" aria-pressed="${key === category}">${groupName(key)}</button>`,
    );
    return `<div class="resultControls">
        <div class="topicStrip">
          <button data-do="filters">${ico("filter", 16)}فیلتر${active ? `<b>${fa(active)}</b>` : ""}</button>
          ${chips.join("")}
        </div>
        <div class="matchCount" role="status">${fa(count)} نتیجه
          ${active || query ? '<button data-do="reset">پاک کردن</button>' : ""}
        </div>
        <label class="sortBy">${ico("filter", 14)}<select aria-label="مرتب‌سازی" id="sortBy">
          ${sortOptions.map(([key, title]) => `<option value="${key}" ${key === resultFilters.sort ? "selected" : ""}>${title}</option>`).join("")}
        </select>${ico("down", 14)}</label>
      </div>`;
  }
  function appendListings(list) {
    const results = $("#results");
    const grid = results.querySelector(".resultGrid");
    if (group !== "schedule") {
      (grid || results.querySelector(".resultRows")).insertAdjacentHTML(
        "beforeend",
        list.map((e) => eventTile(e, !grid)).join(""),
      );
      return;
    }
    // A long day can continue on the next page. Keep its heading and lead poster.
    for (const e of list) {
      const day = resultFilters.day || e.nextDay;
      const id = "schedule-" + day;
      if (!$("#" + id))
        results.insertAdjacentHTML(
          "beforeend",
          `<section class="scheduleGroup"><h2>${calendar.short(day)}</h2><div class="resultRows" id="${id}"></div></section>`,
        );
      $("#" + id).insertAdjacentHTML("beforeend", eventTile(e, true, day));
    }
  }
  function renderPage(list, offset) {
    $(".moreResults")?.remove();
    appendListings(list.slice(offset, limit));
    if (list.length > limit)
      $("#results").insertAdjacentHTML(
        "beforeend",
        '<button class="moreResults" data-do="moreResults">دیدن پیشنهادهای بیشتر</button>',
      );
    writeBrowseRoute();
  }
  const inCategory = () => topics.includes(group) || eventTypes.includes(group);
  function topicOptions(category) {
    const options = availableTopics().map(topic => topic.key);
    if (category && !options.includes(category)) options.unshift(category);
    return options;
  }
  function showResults() {
    const strip = group === "schedule" ? ".dayStrip" : ".topicStrip";
    const scrolled = $(strip)?.scrollLeft || 0;
    const { topic: category, day, when, time, rating, price, min, max, sort } = resultFilters;
    const active = [category, day || when, time, price || min || max, rating, sort].filter(Boolean).length;
    const schedule = group === "schedule";
    const waitingForFavorites = group === "hearts" && favoritesStatus !== "ready";
    const list = waitingForFavorites ? [] : filtered();
    const grid = group === "all" && !category;
    let title = groupName(group);
    if (schedule) title = "رویدادهای " + city;
    else if (group === "search" && query) title = "جست‌وجوی «" + query + "»";
    else if (category) title = groupName(category) + " در " + city;
    else if (group === "all") title = "همه پیشنهادهای " + city;
    $("#browseTools").innerHTML =
      `<div class="browseTitle"><div>
      <small>${schedule ? "برنامه‌ی شهر" : "نتیجه‌های " + esc(city)}</small>
      <h1>${esc(title)}</h1></div>
      ${group === "hearts" ? "" : ib("heart", "ذخیره‌شده‌ها", "browse:hearts")}${ib("arrow", "بازگشت", "back")}</div>` +
      (waitingForFavorites ? "" : schedule ? scheduleStrip() : resultToolbar(list.length, active, category));
    document.title = "هم‌قدم | " + groupName(group);
    if (waitingForFavorites) {
      ensureFavorites();
      $("#results").innerHTML = favoritesStatus === "failed"
        ? empty("دریافت ذخیره‌شده‌ها ممکن نشد", "تلاش دوباره", "retryFavorites")
        : '<p class="note" role="status">در حال دریافت ذخیره‌شده‌ها…</p>';
      writeBrowseRoute();
      return;
    }
    let html;
    if (group === "hearts" && !liked.size) html = empty("هنوز چیزی ذخیره نکردی", "کشف رویدادها", "go:home", "tearful");
    else if (!list.length)
      html =
        active || query
          ? empty("نتیجه‌ای با این مشخصات پیدا نشد", "پاک کردن فیلترها", "reset")
          : empty("فعلاً در این شهر برنامه‌ای نداریم", "انتخاب شهر", "city");
    else html = schedule ? "" : `<div class="${grid ? "resultGrid" : "resultRows"}"></div>`;
    $("#results").innerHTML = html;
    if ($(strip)) $(strip).scrollLeft = scrolled;
    if (list.length) renderPage(list, 0);
    else writeBrowseRoute();
  }
  function writeBrowseRoute() {
    const params = new URLSearchParams();
    if (group === "search") params.set("q", query);
    else params.set("group", group);
    if (resultFilters.topic && !inCategory()) params.set("category", resultFilters.topic);
    for (const key of ["day", "when", "time", "price", "min", "max", "rating", "sort"]) {
      if (resultFilters[key]) params.set(key, resultFilters[key]);
    }
    if (limit > pageSize) params.set("pages", limit / pageSize);
    history.replaceState(null, "", "/?" + params);
  }
  function resetFilters() {
    query = "";
    resultFilters = { ...initialResults };
    limit = pageSize;
  }
  function chooseTopic(key) {
    if (inCategory() || group === "all") group = key || "all";
    resultFilters.topic = key;
    limit = pageSize;
  }
  function browse(g, text = "") {
    if (current !== "browse") lastPage = current;
    current = "browse";
    group = g;
    resetFilters();
    if (inCategory()) resultFilters.topic = group;
    query = text;
    render();
  }
  function openDialog(title, html, subtitle = "") {
    const replacing = sheet.open;
    if (!sheet.open) {
      lastFocus = document.activeElement;
      sheet.showModal();
      document.body.classList.add("locked");
    }
    const heading = `<h2 id="dlgTitle">${esc(title)}</h2>`;
    sheet.innerHTML = `<div class="sheetHead">${subtitle ? `<div><small>${esc(subtitle)}</small>${heading}</div>` : heading}${ib("x", "بستن", "close")}</div><div class="inside">${html}</div>`;
    navBar();
    if (replacing) MotionUI.enter(sheet.querySelector(".inside"), 10, MotionUI.ms.panel);
    sheet.scrollTop = 0;
    sheet.querySelector(".sheetHead button").focus({ preventScroll: true });
  }
  function closeDialog() {
    if (sheet.open && $("#eventSearch") && current === "home" && new URLSearchParams(location.search).has("q"))
      history.replaceState(null, "", "/");
    if (sheet.open) sheet.close();
    document.body.classList.remove("locked");
  }
  sheet.addEventListener("cancel", (e) => {
    e.preventDefault();
    closeDialog();
  });
  sheet.addEventListener("close", () => {
    if (!sheet.open) {
      document.body.classList.remove("locked");
      navBar();
      if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
    }
  });
  sheet.addEventListener("click", (e) => {
    if (e.target === sheet) {
      let r = sheet.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeDialog();
    }
  });
  function cityItems() {
    const options = current === "map" ? new Set([...cities, ...mapEvents.map((e) => e.city)]) : cities;
    const selected = activeCity();
    return ["همهٔ شهرها", ...options]
      .map(
        (c) =>
          `<button data-do="setCity:${esc(c)}" aria-current="${c === selected}">${ico("pin", 19)}${esc(c)}${c === selected ? ico("tick", 20) : ""}</button>`,
      )
      .join("");
  }
  const cityMenu = MotionUI.dropdown(header, cityItems);
  function chooseCity() {
    openDialog("انتخاب شهر", `<div class="menu">${cityItems()}</div>`);
  }
  function selectField(label, name, options, chosen) {
    return `<label class="field">${label}<span><select name="${name}">${options.map(([k, v]) => `<option value="${esc(k)}" ${String(chosen) === String(k) ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>${ico("down", 18)}</span></label>`;
  }
  function openResultFilters() {
    const { topic, day, time, rating, price } = resultFilters;
    const schedule = group === "schedule";
    closeFilter = mapFilters.openEventFilterDialog({
      title: "فیلتر نتیجه‌ها",
      filters: resultFilters,
      defaults: initialResults,
      topics: [["", "همه"], ...topicOptions(topic).map(key => [key, filterTopicLabel(key)])],
      topicIcon: key => topicIcon(key, 24),
      sortOptions: schedule ? [] : sortOptions,
      prices: events.filter(atCity).flatMap(e => e.priceToman > 0 ? [e.priceToman] : []),
      city: city === "همهٔ شهرها" ? "" : city,
      moreFields: choices => `
        <details class="resultFilterMore" ${day || time || rating || price ? "open" : ""}>
          <summary>فیلترهای بیشتر${ico("down", 18)}</summary>
          <div class="split">
            ${selectField("تاریخ دقیق", "day", [[0, "انتخاب تاریخ"], ...datesAhead(schedule ? 14 : 60)], day)}
            ${selectField("زمان شروع", "time", [["", "همهٔ ساعت‌ها"], ["early", "پیش از ۱۸"], ["late", "از ۱۸ به بعد"]], time)}
          </div>
          ${choices("rating", "امتیاز", [["", "همه"], ["high", "۴ به بالا"], ["new", "تازه‌ها"]])}
          ${choices("price", "قیمت", [["", "همهٔ قیمت‌ها"], ["paid", "پولی"], ["unknown", "قیمت اعلام نشده"]])}
        </details>`,
      count: draft => matchingResults(draft).length,
      apply: draft => {
        if (current !== "browse") {
          lastPage = current;
          priorY = scrollY;
          group = "all";
          current = "browse";
        }
        resultFilters = draft;
        chooseTopic(draft.topic);
        render();
      },
    });
  }
  function plan(i = "new", id = "", edit = -1) {
    let p = plans[edit];
    if (p) {
      i = p.i;
      id = p.id;
    }
    let d = ideas[i],
      ev = catalog[id],
      name = p?.name || ev?.name || d?.[0] || "";
    const stop = catalog[d?.[3]];
    let place = p?.place || ev?.place || (stop?.venue ? stop.name : stop?.place) || "";
    if (ev?.venue && !p) place = ev.name;
    const appointment = ev || stop;
    const days = datesAhead(120).filter(([day]) => !ev || ev.venue || onDay(ev, day));
    if (p?.day && !days.some(([day]) => String(day) === p.day)) days.unshift([p.day, calendar.label(+p.day)]);
    const dateOpts = [["", "بعداً مشخص می‌کنم"], ...days];
    const day = p?.day ?? (ev && !ev.venue ? days[0]?.[0] : "");

    closeDialog();
    current = "date";
    resetFilters();
    renderHeader();
    navBar();
    const title = p ? "ویرایش قرار" : d?.[0] || "ساخت قرار";
    document.title = "هم‌قدم | " + title;
    history.replaceState(null, "", d ? "/?idea=" + i : "/?page=date");
    main.innerHTML =
      titleBar(esc(title)) +
      `<form id="planner" data-idea="${esc(i)}" data-id="${esc(id)}" data-edit="${edit}">
 ${d ? `<div class="smallPlan"><img src="assets/idea${i}.webp" alt=""><div>${d[1]}<br>${d[2]}<br><a class="see" href="${eventLink(stop.link)}">مشاهدهٔ ${esc(stop.name)} ${ico("left", 16)}</a></div></div>` : ""}
 <label class="field">عنوان قرار<input name="name" required pattern=".*\\S.*" maxlength="80" value="${esc(name)}" placeholder="مثلاً عصرانهٔ جمعه"></label>
 <label class="field">محل قرار<input name="place" maxlength="110" list="places" required pattern=".*\\S.*" value="${esc(place)}" placeholder="نام کافه یا محل ملاقات"></label><datalist id="places">${ordered(
   sections.cafes[1],
 )
   .map((e) => `<option value="${esc(e.name)}"></option>`)
   .join("")}</datalist>
 <div class="split">${selectField("روز قرار", "day", dateOpts, day)}<label class="field">ساعت<input type="time" name="time" value="${esc(p?.time ?? (en(appointment?.time || "").match(/^\d\d:\d\d/)?.[0] || "18:00"))}"></label></div>
 <label class="field">برنامهٔ قرار<textarea name="note" rows="2" maxlength="360" placeholder="چه کارهایی با هم انجام می‌دین؟">${esc(p?.note ?? (d ? d[1] + "، " + d[2] : ""))}</textarea></label>
 <button class="primary full">ذخیرهٔ قرار</button><small class="note">قرار فقط در این مرورگر ذخیره می‌شود.</small></form>`;
    window.scrollTo(0, 0);
    MotionUI.enter(main, 14, MotionUI.ms.page);
  }
  function lists() {
    ensureFavorites();
    openDialog(
      "فهرست‌های من",
      `<div class="savedPlans">${plans.length ? plans.map((p, i) => `<div class="planned"><button data-do="edit:${i}">${ideas[p.i] ? `<img src="assets/idea${esc(p.i)}.webp" alt="">` : ico("date", 32)}<span><b>${esc(p.name)}</b><small>${esc(p.place)}</small><small>${p.day ? calendar.label(Number(p.day)) : "روز نامشخص"} ${p.time ? " · " + esc(fa(p.time)) : ""}</small></span></button>${ib("trash", "حذف قرار", "remove:" + i)}</div>`).join("") : "<p>هنوز قراری ذخیره نکردی.</p>"}</div>
 <button class="primary full" data-do="plan:new">${ico("plus", 20)}ساخت قرار</button><button class="secondary full" data-do="browse:hearts">${ico("heart", 20)}رویدادها و مکان‌های ذخیره‌شده <span id="favoriteCount">${favoritesStatus === "ready" ? "(" + fa(liked.size) + ")" : ""}</span></button><small class="note">قرارها در همین مرورگر ذخیره می‌شوند.</small>`,
    );
  }
  function notices() {
    location.assign("/notifications");
  }

  const inFlight = new Set();
  async function optimistic(key, set, id) {
    const like = key === "likes",
      action = like ? "like" : "follow";
    const remote = like ? signedIn && !catalog[id].venue : true;
    if (remote && !signedIn) {
      location.assign("/login?next=" + encodeURIComponent("/organizers/" + encodeURIComponent(organizers[id].id)));
      return;
    }
    const token = key + ":" + id;
    if (inFlight.has(token)) return;
    inFlight.add(token);

    if (set.has(id)) set.delete(id);
    else set.add(id);
    function sync(animate) {
      $$('[data-do^="' + action + ':"]').forEach((b) => {
        const raw = b.dataset.do.split(":")[1],
          item = like ? raw : +raw;
        b.setAttribute("aria-pressed", set.has(item));
        if (!like) b.textContent = set.has(item) ? "دنبال می‌کنی" : "دنبال کردن";
        if (animate && !like && item === id) MotionUI.pulse(b);
      });
      if (like && current === "browse" && group === "hearts") showResults();
    }
    sync(true);

    try {
      if (remote) {
        const path = like
          ? "/api/favorites/" + id
          : "/api/organizers/" + encodeURIComponent(organizers[id].id) + "/follow";
        const response = await fetch(path, { method: set.has(id) ? "PUT" : "DELETE", credentials: "same-origin" });
        if (!response.ok) throw Error("HTTP " + response.status);
      } else {
        // Remove saved events from either source without dropping unrelated or expired entries.
        const keys = catalog[id].venue ? ["hg.likes"] : [guestFavorites, "hg.likes"];
        for (const storageKey of keys) {
          const ids = readList(storageKey);
          if (set.has(id)) {
            if (!save(storageKey, [...ids, id])) throw Error("Storage unavailable");
            break;
          }
          if (ids.includes(id) && !save(storageKey, ids.filter((entry) => entry !== id))) throw Error("Storage unavailable");
        }
      }
      if (like) toast(set.has(id) ? "به ذخیره‌شده‌ها اضافه شد" : "از ذخیره‌شده‌ها حذف شد");
    } catch {
      if (set.has(id)) set.delete(id);
      else set.add(id);
      sync(false);
      toast("ذخیره انجام نشد. دوباره تلاش کن.");
    } finally {
      inFlight.delete(token);
    }
  }
  function updateLike(id) {
    optimistic("likes", liked, id);
  }
  let mapPick = "", mapQuery = "", mapOrigin = null;
  let mapRows = [], mapView, mapPosterObserver, mapEvents = events, mapCalendar = calendar;
  let lastFeed = Date.now(), readingFeed = false;
  const geo = (event) => event.coordinates;
  const eventTypes = ["live", "play", "hands", "show", "club", "city"];
  const categoryIcons = ["music", "brush", "film", "book", "sport", "cafe", "dice", "map"];
  // Nearby searches span city boundaries without changing the saved home city.
  const activeCity = () => current === "map" && mapOrigin ? "همهٔ شهرها" : city;
  const cityEvents = () => mapOrigin ? mapEvents : mapEvents.filter(atCity);
  let eventFilter, closeFilter;
  function eventMapResults(filters) {
    const search = norm(mapQuery);
    const days = filters?.when && mapFilters.mapDayOffsets(filters.when, mapCalendar.dayOfWeek(mapCalendar.today));
    return cityEvents().filter((e) => {
      if (filters?.topic && filters.topic !== "all" && mapFilters.eventMapTopic(e.name, e.category) !== filters.topic) return false;
      if (filters && !mapFilters.inMapPriceRange(e.priceToman, filters)) return false;
      if (days && !mapCalendar.occurs(e, mapCalendar.today + days[0], mapCalendar.today + days[1])) return false;
      return !search || norm([e.name, e.full, e.addr, e.place].join(" ")).includes(search);
    });
  }
  function sortMapResults(rows) {
    if (mapOrigin) rows = DiscoveryMap.byDistance(rows, mapOrigin.coordinates);
    if (eventFilter?.sort === "recent") rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    if (eventFilter?.sort === "price") rows.sort((a, b) => (a.priceToman ?? Infinity) - (b.priceToman ?? Infinity));
    if (eventFilter?.sort === "soon") {
      const start = mapCalendar.today;
      const days = mapFilters.mapDayOffsets(eventFilter.when, mapCalendar.dayOfWeek(start));
      const next = new Map(rows.map(e => [e.id, days
        ? mapCalendar.nextOccurrence(e, start + days[0], start + days[1])
        : mapCalendar.nextOccurrence(e, start, e.last ?? Math.max(start, e.first ?? start) + 7)]));
      rows.sort((a, b) => (next.get(a.id) ?? Infinity) - (next.get(b.id) ?? Infinity));
    }
    return rows;
  }
  function eventFilterCount() {
    return eventFilter ? mapFilters.countMapFilters(eventFilter) : 0;
  }
  function eventFilterLabel() {
    const count = eventFilterCount();
    return "فیلترهای نقشه" + (count ? "، " + fa(count) + " فیلتر فعال" : "");
  }
  function eventFilterButton() {
    return ib("filter", eventFilterLabel(), "eventFilter", "circle eventFilter" + (eventFilterCount() ? " on" : ""));
  }
  function applyEventFilters(filters) {
    eventFilter = filters;
    mapPick = "";
    const button = $(".mapSearch .eventFilter");
    button.classList.toggle("on", !!eventFilterCount());
    button.title = eventFilterLabel();
    button.setAttribute("aria-label", button.title);
    refreshMap(true);
  }
  function openEventFilters() {
    closeFilter = mapFilters.openMapEventFilters({
      filters: eventFilter ?? mapFilters.initialMapFilters,
      prices: cityEvents().flatMap(e => e.priceToman > 0 ? [e.priceToman] : []),
      city: activeCity() === "همهٔ شهرها" ? "" : city,
      count: filters => eventMapResults(filters).length,
      apply: applyEventFilters,
    });
  }
  function chooseOrigin(coordinates, device) {
    mapOrigin = { coordinates, device };
    $(".mapCity span").textContent = mapTitle();
    $("#surface").setAttribute("aria-label", mapTitle());
    renderHeader();
    applyEventFilters(eventFilter && { ...eventFilter, sort: "nearest" });
    if ($(".mapEventBody")?.inert) $(".mapGrip").click();
    if (mapRows.length) $(".mapStatus").textContent = mapTitle() + "، " + fa(mapRows.length) + " رویداد، " + mapRows[0].name;
  }
  function mapTitle() {
    return mapOrigin ? (mapOrigin.device ? "نزدیک من" : "نزدیک اینجا") : "نقشهٔ " + city;
  }
  function mapPage() {
    const label = esc(mapTitle());
    const title = `<button class="mapCity" data-do="city"><span>${label}</span>${ico("down", 18)}</button>`;
    const credit = `<div class="credit"><small dir="rtl" role="status">نقشه کامل بارگیری نشد</small><span><a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://www.openmaptiles.org/">© OpenMapTiles</a> · </span><a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a></div>`;
    const results = `<div class="eventDock"><section id="near" aria-label="رویدادهای روی نقشه"></section><span class="mapStatus" role="status"></span>${credit}</div>`;
    return (
      titleBar(title) +
      `<div class="map-tools layers">
  <button class="myLocation">${ico("target", 18)}موقعیت من</button>
  <button class="chooseLocation">${ico("pin", 18)}انتخاب موقعیت</button>
  <a href="${serviceOrigin}/map" class="see">نقشهٔ کامل ${ico("left", 14)}</a>
  <button class="confirmLocation">${ico("tick", 18)}تأیید موقعیت</button>
  <button class="cancelLocation">انصراف</button>
 </div>
 <div class="mapPanel eventMap">
 <div id="surface" tabindex="0" role="region" aria-label="${label}">
  <div class="map-art" style="background-image:url('assets/tehran-map-${dark ? "dark" : "light"}.webp')"></div>
  <div class="map-base" aria-hidden="true"></div><div id="mapPins"></div>
  <span class="mapOrigin" role="img" hidden></span>
  <span class="mapPicker" aria-hidden="true" hidden>${ico("pinSolid", 42)}</span>
 </div>
 <p id="pickHelp" class="pickHelp" role="status">روی نقشه بزن یا نقشه را زیر پین جابه‌جا کن.</p>
 <div class="mapSearch"><label class="searchbox">${ico("search", 20)}<input type="search" id="mapQ" aria-label="جست‌وجو روی نقشه" autocomplete="off" placeholder="نام رویداد یا محله…" value="${esc(mapQuery)}"></label>${eventFilterButton()}${ib("enlarge", "نمایش همه روی نقشه", "recenter")}</div>
 <div class="zoom">${ib("plus", "بزرگ‌نمایی", "zoom:1")}${ib("minus", "کوچک‌نمایی", "zoom:-1")}</div>
 <button class="mapRetry" aria-label="بارگیری دوبارهٔ نقشه">تلاش دوباره</button>
 <button class="mapHint" data-do="recenter" hidden>بازگشت به نتایج ${ico("target", 18)}</button>
 ${results}
 </div>`
    );
  }
  function describePin(e, count) {
    const badge = count > 1 ? fa(count) : "";
    const label = [e.name, badge ? badge + " رویداد" : e.date].filter(Boolean).join("، ");
    return { badge, label, icon: ico(categoryIcons[e.cats[0]] || "calendar") };
  }
  function eventMapRow(e) {
    const name = esc(e.full || e.name);
    const place = [e.city !== activeCity() && e.place !== e.city ? e.city : "", e.place || e.addr || e.city].filter(Boolean).join("، ");
    const distance = Number.isFinite(e.distance) ? `<b>${e.distance.toLocaleString("fa-IR", { maximumFractionDigits: 1 })} کیلومتر</b>` : "";
    const when = [e.date, e.time].filter(Boolean).join(" · ");
    return `<li class="mapEventRow" data-event="${e.id}" aria-current="${e.id === mapPick}">
  <a href="${eventLink(e.link)}" class="mapEventInfo" data-do="detail:${e.id}">
   <span class="mapEventPoster"><img data-src="${esc(e.thumbSrc || e.src)}" alt="" decoding="async"${Poster.crop(e)}></span>
   <strong title="${name}">${name}</strong>
   <span class="mapWhen">${esc(when)}</span>
   <span class="mapEventPlace" title="${esc(e.addr || place)}">${distance || ico("pinSolid", 16)}<span>${esc(place)}</span></span>
  </a>
  ${geo(e) ? `<button class="mapLocate" data-do="locate:${e.id}" aria-label="نمایش ${name} روی نقشه">${ico("target", 21)}</button>` : '<small>بدون مختصات</small>'}
 </li>`;
  }
  function eventMapSheet(rows, collapsed) {
    return `<div class="mapEventSheet">
  <button type="button" class="mapGrip" aria-expanded="${!collapsed}" aria-controls="mapEvents">
   <span>${fa(rows.length)} رویداد</span><span class="areaCount"></span>
  </button>
  <div class="mapEventBody" ${collapsed ? "inert" : ""}><ol id="mapEvents" aria-label="فهرست رویدادها" tabindex="0">${rows.map(eventMapRow).join("")}</ol></div>
 </div>`;
  }
  function connectEventSheet() {
    const list = $("#mapEvents"),
      grip = $(".mapGrip"),
      body = list.parentElement;
    // Native lazy loading fetches multiple screenfuls of images even in this
    // one-row scroller. Load one nearby row on either side of the visible rows.
    const posters = list.querySelectorAll("[data-src]");
    if (typeof IntersectionObserver === "undefined") {
      for (const image of posters) {
        image.loading = "lazy";
        image.src = image.dataset.src;
      }
    } else {
      mapPosterObserver = new IntersectionObserver((entries, observer) => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting || !target.isConnected) continue;
          observer.unobserve(target);
          target.src = target.dataset.src;
        }
      }, { root: list, rootMargin: "145px 0px" });
      for (const image of posters) mapPosterObserver.observe(image);
    }
    let drag = null,
      scrollTimer,
      skipClick = false;
    function expand(open) {
      grip.setAttribute("aria-expanded", open);
      body.inert = !open;
      body.style.removeProperty("height");
      body.classList.remove("dragging");
    }
    grip.onclick = (ev) => {
      if (ev.detail && skipClick) return;
      expand(body.inert);
    };
    grip.onpointerdown = (ev) => {
      if (!ev.isPrimary || ev.button !== 0) return;
      skipClick = false;
      grip.setPointerCapture(ev.pointerId);
      drag = { id: ev.pointerId, y: ev.clientY, height: body.offsetHeight, full: list.offsetHeight, moved: false };
    };
    grip.onpointermove = (ev) => {
      if (ev.pointerId !== drag?.id) return;
      const delta = drag.y - ev.clientY;
      if (!drag.moved && Math.abs(delta) < 5) return;
      drag.moved = true;
      body.classList.add("dragging");
      body.style.height = Math.max(0, Math.min(drag.full, drag.height + delta)) + "px";
    };
    grip.onpointerup =
      grip.onpointercancel =
      grip.onlostpointercapture =
        (ev) => {
          if (ev.pointerId !== drag?.id) return;
          const delta = drag.y - ev.clientY;
          skipClick = drag.moved;
          drag = null;
          if (skipClick) expand(ev.type !== "pointerup" || Math.abs(delta) < 24 ? !body.inert : delta > 0);
        };
    // Update the map only after the list settles. Never rebuild the list under a finger.
    const settle = () => {
      if (!list.isConnected || body.inert || sheet.open || list.children.length < 2) return;
      const stride = list.children[1].offsetTop - list.children[0].offsetTop;
      const row = list.children[Math.round(list.scrollTop / stride)];
      if (row && row.dataset.event !== mapPick) locateRow(row.dataset.event);
    };
    if ("onscrollend" in list) list.onscrollend = settle;
    else
      list.onscroll = () => {
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(settle, 150);
      };
  }
  function markEvent(e) {
    mapPick = e.id;
    $('#mapEvents [aria-current="true"]')?.setAttribute("aria-current", false);
    $(`#mapEvents [data-event="${e.id}"]`)?.setAttribute("aria-current", true);
    $(".mapStatus").textContent = e.name;
  }
  function locateRow(id) {
    const e = mapRows.find((row) => row.id === id);
    if (!e) return;
    markEvent(e);
    mapView.focus(e);
  }
  function leadWith(rows) {
    const list = $("#mapEvents");
    const nodes = new Map([...list.children].map((node) => [node.dataset.event, node]));
    list.prepend(...rows.map((e) => nodes.get(e.id)));
    list.scrollTop = 0;
    markEvent(rows[0]);
  }
  function selectPin(e, group = [e]) {
    const samePlace = group.length > 1 && group.every((row) => geo(row)[0] === geo(e)[0] && geo(row)[1] === geo(e)[1]);
    if (samePlace && mapPick === e.id) e = group[(group.indexOf(e) + 1) % group.length];
    mapPick = e.id;
    if ($(".mapEventBody").inert) $(".mapGrip").click();
    leadWith([e, ...group.filter((row) => row !== e)]);
    MotionUI.enter($("#mapEvents"), 8, MotionUI.ms.card);
    mapView.focus(e, group.length > 1 && !samePlace);
  }
  function exploreMap(rows) {
    if ((eventFilter && eventFilter.sort !== "nearest") || sheet.open || $(".map-filter-dialog[open]") || $("#mapEvents")?.contains(document.activeElement)) return;
    leadWith(rows);
    return true;
  }
  function refreshMap(animate = false, preserve = false) {
    if (!mapView) return;
    mapPosterObserver?.disconnect();
    const near = $("#near");
    const collapsed = !!near.querySelector(".mapEventBody")?.inert;
    mapRows = sortMapResults(eventMapResults(eventFilter));
    const preferLocated = !eventFilter || eventFilter.sort === "nearest";
    const first = mapOrigin ? mapRows[0] : mapRows.find(e => e.id === mapPick) || (preferLocated && mapRows.find(geo)) || mapRows[0];
    mapPick = first?.id || "";
    if (!first) {
      const filtered = eventFilterCount() || mapQuery;
      near.innerHTML = `<div class="mapNone" role="status">موردی پیدا نشد<button class="secondary" data-do="${filtered ? "clearMap" : "city"}">${filtered ? "پاک کردن جست‌وجو و فیلتر" : "انتخاب شهر"}</button></div>`;
    } else {
      const rows = [first, ...mapRows.filter((e) => e !== first)];
      near.innerHTML = eventMapSheet(rows, collapsed);
      connectEventSheet();
      $(".mapStatus").textContent = fa(rows.length) + " رویداد، " + first.name;
    }
    const all = city === "همهٔ شهرها" || !!mapQuery || !!eventFilterCount();
    mapView.update(mapRows, mapPick, { animate, preserve, all, origin: mapOrigin });
  }

  async function refreshMapFeed() {
    if (document.hidden || !mapView || readingFeed || sheet.open || $(".map-filter-dialog[open]")) return;
    readingFeed = true;
    try {
      const next = await readEventFeed();
      lastFeed = Date.now();
      if (next.calendar.today === mapCalendar.today && JSON.stringify(next.events) === JSON.stringify(mapEvents)) return;
      mapEvents = next.events;
      mapCalendar = next.calendar;
      if (mapView) refreshMap(false, true);
    } catch {
      // Keep the last successful catalog until the next visible refresh.
    } finally {
      readingFeed = false;
    }
  }
  document.addEventListener("visibilitychange", refreshMapFeed);
  setInterval(refreshMapFeed, 60000);
  function mountMap() {
    mapView = DiscoveryMap.mount($("#surface"), { dark, describe: describePin, select: selectPin, explore: exploreMap, choose: chooseOrigin, toast });
    refreshMap();
    if (Date.now() - lastFeed > 60000) refreshMapFeed();
  }
  let shownPage;
  function render(toTop = true, updateHistory = true) {
    if (updateHistory && current !== "browse") {
      const route = current === "map" ? "/?map=events" : current === "home" ? "/" : "/?page=" + current;
      if (shownPage === "home" && current === "map") {
        history.pushState({ mapFromHome: true }, "", route);
      } else if (location.pathname + location.search !== route) {
        history.replaceState(null, "", route);
      }
    }

    const moved = shownPage && current !== shownPage;
    shownPage = current;
    MotionUI.cancelFade();
    closeDialog();
    theme();
    renderHeader();
    navBar();
    closeFilter?.();
    closeFilter = undefined;
    mapPosterObserver?.disconnect();
    mapPosterObserver = undefined;
    mapView?.destroy();
    mapView = null;
    main.innerHTML = { home, date: datePage, map: mapPage, browse: browsePage }[current]();
    main.classList.toggle("discovery", current === "home" || current === "browse");
    if (current === "browse") showResults();
    if (current === "map") mountMap();
    if (toTop) window.scrollTo(0, 0);
    document.title = "هم‌قدم | " + (current === "browse" ? groupName(group) : pageTitles[current]);
    syncRails();
    observePeople($("#organizerSlot"));
    if (moved && current !== "browse") MotionUI.enter(main, 14, MotionUI.ms.page);
    MotionUI.observe();
  }
  let priorY = 0;
  function go(page) {
    // Only traverse history when this tab created the preceding Home entry.
    // Direct map links can have another site or the account page behind them.
    if (page === "home" && current === "map" && history.state?.mapFromHome) {
      history.back();
      return;
    }
    mapQuery = "";
    if (page === "home") slide = 0;
    group = "";
    resetFilters();
    if (page === "map" && current !== "map") {
      mapPick = "";
    }
    current = page;
    lastPage = page;
    render();
  }
  function back() {
    if ($("#planner")) {
      go("date");
      return;
    }
    let prev = current === "browse" ? lastPage : "home";
    go(prev);
    if (prev === "home") window.scrollTo(0, priorY);
    priorY = 0;
  }
  function syncRails() {
    $$(".rail").forEach((r) => {
      let controls = r.closest("section").querySelector(".arrows");
      if (!controls) return;
      const fix = () => {
        controls.hidden = r.scrollWidth <= r.clientWidth + 2;
        controls.firstElementChild.disabled = r.scrollLeft >= -2;
        controls.lastElementChild.disabled = -r.scrollLeft >= r.scrollWidth - r.clientWidth - 3;
      };
      r.onscroll = fix;
      fix();
    });
  }
  function setCity(c) {
    mapOrigin = null;
    city = c;
    save("hg.city", c);
    showWelcome = false;
    limit = pageSize;
    if (current === "map") {
      mapPick = mapQuery = "";
      eventFilter = undefined;
      render();
    } else if (current === "date") go("home");
    else render();
  }
  document.addEventListener("click", (e) => {
    if (e.target.form?.id === "cityLookup" && e.target.type === "search") lookup(e.target.value);
    else if ($("#matches") && !e.target.closest("#cityLookup")) $("#matches").hidden = true;
    let btn = e.target.closest("[data-do]");
    if (!btn) return;
    let [a, k] = btn.dataset.do.split(":");
    if (a !== "detail" && a !== "close") MotionUI.cancelFade();
    if (current === "home" && a === "browse") priorY = scrollY;
    switch (a) {
      case "eventFilter":
        openEventFilters();
        break;
      case "clearMap":
        mapQuery = "";
        $("#mapQ").value = "";
        applyEventFilters(undefined);
        break;
      case "locate":
        locateRow(k);
        break;
      case "recenter":
        mapView.overview();
        break;
      case "moreCities": {
        const open = $("#cityChoices").classList.toggle("expanded");
        btn.setAttribute("aria-expanded", open);
        btn.querySelector("span").textContent = open ? "نمایش کمتر" : "نمایش همه شهرها";
        break;
      }
      case "moreResults": {
        const firstNew = limit;
        limit += pageSize;
        renderPage(filtered(), firstNew);
        $$("#results .listing a")[firstNew]?.focus({ preventScroll: true });
        break;
      }
      case "follow":
        optimistic("following", following, +k);
        break;
      case "search":
        openSearch(btn.matches(".openSearch") ? query : "");
        break;
      case "clearQuery":
        $("#q").value = "";
        searchSuggestions("");
        $("#q").focus();
        break;
      case "repeatSearch":
        submitSearch(btn.textContent);
        break;
      case "clearRecent":
        recentSearches = [];
        $(".recentSearches").remove();
        $("#q").focus();
        break;
      case "go":
        priorY = 0;
        go(k);
        break;
      case "back":
        back();
        break;
      case "browse":
        browse(k);
        break;
      case "close":
        closeDialog();
        break;
      case "theme": {
        dark = !dark;
        try { localStorage.setItem("hg_theme", dark ? "dark" : "light"); } catch { /* Session only. */ }
        theme();
        renderHeader();
        if (current === "map") render(false);
        break;
      }
      case "slide":
        switchSlide(+k);
        $('#banner button[aria-pressed="true"]').focus({ preventScroll: true });
        break;
      case "city":
        if (btn.matches(".deskCity")) cityMenu.toggle(btn);
        else chooseCity();
        break;
      case "setCity": {
        const desk = btn.closest("#cities");
        cityMenu?.hide();
        setCity(k);
        if (desk) $(".deskCity")?.focus({ preventScroll: true });
        break;
      }
      case "everywhere":
      case "sport":
        setCity("همهٔ شهرها");
        break;
      case "day":
        resultFilters.day = +k;
        resultFilters.when = "";
        limit = pageSize;
        showResults();
        $(`.dayStrip [data-do="day:${k}"]`).focus({ preventScroll: true });
        break;
      case "profile":
        location.assign("/account");
        break;
      case "notices":
        notices();
        break;
      case "filters":
        openResultFilters();
        break;
      case "narrow":
        chooseTopic(btn.getAttribute("aria-pressed") === "true" ? "" : k);
        showResults();
        $(`.topicStrip [data-do="narrow:${k}"]`)?.focus({ preventScroll: true });
        break;
      case "reset":
        if (group === "search") {
          back();
          openSearch();
          break;
        }
        resetFilters();
        if (inCategory()) group = "all";
        if (current === "browse") render();
        else closeDialog();
        break;
      case "like":
        updateLike(k);
        break;
      case "retryFavorites":
        favoritesStatus = "idle";
        showResults();
        break;
      case "lists":
        lists();
        break;
      case "plan":
        plan(k);
        break;
      case "planItem":
        plan("new", k);
        break;
      case "edit":
        plan("new", "", +k);
        break;
      case "remove":
        openDialog(
          "حذف قرار",
          `<p>«${esc(plans[k].name)}» را از فهرستت حذف می‌کنی؟</p><div class="actions"><button class="primary" data-do="delete:${k}">حذف قرار</button><button class="secondary" data-do="lists">انصراف</button></div>`,
        );
        break;
      case "delete":
        plans.splice(+k, 1);
        save("hg.v16.plans", plans);
        if (current === "date") render(false);
        lists();
        break;
      case "rail": {
        const r = btn.closest("section").querySelector(".rail");
        const items = [...r.children],
          edge = r.getBoundingClientRect().right;
        const stops = items.map((el) => el.getBoundingClientRect().right - edge);
        const dest =
          +k < 0
            ? (stops.find((x) => x < -r.clientWidth * 0.58) ?? stops.at(-1))
            : (stops.reverse().find((x) => x > r.clientWidth * 0.58) ?? stops.at(-1));
        r.scrollBy({
          left: dest,
          behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "instant" : "smooth",
        });
        break;
      }
      case "zoom":
        mapView.zoomBy(Number(k));
        break;
    }
  });
  document.addEventListener("change", (e) => {
    if (e.target.id !== "sortBy") return;
    resultFilters.sort = e.target.value;
    limit = pageSize;
    showResults();
    $("#sortBy").focus({ preventScroll: true });
  });
  document.addEventListener("input", (e) => {
    if (e.target.form?.id === "cityLookup") {
      lookup(e.target.value);
      return;
    }
    if (e.target.id === "mapQ") {
      mapQuery = e.target.value;
      refreshMap();
      return;
    }
    if (e.target.id === "q") {
      MotionUI.cancelFade();
      searchSuggestions(e.target.value);
    }
  });
  document.addEventListener("keydown", (e) => {
    if (sheet.open || $(".map-filter-dialog[open]") || e.defaultPrevented) return;
    if (e.key === "Escape" && mapView?.picking) return mapView.cancelPick();
    if (e.key === "Escape" && current !== "home") back();
    if (e.key === "Escape" && $("#matches")) $("#matches").hidden = true;
    if (e.target.closest("#banner") && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      switchSlide(slide + (e.key === "ArrowLeft" ? 1 : -1));
      $(".heroTap").focus({ preventScroll: true });
    }
  });
  document.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target,
      q = Object.fromEntries(new FormData(f));
    if (f.id === "eventSearch") {
      submitSearch(q.q);
    } else if (f.id === "cityLookup") {
      $("#matches:not([hidden]) :is(button,a)")?.click();
    } else if (f.id === "planner") {
      let data = { ...q, i: f.dataset.idea, id: f.dataset.id },
        index = +f.dataset.edit;
      if (index < 0) plans.unshift(data);
      else plans[index] = data;
      let ok = save("hg.v16.plans", plans);
      if (current === "date") render(false);
      lists();
      if (!ok)
        sheet.querySelector(".note").textContent =
          "مرورگر اجازهٔ ذخیرهٔ دائمی نداد. این قرار فقط تا زمان بستن صفحه می‌ماند.";
    }
  });
  MotionUI.drag(main, (step) => switchSlide(slide + step));
  window.addEventListener("resize", syncRails);

  function restoreRoute() {
    current = lastPage = "home";
    group = "";
    resetFilters();
    const initial = new URLSearchParams(location.search);
    const requested = initial.get("group");
    const page = initial.get("page");
    const idea = initial.get("idea");
    const layer = initial.get("map");
    if (["events", "places"].includes(layer)) {
      current = lastPage = "map";
    } else if (initial.has("q")) {
      current = "browse";
      group = "search";
      query = initial.get("q").slice(0, 160).trim();
    } else if ((requested !== "cafes" && Object.hasOwn(sections, requested)) || /^cat[0-7]$/.test(requested)) {
      current = "browse";
      group = requested;
    } else if (page === "plans") {
      current = lastPage = "date";
    } else if (Object.hasOwn(pageTitles, page)) {
      current = lastPage = page;
    }
    if (page === "cities") showWelcome = true;
    if (page === "home") showWelcome = false;
    if (current === "browse") {
      const category = initial.get("category");
      if (inCategory()) resultFilters.topic = group;
      else if (topics.includes(category)) chooseTopic(category);
      const day = Number(initial.get("day"));
      if (Number.isInteger(day) && day >= calendar.today && day < calendar.today + (group === "schedule" ? 14 : 60))
        resultFilters.day = day;
      else if (mapFilters.mapDayOffsets(initial.get("when"), calendar.dayOfWeek(calendar.today)))
        resultFilters.when = initial.get("when");
      if (["early", "late"].includes(initial.get("time"))) resultFilters.time = initial.get("time");
      if (["paid", "unknown"].includes(initial.get("price"))) resultFilters.price = initial.get("price");
      if (resultFilters.price !== "unknown") {
        const min = Number(initial.get("min")), max = Number(initial.get("max"));
        if (Number.isSafeInteger(min) && min > 0) resultFilters.min = min;
        if (Number.isSafeInteger(max) && max > (resultFilters.min ?? 0)) resultFilters.max = max;
      }
      if (["high", "new"].includes(initial.get("rating"))) resultFilters.rating = initial.get("rating");
      if (group !== "schedule" && ["recent", "price"].includes(initial.get("sort"))) resultFilters.sort = initial.get("sort");
      const pages = Number(initial.get("pages"));
      if (Number.isSafeInteger(pages) && pages > 1)
        limit = Math.min(pages, Math.ceil(events.length / pageSize)) * pageSize;
    }
    const startSearch = group === "search" && !query && !Object.values(resultFilters).some(Boolean);
    if (startSearch) {
      current = "home";
      group = "";
      resetFilters();
    }
    render(true, false);
    if (startSearch) openSearch();
    else if (page === "plans") {
      history.replaceState(null, "", "/?page=date");
      lists();
    } else if (/^[0-3]$/.test(idea)) plan(idea);
  }
  window.addEventListener("popstate", restoreRoute);
  restoreRoute();
}
main.innerHTML = '<p class="note" role="status">در حال دریافت رویدادها…</p>';
start().catch((error) => {
  console.error("Cannot load discovery", error);
  main.innerHTML = `<div class="empty" role="alert"><h3>دریافت رویدادها ممکن نشد.</h3><button class="primary" id="retry">تلاش دوباره</button><a href="/events">صفحهٔ رویدادها</a></div>`;
  $("#retry").onclick = () => location.reload();
});
