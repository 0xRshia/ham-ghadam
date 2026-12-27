"use strict";

// The seven illustrated places correspond to venue profiles in /data/venues.json.
// Keep their local thumbnails and real catalog tags. The full catalog is at /cafes.
const illustratedVenues = {
  c4: {
    id: "c4",
    name: "کافه روبرو",
    full: "کافه روبرو",
    city: "تهران",
    venue: true,
    place: "تجریش",
    addr: "تهران، تجریش، خیابان ولیعصر، پلاک ۳۱۶۳",
    kind: "کافه",
    rate: "۱۰۰٪ پسند از ۷ نظر",
    map: "https://www.google.com/maps/search/?api=1&query=35.8066812%2C51.4273831",
    src: "assets/cafe4.webp",
    link: "/cafes/ChIJZ4BNYQAHjj8Rq6YWtMil6J4",
    cats: [5],
    tags: [
      "good_for_groups",
      "good_for_work_or_study",
      "outdoor_space_available",
      "parking_difficult",
      "power_outlets_available",
    ],
    priceLevel: 1,
  },
  c1: {
    id: "c1",
    name: "کافه سکوی ۹ و سه چهارم",
    full: "کافه سکوی ۹ و سه چهارم",
    city: "تهران",
    venue: true,
    place: "کریم‌خان",
    addr: "تهران، خیابان کریم‌خان زند، پلاک ۱۳۴، طبقهٔ همکف",
    kind: "کافه",
    rate: "۸۲٪ پسند از ۱۱ نظر",
    map: "https://www.google.com/maps/search/?api=1&query=35.715136%2C51.4197928",
    src: "assets/cafe1.webp",
    link: "/cafes/ChIJi3hYTh4Bjj8R530gp5hiLhg",
    cats: [5],
    tags: [
      "cozy",
      "good_for_board_games",
      "good_for_groups",
      "good_for_photography",
      "outdoor_space_available",
      "parking_difficult",
      "smoke_allowed",
    ],
    priceLevel: null,
  },
  c3: {
    id: "c3",
    name: "رستوران بنفشی",
    full: "رستوران بنفشی",
    city: "تهران",
    venue: true,
    place: "گاندی",
    addr: "استان تهران، تهران، خیابان گاندی",
    kind: "رستوران",
    rate: "۱۰۰٪ پسند از ۸ نظر",
    map: "https://www.google.com/maps/search/?api=1&query=35.7488572%2C51.4125753",
    src: "assets/cafe3.webp",
    link: "/cafes/ChIJHdfi8BoHjj8RFUIN5pyJx4Y",
    cats: [5],
    tags: [],
    priceLevel: null,
  },
  c0: {
    id: "c0",
    name: "خانه ۱۳۰۷",
    full: "خانه ۱۳۰۷",
    city: "تهران",
    venue: true,
    place: "کوچهٔ شیرین",
    addr: "تهران، خیابان پورموسی، کوچهٔ شیرین، پلاک ۲۱",
    kind: "کافه",
    rate: "۷۹٪ پسند از ۱۴ نظر",
    map: "https://www.google.com/maps/search/?api=1&query=35.704114%2C51.41319499999999",
    src: "assets/cafe0.webp",
    link: "/cafes/ChIJc4giNwABjj8RB0YiPIES7Xw",
    cats: [5],
    tags: ["good_for_groups", "good_for_photography", "parking_difficult", "spacious"],
    priceLevel: 3,
  },
  c2: {
    id: "c2",
    name: "کافه کای",
    full: "کافه کای",
    city: "تهران",
    venue: true,
    place: "پایدار فرد",
    addr: "استان تهران، تهران، خیابان پایدار فرد",
    kind: "کافه",
    rate: "۷۳٪ پسند از ۱۱ نظر",
    map: "https://www.google.com/maps/search/?api=1&query=35.7666195%2C51.4607427",
    src: "assets/cafe2.webp",
    link: "/cafes/ChIJHeWANAAFjj8Rt0Ybz9aXEy8",
    cats: [5],
    tags: ["cozy", "good_for_groups", "outdoor_space_available", "parking_difficult", "smoke_allowed", "spacious"],
    priceLevel: 2,
  },
  c5: {
    id: "c5",
    name: "کافه بیستروپاپ",
    full: "کافه بیستروپاپ",
    city: "تهران",
    venue: true,
    place: "خیابان افشار",
    addr: "استان تهران، تهران، منطقه ۶، خیابان افشار",
    kind: "کافه",
    rate: "۱۰۰٪ پسند از ۷ نظر",
    map: "https://www.google.com/maps/search/?api=1&query=35.7046924%2C51.4167626",
    src: "assets/cafe5.webp",
    link: "/cafes/ChIJa3ewNnEBjj8RNm9W78DZz1E",
    cats: [5],
    tags: [
      "cozy",
      "good_for_board_games",
      "good_for_groups",
      "good_for_work_or_study",
      "outdoor_space_available",
      "parking_difficult",
    ],
    priceLevel: null,
  },
  c7: {
    id: "c7",
    name: "کافه جاز",
    full: "کافه جاز",
    city: "تهران",
    venue: true,
    place: "بزرگمهر",
    addr: "تهران، خیابان بزرگمهر، پلاک ۲۰",
    kind: "کافه",
    rate: "۵۵٪ پسند از ۱۱ نظر",
    map: "https://www.google.com/maps/search/?api=1&query=35.7036078%2C51.4019419",
    src: "assets/cafe7.webp",
    link: "/cafes/ChIJwxYW_5oBjj8RwZSGMHl7kv8",
    cats: [5],
    tags: [
      "cozy",
      "good_for_groups",
      "good_for_photography",
      "parking_difficult",
      "power_outlets_available",
      "smoke_allowed",
      "spacious",
    ],
    priceLevel: 3,
  },
};

