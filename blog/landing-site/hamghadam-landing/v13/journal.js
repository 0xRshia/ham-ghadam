import { setupArchive } from "./journal-index.js";
import { setupReader } from "./article.js";

const key = "hmghadam.magazine.saved";
const themeKey = "hmghadam.landing.theme";

function load() {
  try {
    // Only migrate once so removing the last bookmark cannot restore an old list.
    const previous = localStorage.getItem("hmghadam.journal.bookmarks");
    const saved = localStorage.getItem(key);
    const items = JSON.parse(saved ?? previous ?? "[]");
    if (!Array.isArray(items)) return new Set();
    if (saved === null && previous) localStorage.setItem(key, JSON.stringify(items));
    return new Set(items.filter(item => typeof item === "string"));
  } catch { return new Set(); }
}

export function setupJournal() {
  const controller = new AbortController();
  const { signal } = controller;
  const message = document.getElementById("notice");
  let timer;
  function note(text) {
    message.textContent = text;
    message.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => (message.hidden = true), 2400);
  }
  signal.addEventListener("abort", () => clearTimeout(timer));
  let ids = load();
  function update() {
    document.querySelectorAll(".library-toggle").forEach(link => {
      link.classList.toggle("has", ids.size > 0);
      link.hidden = false;
    });
    document.querySelectorAll("[data-save-story]").forEach(button => {
      button.hidden = false;
      const active = ids.has(button.dataset.saveStory);
      button.setAttribute("aria-pressed", String(active));
      button.title = active ? "حذف از ذخیره‌شده‌ها" : "ذخیرهٔ نوشته";
      button.setAttribute("aria-label", (active ? "حذف از ذخیره‌شده‌ها، " : "ذخیرهٔ ") + button.dataset.storyTitle);
    });
    document.dispatchEvent(new Event("journalchange"));
  }
  document.addEventListener("journalfeed", update, { signal });
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-save-story]");
    if (!button) return;
    ids = load();
    const slug = button.dataset.saveStory;
    const added = !ids.has(slug);
    if (added) ids.add(slug);
    else ids.delete(slug);
    try { localStorage.setItem(key, JSON.stringify([...ids])); }
    catch { note("ذخیره در این مرورگر ممکن نیست."); return; }
    update();
    note(added ? "در همین مرورگر ذخیره شد." : "از ذخیره‌شده‌ها حذف شد.");
  }, { signal });

  const theme = document.getElementById("theme-toggle");
  const system = matchMedia("(prefers-color-scheme: dark)");
  function applyTheme(mode) {
    document.documentElement.dataset.theme = mode;
    const dark = mode === "dark";
    theme.setAttribute("aria-label", dark ? "تغییر به حالت روشن" : "تغییر به حالت تیره");
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#111827" : "#ffffff");
  }
  function preference() {
    let value;
    try { value = localStorage.getItem(themeKey); } catch {}
    applyTheme(["dark", "light"].includes(value) ? value : system.matches ? "dark" : "light");
  }
  theme.hidden = false;
  theme.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(next);
    try { localStorage.setItem(themeKey, next); } catch {}
  }, { signal });
  system.addEventListener("change", preference, { signal });
  window.addEventListener("storage", event => {
    if (!event.key || event.key === key) { ids = load(); update(); }
    if (!event.key || event.key === themeKey) preference();
  }, { signal });
  window.addEventListener("pageshow", () => { ids = load(); update(); preference(); }, { signal });
  update();
  preference();

  const hamburger = document.querySelector(".hamburger");
  const menu = document.getElementById("site-menu");
  function toggle(show) {
    menu.classList.toggle("open", show);
    hamburger.setAttribute("aria-expanded", String(show));
    hamburger.setAttribute("aria-label", show ? "بستن منو" : "باز کردن منو");
  }
  hamburger.addEventListener("click", () => toggle(!menu.classList.contains("open")), { signal });
  document.addEventListener("click", e => { if (!hamburger.contains(e.target)) toggle(false); }, { signal });
  document.addEventListener("focusin", e => {
    if (!hamburger.contains(e.target) && !menu.contains(e.target)) toggle(false);
  }, { signal });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && menu.classList.contains("open")) { toggle(false); hamburger.focus(); }
  }, { signal });
  matchMedia("(max-width:1010px)").addEventListener("change", () => toggle(false), { signal });
  document.getElementById("install-app").addEventListener("click", () => {
    document.getElementById("install-guide").showModal();
  }, { signal });

  const boxes = Array.from(document.querySelectorAll(".checklist input"));
  const checklist = "hmghadam.journal.checks." + document.querySelector("[data-article]")?.dataset.article;
  if (boxes.length) {
    try {
      const values = JSON.parse(localStorage.getItem(checklist) || "[]");
      if (Array.isArray(values)) for (const box of boxes) box.checked = values.includes(box.value);
    } catch {}
    boxes.forEach(box => box.addEventListener("change", () => {
      try { localStorage.setItem(checklist, JSON.stringify(boxes.filter(x => x.checked).map(x => x.value))); } catch {}
    }, { signal }));
  }
  if (document.getElementById("archive-stories")) setupArchive(signal);
  if (document.getElementById("article-text")) setupReader(signal, note);
  return () => controller.abort();
}
