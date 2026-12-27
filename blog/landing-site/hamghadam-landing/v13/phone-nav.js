// The homepage and magazine share four destinations, one lens and the same scroll thresholds.
(() => {
  "use strict";
  const nav = document.getElementById("nav");
  if (!nav) return;
  const tabs = Array.from(nav.querySelectorAll("a"));
  const lens = nav.querySelector(".lens");
  const phone = matchMedia("(max-width:959.98px)");
  const motionOff = matchMedia("(prefers-reduced-motion:reduce)");
  const landing = !!document.getElementById("experiences");
  // The last section above the threshold is the current destination.
  const sections = landing ? tabs.map((a) => document.getElementById(a.hash.slice(1))).reverse() : [];
  let active = Math.max(0, tabs.findIndex((a) => a.hasAttribute("aria-current"))),
    drag = null,
    skipUntil = 0,
    travel = 0,
    previous = 0,
    frame = 0,
    target = null,
    settle;
  function select(index) {
    if (index === active) return;
    active = index;
    nav.style.setProperty("--active", index);
    tabs.forEach((a, i) =>
      i === index ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"),
    );
  }
  function show() {
    nav.classList.remove("short");
    previous = Math.max(0, scrollY);
    travel = 0;
  }
  function sync() {
    if (!landing || target !== null || drag) return;
    const section = sections.find(
      (el) => el && el.getBoundingClientRect().top <= Math.min(190, innerHeight * 0.34),
    );
    select(
      Math.max(
        0,
        tabs.findIndex((a) => a.hash === "#" + section?.id),
      ),
    );
  }
  function release() {
    clearTimeout(settle);
    target = null;
    previous = scrollY;
    travel = 0;
    sync();
  }
  function update() {
    frame = 0;
    if (!phone.matches) return;
    const y = Math.max(0, Math.min(scrollY, document.documentElement.scrollHeight - innerHeight));
    const dy = y - previous;
    previous = y;
    if (drag || document.querySelector("dialog[open]")) {
      travel = 0;
      return;
    }
    if (target !== null) {
      clearTimeout(settle);
      settle = setTimeout(release, 145);
      return;
    }
    sync();
    if (nav.querySelector(":focus-visible") || y < 40) {
      show();
      return;
    }
    if (Math.sign(dy) !== Math.sign(travel)) travel = 0;
    travel += dy;
    if (travel >= 32 && y > 75) nav.classList.add("short");
    else if (travel <= -9) nav.classList.remove("short");
  }
  nav.addEventListener(
    "click",
    (e) => {
      if (performance.now() < skipUntil && e.detail) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const link = e.target.closest("a");
      if (!link || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      target = tabs.indexOf(link);
      select(target);
      show();
      clearTimeout(settle);
      settle = setTimeout(release, 650);
    },
    true,
  );
  nav.addEventListener("pointerdown", (e) => {
    const link = e.target.closest("a[aria-current]");
    if (!link || !e.isPrimary || e.button !== 0) return;
    const r = lens.getBoundingClientRect(),
      bar = nav.getBoundingClientRect();
    drag = {
      id: e.pointerId,
      link,
      start: e.clientX,
      offset: e.clientX - r.left - r.width / 2,
      w: r.width,
      right: bar.right - 7,
    };
    link.setPointerCapture(e.pointerId);
  });
  nav.addEventListener("pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId || (!drag.moving && Math.abs(e.clientX - drag.start) < 5)) return;
    drag.moving = true;
    nav.classList.add("dragging");
    const x = drag.right - e.clientX + drag.offset - drag.w / 2;
    const bound = Math.max(0, Math.min(3 * drag.w, x));
    const overshoot = motionOff.matches
      ? 0
      : Math.sign(x - bound) * 12 * (1 - Math.exp(-Math.abs(x - bound) / 12));
    nav.style.setProperty("--slide-x", -(bound + overshoot) + "px");
    drag.index = Math.round(bound / drag.w);
  });
  function cancel() {
    drag = null;
    nav.classList.remove("dragging");
  }
  nav.addEventListener("pointerup", (e) => {
    if (drag?.id !== e.pointerId) return;
    const d = drag;
    cancel();
    if (!d.moving) return;
    skipUntil = performance.now() + 350;
    if (d.index !== active) tabs[d.index].click();
    else show();
  });
  nav.addEventListener("pointercancel", cancel);
  nav.addEventListener("lostpointercapture", cancel);
  nav.addEventListener("focusin", (e) => {
    if (e.target.matches(":focus-visible")) show();
  });
  window.addEventListener(
    "scroll",
    () => {
      if (!frame) frame = requestAnimationFrame(update);
    },
    { passive: true },
  );
  window.addEventListener("pageshow", () => {
    show();
    sync();
  });
  window.addEventListener("resize", sync);
  phone.addEventListener("change", () => {
    cancel();
    show();
    sync();
  });
  show();
  sync();
  // Treat opening a section URL just like tapping the corresponding bottom tab.
  const initial = landing && tabs.find((a) => a.hash === location.hash);
  if (phone.matches && initial) {
    target = tabs.indexOf(initial);
    select(target);
    settle = setTimeout(release, 1000);
  }
})();
