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
const read = (k, v) => {
  try {
    return JSON.parse(localStorage.getItem("hg." + k)) ?? v;
  } catch {
    return v;
  }
};
const save = (k, v) => {
  try {
    localStorage.setItem("hg." + k, JSON.stringify(v));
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
  contrast: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor"/>',
  arrow: '<path d="M2 12h19m-8-7 8 7-8 7"/>',
  home: '<path d="M3 10q0-1 1-2l6-5q2-1.6 4 0l6 5q1 1 1 2v8q0 3-3 3h-3v-6a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v6H6q-3 0-3-3z"/>',
  map: '<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zm6-2v16m6-14v16"/>',
  cafe: '<path d="M3 9h14v5q0 6-7 6t-7-6zm14 1h1a3 3 0 1 1 0 6h-1M2 21h18M6 2q-1 1 0 2t0 2m4-4q-1 1 0 2t0 2m4-4q-1 1 0 2t0 2"/>',
  date: '<rect x="3" y="4.5" width="18" height="17" rx="5"/><path d="M7.5 2v5m9-5v5M12 12c-2-3-6-.3-3.7 2.4L12 18l3.7-3.6C18 11.7 14 9 12 12Z"/>',
  calendar:
    '<rect x="3" y="4.5" width="18" height="17" rx="4"/><path d="M7 2v5m10-5v5M3 10h18M8 14h.2m3.8 0h.2m3.8 0h.2m-8.2 3.5h.2m3.8 0h.2"/>',
  pin: '<path d="M20 10c0 5.2-6.4 11.5-8 11.5S4 15.2 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/>',
  pinSolid:
    '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M12 1.4a9.1 9.1 0 0 0-9.1 9.1c0 5.2 7.4 11.8 9.1 11.8s9.1-6.6 9.1-11.8A9.1 9.1 0 0 0 12 1.4Zm0 5.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 1 1 0-7Z"/>',
  heart: '<path d="M12 21C10 20 2 14 2 8.7a5.5 5.5 0 0 1 10-3.2 5.5 5.5 0 0 1 10 3.2C22 14 14 20 12 21Z"/>',
  bookmark: '<path d="M5 6q0-3 3-3h8q3 0 3 3v15l-7-5-7 5z"/>',
  search: '<circle cx="10.7" cy="10.7" r="7.8"/><path d="m16.6 16.6 4.7 4.7"/>',
  filter: '<path d="M2 7h10m6 0h4M2 17h4m6 0h10"/><circle cx="15" cy="7" r="3"/><circle cx="9" cy="17" r="3"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M3 6h1m-1 6h1m-1 6h1"/>',
  bell: '<path d="M18.8 9a6.8 6.8 0 0 0-13.6 0c0 4-1.4 5-1.9 6.4S3.6 18 5 18h14c1.5 0 2.2-1.2 1.7-2.6S18.8 13 18.8 9ZM10 21q2 2 4 0"/>',
  user: '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="9" r="3.1"/><path d="M5.5 19c2-6.5 11-6.5 13 0"/>',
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
  const { catalog, calendar, events, organizers, picks, signedIn, favorites } = await window.liveCatalog();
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
  const pageTitles = { home: "خانه", cafe: "کافه‌گردی", date: "دیت نایت", map: "نقشه" };
  const tabs = [
    ["go:home", pageTitles.home, "home"],
    ["search", "جست‌وجو", "search"],
    ["profile", "پروفایل", "user"],
    ["go:map", pageTitles.map, "map"],
  ];
  let banners = [];
  const ideas = [
    ["قهوه و قدم‌زدن", "یک قهوه در کافهٔ سکوی ۹ و سه‌چهارم", "قدم‌زدن در محله و گرفتن یک عکس یادگاری", "c1"],
    ["گالری و کافه", "گشت‌وگذار در گالری‌های مرکز شهر", "صحبت دربارهٔ نمایشگاه در خانه ۱۳۰۷", "c0"],
    ["شب بازی", "یک دور بازی در کافه بیستروپاپ", "سفارش یک دسر دونفره", "c5"],
    ["شام دونفره", "شام در رستوران بنفشی", "انتخاب مقصد سفر بعدی با هم", "c3"],
  ];
  const following = new Set(organizers.flatMap((o, i) => (o.following ? [i] : [])));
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

  const loc = read("city", "");
  let showWelcome = !cities.includes(loc) && loc !== "همهٔ شهرها";
  const readList = (key) => {
    const value = read(key, []);
    return Array.isArray(value) ? value : [];
  };
  let city = cities.includes(loc) || loc === "همهٔ شهرها" ? loc : "تهران",
    dark = read("night", false),
    liked = new Set([
      ...favorites,
      ...readList("likes").filter((id) => catalog[id]?.venue || (!signedIn && catalog[id])),
    ]),
    plans = readList("v16.plans").filter(
      (p) =>
        p &&
        typeof p.name === "string" &&
        (!p.day || (Number.isInteger(+p.day) && +p.day > 0 && +p.day < 100000)) &&
        /^(new|[0-3])$/.test(p.i),
    ),
    slide = 0;
  let highContrast = read("contrast", matchMedia("(prefers-contrast: more)").matches);
  const pageSize = 24;
  let current = "home",
    group = "",
    selectedDay = 0,
    selectedCat = "",
    filterPrice = "",
    filterRating = "",
    sort = "",
    limit = pageSize,
    filterTime = "",
    query = "",
    mode = "all",
    lastPage = "home",
    lastFocus,
    toastTimer;
  const atCity = (e) => city === "همهٔ شهرها" || e.city === city;
  const ordered = (ids) => ids.map((id) => catalog[id]).filter(Boolean);
  const order = [...events, ...ordered(sections.cafes[1])];
  const onDay = (e, n) => calendar.occurs(e, n);
  const datesAhead = (n) =>
    Array.from({ length: n }, (_, i) => [calendar.today + i, calendar.label(calendar.today + i)]);

  function inTopic(e, key) {
    return key.startsWith("cat") ? e.cats.includes(Number(key.slice(3))) : e.kind === key;
  }
  function groupItems(g) {
    if (g === "hearts") return ordered([...liked].reverse());
    const pool = order.filter(atCity);
    if (g === "soon" || g === "all") return pool.filter((e) => !e.venue);
    if (g === "week") return pool.filter((e) => Number.isInteger(e.nextDay) && e.nextDay < calendar.today + 7);
    if (g === "schedule") return pool.filter((e) => Number.isInteger(e.nextDay)).sort((a, b) => a.nextDay - b.nextDay);
    if (g.startsWith("cat")) return pool.filter((e) => inTopic(e, g));
    if (g === "search") return pool;
    const set = ordered(sections[g][1]).filter(atCity);
    if (g === "picks" && !set.length) return pool.filter((e) => !e.venue);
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
    document.documentElement.dataset.contrast = highContrast ? "more" : "standard";
    $('meta[name="theme-color"]').content = dark ? "#111827" : "#ffffff";
  }
  // Ignore elastic overscroll, minute reversals and horizontal carousels.
  let prevY = 0,
    travel = 0,
    navFrame = 0;
  function revealNav() {
    nav.classList.remove("short");
    travel = 0;
    prevY = Math.max(0, window.scrollY);
  }
  function followScroll() {
    navFrame = 0;
    const y = Math.max(0, Math.min(window.scrollY, document.documentElement.scrollHeight - innerHeight));
    const dy = y - prevY;
    prevY = y;
    if (sheet.open || dragNav) {
      travel = 0;
      return;
    }
    if (nav.querySelector(":focus-visible") || y < 40) {
      revealNav();
      return;
    }
    if (Math.sign(dy) !== Math.sign(travel)) travel = 0;
    travel += dy;
    if (travel >= 32 && y > 75) nav.classList.add("short");
    else if (travel <= -9) nav.classList.remove("short");
  }
  window.addEventListener(
    "scroll",
    () => {
      if (!navFrame) navFrame = requestAnimationFrame(followScroll);
    },
    { passive: true },
  );
  nav.addEventListener("focusin", (e) => {
    if (e.target.matches(":focus-visible")) revealNav();
  });
  window.addEventListener("pageshow", revealNav);
  function activeTab() {
    if (sheet.open && $("#eventSearch")) return "search";
    if (sheet.open && $("#profileMenu")) return "profile";
    if (current === "browse" && group === "search") return "search";
    return "go:" + (current === "browse" ? lastPage : current);
  }
  function navBar() {
    revealNav();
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
   <div class="deskTools"><button data-do="city" class="deskCity" aria-expanded="false">${ico("pin", 18)}${esc(city)}${ico("down", 15)}</button>${themeButton}</div>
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
      ["calendar", "برنامه‌ی این هفته را ببین", "با دسته‌بندی و تاریخ جست‌وجو کن یا رویدادهای تهران را روی نقشه ببین."],
      ["heart", "برنامه‌ات را ذخیره کن", "روی قلب بزن تا رویداد را در ذخیره‌شده‌های پروفایلت پیدا کنی."],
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
        <img src="assets/${img}.webp" alt="" fetchpriority="high"><strong>${title}</strong>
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
 <div class="printCore"><a href="${eventLink(e.link)}" class="openPrint" data-do="detail:${e.id}" aria-label="${label}">${media}${eventCopy(e, layout, esc(address))}</a>${likeButton(e)}</div>${plan}</article>`;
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
    const venues = g === "cafes";
    return `<section class="section ${venues ? "cafes" : ""}">${heading(title || groupName(g), venues ? "go:cafe" : g, false, list.length > 3)}<div class="rail">${list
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
  const topics = ["hands", "show", "cat0", "cat2", "cat1", "cat3", "cat6", "cat7", "cat4", "cat5"];
  function availableTopics() {
    return topics.filter((key) => groupItems(key).length);
  }
  function categoryGrid(illustrated = false) {
    const categories = availableTopics().map((key) => {
      const art = key === "hands" ? "workshop" : key === "show" ? "idea1" : "type" + key.slice(3);
      const route = illustrated ? "q=&amp;category=" : "group=";
      return `<a href="/?${route}${key}">${illustrated ? `<img src="assets/${art}.webp" alt="">` : ""}
        <strong>${groupName(key)}</strong><small>دیدن در ${esc(city)}</small></a>`;
    });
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
      </a>${likeButton(e)}</article>`;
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
      ["tehran", "برنامه‌ی ۱۴ روز آینده", "schedule"],
      ["yalda", "تئاتر و سینما", "play"],
      ["workshop", "کارگاه و تجربه", "hands"],
    ].filter(([, , key]) => groupItems(key).length);
    if (!banners.length) banners.push(["tehran", "رویدادهای شهر", "all"]);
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
      <div class="weeklyTitle"><h1>${weekly.length ? "این هفته چه خبر؟" : "رویدادهای پیش رو"}</h1>
        <a href="/?group=${weekly.length ? "week" : "all"}">${fa(pool.length)} رویداد و تجربه</a>
      </div>
      ${shelves.join("")}${collection("soon", other)}
      <div class="browseLinks"><a href="/?group=all">مشاهده رویدادهای بیشتر</a>
        <a href="/?group=schedule">${ico("calendar", 18)} برنامه‌ی ۱۴ روز آینده</a></div>
      ${categoryGrid()}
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
      rail("cafes", true) +
      rail("show", true)
    );
  }
  function empty(t, b, c, mood = "surprised") {
    const h = mood === "tearful" ? 173 : 216;
    return `<div class="empty" role="status"><img class="emptyFace" src="assets/fandogh-${mood}.svg" width="284" height="${h}" alt=""><h3>${t}</h3><button class="secondary" data-do="${c}">${b}</button></div>`;
  }
  let placeQuery = "";
  function cafePage() {
    const local = groupItems("cafes").length > 0;
    return (
      titleBar("کافه‌گردی", `<a class="see" href="/cafes">همهٔ مکان‌ها ${ico("left", 16)}</a>`) +
      `<div class="map-tools"><button data-do="city" class="see">${ico("pin", 18)}${esc(city)}${ico("down", 16)}</button>${local ? `<button class="see" data-do="venueMap">${ico("map", 19)}روی نقشه</button>` : ""}</div>
 <div class="cafeSearch"><div class="searchbox">${ico("search")}<input type="search" id="placeQ" autocomplete="off" aria-label="جست‌وجوی کافه و رستوران" placeholder="کجا بریم؟ نام کافه یا محله…" value="${esc(placeQuery)}"></div>${cafeButton()}${ib("bookmark", "فهرست‌های من", "lists")}</div>
 <div class="chips">${[
   ["all", "همه"],
   ["کافه", "کافه"],
   ["رستوران", "رستوران"],
   ["saved", "ذخیره‌شده‌ها"],
 ]
   .map(([a, b]) => `<button aria-pressed="${mode === a}" data-do="kind:${a}">${b}</button>`)
   .join("")}</div>${local ? '<div id="cafeIdeas">' + dateRow(true, [0, 2, 3]) + "</div>" : ""}<div id="results"></div>`
    );
  }
  function cafeList() {
    const prev = MotionUI.boxes($("#results"));
    const arr = cafeResults(cafeFilter, placeQuery, mode);
    if ($("#cafeIdeas")) $("#cafeIdeas").hidden = !!placeQuery || mode !== "all" || cafeChanged(cafeFilter);
    $("#results").innerHTML = arr.length
      ? `<section class="section">${heading({ all: "کافه‌ها و رستوران‌ها", saved: "ذخیره‌شده‌ها", کافه: "کافه‌ها", رستوران: "رستوران‌ها" }[mode])}<div class="grid venues">${arr.map((e) => card(e, true)).join("")}</div></section>`
      : cafeChanged(cafeFilter)
        ? empty("مکانی با این فیلترها پیدا نشد", "پاک کردن فیلترها", "clearCafe")
        : placeQuery
          ? empty("مکانی با این نام پیدا نشد", "پاک کردن جست‌وجو", "clearPlace")
          : mode === "saved"
            ? empty("اینجا هنوز جایی ذخیره نکردی", "همهٔ کافه‌ها", "kind:all", "tearful")
            : empty("برای این شهر هنوز کافه‌ای ثبت نشده", "انتخاب شهر", "city");
    MotionUI.list($("#results"), prev);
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
        <div id="searchTopics">${recent}${categoryGrid(true)}</div>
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
  function filtered() {
    const term = norm(query);
    const list = groupItems(group).filter((e) => {
      if (term && !matchesQuery(e, term)) return false;
      if (selectedCat && !inTopic(e, selectedCat)) return false;
      if (selectedDay && !onDay(e, selectedDay)) return false;
      if (filterTime && (!e.time || parseInt(en(e.time), 10) < 18 !== (filterTime === "early"))) return false;
      if (filterRating === "high" && !(reviewStats(e) && e.rating >= 4)) return false;
      if (filterRating === "new" && !e.isNew) return false;
      return matchTicketPrice(e.priceToman, { price: filterPrice });
    });
    if (sort === "recent") list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    if (sort === "price")
      list.sort((a, b) => (a.priceToman ?? Number.MAX_SAFE_INTEGER) - (b.priceToman ?? Number.MAX_SAFE_INTEGER));
    return list;
  }
  function scheduleStrip() {
    const days = datesAhead(14).map(([n, label], i) => {
      const { weekday, day, month } = calendar.parts(n);
      return `<button data-do="day:${n}" aria-pressed="${selectedDay === n}" aria-label="${weekday} ${label}">
        ${["امروز", "فردا"][i] || weekday}<b>${day}</b><small>${month}</small></button>`;
    });
    return `<div class="dayStrip" aria-label="برنامه‌ی ۱۴ روز آینده"><button data-do="day:0" aria-pressed="${!selectedDay}"><b>همه</b>۱۴ روز پیش رو</button>${days.join("")}</div>`;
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
          ${sortOptions.map(([key, title]) => `<option value="${key}" ${key === sort ? "selected" : ""}>${title}</option>`).join("")}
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
      const day = selectedDay || e.nextDay;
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
    const options = availableTopics();
    if (category && !options.includes(category)) options.unshift(category);
    return options;
  }
  function showResults() {
    const strip = group === "schedule" ? ".dayStrip" : ".topicStrip";
    const scrolled = $(strip)?.scrollLeft || 0;
    const category = inCategory() ? group : selectedCat;
    const active = [category, selectedDay, filterTime, filterPrice, filterRating].filter(Boolean).length;
    const schedule = group === "schedule";
    const list = filtered();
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
      (schedule ? scheduleStrip() : resultToolbar(list.length, active, category));
    document.title = "هم‌قدم | " + groupName(group);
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
    if (selectedCat) params.set("category", selectedCat);
    if (selectedDay) params.set("day", selectedDay);
    if (filterTime) params.set("time", filterTime);
    if (filterPrice) params.set("price", filterPrice);
    if (filterRating) params.set("rating", filterRating);
    if (sort) params.set("sort", sort);
    if (limit > pageSize) params.set("pages", limit / pageSize);
    history.replaceState(null, "", "/?" + params);
  }
  function resetFilters() {
    query = "";
    selectedCat = "";
    selectedDay = 0;
    filterTime = filterPrice = filterRating = sort = "";
    limit = pageSize;
  }
  function chooseTopic(key) {
    if (inCategory() || group === "all") group = key || "all";
    else selectedCat = key;
    limit = pageSize;
  }
  function browse(g, text = "") {
    if (current !== "browse") lastPage = current;
    current = "browse";
    group = g;
    resetFilters();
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
    return ["همهٔ شهرها", ...cities]
      .map(
        (c) =>
          `<button data-do="setCity:${esc(c)}" aria-current="${c === city}">${ico("pin", 19)}${esc(c)}${c === city ? ico("tick", 20) : ""}</button>`,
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
  function filters() {
    const category = current === "browse" && inCategory() ? group : selectedCat;
    const keys = topicOptions(category);
    const choices = (title, name, values, active) =>
      `<fieldset><legend>${title}</legend>${values
        .map(
          ([value, label]) =>
            `<label><input type="radio" name="${name}" value="${value}" ${active === value ? "checked" : ""}><span>${label}</span></label>`,
        )
        .join("")}</fieldset>`;
    openDialog(
      "فیلتر نتیجه‌ها",
      `<form id="filters">
      ${choices("دسته‌بندی", "cat", [["", "همه"], ...keys.map((key) => [key, groupName(key)])], category)}
      ${choices("قیمت", "price", priceChoices.slice(0, 3), filterPrice)}
      ${choices(
        "امتیاز",
        "rating",
        [
          ["", "همه"],
          ["high", "۴ به بالا"],
          ["new", "تازه‌ها"],
        ],
        filterRating,
      )}
      ${selectField("تاریخ", "day", [[0, "همهٔ تاریخ‌ها"], ...datesAhead(group === "schedule" ? 14 : 60)], selectedDay)}
      ${selectField(
        "زمان شروع",
        "time",
        [
          ["", "همهٔ ساعت‌ها"],
          ["early", "پیش از ساعت ۱۸"],
          ["late", "از ساعت ۱۸ به بعد"],
        ],
        filterTime,
      )}
      <div class="actions"><button class="primary" type="submit">دیدن نتیجه‌ها</button><button type="button" class="secondary" data-do="reset">پاک کردن همه</button></div>
    </form>`,
    );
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
    openDialog(
      "فهرست‌های من",
      `<div class="savedPlans">${plans.length ? plans.map((p, i) => `<div class="planned"><button data-do="edit:${i}">${ideas[p.i] ? `<img src="assets/idea${esc(p.i)}.webp" alt="">` : ico("date", 32)}<span><b>${esc(p.name)}</b><small>${esc(p.place)}</small><small>${p.day ? calendar.label(Number(p.day)) : "روز نامشخص"} ${p.time ? " · " + esc(fa(p.time)) : ""}</small></span></button>${ib("trash", "حذف قرار", "remove:" + i)}</div>`).join("") : "<p>هنوز قراری ذخیره نکردی.</p>"}</div>
 <button class="primary full" data-do="plan:new">${ico("plus", 20)}ساخت قرار</button><button class="secondary full" data-do="browse:hearts">${ico("heart", 20)}رویدادها و مکان‌های ذخیره‌شده (${fa(liked.size)})</button><small class="note">قرارها در همین مرورگر ذخیره می‌شوند.</small>`,
    );
  }
  function profile() {
    openDialog(
      "پروفایل من",
      `<div id="profileMenu" class="menu"><button data-do="browse:hearts">${ico("heart")}ذخیره‌شده‌ها (${fa(liked.size)})</button><button data-do="lists">${ico("date")}قرارهای من (${fa(plans.length)})</button><button data-do="notices">${ico("bell")}اعلان‌ها</button><button data-do="contrast" aria-pressed="${highContrast}">${ico("contrast")}کنتراست بیشتر${highContrast ? ico("tick", 20) : ""}</button><button data-do="theme">${ico(dark ? "sun" : "moon")}${dark ? "حالت روشن" : "حالت تیره"}</button><a href="${serviceOrigin}/wallet">${ico("wallet")}کیف پول</a><a href="${serviceOrigin}/account">${ico("user")}حساب کاربری هم‌قدم</a></div>`,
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
      if (like && current === "cafe" && mode === "saved") cafeList();
      if (like && current === "map" && mapMode === "places" && mode === "saved") refreshMap();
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
        if (
          !save(
            key,
            [...set].filter((k) => !signedIn || catalog[k].venue),
          )
        )
          throw Error("Storage unavailable");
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
  let mapPick = "",
    mapZoom = 1,
    mapMode = "events",
    mapQuery = "",
    mapOrigin = "home";
  let mapRows = [],
    clusters = [],
    mapSize,
    mapHeight,
    panFrame;

  const features = {
    outdoor_space_available: "فضای باز",
    good_for_groups: "مناسب گروه‌ها",
    good_for_board_games: "بازی رومیزی",
    good_for_work_or_study: "کار و مطالعه",
    cozy: "دنج",
    spacious: "جادار",
  };
  const featureKeys = Object.keys(features);

  const sorts = ["پیشنهادی", "محبوب‌ترین", "بیشترین نظر", "کم‌هزینه‌ترین", "نزدیک به مرکز نقشه"];
  const cleanCafe = () => ({ tags: [], sort: 0, rating: 0 });
  let cafeFilter = cleanCafe(),
    draft,
    sortCenter = [35.709, 51.416];
  const cafeChanged = (f) => !!(f.tags.length || f.sort || f.rating);
  const geo = (e) => e.coordinates;
  function approval(e) {
    return (
      en(e.rate || "")
        .match(/\d+/g)
        ?.map(Number) || [0, 0]
    );
  }
  function cafeResults(f, q, kind, source = groupItems("cafes")) {
    const price = (e) => e.priceLevel,
      distance = (e) => {
        const [lat, lng] = geo(e) || [Infinity, Infinity];
        return Math.hypot(lat - sortCenter[0], (lng - sortCenter[1]) * 0.812);
      };
    const list = source.filter((e) => {
      if (kind !== "all" && !(kind === "saved" ? liked.has(e.id) : e.kind === kind)) return false;
      if (!norm([e.name, e.place, e.addr].join(" ")).includes(norm(q))) return false;
      if (f.tags.length && !f.tags.some((k) => e.tags.includes(featureKeys[k]))) return false;
      return approval(e)[0] >= f.rating;
    });
    if (f.sort === 1) list.sort((a, b) => approval(b)[0] - approval(a)[0] || approval(b)[1] - approval(a)[1]);
    if (f.sort === 2) list.sort((a, b) => approval(b)[1] - approval(a)[1]);
    if (f.sort === 3) list.sort((a, b) => (price(a) ?? Infinity) - (price(b) ?? Infinity));
    if (f.sort === 4) list.sort((a, b) => distance(a) - distance(b));
    return list;
  }
  function cafeButton() {
    return ib(
      "filter",
      "فیلتر کافه و رستوران" + (cafeChanged(cafeFilter) ? "، فعال" : ""),
      "cafeFilter",
      "circle cafeFilter" + (cafeChanged(cafeFilter) ? " on" : ""),
    );
  }
  function openCafeFilters() {
    draft = { ...cafeFilter, tags: [...cafeFilter.tags] };
    const options = (key, names) =>
      names.map((n, i) => `<button type="button" data-do="${key}:${i}">${n}</button>`).join("");
    openDialog(
      "فیلتر کافه و رستوران",
      `<div id="cafeOptions">
<h3>ویژگی‌ها</h3><div class="choices">${options("tag", Object.values(features))}</div>
 <h3>مرتب‌سازی</h3><div class="choices">${options("placeSort", sorts.slice(0, current === "map" || draft.sort === 4 ? 5 : 4))}</div>
 <h3>حداقل رضایت</h3><div class="choices rates">${[100, 90, 80, 70, 50].map((n) => `<button type="button" data-do="score:${n}">${fa(n)}٪ ${ico("reviewStar", 13)}</button>`).join("")}</div>
 <div class="actions"><button class="primary" data-do="useCafe"></button><button class="secondary" data-do="resetCafe">پاک کردن</button></div></div>`,
    );
    syncCafeOptions();
  }
  function syncCafeOptions() {
    const f = draft;
    $$("#cafeOptions .choices button").forEach((b) => {
      const [key, i] = b.dataset.do.split(":");
      b.setAttribute(
        "aria-pressed",
        key === "tag" ? f.tags.includes(+i) : key === "placeSort" ? f.sort === +i : f.rating === +i,
      );
    });
    const count = current === "map" ? mapItems(f).length : cafeResults(f, placeQuery, mode).length;
    $("#cafeOptions .primary").textContent = "اعمال " + (count ? "(" + fa(count) + " مکان)" : "(بدون نتیجه)");
  }
  function applyCafe(f) {
    cafeFilter = f;
    closeDialog();
    if (current === "map") {
      mapPick = "";
      refreshMap(true);
    } else cafeList();
    const b = $(".cafeFilter");
    if (b) {
      b.classList.toggle("on", cafeChanged(f));
      b.setAttribute("aria-label", "فیلتر کافه و رستوران" + (cafeChanged(f) ? "، فعال" : ""));
    }
  }
  // The event layer uses the catalogue's programme sections, independently of the venue filters.
  const eventTypes = ["live", "play", "hands", "show", "club", "city"];
  const categoryIcons = ["music", "brush", "film", "book", "sport", "cafe", "dice", "map"];
  const priceChoices = [
    ["", "همهٔ قیمت‌ها"],
    ["paid", "پولی"],
    ["unknown", "قیمت اعلام نشده"],
    ["range", "بازهٔ دلخواه"],
  ];
  const mappedEvents = order.filter((e) => !e.venue && e.city === "تهران" && geo(e));
  const mappedCategories = cats.map((_, i) => i).filter((i) => mappedEvents.some((e) => e.cats.includes(i)));
  const cleanEventFilter = () => ({ from: null, to: null, cat: -1, price: "", min: null, max: null, kind: "" });
  let eventFilter = cleanEventFilter();
  function eventFilterCount(f) {
    return [f.from !== null, f.cat !== -1, f.price, f.kind].filter(Boolean).length;
  }
  function matchTicketPrice(value, f) {
    if (!f.price) return true;
    const known = Number.isFinite(value);
    if (f.price === "unknown") return !known;
    if (!known) return false;
    if (f.price === "paid") return value > 0;
    return (f.min === null || value >= f.min) && (f.max === null || value <= f.max);
  }
  function eventMapResults(f) {
    const search = norm(mapQuery);
    return mappedEvents.filter((e) => {
      if (f.cat !== -1 && !e.cats.includes(f.cat)) return false;
      if (f.kind && e.kind !== f.kind) return false;
      if (!matchTicketPrice(e.priceToman, f)) return false;
      if (f.from !== null && !calendar.occurs(e, f.from, f.to ?? f.from)) return false;
      return !search || norm([e.name, e.full, e.addr, e.place].join(" ")).includes(search);
    });
  }
  function mapItems(f = cafeFilter) {
    if (mapMode === "places")
      return cafeResults(f, mapQuery, mode, ordered(sections.cafes[1])).filter((e) => e.map && geo(e));
    return eventMapResults(eventFilter);
  }
  function eventFilterLabel() {
    const count = eventFilterCount(eventFilter);
    return "فیلتر رویدادها" + (count ? "، " + fa(count) + " فیلتر فعال" : "");
  }
  function eventFilterButton() {
    return ib(
      "filter",
      eventFilterLabel(),
      "eventFilter",
      "circle eventFilter" + (eventFilterCount(eventFilter) ? " on" : ""),
    );
  }
  function applyEventFilters(f) {
    eventFilter = { ...f, to: f.to ?? f.from };
    if (sheet.open) closeDialog();
    const button = $(".mapSearch .eventFilter");
    button.classList.toggle("on", !!eventFilterCount(f));
    button.title = eventFilterLabel();
    button.setAttribute("aria-label", button.title);
    refreshMap(true);
  }
  const mapMonths = calendar.months;
  const monthOf = (n) => mapMonths.findIndex((m) => n >= m.first && n < m.first + m.length);
  function rangeLabel({ from, to }) {
    if (from === null) return "همهٔ تاریخ‌ها";
    return calendar.label(from) + (to !== null && to !== from ? " تا " + calendar.label(to) : "");
  }
  function chooseMapDay({ from, to }, n) {
    if (from === null || to !== null) return { from: n, to: null };
    return { from: Math.min(from, n), to: Math.max(from, n) };
  }
  function monthGrid(index, { from, to }) {
    const { name, first, length } = mapMonths[index],
      offset = (calendar.dayOfWeek(first) + 1) % 7;
    const nav = (step, label, icon) =>
      `<button type="button" data-do="eventMonth:${step}" aria-label="${label}" ${mapMonths[index + step] ? "" : "disabled"}>${ico(icon, 18)}</button>`;
    return `<div class="eventMonth">${nav(-1, "ماه قبل", "right")}<strong aria-live="polite">${name}</strong>${nav(1, "ماه بعد", "left")}</div>
 <div class="monthGrid">${["ش", "ی", "د", "س", "چ", "پ", "ج"].map((d) => `<span aria-hidden="true">${d}</span>`).join("")}
 ${Array.from({ length }, (_, i) => {
   const n = first + i,
     label = fa(i + 1),
     edge = n === from || n === to;
   const between = to !== null && n > from && n < to;
   return `<button type="button" ${n < calendar.today ? "disabled" : ""} data-do="eventDay:${n}" aria-label="${label} ${name}" aria-pressed="${edge || between}" ${i ? "" : `style="grid-column:${offset + 1}"`} class="${between ? "between" : ""}">${label}</button>`;
 }).join("")}</div>
 <div class="dateTip"><span>${from === null ? "یک روز یا بازه انتخاب کن" : to === null ? "برای بازه، روز پایان را بزن" : "برای تغییر، روز شروع را بزن"}</span><button type="button" class="eventLink" data-do="clearDates">همهٔ تاریخ‌ها</button></div>`;
  }
  function readTomans(raw) {
    const digits = en(raw)
      .replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 1632)
      .replace(/[٬,\s]/g, "");
    return !digits ? null : /^\d{1,12}$/.test(digits) ? Number(digits) : NaN;
  }
  function eventPriceError(f) {
    if (f.price !== "range") return "";
    if ([f.min, f.max].some(Number.isNaN)) return "قیمت را به عدد وارد کن.";
    if (f.min === null && f.max === null) return "حداقل یا حداکثر قیمت را وارد کن.";
    return f.min !== null && f.max !== null && f.max < f.min ? "حداکثر قیمت از حداقل کمتر است." : "";
  }
  function eventCategoryRows(selected) {
    return [-1, ...mappedCategories]
      .map(
        (i) => `<label class="eventCategory">
  <input type="radio" name="category" value="${i}" ${selected === i ? "checked" : ""}>
  ${ico(i === -1 ? "bolt" : categoryIcons[i], 19)}${i === -1 ? "همهٔ دسته‌ها" : cats[i]}
  <span>${ico("tick", 18)}</span></label>`,
      )
      .join("");
  }
  let eventDraft, calendarMonth;
  function openEventFilters(f = eventFilter) {
    eventDraft = { ...f };
    calendarMonth = monthOf(f.from ?? calendar.today);
    const budget = (name, label) =>
      `<label class="field">${label}<input name="${name}" inputmode="numeric" autocomplete="off" placeholder="${name === "min" ? "۰" : "بدون سقف"}" aria-describedby="ticketError" value="${f[name]?.toLocaleString("fa-IR") ?? ""}"></label>`;
    openDialog(
      "فیلتر رویدادها",
      `<form id="eventOptions">
  <div class="eventFields">
   <div>
    <div class="eventHeading"><span id="datesTitle">تاریخ</span></div>
    <button type="button" class="dateRange" data-do="eventDates" aria-expanded="false" aria-controls="eventCalendar" aria-labelledby="datesTitle dateSummary"><span id="dateSummary"></span>${ico("calendar", 21)}</button>
    <div id="eventCalendar" hidden></div>
   </div>
   <div>
    <div class="eventHeading"><span id="categoriesTitle">دسته‌بندی</span><button type="button" data-do="moreCategories" class="eventLink" aria-expanded="false" aria-controls="mapCategories">مشاهدهٔ همه</button></div>
    <div id="mapCategories" role="radiogroup" aria-labelledby="categoriesTitle">${eventCategoryRows(f.cat)}</div>
   </div>
   <div class="ticketFilter">
    ${selectField("قیمت", "price", priceChoices, f.price)}
    <button type="button" data-do="customPrice" class="eventLink" aria-controls="ticketRange"></button>
    <div id="ticketRange" hidden>${budget("min", "حداقل (تومان)")}${budget("max", "حداکثر (تومان)")}<p id="ticketError" role="alert"></p></div>
   </div>
   ${selectField("نوع رویداد", "kind", [["", "همهٔ انواع"], ...eventTypes.map((k) => [k, sections[k][0]])], f.kind)}
  </div>
  <div class="eventApply"><button type="submit" class="primary" aria-live="polite"></button></div>
 </form>`,
    );
    $(".sheetHead").insertAdjacentHTML(
      "beforeend",
      '<button type="button" class="eventLink" data-do="resetEvents">پاک کردن</button>',
    );
    syncEventOptions();
  }
  function syncEventOptions(revealBudget = false) {
    const form = $("#eventOptions"),
      controls = form.elements,
      f = eventDraft;
    f.cat = Number(controls.category.value);
    f.kind = controls.kind.value;
    f.price = controls.price.value;
    const custom = f.price === "range";
    f.min = custom ? readTomans(controls.min.value) : null;
    f.max = custom ? readTomans(controls.max.value) : null;
    $("#ticketRange").hidden = !custom;
    $('[data-do="customPrice"]').textContent = custom ? "حذف بازه" : "انتخاب بازه";
    $('[data-do="customPrice"]').setAttribute("aria-expanded", custom);
    $("#dateSummary").textContent = rangeLabel(f);
    $('[data-do="resetEvents"]').hidden = !eventFilterCount(f);
    const error = eventPriceError(f),
      button = $("#eventOptions .primary");
    $("#ticketError").textContent = error;
    button.disabled = !!error;
    const count = error ? null : eventMapResults(f).length;
    button.textContent = error
      ? "اعمال فیلترها"
      : count
        ? "اعمال فیلترها (" + fa(count) + " رویداد)"
        : "اعمال فیلترها (بدون نتیجه)";
    if (custom && revealBudget) $("#ticketRange").scrollIntoView({ block: "nearest" });
  }
  function showEventCalendar(open, focus) {
    const trigger = $('[data-do="eventDates"]'),
      cal = $("#eventCalendar");
    trigger.setAttribute("aria-expanded", open);
    cal.hidden = !open;
    if (!open) {
      trigger.focus({ preventScroll: true });
      return;
    }
    cal.innerHTML = monthGrid(calendarMonth, eventDraft);
    const target = focus && cal.querySelector('[data-do="' + focus + '"]:enabled');
    (
      target ||
      cal.querySelector("button[aria-pressed=true]") ||
      cal.querySelector("button[aria-pressed]:enabled")
    ).focus({ preventScroll: true });
    cal.scrollIntoView({ block: "nearest" });
  }
  function project([lat, lon]) {
    return [(312 + (lon - 51.395) * 3950) / 850, (333 - (lat - 35.711) * 4870) / 486];
  }
  function mapPoints(rows, w, h) {
    const points = [];
    for (const e of rows) {
      const [u, v] = project(geo(e));
      // Off-sheet locations use directional edge markers, never invented street positions.
      const edge = v < 0 ? "شمال" : u < 0 ? "غرب" : v > 1 ? "جنوب" : u > 1 ? "شرق" : "";
      const x = Math.min(w - 52, Math.max(52, u * w)),
        y = Math.min(h - 20, Math.max(174, v * h));
      const overlaps = (a, b) => points.find((p) => Math.abs(p.x - a) < 73 && Math.abs(p.y - b) < (e.venue ? 80 : 88));
      let p = overlaps(x, y);
      if (p && !e.venue) {
        // A mixed group no longer lies in a single direction outside the map.
        if (p.edge !== edge) p.edge = "";
        p.items.push(e);
        continue;
      }
      let dx = 0,
        dy = 0;
      if (p) {
        // Keep independent venue photos tappable and connect offset pins to their anchors.
        outer: for (let d = 8; d < 300; d += 8)
          for (const [i, j] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
            [1, 1],
            [-1, 1],
            [1, -1],
            [-1, -1],
          ]) {
            if (
              x + i * d < 48 ||
              x + i * d > w - 48 ||
              y + j * d < 160 ||
              y + j * d > h - 8 ||
              overlaps(x + i * d, y + j * d)
            )
              continue;
            dx = i * d;
            dy = j * d;
            break outer;
          }
      }
      points.push({ x: x + dx, y: y + dy, dx, dy, edge, items: [e] });
    }
    return points;
  }
  function mapPage() {
    const places = mapMode === "places",
      hint = places
        ? { saved: "جست‌وجو در ذخیره‌شده‌ها…", کافه: "نام کافه یا محله…", رستوران: "نام رستوران یا محله…" }[mode] ||
          "نام کافه، رستوران یا محله…"
        : "نام رویداد یا محله…";
    const credit = '<a class="credit" href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>';
    const results = places
      ? '<div id="near" aria-live="polite"></div>' + credit
      : `<div class="eventDock"><section id="near" aria-label="رویدادهای روی نقشه"></section><span class="mapStatus" role="status"></span>${credit}</div>`;
    return (
      titleBar("نقشهٔ تهران") +
      `<div class="map-tools layers"><div class="chips"><button aria-pressed="${!places}" data-do="layer:events">رویدادها</button><button aria-pressed="${places}" data-do="layer:places">کافه و رستوران</button></div><a href="${serviceOrigin}/map${places ? "?layer=places" : ""}" class="see">نقشهٔ کامل ${ico("left", 14)}</a></div>
 <div class="mapPanel${places ? "" : " eventMap"}">
 <div id="surface" tabindex="0" aria-label="نقشهٔ تهران"><div class="map-art" style="--zoom:${mapZoom};background-image:url('assets/tehran-map-${dark ? "dark" : "light"}.webp')"><div id="mapPins"></div></div></div>
 <div class="mapSearch"><label class="searchbox">${ico("search", 20)}<input type="search" id="mapQ" aria-label="جست‌وجو روی نقشه" autocomplete="off" placeholder="${hint}" value="${esc(mapQuery)}"></label>${places ? cafeButton() : eventFilterButton()}${ib("target", "مرکز نقشه", "recenter")}</div>
 <div class="zoom">${ib("plus", "بزرگ‌نمایی", "zoom:1")}${ib("minus", "کوچک‌نمایی", "zoom:-1")}</div>
 ${results}</div>
 <p class="mapNote">نقشه تقریبی است. مسیر دقیق را در جزئیات ببین.</p>`
    );
  }
  function pinMarkup(p) {
    const active = p.items.some((e) => e.id === mapPick),
      e = active ? catalog[mapPick] : p.items[0];
    const n = p.items.length,
      badge = e.venue && e.rate ? fa(approval(e)[0]) + "٪" : n > 1 ? fa(n) : "";
    const label =
      e.name +
      (e.venue && e.rate ? "، " + e.rate : "") +
      (n > 1 ? "، " + fa(n) + " رویداد" : "") +
      (p.edge ? "، " + p.edge + " محدوده" : "");
    const leader =
      p.dx || p.dy
        ? `<i style="width:${Math.hypot(p.dx, p.dy)}px;transform:rotate(${Math.atan2(-p.dy, -p.dx)}rad)"></i>`
        : "";
    return `<button class="pin ${e.venue ? "loc" : "posterPin"}" style="left:${p.x}px;top:${p.y}px" data-do="pin:${p.items[0].id}" aria-label="${esc(label)}" aria-pressed="${active}" title="${esc(label)}">${leader}<img src="${esc(e.thumbSrc || e.src)}" alt="" draggable="false"${Poster.crop(e, false)}>${badge ? `<b>${badge}</b>` : ""}${p.edge ? `<em>${{ غرب: "←", شمال: "↑", جنوب: "↓", شرق: "→" }[p.edge]} ${p.edge}</em>` : ""}</button>`;
  }
  function venueMapCard(e, p) {
    const count = mapRows.length,
      index = mapRows.indexOf(e);
    const meta = [e.kind, e.place, features[e.tags.find((tag) => features[tag])]];
    const pager =
      count > 1
        ? `<div class="mapPager">${ib("right", "قبلی", "stepMap:-1")}<span>${fa(index + 1)} از ${fa(count)}</span>${ib("left", "بعدی", "stepMap:1")}</div>`
        : "";
    const fact = `${ico("reviewStar", 17)}${esc(e.rate)}`;
    return `<article class="mapCard"><div class="mapHead"><a href="${eventLink(e.link)}" class="mapPhoto" data-do="detail:${e.id}"><img src="${esc(e.src)}" alt="${esc(e.name)}"></a><div><h2>${esc(e.name)}</h2><p title="${esc(e.addr)}">${esc(e.addr)}</p></div>${likeButton(e)}</div>
 <div class="mapTags">${meta
   .filter(Boolean)
   .map((a) => `<span>${esc(a)}</span>`)
   .join("")}${p.edge ? `<span>${p.edge} محدوده</span>` : ""}</div>
 <div class="mapFacts"><span>${fact}</span>${pager}</div>
 <a href="${eventLink(e.link)}" class="primary" data-do="detail:${e.id}">اطلاعات بیشتر</a></article>`;
  }
  function eventMapRow(e, index) {
    const name = esc(e.full || e.name),
      place = e.place || e.addr || e.city;
    const label = esc([e.full || e.name, e.date, e.time, place].filter(Boolean).join("، "));
    return `<li class="mapEventRow">
  <a href="${eventLink(e.link)}" class="mapEventInfo" data-do="detail:${e.id}" aria-label="${label}">
   <span class="mapEventPoster"><img src="${esc(e.thumbSrc || e.src)}" alt="" loading="${index < 2 ? "eager" : "lazy"}"${Poster.crop(e)}>${dateBadge(e.date)}</span>
   <strong title="${name}">${esc(e.name)}</strong>
   <span class="mapEventPlace" title="${esc(e.addr || place)}">${ico("pinSolid", 16)}<span>${esc(place)}</span></span>
  </a>
  <a class="mapJoin" href="${eventLink(e.link)}" aria-label="شرکت در ${name}، باز کردن صفحهٔ رویداد">شرکت</a>
 </li>`;
  }
  // The selected poster leads its group. Keep neighboring pins together as the list scrolls.
  function eventsFromPin(p, e) {
    const distance = (q) => Math.hypot(q.x - p.x, q.y - p.y);
    const other = clusters.filter((q) => q !== p).sort((a, b) => distance(a) - distance(b));
    return [e, ...p.items.filter((item) => item.id !== e.id), ...other.flatMap((q) => q.items)];
  }
  function eventMapSheet(rows) {
    return `<div class="mapEventSheet">
  <button type="button" class="mapGrip" aria-expanded="true" aria-controls="mapEvents" aria-label="فهرست رویدادها"></button>
  <div class="mapEventBody"><ol id="mapEvents" aria-label="${fa(rows.length)} رویداد" tabindex="0">${rows.map(eventMapRow).join("")}</ol></div>
 </div>`;
  }
  function connectEventSheet(rows) {
    const list = $("#mapEvents"),
      grip = $(".mapGrip"),
      body = list.parentElement;
    let drag = null,
      scrollTimer,
      skipClick = false;
    function expand(open) {
      grip.setAttribute("aria-expanded", open);
      body.inert = !open;
      body.style.removeProperty("height");
      body.classList.remove("dragging");
      const point = activePoint();
      if (point) focusMap(point, true);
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
      if (!list.isConnected || body.inert || sheet.open || rows.length < 2) return;
      const stride = list.children[1].getBoundingClientRect().top - list.children[0].getBoundingClientRect().top;
      const e = rows[Math.round(list.scrollTop / stride)];
      if (e && e.id !== mapPick) selectPin(e.id, { fromList: true });
    };
    if ("onscrollend" in list) list.onscrollend = settle;
    else
      list.onscroll = () => {
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(settle, 150);
      };
  }
  function activePoint() {
    return clusters.find((p) => p.items.some((e) => e.id === mapPick));
  }
  function selectPin(id, { animate = true, fromList = false } = {}) {
    mapPick = id;
    const p = activePoint(),
      e = catalog[id];
    if (!p || !e) return;
    for (const [i, b] of $$("#mapPins .pin").entries()) {
      const match = clusters[i] === p;
      b.setAttribute("aria-pressed", match);
      const group = clusters[i];
      if (group.items.length > 1) {
        const cover = match ? e : group.items[0];
        const photo = b.querySelector("img"),
          src = cover.thumbSrc || cover.src;
        if (photo.getAttribute("src") !== src) photo.src = src;
        photo.style.cssText = Poster.cropCss(cover, false);
        b.title =
          cover.name + "، " + fa(group.items.length) + " رویداد" + (group.edge ? "، " + group.edge + " محدوده" : "");
        b.setAttribute("aria-label", b.title);
      }
    }
    if (e.venue) {
      $("#near").innerHTML = venueMapCard(e, p);
      if (animate) MotionUI.enter($(".mapCard"), 12, MotionUI.ms.move);
    } else if (!fromList) {
      const rows = eventsFromPin(p, e);
      $("#near").innerHTML = eventMapSheet(rows);
      $(".mapStatus").textContent = fa(rows.length) + " رویداد، " + e.name;
      connectEventSheet(rows);
      if (animate) MotionUI.enter($("#mapEvents"), 8, MotionUI.ms.card);
    }
    focusMap(p, animate);
  }
  function focusMap(p, animate) {
    const s = $("#surface"),
      art = $(".map-art"),
      card = $("#near");
    const side = s.clientWidth >= 820;
    const grip = card.querySelector(".mapGrip");
    const height = grip
      ? grip.offsetHeight + (grip.getAttribute("aria-expanded") === "true" ? $("#mapEvents").offsetHeight : 0)
      : card.offsetHeight;
    const offsetX = side ? card.offsetWidth / 2 : 0,
      offsetY = side ? 0 : height / 2;
    const room = s.clientHeight - (side ? 0 : height) - 24;
    // Keep the whole local group in view while moving between its photos.
    const ring = $(".mapRing"),
      rx = ring.offsetLeft,
      ry = ring.offsetTop;
    const lift =
      mapMode === "places" &&
      room >= 230 &&
      Math.abs(p.x - rx) < s.clientWidth * 0.33 &&
      Math.abs(p.y - ry) < room * 0.34;
    const shift = lift ? p.x - rx : 0;
    const left = art.offsetLeft + p.x - s.clientWidth / 2 + offsetX - shift;
    const pinOffset = grip && !side ? Math.min(74, (s.clientHeight - height) / 2 - 3) : 54;
    const top = art.offsetTop + (lift ? ry - (room < 310 ? 16 : 26) : p.y - pinOffset) - s.clientHeight / 2 + offsetY;
    if (panFrame) cancelAnimationFrame(panFrame);
    const x = s.scrollLeft,
      y = s.scrollTop,
      start = performance.now();
    if (Math.abs(x - left) + Math.abs(y - top) < 1) return;
    if (!animate || MotionUI.off()) {
      s.scrollTo(left, top);
      return;
    }
    const tick = (now) => {
      if (!s.isConnected) return;
      if (MotionUI.off()) {
        s.scrollTo(left, top);
        return;
      }
      const t = Math.min(1, Math.max(0, (now - start) / MotionUI.ms.move)),
        k = t * t * (3 - 2 * t);
      s.scrollTo(x + (left - x) * k, y + (top - y) * k);
      if (t < 1) panFrame = requestAnimationFrame(tick);
    };
    panFrame = requestAnimationFrame(tick);
  }
  function mapCenter() {
    const s = $("#surface"),
      art = $(".map-art");
    const side = s.clientWidth >= 820;
    const u =
      (s.scrollLeft + (s.clientWidth - (side ? $("#near").offsetWidth : 0)) / 2 - art.offsetLeft) / art.offsetWidth;
    const v =
      (s.scrollTop + (s.clientHeight - (side ? 0 : $("#near").offsetHeight)) / 2 + 25 - art.offsetTop) /
      art.offsetHeight;
    return [35.711 - (486 * v - 333) / 4870, 51.395 + (850 * u - 312) / 3950];
  }
  function refreshMap(animate = false) {
    const art = $(".map-art");
    if (!art) return;
    cancelAnimationFrame(panFrame);
    art.style.setProperty("--zoom", mapZoom);
    mapRows = mapItems();
    clusters = mapPoints(mapRows, art.offsetWidth, art.offsetHeight);
    if (!activePoint()) mapPick = mapRows[0]?.id || "";
    const [u, v] = project([35.7122, 51.4114]);
    $("#mapPins").innerHTML =
      `<div class="mapRing" style="left:${u * 100}%;top:${v * 100}%"></div>` + clusters.map(pinMarkup).join("");
    $('[data-do="zoom:-1"]').disabled = mapZoom <= 0.7;
    $('[data-do="zoom:1"]').disabled = mapZoom >= 3;
    if (mapPick) selectPin(mapPick, { animate });
    else {
      if (mapMode === "events") $(".mapStatus").textContent = "";
      const clear =
        mapMode === "places" || (eventFilterCount(eventFilter) && mapQuery)
          ? "پاک کردن جست‌وجو و فیلتر"
          : mapQuery
            ? "پاک کردن جست‌وجو"
            : "پاک کردن فیلترها";
      $("#near").innerHTML =
        `<div class="mapNone" role="status">موردی پیدا نشد<button class="secondary" data-do="clearMap">${clear}</button></div>`;
    }
  }
  function mountMap() {
    const s = $("#surface");
    let drag = null;
    const stop = () => cancelAnimationFrame(panFrame);
    s.onwheel = stop;
    s.onpointerdown = (e) => {
      stop();
      if (e.pointerType === "mouse" && e.button === 0)
        drag = { x: e.clientX, y: e.clientY, l: s.scrollLeft, t: s.scrollTop };
    };
    s.onpointermove = (e) => {
      if (!drag) return;
      const x = e.clientX - drag.x,
        y = e.clientY - drag.y;
      if (!s.hasPointerCapture(e.pointerId) && Math.hypot(x, y) < 5) return;
      s.setPointerCapture(e.pointerId);
      s.scrollTo(drag.l - x, drag.t - y);
    };
    s.onpointerup = s.onpointercancel = s.onlostpointercapture = () => (drag = null);
    refreshMap();
    mapSize = s.clientWidth;
    mapHeight = s.clientHeight;
  }
  let shownPage;
  function render(toTop = true) {
    if (shownPage && current !== "browse") {
      const route = current === "map" ? "?map=" + mapMode : current === "home" ? "" : "?page=" + current;
      history.replaceState(null, "", "/" + route);
    }

    const moved = shownPage && current !== shownPage;
    shownPage = current;
    MotionUI.cancelFade();
    closeDialog();
    theme();
    renderHeader();
    navBar();
    main.innerHTML = { home, cafe: cafePage, date: datePage, map: mapPage, browse: browsePage }[current]();
    main.classList.toggle("discovery", current === "home" || current === "browse");
    if (current === "browse") showResults();
    if (current === "cafe") cafeList();
    if (current === "map") mountMap();
    if (toTop) window.scrollTo(0, 0);
    document.title = "هم‌قدم | " + (current === "browse" ? groupName(group) : pageTitles[current]);
    syncRails();
    if (moved && current !== "browse" && current !== "cafe") MotionUI.enter(main, 14, MotionUI.ms.page);
    MotionUI.observe();
  }
  let priorY = 0;
  function go(page) {
    placeQuery = "";
    mapQuery = "";
    mapOrigin = "home";
    if (page === "home") slide = 0;
    group = "";
    resetFilters();
    current = page;
    mode = "all";
    lastPage = page;
    render();
  }
  function back() {
    if ($("#planner")) {
      go("date");
      return;
    }
    if (current === "map" && mapOrigin === "cafe") {
      current = lastPage = "cafe";
      placeQuery = mapMode === "places" ? mapQuery : placeQuery;
      mapOrigin = "home";
      render();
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
    placeQuery = "";
    mode = "all";
    city = c;
    save("city", c);
    showWelcome = false;
    limit = pageSize;
    if (current === "map" || current === "date") go("home");
    else render();
  }
  document.addEventListener("click", (e) => {
    if (e.target.form?.id === "cityLookup" && e.target.type === "search") lookup(e.target.value);
    else if ($("#matches") && !e.target.closest("#cityLookup")) $("#matches").hidden = true;
    let btn = e.target.closest("[data-do]");
    if (!btn) return;
    let [a, k] = btn.dataset.do.split(":");
    if (a !== "detail" && a !== "close") MotionUI.cancelFade();
    const selector = {
      kind: "#main>.chips",
      layer: ".map-tools .chips",
    }[a];
    const start = selector && MotionUI.mark($(selector));
    if (current === "home" && a === "browse") priorY = scrollY;
    switch (a) {
      case "venueMap":
        mapMode = "places";
        mapPick = cafeChanged(cafeFilter) ? "" : "c1";
        mapOrigin = "cafe";
        mapQuery = placeQuery;
        current = lastPage = "map";
        render();
        break;
      case "cafeFilter":
        openCafeFilters();
        break;
      case "tag":
        draft.tags = draft.tags.includes(+k) ? draft.tags.filter((v) => v !== +k) : [...draft.tags, +k];
        syncCafeOptions();
        break;
      case "placeSort":
        draft.sort = +k;
        syncCafeOptions();
        break;
      case "score":
        draft.rating = draft.rating === +k ? 0 : +k;
        syncCafeOptions();
        break;
      case "resetCafe":
        draft = cleanCafe();
        syncCafeOptions();
        break;
      case "useCafe":
        if (draft.sort === 4 && current === "map") sortCenter = mapCenter();
        applyCafe(draft);
        break;
      case "clearCafe":
        applyCafe(cleanCafe());
        break;
      case "eventFilter":
        openEventFilters();
        break;
      case "resetEvents":
        openEventFilters(cleanEventFilter());
        break;
      case "moreCategories": {
        const expanded = $("#mapCategories").classList.toggle("expanded");
        btn.textContent = expanded ? "نمایش کمتر" : "مشاهدهٔ همه";
        btn.setAttribute("aria-expanded", expanded);
        break;
      }
      case "customPrice": {
        const fields = $("#eventOptions").elements;
        fields.price.value = fields.price.value === "range" ? "" : "range";
        syncEventOptions(true);
        if (fields.price.value === "range") fields.min.focus();
        break;
      }
      case "eventDates":
        showEventCalendar($("#eventCalendar").hidden);
        break;
      case "eventMonth":
        calendarMonth += Number(k);
        showEventCalendar(true, btn.dataset.do);
        break;
      case "eventDay": {
        Object.assign(eventDraft, chooseMapDay(eventDraft, Number(k)));
        syncEventOptions();
        showEventCalendar(eventDraft.to === null, btn.dataset.do);
        break;
      }
      case "clearDates":
        eventDraft.from = eventDraft.to = null;
        calendarMonth = monthOf(calendar.today);
        syncEventOptions();
        showEventCalendar(false);
        break;
      case "clearMap":
        mapQuery = "";
        $("#mapQ").value = "";
        if (mapMode === "places") {
          mode = "all";
          applyCafe(cleanCafe());
        } else applyEventFilters(cleanEventFilter());
        break;
      case "stepMap": {
        const i = mapRows.findIndex((item) => item.id === mapPick);
        selectPin(mapRows[(i + mapRows.length + Number(k)) % mapRows.length].id);
        $('#near [data-do="stepMap:' + k + '"]')?.focus({ preventScroll: true });
        break;
      }
      case "recenter":
        if (activePoint()) focusMap(activePoint(), true);
        else focusMap({ x: $(".map-art").offsetWidth / 2, y: $(".map-art").offsetHeight / 2 }, true);
        break;
      case "clearPlace":
        placeQuery = "";
        $("#placeQ").value = "";
        cafeList();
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
      case "contrast": {
        highContrast = !highContrast;
        save("contrast", highContrast);
        theme();
        profile();
        sheet.querySelector('[data-do="contrast"]').focus({ preventScroll: true });
        break;
      }
      case "theme": {
        dark = !dark;
        save("night", dark);
        theme();
        renderHeader();
        if (current === "map") render(false);
        if (sheet.open) profile();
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
        selectedDay = +k;
        limit = pageSize;
        showResults();
        $(`.dayStrip [data-do="day:${k}"]`).focus({ preventScroll: true });
        break;
      case "profile":
        profile();
        break;
      case "notices":
        notices();
        break;
      case "filters":
        filters();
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
      case "kind":
        mode = k;
        $$("#main>.chips button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.do === "kind:" + k));
        cafeList();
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
        save("v16.plans", plans);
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
      case "pin": {
        const p = clusters.find((v) => v.items[0].id === k);
        const index = p?.items.findIndex((item) => item.id === mapPick) ?? -1;
        selectPin(index < 0 ? k : p.items[(index + 1) % p.items.length].id);
        break;
      }
      case "zoom":
        mapZoom = Math.min(3, Math.max(0.7, Math.round((mapZoom + 0.3 * +k) * 10) / 10));
        refreshMap();
        break;
      case "layer":
        if (k === mapMode) break;
        if (mapMode === "places") placeQuery = mapQuery;
        mapMode = k;
        mapQuery = k === "places" ? placeQuery : "";
        mapPick = k === "places" ? (cafeChanged(cafeFilter) ? "" : "c1") : "";
        render(false);
        break;
    }
    if (selector) {
      const group = $(selector);
      MotionUI.fadeMark(group, start);
      if (!btn.isConnected) group?.querySelector("button[aria-pressed=true]")?.focus({ preventScroll: true });
    }
  });
  document.addEventListener("change", (e) => {
    if (e.target.id !== "sortBy") return;
    sort = e.target.value;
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
    if (e.target.form?.id === "eventOptions") {
      syncEventOptions(e.target.name === "price");
      return;
    }
    if (e.target.id === "q" || e.target.id === "placeQ") MotionUI.cancelFade();
    if (e.target.id === "placeQ") {
      placeQuery = e.target.value;
      cafeList();
      return;
    }
    if (e.target.id === "q") searchSuggestions(e.target.value);
  });
  document.addEventListener("keydown", (e) => {
    if (sheet.open) return;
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
    } else if (f.id === "eventOptions") {
      syncEventOptions();
      if (!eventPriceError(eventDraft)) applyEventFilters(eventDraft);
    } else if (f.id === "filters") {
      if (current !== "browse") {
        lastPage = current;
        priorY = scrollY;
        group = "search";
        current = "browse";
      }
      chooseTopic(q.cat);
      selectedDay = +q.day;
      filterPrice = q.price;
      filterRating = q.rating;
      filterTime = q.time;
      render();
    } else if (f.id === "planner") {
      let data = { ...q, i: f.dataset.idea, id: f.dataset.id },
        index = +f.dataset.edit;
      if (index < 0) plans.unshift(data);
      else plans[index] = data;
      let ok = save("v16.plans", plans);
      if (current === "date") render(false);
      lists();
      if (!ok)
        sheet.querySelector(".note").textContent =
          "مرورگر اجازهٔ ذخیرهٔ دائمی نداد. این قرار فقط تا زمان بستن صفحه می‌ماند.";
    }
  });
  MotionUI.drag(main, (step) => switchSlide(slide + step));
  window.addEventListener("resize", () => {
    syncRails();
    if (current !== "map") return;
    const surface = $("#surface");
    if (!surface) return;
    const changed = surface.clientWidth !== mapSize;
    if (mapMode === "events") {
      // The projected street image has a fixed width at each zoom. Keep list scroll and focus.
      if ((changed || surface.clientHeight !== mapHeight) && activePoint()) focusMap(activePoint(), false);
    } else if (changed) refreshMap();
    mapSize = surface.clientWidth;
    mapHeight = surface.clientHeight;
  });

  const initial = new URLSearchParams(location.search);
  const requested = initial.get("group");
  const page = initial.get("page");
  const idea = initial.get("idea");
  const layer = initial.get("map");
  if (["events", "places"].includes(layer)) {
    current = lastPage = "map";
    mapMode = layer;
    mapPick = layer === "places" ? "c1" : "";
  } else if (initial.has("q")) {
    current = "browse";
    group = "search";
    query = initial.get("q").slice(0, 160).trim();
  } else if (Object.hasOwn(sections, requested) || /^cat[0-7]$/.test(requested)) {
    current = "browse";
    group = requested;
  } else if (Object.hasOwn(pageTitles, page)) {
    current = lastPage = page;
  }
  if (page === "cities") showWelcome = true;
  if (page === "home") showWelcome = false;
  if (current === "browse") {
    const category = initial.get("category");
    if (topics.includes(category) && !inCategory()) chooseTopic(category);
    const day = Number(initial.get("day"));
    if (Number.isInteger(day) && day >= calendar.today && day < calendar.today + (group === "schedule" ? 14 : 60))
      selectedDay = day;
    if (["early", "late"].includes(initial.get("time"))) filterTime = initial.get("time");
    if (["paid", "unknown"].includes(initial.get("price"))) filterPrice = initial.get("price");
    if (["high", "new"].includes(initial.get("rating"))) filterRating = initial.get("rating");
    if (group !== "schedule" && ["recent", "price"].includes(initial.get("sort"))) sort = initial.get("sort");
    const pages = Number(initial.get("pages"));
    if (Number.isSafeInteger(pages) && pages > 1)
      limit = Math.min(pages, Math.ceil(order.length / pageSize)) * pageSize;
  }
  const startSearch = group === "search" && !query && !selectedCat && !selectedDay && !filterTime && !filterPrice && !filterRating;
  if (startSearch) {
    current = "home";
    group = "";
    resetFilters();
  }
  render();
  if (startSearch) openSearch();
  else if (/^[0-3]$/.test(idea)) plan(idea);

  // Drag the active glass highlight between destinations, with native taps as a fallback.
  let dragNav = null,
    skipTapUntil = 0;
  nav.addEventListener("pointerdown", (e) => {
    const btn = e.target.closest('button[aria-current="page"]');
    if (!btn || e.button !== 0) return;
    const lens = nav.querySelector(".lens").getBoundingClientRect(),
      r = nav.getBoundingClientRect();
    dragNav = {
      btn,
      start: e.clientX,
      offset: e.clientX - lens.left - lens.width / 2,
      w: lens.width,
      right: r.right - 7,
      p: e.pointerId,
      active: false,
    };
    btn.setPointerCapture(e.pointerId);
  });
  nav.addEventListener("pointermove", (e) => {
    let d = dragNav;
    if (!d || e.pointerId !== d.p || (!d.active && Math.abs(e.clientX - d.start) < 5)) return;
    d.active = true;
    nav.classList.add("dragging");
    const raw = d.right - e.clientX + d.offset - d.w / 2;
    const bound = Math.max(0, Math.min((tabs.length - 1) * d.w, raw));
    const distance = bound + (MotionUI.off() ? 0 : MotionUI.rubber(raw - bound, 12));
    nav.style.setProperty("--move", -distance + "px");
    d.index = Math.round(bound / d.w);
  });
  nav.addEventListener("pointerup", () => {
    let d = dragNav;
    dragNav = null;
    nav.classList.remove("dragging");
    if (!d?.active) return;
    skipTapUntil = performance.now() + 350;
    const next = nav.querySelectorAll("button")[d.index];
    if (next !== d.btn) next.click();
    else navBar();
  });
  nav.addEventListener("pointercancel", () => {
    dragNav = null;
    nav.classList.remove("dragging");
  });
  nav.addEventListener(
    "click",
    (e) => {
      if (performance.now() < skipTapUntil && e.detail) e.stopPropagation();
    },
    true,
  );
}
main.innerHTML = '<p class="note" role="status">در حال دریافت رویدادها…</p>';
start().catch((error) => {
  console.error("Cannot load discovery", error);
  main.innerHTML = `<div class="empty" role="alert"><h3>دریافت رویدادها ممکن نشد.</h3><button class="primary" id="retry">تلاش دوباره</button><a href="/events">صفحهٔ رویدادها</a></div>`;
  $("#retry").onclick = () => location.reload();
});
