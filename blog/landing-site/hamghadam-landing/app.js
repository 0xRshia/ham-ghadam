import { isPhonePosterLayout, mountPhonePosters } from "./phone-posters.js";

const appOrigin = location.hostname === "blog-stage.hmghadam.app"
  ? "https://stage.hmghadam.app" : "https://web.hmghadam.app";
for (const link of document.querySelectorAll('a[href^="https://web.hmghadam.app/"]')) {
  link.href = link.href.replace("https://web.hmghadam.app", appOrigin);
}
let events;
let loading = false;
let loadedAt = 0;

const form = document.getElementById("event-search");
const input = document.getElementById("search-input");
const clear = document.getElementById("clear-search");
const tablist = document.getElementById("topics");
const tabs = Array.from(tablist.querySelectorAll("[data-topic]"));
const topicNames = new Map(tabs.map(tab => [tab.dataset.topic, tab.textContent.trim()]));
const results = document.getElementById("results");
const content = document.getElementById("result-content");
const status = document.getElementById("result-status");
const section = document.getElementById("experiences");
const eventTemplate = document.getElementById("event-template");
const emptyTemplate = document.getElementById("empty-template");
const alternativesTemplate = document.getElementById("other-events-template");
const themeToggle = document.getElementById("theme-toggle");
const themePreference = "hmghadam.landing.theme";
const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
let activeTopic = topicFromAddress();
let expiryTimer;

function normalizeText(value) {
  return value.normalize("NFKC").toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/gu, "")
    .replace(/[يى]/gu, "ی").replace(/ك/gu, "ک").replace(/[أإآ]/gu, "ا")
    .replace(/[۰-۹]/gu, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/gu, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .replace(/گفت *و *گو/gu, "گفتگو").trim();
}

function topicFromAddress() {
  const key = location.hash.slice("#topic-".length);
  return location.hash.startsWith("#topic-") && topicNames.has(key) ? key : "all";
}

function prepareEvent(event) {
  const { scheduleDate: date, scheduleTime: hours } = event;
  const text = normalizeText([event.title, event.venue, event.city, topicNames.get(event.category),
    date, hours, hours.replaceAll(":۰۰", "")].join(" "));
  return { ...event, date, hours, text, compact: text.replaceAll(" ", "") };
}

function eventCard(event, compact) {
  const card = eventTemplate.content.firstElementChild.cloneNode(true);
  card.href = event.href;
  const label = compact ? "جزئیات رویداد" : event.featuredLabel || "جزئیات";
  card.setAttribute("aria-label", [event.title, event.city, event.venue, event.date, event.hours, label].filter(Boolean).join("، "));
  const image = card.querySelector(".poster");
  const url = event.poster && new URL(event.poster);
  const fallback = () => {
    image.removeAttribute("srcset");
    image.removeAttribute("style");
    image.src = "hamghadam-landing/assets/fondogh-mark.png";
    image.classList.add("missing");
  };
  if (url) {
    if (url.origin === appOrigin && /^\/api\/media\/[a-f0-9-]+$/.test(url.pathname)) {
      image.sizes = compact ? "88px" : "(max-width: 347px) 72vw, 250px";
      image.srcset = [96, 192, 384, 640, 960].map(width =>
        url.href + "?poster=1&w=" + width + "&v=1 " + width + "w").join(", ");
    }
    image.src = url.href;
    // Fill the frame proportionally around the event app's focal point and zoom.
    if (event.framing) {
      const origin = event.framing.x + "% " + event.framing.y + "%";
      image.style.objectPosition = origin;
      if (event.framing.zoom > 1) {
        image.style.transform = "scale(" + event.framing.zoom + ")";
        image.style.transformOrigin = origin;
      }
    }
    image.addEventListener("error", () => {
      if (image.srcset) {
        image.removeAttribute("srcset");
        image.addEventListener("error", fallback, { once: true });
      } else fallback();
    }, { once: true });
  } else fallback();
  card.querySelector("h3").textContent = event.title;
  const badge = card.querySelector(".event-badge");
  if (!compact && event.badge) {
    badge.querySelector("strong").textContent = event.badge.day;
    badge.querySelector("span").textContent = event.badge.month;
  } else badge.remove();
  card.querySelector(".event-date").textContent = compact || !event.badge || event.showScheduleDate ? event.date : "";
  card.querySelector(".event-city").textContent = event.city;
  card.querySelector(".event-cta").textContent = label;
  if (!compact && event.soldOut) card.classList.add("sold-out");
  card.querySelector(".hours").textContent = event.hours;
  return card;
}

