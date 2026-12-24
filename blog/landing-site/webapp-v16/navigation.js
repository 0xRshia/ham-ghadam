// The static discovery page and the React account shell share the same dock.
export const navigationPaths = {
  home: "M3 10q0-1 1-2l6-5q2-1.6 4 0l6 5q1 1 1 2v8q0 3-3 3h-3v-6a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v6H6q-3 0-3-3z",
  search: "M18.5 10.7a7.8 7.8 0 1 1-15.6 0 7.8 7.8 0 1 1 15.6 0ZM16.6 16.6l4.7 4.7",
  map: "m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2zm6-2v16m6-14v16",
  user: "M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM15.1 9a3.1 3.1 0 1 1-6.2 0 3.1 3.1 0 1 1 6.2 0ZM5.5 19c2-6.5 11-6.5 13 0",
};

/** @param {HTMLElement} nav */
export function connectNavigation(nav) {
  const controller = new AbortController();
  const { signal } = controller;
  let previousY = 0, travel = 0, frame = 0, drag, skipTapUntil = 0;
  function reveal() {
    nav.classList.remove("short");
    travel = 0;
    previousY = Math.max(0, window.scrollY);
  }
  function followScroll() {
    frame = 0;
    const y = Math.max(0, Math.min(window.scrollY, document.documentElement.scrollHeight - innerHeight));
    const dy = y - previousY;
    previousY = y;
    if (drag || document.querySelector("dialog[open]")) {
      travel = 0;
      return;
    }
    if (nav.querySelector(":focus-visible") || y < 40) return reveal();
    if (Math.sign(dy) !== Math.sign(travel)) travel = 0;
    travel += dy;
    if (travel >= 32 && y > 75) nav.classList.add("short");
    else if (travel <= -9) nav.classList.remove("short");
  }
  window.addEventListener("scroll", () => {
    if (!frame) frame = requestAnimationFrame(followScroll);
  }, { passive: true, signal });
  window.addEventListener("pageshow", reveal, { signal });
  nav.addEventListener("focusin", e => {
    if (e.target.matches(":focus-visible")) reveal();
  }, { signal });

  // Preserve native button taps and link navigation unless the lens was dragged.
  nav.addEventListener("pointerdown", e => {
    const active = e.target.closest('[aria-current="page"]');
    if (!active || e.button !== 0 || !e.isPrimary) return;
    const tabs = [...nav.querySelectorAll("button, a")];
    drag = { active, tabs, start: e.clientX, width: active.getBoundingClientRect().width,
      from: tabs.indexOf(active), pointer: e.pointerId };
    active.setPointerCapture(e.pointerId);
  }, { signal });
  nav.addEventListener("pointermove", e => {
    if (!drag || drag.pointer !== e.pointerId) return;
    const delta = drag.start - e.clientX;
    if (drag.index === undefined && Math.abs(delta) < 5) return;
    const offset = Math.min(drag.tabs.length - 1, Math.max(0, drag.from + delta / drag.width));
    drag.index = Math.round(offset);
    nav.classList.add("dragging");
    nav.style.setProperty("--move", -offset * drag.width + "px");
  }, { signal });
  function end(e) {
    if (!drag || drag.pointer !== e.pointerId) return;
    const { active, tabs, index } = drag;
    drag = null;
    nav.classList.remove("dragging");
    if (e.type !== "pointerup" || index === undefined) return;
    skipTapUntil = performance.now() + 350;
    if (tabs[index] !== active) tabs[index].click();
  }
  nav.addEventListener("pointerup", end, { signal });
  nav.addEventListener("pointercancel", end, { signal });
  nav.addEventListener("lostpointercapture", end, { signal });
  nav.addEventListener("click", e => {
    if (performance.now() < skipTapUntil && e.detail) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, { capture: true, signal });
  reveal();
  return { reveal, destroy() { controller.abort(); cancelAnimationFrame(frame); } };
}
