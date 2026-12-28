export function normalizeText(value) {
  return value.normalize("NFKC").toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/gu, "")
    .replace(/[يى]/gu, "ی").replace(/ك/gu, "ک").replace(/[أإآ]/gu, "ا")
    .replace(/[۰-۹]/gu, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/gu, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ").trim();
}

function topicKey(value) {
  return normalizeText(value === "ایونت" ? "گزارش رویداد" : value).replaceAll(" ", "");
}

export function matchesStory(words, query, topic, category) {
  if (category && topicKey(category) !== topicKey(topic)) return false;
  const terms = normalizeText(query).split(" ").filter(Boolean);
  const compact = words.replaceAll(" ", "");
  return !query.trim() || (terms.length > 0 && terms.every(term => words.includes(term) || compact.includes(term)));
}

export function setupArchive(signal) {
  const row = document.getElementById("archive-stories");
  const tools = document.getElementById("archive-tools");
  const form = tools.querySelector("form");
  const input = form.querySelector("#journal-query");
  const clear = tools.querySelector(".clear-query");
  const empty = document.getElementById("archive-empty");
  const status = document.getElementById("archive-status");
  const library = document.querySelectorAll(".library-toggle");
  let entries, topics, category, savedOnly, typing;

  function address(selected, saved) {
    const url = new URL(location.href);
    url.hash = "";
    url.searchParams.delete("page");
    for (const [key, value] of Object.entries({ q: input.value.trim(), category: selected, saved: saved ? "1" : "" })) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    return url.pathname + url.search;
  }

  function render() {
    let matches = 0;
    for (const { card, words } of entries) {
      const saved = card.querySelector(".journal-save").getAttribute("aria-pressed") === "true";
      card.hidden = (savedOnly && !saved) || !matchesStory(words, input.value, card.dataset.category, category);
      if (!card.hidden) matches++;
    }
    for (const link of topics) {
      if (link.dataset.topic === category) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
      link.href = address(link.dataset.topic, savedOnly);
    }
    for (const link of library) {
      if (savedOnly) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
      link.href = address(category, !savedOnly);
      link.title = savedOnly ? "نمایش همهٔ نوشته‌ها" : "نوشته‌های ذخیره‌شده";
      link.setAttribute("aria-label", link.title);
    }
    const noBookmarks = savedOnly && !input.value.trim() && !category;
    empty.querySelector("h2").textContent = noBookmarks ? "هنوز نوشته‌ای ذخیره نکردی" : "نوشته‌ای پیدا نشد";
    empty.querySelector("p").textContent = noBookmarks
      ? "روی نشانک کنار هر نوشته بزن تا اینجا پیداش کنی." : "یه کلمهٔ دیگه یا موضوع دیگه‌ای رو امتحان کن.";
    row.hidden = !matches;
    empty.hidden = matches > 0;
    clear.hidden = !input.value;
    form.elements.category.value = category;
    status.textContent = matches ? matches.toLocaleString("fa-IR") + " نوشته" : empty.querySelector("h2").textContent;
  }
  function restore() {
    const params = new URLSearchParams(location.search);
    const requested = params.get("category") || "";
    category = topics.find(link => topicKey(link.dataset.topic) === topicKey(requested))?.dataset.topic ?? requested;
    savedOnly = params.get("saved") === "1";
    input.value = params.get("q") || "";
    typing = false;
    render();
  }
  function refresh() {
    topics = Array.from(tools.querySelectorAll("[data-topic]"));
    entries = Array.from(row.querySelectorAll("[data-post]"), card => ({
      card, words: normalizeText([card.dataset.search, card.dataset.post, card.textContent].join(" ")),
    }));
    restore();
  }
  function change(replace = false) {
    const url = address(category, savedOnly);
    if (url !== location.pathname + location.search) history[replace ? "replaceState" : "pushState"](null, "", url);
    render();
  }
  function search() {
    change(typing);
    typing = true;
  }
  input.addEventListener("input", event => { if (!event.isComposing) search(); }, { signal });
  input.addEventListener("compositionend", search, { signal });
  input.addEventListener("blur", () => { typing = false; }, { signal });
  form.addEventListener("submit", event => {
    event.preventDefault();
    typing = false;
    change();
  }, { signal });
  clear.addEventListener("click", () => {
    input.value = "";
    typing = false;
    change();
    input.focus();
  }, { signal });
  document.addEventListener("click", event => {
    const link = event.target.closest("[data-topic],.library-toggle,#reset-archive");
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    typing = false;
    if (link.id === "reset-archive") {
      category = "";
      savedOnly = false;
      input.value = "";
      input.focus();
    } else if (link.hasAttribute("data-topic")) category = link.dataset.topic;
    else savedOnly = !savedOnly;
    change();
  }, { signal });
  window.addEventListener("popstate", restore, { signal });
  window.addEventListener("pageshow", event => { if (event.persisted) restore(); }, { signal });
  document.addEventListener("journalfeed", refresh, { signal });
  document.addEventListener("journalchange", () => { if (savedOnly) render(); }, { signal });
  refresh();
}
