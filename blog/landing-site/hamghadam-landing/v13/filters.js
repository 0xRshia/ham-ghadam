export const mapTopics = [
  ["all", "همه"], ["workshops", "کارگاه‌ها"], ["galleries", "گالری"],
  ["music", "موسیقی"], ["cinema", "سینما و تئاتر"], ["art", "هنر"],
  ["books", "کتاب"], ["games", "دورهمی"], ["city", "شهرگردی"],
];
const sorts = [["nearest", "نزدیک‌ترین"], ["recent", "جدیدترین"], ["price", "ارزان‌ترین"], ["soon", "زودترین"]];
const times = [["", "همه"], ["today", "امروز"], ["tomorrow", "فردا"], ["weekend", "آخر هفته"], ["week", "۷ روز آینده"]];
const number = new Intl.NumberFormat("fa-IR");

/** @typedef {{topic: string, sort: string, when: string, min: number | null, max: number | null}} MapFilters */
/** @type {Readonly<MapFilters>} */
export const initialMapFilters = Object.freeze({ topic: "all", sort: "nearest", when: "", min: null, max: null });

/** @param {MapFilters} filters */
export function countMapFilters(filters) {
  return Number(filters.topic !== "all") + Number(filters.sort !== "nearest") + Number(!!filters.when)
    + Number(filters.min !== null || filters.max !== null);
}

/** @param {string} title @param {string} category */
export function eventMapTopic(title, category) {
  if (/کارگاه|ورکشاپ|آموزش/.test(title)) return "workshops";
  if (/نمایشگاه|گالری/.test(title)) return "galleries";
  if (/تئاتر|تآتر|تاتر|نمایش |فیلم|سینما/.test(title)) return "cinema";
  if (/گردش|پیاده‌روی|شهرگردی/.test(title)) return "city";
  if (category === "books") return "books";
  if (category === "games" || /دورهمی|نشست|باشگاه/.test(title)) return "games";
  if (category === "music" || /کنسرت|موسیقی/.test(title)) return "music";
  return category === "art" ? "art" : "";
}

/** The returned offsets are inclusive. Iran's weekend is Thursday and Friday.
 *  @param {string} when @param {number} weekday Sunday is 0.
 */
export function mapDayOffsets(when, weekday) {
  if (when === "today") return [0, 0];
  if (when === "tomorrow") return [1, 1];
  if (when === "week") return [0, 6];
  if (when === "weekend") {
    const thursday = (4 - weekday + 7) % 7;
    return weekday === 5 ? [0, 0] : [thursday, thursday + 1];
  }
  return null;
}

/** @param {number | null | undefined} price @param {{min: number | null, max: number | null}} filters */
export function inMapPriceRange(price, { min, max }) {
  if (min === null && max === null) return true;
  return typeof price === "number" && price > 0 && (min === null || price >= min) && (max === null || price <= max);
}

/** @param {{filters: MapFilters, prices: number[], city: string, count: (filters: MapFilters) => number, apply: (filters: MapFilters) => void}} options */
export function openMapEventFilters(options) {
  return openEventFilterDialog({
    ...options,
    title: "فیلترهای نقشه",
    defaults: initialMapFilters,
    topics: mapTopics,
    sortOptions: sorts,
    topicIcon: value => `<img src="/map-discovery/${value}.webp" width="24" height="24" alt="">`,
  });
}

