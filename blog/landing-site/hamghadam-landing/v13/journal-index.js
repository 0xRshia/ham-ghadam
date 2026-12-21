(() => {
  "use strict";

  const shelf = document.getElementById("archive-results");
  const row = document.getElementById("archive-stories");
  const feature = document.getElementById("archive-feature");
  const tools = document.getElementById("archive-tools");
  const form = tools.querySelector("form");
  const input = document.getElementById("journal-query");
  const clear = tools.querySelector(".clear-query");
  let topics = [];
  const heading = document.getElementById("archive-heading");
  const count = document.getElementById("archive-count");
  const empty = document.getElementById("archive-empty");
  const status = document.getElementById("archive-status");
  const reset = document.getElementById("reset-archive");
  const index = JSON.parse(document.getElementById("archive-search-index").textContent);
  let entries = [];
  function refreshIndex() {
    topics = Array.from(tools.querySelectorAll("[data-topic]"));
    entries = Array.from(row.querySelectorAll("[data-post]"), (card) => {
      const bundled = Object.hasOwn(index, card.dataset.post) ? index[card.dataset.post] : "";
      const words = normalizeText([card.dataset.search || card.textContent, bundled].join(" "));
      return { card, words, compact: words.replaceAll(" ", "") };
    });
    readAddress();
  }
  let category = "";
  let savedOnly = false;
  const library = document.querySelector(".library-toggle");
  const meta = document.querySelector(".filter-summary");
  const small = document.createElement("div");
  small.className = "filtered-heading";
  small.innerHTML = "<h1>مجلهٔ هم‌قدم</h1>";
  small.hidden = true;
  shelf.prepend(small);
  let typing = false;

  function urlFor(query, selected) {
    const url = new URL(location.href);
    url.pathname = form.getAttribute("action");
    url.hash = "";
    url.searchParams.delete("page");
    if (savedOnly) url.searchParams.set("saved", "1");
    else url.searchParams.delete("saved");
    if (query) url.searchParams.set("q", query);
    else url.searchParams.delete("q");
    if (selected) url.searchParams.set("category", selected);
    else url.searchParams.delete("category");
    return url;
  }

  function render(announce = false) {
    const query = input.value.trim();
    const filtered = Boolean(query || category || savedOnly);
    const terms = normalizeText(query).split(" ").filter(Boolean);
    let matches = 0;
    for (const { card, words, compact } of entries) {
      const inCategory = !category || card.dataset.category === category;
      const inSearch =
        !query || (terms.length > 0 && terms.every((t) => words.includes(t) || compact.includes(t)));
      const keep = !savedOnly || card.querySelector(".journal-save").getAttribute("aria-pressed") === "true";
      const show = filtered ? inCategory && inSearch && keep : card.dataset.post !== feature.dataset.post;
      card.hidden = !show;
      if (show) matches++;
    }
    for (const link of topics) {
      if (link.dataset.topic === category) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
      const url = urlFor(query, link.dataset.topic);
      link.href = url.pathname + url.search;
    }
    feature.hidden = filtered;
    meta.hidden = small.hidden = !filtered;
    if (savedOnly) library.setAttribute("aria-current", "page");
    else library.removeAttribute("aria-current");
    library.href = savedOnly ? "/magazine/" : "/magazine/?saved=1";
    library.title = savedOnly ? "همهٔ نوشته‌ها" : "نوشته‌های ذخیره‌شده";
    library.setAttribute("aria-label", library.title);
    empty.querySelector("h3").textContent =
      savedOnly && !query && !category ? "هنوز نوشته‌ای ذخیره نکردی" : "نوشته‌ای پیدا نشد";
    empty.querySelector("p").textContent =
      savedOnly && !query && !category
        ? "روی نشانک هر مطلب بزن تا اینجا پیداش کنی."
        : "با یه کلمهٔ دیگه امتحان کن.";
    shelf.hidden = !filtered && !matches;
    shelf.classList.toggle("filtered", filtered);
    row.hidden = !matches;
    row.classList.toggle("single-result", matches === 1);
    empty.hidden = !filtered || matches > 0;
    clear.hidden = input.value.length === 0;
    heading.textContent = savedOnly
      ? "ذخیره‌شده‌ها"
      : query
        ? "نتایج جست‌وجو"
        : category
          ? "نوشته‌ها"
          : "تازه‌های مجله";
    count.hidden = !filtered;
    const resultText = matches.toLocaleString("fa-IR") + " نوشته";
    count.textContent = resultText;
    if (announce)
      status.textContent = filtered ? resultText + " پیدا شد." : "همهٔ نوشته‌های مجله نمایش داده شدند.";
  }

  function readAddress(announce = false) {
    const params = new URLSearchParams(location.search);
    savedOnly = params.get("saved") === "1";
    const requested = (params.get("category") || "").trim();
    category =
      topics.find(
        (link) =>
          normalizeText(link.dataset.topic) === normalizeText(requested) ||
          normalizeText(link.textContent) === normalizeText(requested),
      )?.dataset.topic ?? requested;
    input.value = params.get("q") || "";
    typing = false;
    render(announce);
  }

  function updateAddress(replace = false) {
    const url = urlFor(input.value.trim(), category);
    if (url.href !== location.href) {
      if (replace) history.replaceState(null, "", url);
      else history.pushState(null, "", url);
    }
    render(true);
  }

  function onInput() {
    updateAddress(typing);
    typing = true;
  }
  input.addEventListener("input", (event) => {
    if (!event.isComposing) onInput();
  });
  input.addEventListener("compositionend", onInput);
  input.addEventListener("blur", () => {
    typing = false;
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    typing = false;
    updateAddress();
  });
  clear.addEventListener("click", () => {
    input.value = "";
    typing = false;
    updateAddress();
    input.focus();
  });
  tools.addEventListener("click", (event) => {
    const link = event.target.closest("[data-topic]");
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    typing = false;
    category = link.dataset.topic;
    updateAddress();
  });
  reset.addEventListener("click", (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    category = "";
    savedOnly = false;
    input.value = "";
    typing = false;
    updateAddress();
    input.focus();
  });
  window.addEventListener("popstate", () => readAddress(true));
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) readAddress(true);
  });
  refreshIndex();
  document.addEventListener("journalfeed", refreshIndex);
  form.hidden = false;
  document.addEventListener("journalchange", () => {
    if (savedOnly) render(true);
  });
})();
