(() => {
  "use strict";

  const key = "hmghadam.landing.theme";
  const system = window.matchMedia("(prefers-color-scheme: dark)");
  let button;

  function preference() {
    let saved;
    try {
      saved = localStorage.getItem(key);
    } catch {}
    return ["light", "dark"].includes(saved) ? saved : system.matches ? "dark" : "light";
  }

  function apply(mode) {
    const dark = mode === "dark";
    document.documentElement.dataset.theme = mode;
    document.getElementById("favicon-dark").media = dark ? "all" : "not all";
    document.getElementById("favicon-light").media = dark ? "not all" : "all";
    document.getElementById("theme-meta").content = dark ? "#111827" : "#ffffff";
    if (!button) return;
    const label = dark ? "تغییر به حالت روشن" : "تغییر به حالت تیره";
    button.setAttribute("aria-label", label);
    button.title = label;
    button.querySelector("use").setAttribute("href", dark ? "#i-sun" : "#i-moon");
  }

  apply(preference());
  document.addEventListener("DOMContentLoaded", () => {
    button = document.getElementById("theme-toggle");
    button.hidden = false;
    apply(preference());
    button.addEventListener("click", () => {
      const mode = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(key, mode);
      } catch {}
      apply(mode);
    });
  });
  system.addEventListener("change", () => apply(preference()));
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) apply(preference());
  });
  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) apply(preference());
  });
})();