// Numeric days on a continuous Tehran timeline work across Persian New Year.
// Month lengths and labels are derived from Intl, including leap years.
function tehranCalendar(now) {
  const dayMs = 86400000;
  const offset = 210 * 60000;
  const dayOf = (ms) => (Number.isFinite(ms) ? Math.floor((ms + offset) / dayMs) : null);
  const today = dayOf(now);
  const dayOfWeek = (day) => (day + 4) % 7;
  const dateFormat = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  });
  const timeFormat = new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const cache = new Map();
  function parts(day) {
    if (!cache.has(day)) {
      cache.set(day, Object.fromEntries(dateFormat.formatToParts(day * dayMs).map((p) => [p.type, p.value])));
    }
    return cache.get(day);
  }
  const short = (day) => parts(day).day + " " + parts(day).month;
  const label = (day) => short(day) + " " + parts(day).year;
  const months = [];
  let first = today - Number(en(parts(today).day)) + 1;
  for (let i = 0; i < 13; i++) {
    const { month, year } = parts(first);
    let end = first + 29;
    while (parts(end).month === month) end++;
    months.push({ first, length: end - first, name: month + " " + year });
    first = end;
  }
  function nextOccurrence(item, from, to) {
    if (item.venue || (!item.first && !item.last && !item.weekdays.length)) return null;
    const end = Math.min(to, item.last ?? to);
    for (let day = Math.max(from, item.first ?? from); day <= end; day++) {
      const dow = dayOfWeek(day);
      if (item.dates.length && !item.dates.includes(day)) continue;
      if (item.weekdays.length && !item.weekdays.includes(dow)) continue;
      if (item.excluded.includes(dow)) continue;
      if (
        item.manual &&
        !item.sessions.some(
          (s) =>
            (!s.weekdays.length || s.weekdays.includes(dow)) &&
            s.start != null &&
            s.end != null &&
            day * dayMs - offset + s.end * 60000 > now,
        )
      )
        continue;
      return day;
    }
    return null;
  }
  const occurs = (item, from, to = from) => nextOccurrence(item, from, to) !== null;
  return {
    today,
    dayOf,
    dayOfWeek,
    parts,
    short,
    label,
    months,
    occurs,
    nextOccurrence,
    time: (ms) => timeFormat.format(ms),
  };
}