function eventCollection(records, compact) {
  const collection = document.createElement("div");
  collection.className = compact ? "event-list" : "event-carousel";
  collection.append(...(compact ? records : records.slice(0, 8)).map(event => eventCard(event, compact)));
  if (!compact) {
    collection.setAttribute("role", "group");
    collection.setAttribute("aria-label", "پوستر رویدادها");
    collection.addEventListener("keydown", event => {
      const cards = Array.from(collection.children);
      const current = cards.indexOf(event.target);
      const next = rtlTabDestination(event.key, current, cards.length);
      if (current >= 0 && next !== undefined) {
        event.preventDefault();
        cards[next].focus({preventScroll: true});
        cards[next].scrollIntoView({block: "nearest", inline: "nearest"});
      }
    });
  }
  return collection;
}

function emptyState(hasCriteria) {
  const state = emptyTemplate.content.firstElementChild.cloneNode(true);
  let title = "قرار بعدی‌ات رو توی تقویم پیدا کن.";
  if (input.value.trim()) title = "برای این جست‌وجو رویدادی در تهران پیدا نشد.";
  else if (activeTopic !== "all") title = "فعلاً در تهران رویدادی در دستهٔ «" + topicNames.get(activeTopic) + "» نداریم.";
  state.querySelector("h3").textContent = title;
  state.querySelector("p").textContent = hasCriteria
    ? "یه موضوع دیگه رو امتحان کنیم؟ می‌تونی فیلترها رو پاک کنی یا تقویم کامل رو ببینی."
    : "برای دیدن تازه‌ترین برنامه‌ها، به تقویم هم‌قدم سر بزن.";
  const reset = state.querySelector(".reset-filter");
  reset.hidden = !hasCriteria;
  reset.addEventListener("click", () => {
    input.value = "";
    selectTopic("all");
    input.focus({preventScroll: true});
  });
  state.querySelector("a").href = hasCriteria ? appOrigin + "/events" : appOrigin + "/events?view=all";
  return state;
}

function render(announce = false) {
  const now = Date.now();
  const terms = normalizeText(input.value).split(" ").filter(Boolean);
  for (const tab of tabs) {
    const active = tab.dataset.topic === activeTopic;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
  }
  results.setAttribute("aria-labelledby", "tab-" + activeTopic);
  clear.hidden = input.value.length === 0;
  if (!events) {
    const state = emptyTemplate.content.firstElementChild.cloneNode(true);
    state.querySelector("h3").textContent = loading ? "در حال دریافت رویدادها…" : "دریافت رویدادها ممکن نشد.";
    state.querySelector("a").href = appOrigin + "/events?view=all";
    const retry = state.querySelector(".reset-filter");
    retry.hidden = loading;
    retry.textContent = "تلاش دوباره";
    retry.addEventListener("click", loadCatalog);
    content.replaceChildren(state);
    status.textContent = state.querySelector("h3").textContent;
    return;
  }
  const available = events.filter(event => event.endsAt === null || event.endsAt > now);
  const selected = available.filter(event =>
    (activeTopic === "all" || event.category === activeTopic) &&
    terms.every(term => event.text.includes(term) || event.compact.includes(term))
  );
  const showAlternatives = !selected.length && available.length > 0;
  const hasCriteria = activeTopic !== "all" || Boolean(input.value.trim());
  if (selected.length) {
    content.replaceChildren(eventCollection(selected, hasCriteria));
  } else {
    content.replaceChildren(emptyState(hasCriteria));
    if (showAlternatives) {
      const others = alternativesTemplate.content.firstElementChild.cloneNode(true);
      others.querySelector("a").href = appOrigin + "/events?view=all";
      others.append(eventCollection(available, false));
      content.append(others);
    }
  }
  if (announce) {
    status.textContent = selected.length.toLocaleString("fa-IR") + " رویداد در «" + topicNames.get(activeTopic) + "»."
      + (showAlternatives ? " پیشنهادهای دیگر تهران در ادامه آمده‌اند." : "");
  }
  clearTimeout(expiryTimer);
  const next = Math.min(...available.map(event => event.endsAt ?? Infinity));
  if (Number.isFinite(next)) {
    expiryTimer = setTimeout(() => render(), Math.min(next - now + 100, 2147483647));
  }
}

