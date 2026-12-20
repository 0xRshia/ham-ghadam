(() => {
  "use strict";

  const index = document.getElementById("reading-index");
  const body = document.getElementById("article-text");
  const header = document.querySelector(".site-header");
  const desktop = matchMedia("(min-width: 821px)");
  const links = Array.from(index.querySelectorAll("a[href^='#']"));
  const headings = links.map((link) => document.getElementById(link.hash.slice(1)));
  const progress = document.createElement("span");
  progress.className = "reading-progress";
  progress.setAttribute("aria-hidden", "true");
  header.append(progress);

  let selected = -1;
  let scheduled = false;
  function updatePosition() {
    scheduled = false;
    const usableHeight = document.documentElement.clientHeight;
    const end = window.scrollY + body.getBoundingClientRect().bottom - usableHeight;
    const fraction = Math.max(0, Math.min(1, window.scrollY / Math.max(1, end)));
    progress.style.transform = "scaleX(" + fraction + ")";
    const landmark = header.getBoundingClientRect().bottom + 48;
    let position = headings.length - 1;
    while (position >= 0 && headings[position].getBoundingClientRect().top > landmark) position--;
    if (position === -1 && body.getBoundingClientRect().top <= usableHeight) position = 0;
    if (selected === position) return;
    links[selected]?.removeAttribute("aria-current");
    links[position]?.setAttribute("aria-current", "location");
    selected = position;
  }
  function requestUpdate() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(updatePosition);
  }
  function setIndexLayout() {
    index.open = desktop.matches;
    requestUpdate();
  }
  setIndexLayout();
  desktop.addEventListener("change", setIndexLayout);
  index.addEventListener("click", (event) => {
    const link = event.target.closest("a");
    if (
      !link ||
      desktop.matches ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey
    )
      return;
    index.open = false;
    document.getElementById(link.hash.slice(1)).focus({ preventScroll: true });
  });
  window.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", requestUpdate);
  window.addEventListener("pageshow", requestUpdate);
  if ("ResizeObserver" in window) new ResizeObserver(requestUpdate).observe(document.body);
})();
