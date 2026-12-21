(() => {
  "use strict";
  const key = "hmghadam.journal.bookmarks";
  const library = document.querySelector(".library-toggle");
  const message = document.getElementById("notice");
  let timer;
  function note(text) {
    message.textContent = text;
    message.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => (message.hidden = true), 2400);
  }
  function load() {
    try {
      const items = JSON.parse(localStorage.getItem(key) || "[]");
      return new Set(Array.isArray(items) ? items : []);
    } catch {
      return new Set();
    }
  }
  let ids = load();
  function update() {
    library.classList.toggle("has", ids.size > 0);
    library.hidden = false;
    document.querySelectorAll("[data-save-story]").forEach((b) => {
      b.hidden = false;
      const active = ids.has(b.dataset.saveStory);
      b.setAttribute("aria-pressed", String(active));
      b.title = active ? "حذف از ذخیره‌شده‌ها" : "ذخیرهٔ نوشته";
      b.setAttribute("aria-label", (active ? "حذف از ذخیره‌شده‌ها، " : "ذخیرهٔ ") + b.dataset.storyTitle);
    });
    document.dispatchEvent(new Event("journalchange"));
  }
  document.addEventListener("journalfeed", update);
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-save-story]");
    if (!button) return;
    const slug = button.dataset.saveStory;
    const added = !ids.has(slug);
    if (added) ids.add(slug);
    else ids.delete(slug);
    try {
      localStorage.setItem(key, JSON.stringify(Array.from(ids)));
    } catch {
      if (added) ids.delete(slug);
      else ids.add(slug);
      note("ذخیره در این مرورگر ممکن نیست.");
      return;
    }
    update();
    note(added ? "در همین مرورگر ذخیره شد." : "از ذخیره‌شده‌ها حذف شد.");
  });
  window.addEventListener("storage", (e) => {
    if (!e.key || e.key === key) {
      ids = load();
      update();
    }
  });
  window.addEventListener("pageshow", () => {
    ids = load();
    update();
  });
  update();
  const share = document.querySelector(".share-article");
  if (share) {
    share.hidden = false;
    share.addEventListener("click", async () => {
      const url = location.origin + location.pathname;
      try {
        await navigator.clipboard.writeText(url);
        note("لینک مقاله کپی شد.");
      } catch {
        window.prompt("لینک مقاله رو کپی کن", url);
      }
    });
  }
  const hamburger = document.querySelector(".hamburger"),
    menu = document.getElementById("site-menu");
  function toggle(show) {
    menu.classList.toggle("open", show);
    hamburger.setAttribute("aria-expanded", String(show));
    hamburger.setAttribute("aria-label", show ? "بستن منو" : "باز کردن منو");
    hamburger.querySelector("use").setAttribute("href", show ? "#i-close" : "#i-menu");
  }
  hamburger.addEventListener("click", () => toggle(!menu.classList.contains("open")));
  document.addEventListener("click", (e) => {
    if (!hamburger.contains(e.target)) toggle(false);
  });
  document.addEventListener("focusin", (e) => {
    if (!hamburger.contains(e.target) && !menu.contains(e.target)) toggle(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menu.classList.contains("open")) {
      toggle(false);
      hamburger.focus();
    }
  });
  matchMedia("(max-width:1010px)").addEventListener("change", () => toggle(false));
  const boxes = Array.from(document.querySelectorAll(".checklist input"));
  const checklist = "hmghadam.journal.checks." + document.body.dataset.article;
  function restore() {
    let values = [];
    try {
      values = JSON.parse(localStorage.getItem(checklist) || "[]");
    } catch {}
    if (Array.isArray(values)) for (const b of boxes) b.checked = values.includes(b.value);
  }
  if (boxes.length) {
    restore();
    boxes.forEach((b) =>
      b.addEventListener("change", () => {
        try {
          localStorage.setItem(checklist, JSON.stringify(boxes.filter((x) => x.checked).map((x) => x.value)));
        } catch {}
      }),
    );
  }
})();
