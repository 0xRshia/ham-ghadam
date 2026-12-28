const sizeKey = "hmghadam.magazine.size";

export function setupReader(signal, note) {
  const index = document.getElementById("reading-index");
  const body = document.getElementById("article-text");
  const header = document.querySelector(".topbar");
  const desktop = matchMedia("(min-width: 861px)");
  const links = Array.from(index?.querySelectorAll("a[href^='#']") || []);
  const headings = links.map(link => document.getElementById(link.hash.slice(1)));
  const progress = header.querySelector(".reading-progress");
  let selected = -1, frame = 0;

  function updatePosition() {
    frame = 0;
    const end = window.scrollY + body.getBoundingClientRect().bottom - document.documentElement.clientHeight;
    progress.style.transform = "scaleX(" + Math.min(1, window.scrollY / Math.max(1, end)) + ")";
    const landmark = header.getBoundingClientRect().bottom + 48;
    const position = headings.findLastIndex(heading => heading.getBoundingClientRect().top <= landmark);
    if (selected === position) return;
    links[selected]?.removeAttribute("aria-current");
    links[position]?.setAttribute("aria-current", "location");
    selected = position;
  }
  function requestUpdate() {
    if (!frame) frame = requestAnimationFrame(updatePosition);
  }
  function setIndexLayout() {
    if (index) index.open = desktop.matches;
    requestUpdate();
  }
  setIndexLayout();
  desktop.addEventListener("change", setIndexLayout, { signal });
  index?.addEventListener("click", event => {
    const link = event.target.closest("a");
    if (!link || desktop.matches || event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    index.open = false;
    document.getElementById(link.hash.slice(1)).focus({ preventScroll: true });
  }, { signal });
  window.addEventListener("scroll", requestUpdate, { passive: true, signal });
  window.addEventListener("resize", requestUpdate, { signal });
  const observer = new ResizeObserver(requestUpdate);
  observer.observe(document.body);
  signal.addEventListener("abort", () => { observer.disconnect(); cancelAnimationFrame(frame); });

  const sizes = document.querySelector(".text-size");
  let size = 0;
  function apply(value) {
    size = Math.min(5, Math.max(-2, Number.isInteger(value) ? value : 0));
    body.style.setProperty("--adjust", size * 0.125 + "rem");
    sizes.querySelector('[data-size="-1"]').disabled = size === -2;
    sizes.querySelector('[data-size="1"]').disabled = size === 5;
  }
  function restore() {
    try { apply(Number(localStorage.getItem(sizeKey))); } catch { apply(0); }
  }
  sizes.hidden = false;
  restore();
  window.addEventListener("storage", e => { if (!e.key || e.key === sizeKey) restore(); }, { signal });
  window.addEventListener("pageshow", restore, { signal });
  sizes.addEventListener("click", event => {
    const button = event.target.closest("[data-size]");
    if (!button) return;
    const delta = Number(button.dataset.size);
    apply(delta ? size + delta : 0);
    try { localStorage.setItem(sizeKey, String(size)); } catch { /* session only */ }
  }, { signal });

  const share = document.querySelector(".share-article");
  share.hidden = false;
  share.addEventListener("click", async () => {
    const url = location.origin + location.pathname;
    if (navigator.share) {
      try { await navigator.share({ title: document.title, url }); return; }
      catch (error) { if (error.name === "AbortError") return; }
    }
    try {
      await navigator.clipboard.writeText(url);
      note("لینک مقاله کپی شد.");
    } catch {
      window.prompt("لینک مقاله رو کپی کن", url);
    }
  }, { signal });
}