export function openEventFilterDialog({
  title, defaults, filters, prices, city, count, apply, topics, topicIcon, sortOptions, moreFields,
}) {
  let draft = { ...filters };
  const maxPrice = prices.reduce((max, price) => Math.max(max, price), Math.max(draft.min ?? 0, draft.max ?? 0));
  const step = maxPrice >= 10000 ? 1000 : 1;
  const ceiling = Math.ceil(maxPrice / step) * step;
  const bins = Array(24).fill(0);
  for (const price of prices) {
    bins[Math.min(bins.length - 1, Math.floor(price / ceiling * bins.length))]++;
  }
  const peak = Math.max(...bins, 1);
  const dialog = document.createElement("dialog");
  dialog.className = "map-filter-dialog";
  dialog.setAttribute("aria-label", title);
  const choices = (name, label, options) => `<fieldset>
    <legend>${label}</legend><div class="map-filter-choices" data-options="${name}">
      ${options.map(([value, nameLabel]) => `<label class="map-filter-choice">
        <input type="radio" name="${name}" value="${value}">
        ${name === "topic" ? topicIcon(value) : ""}
        <span>${nameLabel}</span>
      </label>`).join("")}
    </div></fieldset>`;
  dialog.innerHTML = `
    <header class="map-filter-header">
      <h2>${title}</h2>
      <button type="button" class="map-filter-close" aria-label="بستن" autofocus>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
      </button>
    </header>
    <form>
      <div class="map-filter-fields">
        ${choices("topic", "موضوع", topics)}
        ${sortOptions.length ? choices("sort", "مرتب‌سازی", sortOptions) : ""}
        ${choices("when", "زمان برگزاری", times)}
        <fieldset class="map-filter-price">
          <legend>بازهٔ قیمت</legend>
          <output aria-live="polite"></output>
          ${ceiling ? `<div class="map-filter-range" dir="ltr">
            <div class="map-filter-bars" aria-hidden="true">${bins.map(n => `<i style="--height:${n / peak * 100}%"></i>`).join("")}</div>
            <div class="map-filter-track"></div>
            <input type="range" name="min" min="0" max="${ceiling}" step="${step}" aria-label="حداقل قیمت به تومان">
            <input type="range" name="max" min="0" max="${ceiling}" step="${step}" aria-label="حداکثر قیمت به تومان">
          </div>` : ""}
          <p class="map-filter-price-help"></p>
        </fieldset>
        ${moreFields ? moreFields(choices) : ""}
      </div>
      <footer class="map-filter-actions">
        <button type="submit" class="map-filter-apply" aria-live="polite"></button>
        <button type="reset">پاک کردن</button>
      </footer>
    </form>`;
  const form = dialog.querySelector("form");
  const lower = form.querySelector('[name="min"]');
  const upper = form.querySelector('[name="max"]');
  const range = form.querySelector(".map-filter-range");
  const summary = form.querySelector("output");
  const submit = form.querySelector('button[type="submit"]');
  form.querySelector(".map-filter-price-help").textContent = prices.length
    ? "توزیع قیمت بلیت‌ها" + (city ? " در " + city : "")
    : "قیمت بلیتی ثبت نشده است.";
  const amount = (price) => number.format(price) + " تومان";
  function update() {
    if (range) {
      lower.value = String(draft.min ?? 0);
      upper.value = String(draft.max ?? ceiling);
      lower.setAttribute("aria-valuetext", amount(lower.valueAsNumber));
      upper.setAttribute("aria-valuetext", draft.max === null ? "بدون سقف قیمت" : amount(upper.valueAsNumber));
      range.style.setProperty("--low", lower.valueAsNumber / ceiling * 100 + "%");
      range.style.setProperty("--high", upper.valueAsNumber / ceiling * 100 + "%");
    }
    if (draft.price === "unknown") summary.textContent = "قیمت اعلام نشده";
    else if (draft.min !== null && draft.max !== null)
      summary.textContent = number.format(draft.min) + " تا " + amount(draft.max);
    else if (draft.min !== null) summary.textContent = "از " + amount(draft.min);
    else if (draft.max !== null) summary.textContent = "تا " + amount(draft.max);
    else summary.textContent = { free: "رایگان", paid: "پولی" }[draft.price] || "همهٔ قیمت‌ها";
    submit.textContent = "اعمال فیلترها (" + number.format(count(draft)) + ")";
  }
  function selectDraft() {
    const hasRange = draft.min !== null || draft.max !== null;
    for (const choice of form.querySelectorAll('input[type="radio"]')) {
      const overridden = (choice.name === "when" && draft.day) || (choice.name === "price" && hasRange);
      choice.checked = !overridden && draft[choice.name] === choice.value;
    }
    for (const select of form.querySelectorAll("select")) select.value = String(draft[select.name]);
    update();
  }
  form.addEventListener("input", (event) => {
    const input = event.target;
    if (input === lower || input === upper) {
      if (draft.price) draft.price = "";
      if (input === lower) {
        draft.min = Math.min(lower.valueAsNumber, upper.valueAsNumber - step) || null;
      } else {
        const value = Math.max(upper.valueAsNumber, lower.valueAsNumber + step);
        draft.max = value === ceiling ? null : value;
      }
    } else if (input.name === "day") {
      draft.day = Number(input.value);
      if (draft.day) draft.when = "";
    } else {
      draft[input.name] = input.value;
      if (input.name === "when" && "day" in draft) draft.day = 0;
      if (input.name === "when" && "until" in draft) draft.until = 0;
      if (input.name === "price") draft.min = draft.max = null;
    }
    selectDraft();
  });
  form.addEventListener("reset", (event) => {
    event.preventDefault();
    draft = { ...defaults };
    selectDraft();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    dialog.close();
    apply(draft);
  });
  dialog.querySelector(".map-filter-close").onclick = () => dialog.close();
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)
      dialog.close();
  });
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  document.body.append(dialog);
  selectDraft();
  dialog.showModal();
  return () => { if (dialog.open) dialog.close(); };
}