function toLiveEvent(row, calendar) {
  if (
    !row ||
    typeof row.id !== "string" ||
    !/^[\w-]{5,120}$/.test(row.id) ||
    typeof row.title !== "string" ||
    !row.title.trim() ||
    !row.published
  )
    return;
  const sampleArt = row.sample && window.location?.origin === "https://stage.hmghadam.app" &&
    row.id.startsWith("temp-discovery-202612-") && /^\/webapp-v16\/assets\/(?:type[0-7]|workshop|idea1)\.webp$/.test(row.image)
      ? row.image
      : null;
  if (row.sample && !sampleArt) return;
  const { title, category } = row;
  const schedule = row.schedule || {};
  const dates = (schedule.dates || [])
    .map(calendar.dayOf)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const first = dates[0] ?? calendar.dayOf(schedule.range_start ?? row.starts_at);
  const last = dates.at(-1) ?? calendar.dayOf(row.schedule ? schedule.range_end : row.ends_at);
  if (last !== null && last < calendar.today) return;
  const kind = /کارگاه|ورکشاپ|آموزش/.test(title)
    ? "hands"
    : /نمایشگاه|گالری/.test(title)
      ? "show"
      : /تئاتر|تآتر|تاتر|نمایش |فیلم|سینما/.test(title)
        ? "play"
        : /گردش|پیاده‌روی|شهرگردی/.test(title)
          ? "city"
          : /دورهمی|نشست|باشگاه/.test(title) || category === "games" || category === "books"
            ? "club"
            : category === "music" || /کنسرت|موسیقی/.test(title)
              ? "live"
              : "";
  const main = { music: 0, art: 1, books: 3, sports: 4, coffee: 5, games: 6 }[category];
  const extra = { live: 0, play: 2, hands: 1, show: 1, city: 7, club: category === "books" ? 3 : 6 }[kind];
  const cats = [...new Set([extra, main].filter(Number.isInteger))];
  const mediaPath = (s) => typeof s === "string" && /^\/api\/media\/[\w-]+$/.test(s);
  const file = [row.image, row.thumbnail, row.card_image].find(mediaPath);
  const cover = mediaPath(row.card_image) ? row.card_image : null;
  const crop = row.card_framing;
  const inRange = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
  const framing =
    crop && inRange(crop.x, 0, 100) && inRange(crop.y, 0, 100) && inRange(crop.zoom, 1, 4)
      ? { x: crop.x, y: crop.y, zoom: crop.zoom }
      : null;
  const price = row.minimum_price || row.price;
  const { lat, lng } = row;
  const validCoordinates =
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180;
  const date =
    schedule.date_text ||
    (first ? calendar.short(first) + (last && last !== first ? " تا " + calendar.short(last) : "") : "");
  const hours = schedule.time_text || (row.starts_at ? calendar.time(row.starts_at) : "");
  const startTime = hours.match(/[۰-۹0-9]{1,2}:[۰-۹0-9]{2}/)?.[0] || "";
  const created = calendar.dayOf(row.created_at);
  const event = {
    id: row.id,
    createdAt: row.created_at,
    isNew: created !== null && created <= calendar.today && created > calendar.today - 7,
    name: title,
    full: title,
    link: "/events/" + row.id,
    city: row.city?.trim() || "آنلاین",
    place: row.venue || row.city || "",
    addr: row.address || "",
    coordinates: validCoordinates ? [lat, lng] : null,
    src: file ? file + "?poster=1&w=640&v=1" : sampleArt || "assets/fandogh-face.webp",
    cardSrc: cover ? cover + "?poster=1&w=640&v=1" : null,
    thumbSrc: file ? (cover || file) + "?poster=1&w=384&v=1" : null,
    // A smaller rendition of the same poster, not separately prepared 3:4 art.
    thumbIsOriginal: !cover,
    framing,
    rating: row.rating_average,
    reviewCount: row.rating_count,
    priceToman: price > 0 ? price : null,
    priceLabel: row.remaining === 0 ? "تکمیل ظرفیت" : "",
    category,
    cats,
    kind,
    first,
    last,
    dates,
    date,
    time: startTime,
    weekdays: schedule.weekdays || [],
    excluded: schedule.excluded_weekdays || [],
    manual: schedule.source === "manual",
    sessions: schedule.sessions || [],
  };
  event.nextDay = calendar.nextOccurrence(event, calendar.today, calendar.today + 13);
  return event;
}

async function readLiveData(path, timeout = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(path, { credentials: "same-origin", cache: "no-store", signal: controller.signal });
    if (!response.ok) throw Error("Catalog HTTP " + response.status);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

// Start the first request as soon as this script runs in the document head.
// A fast failure can arrive before app.js attaches its own error handler.
let initialFeed = window.document && readLiveData("/api/events");
initialFeed?.catch(() => {});

async function readEventFeed() {
  const request = initialFeed ?? readLiveData("/api/events");
  initialFeed = null;
  const feed = await request;
  const calendar = tehranCalendar(feed.serverNow || Date.now());
  const events = feed.events.map((row) => toLiveEvent(row, calendar)).filter(Boolean);
  return { feed, calendar, events };
}

// Suggestions are the last section on the weekly page. Avoid requesting them
// when a visitor opens a map, search, or the city chooser instead.
function watchOrganizers(onReady) {
  let requested = false;
  async function load() {
    if (requested) return;
    requested = true;
    observer?.disconnect();
    const data = await readLiveData("/api/organizers").catch(() => null);
    const rows = Array.isArray(data?.organizers) ? data.organizers : [];
    onReady(rows.filter((o) => o?.event_count > 0 && typeof o.id === "string" && /^[\w:-]+$/.test(o.id)).slice(0, 10));
  }
  const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting && entry.target.isConnected)) load();
  }, { rootMargin: "800px 0px" });
  return (slot) => {
    observer?.disconnect();
    if (requested || !slot) return;
    if (observer) observer.observe(slot);
    else load();
  };
}

window.liveCatalog = async function () {
  const { feed, calendar, events } = await readEventFeed();
  const catalog = Object.assign(Object.create(null), illustratedVenues);
  for (const event of events) catalog[event.id] = event;
  for (const venue of Object.values(illustratedVenues))
    venue.coordinates = new URL(venue.map).searchParams.get("query").split(",").map(Number);
  const signedIn = !!feed.viewerId;
  return {
    calendar,
    catalog,
    events,
    signedIn,
    watchOrganizers,
    async loadFavorites() {
      if (!signedIn) return [];
      const saved = await readLiveData("/api/favorites", 5000);
      return saved.ids.filter((id) => catalog[id]);
    },
    picks: (feed.suggestions || []).map((s) => s.eventId).filter((id) => catalog[id]),
  };
};