function selectTopic(key) {
  if (key !== activeTopic) {
    const hash = "#topic-" + key;
    try { history.pushState(null, "", hash); } catch { location.hash = hash; }
    activeTopic = key;
  }
  render(true);
}

function plainClick(event) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

function rtlTabDestination(key, index, length) {
  return {
    ArrowLeft: (index + 1) % length,
    ArrowRight: (index - 1 + length) % length,
    Home: 0,
    End: length - 1
  }[key];
}

tablist.setAttribute("role", "tablist");
results.setAttribute("role", "tabpanel");
function bindTab(tab, index) {
  tab.href = "#topic-" + tab.dataset.topic;
  tab.setAttribute("role", "tab");
  tab.setAttribute("aria-controls", "results");
  tab.addEventListener("click", event => {
    if (!plainClick(event)) return;
    event.preventDefault();
    selectTopic(tab.dataset.topic);
  });
  tab.addEventListener("keydown", event => {
    const next = rtlTabDestination(event.key, index, tabs.length);
    if (next !== undefined) {
      event.preventDefault();
      selectTopic(tabs[next].dataset.topic);
      tabs[next].focus({preventScroll: true});
      tabs[next].scrollIntoView({block: "nearest", inline: "nearest"});
    } else if (event.key === " ") {
      event.preventDefault();
      selectTopic(tab.dataset.topic);
    }
  });
}

tabs.forEach(bindTab);

function updateTopics(categories) {
  for (const { id, label } of categories) {
    if (topicNames.has(id) || id === "uncategorized") continue;
    const tab = document.createElement("a");
    tab.className = "chip";
    tab.id = "tab-" + id;
    tab.dataset.topic = id;
    tab.textContent = label;
    bindTab(tab, tabs.length);
    tablist.append(tab);
    tabs.push(tab);
    topicNames.set(id, label);
  }
}

