// The five posters form a rotating window. The three middle slots are visible.
export function isPhonePosterLayout() {
  return window.matchMedia("(max-width: 650px)").matches;
}

/** @param {HTMLElement} track */
function scrollPosition(track) {
  const selected = track.querySelector('[data-slot="0"]');
  const card = selected.getBoundingClientRect();
  const rail = track.getBoundingClientRect();
  return (rail.left + rail.width / 2 - card.left - card.width / 2) / card.width;
}

/** @param {HTMLElement} track */
export function centerPhonePosters(track) {
  if (!isPhonePosterLayout()) return;
  track.style.removeProperty("--poster-scroll");
  track.scrollLeft -= scrollPosition(track) * track.clientWidth / 3;
}

/** @param {HTMLElement} track @param {(steps: number) => void} turn */
export function watchPhonePosters(track, turn) {
  function settle() {
    if (!isPhonePosterLayout()) return;
    const steps = Math.round(scrollPosition(track));
    if (steps) turn(-steps);
  }

  const nativeEnd = "onscrollend" in track;
  let timer;
  function scroll() {
    if (!isPhonePosterLayout()) return;
    // Follow the swipe along the curve so the arriving card is already raised at the snap point.
    track.style.setProperty("--poster-scroll", String(scrollPosition(track)));
    if (!nativeEnd) {
      clearTimeout(timer);
      timer = setTimeout(settle, 150);
    }
  }
  track.addEventListener("scroll", scroll, { passive: true });
  if (nativeEnd) track.addEventListener("scrollend", settle);
  const observer = new ResizeObserver(() => centerPhonePosters(track));
  observer.observe(track);
  centerPhonePosters(track);
  return () => {
    clearTimeout(timer);
    track.removeEventListener("scroll", scroll);
    track.removeEventListener("scrollend", settle);
    observer.disconnect();
  };
}