async function loadCatalog() {
  if (loading) return;
  loading = true;
  results.setAttribute("aria-busy", "true");
  if (!events) render();
  try {
    const response = await fetch("/api/landing-events", { credentials: "omit", signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error("Catalog unavailable");
    const catalog = await response.json();
    updateTopics(catalog.categories);
    activeTopic = topicFromAddress();
    events = catalog.events.map(prepareEvent);
    loadedAt = Date.now();
  } catch {
    events = null;
  } finally {
    loading = false;
    results.setAttribute("aria-busy", "false");
    render(true);
  }
}

const wall = document.querySelector(".poster-wall");
const stage = document.getElementById("poster-stage");
const track = document.getElementById("fan-track");
const posters = Array.from(track.querySelectorAll("[data-topic-key]"));
const previous = wall.querySelector(".flip-prev");
const next = wall.querySelector(".flip-next");
const destination = document.getElementById("poster-go");
const selection = document.getElementById("poster-selection");
const announcement = document.getElementById("poster-announcement");
const halfway = Math.floor(posters.length / 2);
let currentPoster = 0;

function posterIndex(index) {
  return (index + posters.length) % posters.length;
}

function showPoster(index, focus = false, announce = false) {
  currentPoster = posterIndex(index);
  posters.forEach((poster, position) => {
    // Negative slots sit on the left. In RTL, that is the next topic.
    const slot = halfway - posterIndex(position - currentPoster + halfway);
    const wrapped = Math.abs(Number(poster.dataset.slot) - slot) > halfway;
    poster.classList.toggle("wrap-slot", wrapped);
    poster.dataset.slot = String(slot);
    poster.setAttribute("aria-selected", String(position === currentPoster));
    poster.tabIndex = position === currentPoster ? 0 : -1;
  });
  const active = posters[currentPoster];
  destination.href = "#topic-" + active.dataset.topicKey;
  destination.querySelector("span").textContent = active.dataset.action;
  selection.setAttribute("aria-labelledby", active.id);
  if (focus) active.focus({preventScroll: true});
  if (announce) {
    announcement.textContent = topicNames.get(active.dataset.topicKey) + "، پوستر "
      + (currentPoster + 1).toLocaleString("fa-IR") + " از " + posters.length.toLocaleString("fa-IR");
  }
}

const phonePosters = mountPhonePosters(track, (index, focus) => showPoster(index, focus, true));

function stepPoster(direction, focus = false) {
  if (!phonePosters.step(direction, focus)) showPoster(currentPoster + direction, focus, true);
}

track.setAttribute("role", "tablist");
selection.setAttribute("role", "tabpanel");
posters.forEach((poster, index) => {
  poster.setAttribute("role", "tab");
  poster.setAttribute("aria-controls", selection.id);
  poster.href = "#topic-" + poster.dataset.topicKey;
  poster.addEventListener("click", event => {
    if (!plainClick(event)) return;
    event.preventDefault();
    if (!phonePosters.select(index)) showPoster(index);
  });
  poster.addEventListener("keydown", event => {
    const target = rtlTabDestination(event.key, index, posters.length);
    if (target !== undefined || event.key === " ") {
      event.preventDefault();
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        stepPoster(event.key === "ArrowLeft" ? 1 : -1, true);
      } else if (!phonePosters.select(target ?? index, true)) {
        showPoster(target ?? index, true);
      }
    }
  });
});
previous.hidden = next.hidden = false;
previous.addEventListener("click", () => stepPoster(-1));
next.addEventListener("click", () => stepPoster(1));

destination.addEventListener("click", event => {
  if (!plainClick(event)) return;
  event.preventDefault();
  const key = posters[currentPoster].dataset.topicKey;
  input.value = "";
  selectTopic(key);
  document.getElementById("tab-" + key).focus({preventScroll: true});
  section.scrollIntoView({block: "start"});
});

function previewAddressTopic() {
  const index = posters.findIndex(poster => poster.dataset.topicKey === activeTopic);
  showPoster(index >= 0 ? index : 0);
  phonePosters.reset();
}
previewAddressTopic();
wall.classList.add("wall-ready");

let gesture = null;
let ignoreDragClick = false;
stage.addEventListener("dragstart", event => event.preventDefault());
stage.addEventListener("pointerdown", event => {
  if (isPhonePosterLayout()) return;
  if (!event.isPrimary || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  gesture = {id: event.pointerId, x: event.clientX, y: event.clientY, moving: false};
});
stage.addEventListener("pointermove", event => {
  if (!gesture || gesture.id !== event.pointerId) return;
  const dx = event.clientX - gesture.x;
  const dy = event.clientY - gesture.y;
  if (!gesture.moving) {
    if (Math.abs(dy) > 9 && Math.abs(dy) > Math.abs(dx)) {
      gesture = null;
      return;
    }
    if (Math.abs(dx) < 7 || Math.abs(dx) < 1.25 * Math.abs(dy)) return;
    gesture.moving = true;
    stage.setPointerCapture(event.pointerId);
    stage.classList.add("dragging");
  }
  const offset = Math.max(-75, Math.min(75, dx * .38));
  track.style.setProperty("--drag-shift", offset + "px");
});
function finishDrag() {
  gesture = null;
  stage.classList.remove("dragging");
  track.style.removeProperty("--drag-shift");
}
stage.addEventListener("pointerup", event => {
  if (!gesture || gesture.id !== event.pointerId) return;
  const dx = event.clientX - gesture.x;
  if (gesture.moving) {
    ignoreDragClick = true;
    setTimeout(() => { ignoreDragClick = false; }, 0);
    const threshold = Math.max(36, Math.min(75, stage.clientWidth * .11));
    if (Math.abs(dx) >= threshold) showPoster(currentPoster + (dx > 0 ? 1 : -1), false, true);
  }
  finishDrag();
});
stage.addEventListener("pointercancel", finishDrag);
stage.addEventListener("lostpointercapture", finishDrag);
stage.addEventListener("pointerleave", () => { if (gesture && !gesture.moving) finishDrag(); });
stage.addEventListener("click", event => {
  if (ignoreDragClick) {
    event.preventDefault();
    event.stopPropagation();
  }
}, true);



form.hidden = false;
input.addEventListener("input", () => render(true));
form.addEventListener("submit", event => {
  event.preventDefault();
  render(true);
  results.focus({preventScroll: true});
  results.scrollIntoView({block: "nearest"});
});
clear.addEventListener("click", () => {
  input.value = "";
  render(true);
  input.focus();
});
window.addEventListener("hashchange", () => {
  if (location.hash.startsWith("#topic-") || ["", "#top", "#experiences"].includes(location.hash)) {
    activeTopic = topicFromAddress();
    previewAddressTopic();
    render(true);
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  if (Date.now() - loadedAt >= 60000) loadCatalog();
  else render();
});

for (const card of document.querySelectorAll(".story")) {
  const cover = card.querySelector(".story-cover img");
  card.addEventListener("focus", () => {
    const row = card.parentElement;
    if (row.scrollWidth > row.clientWidth && card.matches(":focus-visible")) {
      card.scrollIntoView({block: "nearest", inline: "start", behavior: "instant"});
    }
  });
  function updateCover() {
    if (!cover.complete) {
      card.setAttribute("aria-busy", "true");
      return;
    }
    card.removeAttribute("aria-busy");
    card.classList.toggle("cover-unavailable", cover.naturalWidth === 0);
  }
  cover.addEventListener("load", updateCover);
  cover.addEventListener("error", updateCover);
  updateCover();
}

const venues = Array.from(document.querySelectorAll(".places-directory .venue"));
const streetMap = document.querySelector(".street-map");
const venuePin = streetMap.querySelector(".map-pin");
const directions = streetMap.querySelector(".map-route");

function syncVenueMap() {
  const venue = venues.find(item => item.open);
  venuePin.setAttribute("aria-expanded", String(Boolean(venue)));
  if (!venue) return;
  const name = venue.querySelector(".venue-name").textContent;
  const district = venue.querySelector(".district").textContent;
  streetMap.dataset.place = venue.id;
  streetMap.setAttribute("aria-label", "نقشهٔ محلهٔ " + name);
  venuePin.href = "#" + venue.id;
  venuePin.setAttribute("aria-controls", venue.id);
  venuePin.setAttribute("aria-label", "نمایش نشانی " + name);
  directions.href = venue.querySelector(".venue-address a").href;
  directions.setAttribute("aria-label", "مسیریابی به " + name + " در نشان");
  directions.querySelector("strong").textContent = name;
  directions.querySelector(".route-copy > span").textContent = "تهران، " + district;
}
for (const venue of venues) venue.addEventListener("toggle", syncVenueMap);
venuePin.addEventListener("click", event => {
  if (!plainClick(event)) return;
  event.preventDefault();
  const venue = document.getElementById(streetMap.dataset.place);
  venue.open = true;
  syncVenueMap();
  venue.querySelector("summary").focus();
});

function revealLinkedVenue() {
  const venue = venues.find(item => "#" + item.id === location.hash);
  if (venue) venue.open = true;
  syncVenueMap();
}
window.addEventListener("hashchange", revealLinkedVenue);
revealLinkedVenue();

function readTheme() {
  let saved;
  try { saved = localStorage.getItem(themePreference); } catch {}
  return ["light", "dark"].includes(saved) ? saved : systemTheme.matches ? "dark" : "light";
}
function applyTheme(mode) {
  document.documentElement.dataset.theme = mode;
  document.getElementById("favicon-dark").media = mode === "dark" ? "all" : "not all";
  document.getElementById("favicon-light").media = mode === "light" ? "all" : "not all";
  document.getElementById("theme-meta").content = mode === "dark" ? "#111827" : "#ffffff";
  const label = mode === "dark" ? "تغییر به حالت روشن" : "تغییر به حالت تیره";
  themeToggle.setAttribute("aria-label", label);
  themeToggle.title = label;
  themeToggle.querySelector("use").setAttribute("href", mode === "dark" ? "#i-sun" : "#i-moon");
}
themeToggle.hidden = false;
applyTheme(readTheme());
themeToggle.addEventListener("click", () => {
  const mode = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  try { localStorage.setItem(themePreference, mode); } catch {}
  applyTheme(mode);
});
systemTheme.addEventListener("change", () => applyTheme(readTheme()));
window.addEventListener("storage", event => {
  if (event.key === themePreference || event.key === null) applyTheme(readTheme());
});
loadCatalog();
if (location.hash.startsWith("#topic-")) section.scrollIntoView({behavior: "instant"});
