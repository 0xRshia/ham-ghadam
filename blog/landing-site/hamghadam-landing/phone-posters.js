const phoneLayout = "(max-width: 650px)";

export function isPhonePosterLayout() {
  return window.matchMedia(phoneLayout).matches;
}

/** @param {HTMLElement} track @param {(index: number, focus: boolean) => void} onSelect */
export function mountPhonePosters(track, onSelect) {
  const stage = track.parentElement;
  const posters = [...track.querySelectorAll(".topic-poster")];
  const count = posters.length;
  const mobile = window.matchMedia(phoneLayout);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const events = new AbortController();
  const { signal } = events;
  const wrap = value => ((value % count) + count) % count;
  const signedOffset = value => wrap(value + count / 2) - count / 2;
  let position = 0;
  let target = 0;
  let frame = 0;
  let wheelTimer;
  let gesture = null;
  let suppressClick = false;

  function paint() {
    // A card changes sides only beyond the three visible slots.
    posters.forEach((poster, index) => {
      const offset = signedOffset(position - index);
      poster.style.setProperty("--phone-position", String(offset));
      poster.style.setProperty("--phone-layer", String(Math.round(30 - Math.abs(offset) * 10)));
    });
  }

  function stopMotion() {
    cancelAnimationFrame(frame);
    frame = 0;
    clearTimeout(wheelTimer);
  }

  function reset() {
    stopMotion();
    gesture = null;
    suppressClick = false;
    if (mobile.matches) {
      position = target = posters.findIndex(poster => poster.dataset.slot === "0");
      paint();
    }
  }

  function animateTo(index, focus = false) {
    if (!mobile.matches) return false;
    stopMotion();
    target = index;
    const from = position;
    const distance = index - from;
    const duration = Math.min(460, 275 + Math.abs(distance) * 90);
    const start = performance.now();

    function finish() {
      frame = 0;
      position = target = wrap(index);
      paint();
      onSelect(position, focus);
    }

    function advance(now) {
      const progress = Math.max(0, Math.min(1, (now - start) / duration));
      if (progress >= 1) {
        finish();
        return;
      }
      position = from + distance * (1 - (1 - progress) ** 3);
      paint();
      frame = requestAnimationFrame(advance);
    }

    if (reducedMotion.matches || Math.abs(distance) < 0.001) finish();
    else frame = requestAnimationFrame(advance);
    return true;
  }

  stage.addEventListener("pointerdown", event => {
    if (!mobile.matches || !event.isPrimary || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    suppressClick = false;
    gesture = {
      id: event.pointerId, x: event.clientX, y: event.clientY, origin: position,
      dragging: false, lastX: event.clientX, lastTime: event.timeStamp, velocity: 0,
      stepWidth: track.clientWidth / 3,
    };
  }, { signal });

  stage.addEventListener("pointermove", event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!gesture.dragging) {
      if (Math.abs(dy) > 9 && Math.abs(dy) > Math.abs(dx)) {
        gesture = null;
        return;
      }
      if (Math.abs(dx) < Math.max(7, Math.abs(dy) * 1.25)) return;
      stopMotion();
      gesture.origin = position;
      gesture.dragging = true;
      stage.setPointerCapture(event.pointerId);
    }

    const elapsed = event.timeStamp - gesture.lastTime;
    if (elapsed > 0) gesture.velocity = (event.clientX - gesture.lastX) / elapsed;
    gesture.lastX = event.clientX;
    gesture.lastTime = event.timeStamp;
    position = gesture.origin + dx / gesture.stepWidth;
    paint();
  }, { signal });

  function release(event) {
    if (!gesture || gesture.id !== event.pointerId) return;
    const { dragging, lastTime, velocity, stepWidth } = gesture;
    gesture = null;
    if (!dragging) return;
    suppressClick = true;
    const projection = event.type === "pointerup" && event.timeStamp - lastTime < 80
      ? Math.max(-0.3, Math.min(0.3, velocity * 70 / stepWidth))
      : 0;
    animateTo(Math.round(position + projection));
  }

  stage.addEventListener("pointerup", release, { signal });
  stage.addEventListener("pointercancel", release, { signal });
  stage.addEventListener("pointerleave", () => {
    if (!gesture?.dragging) gesture = null;
  }, { signal });
  stage.addEventListener("lostpointercapture", event => {
    if (event.target === stage) release(event);
  }, { signal });
  stage.addEventListener("click", event => {
    if (!mobile.matches || !suppressClick || event.detail === 0) return;
    event.preventDefault();
    event.stopPropagation();
  }, { capture: true, signal });

  stage.addEventListener("wheel", event => {
    if (!mobile.matches || event.ctrlKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    event.preventDefault();
    stopMotion();
    const step = track.clientWidth / 3;
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? track.clientWidth
      : event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
    position -= event.deltaX * unit / step;
    paint();
    wheelTimer = setTimeout(() => animateTo(Math.round(position)), 100);
  }, { passive: false, signal });

  mobile.addEventListener("change", reset, { signal });
  reset();
  return {
    select: (index, focus = false) => animateTo(Math.round(position + signedOffset(index - position)), focus),
    step: (direction, focus = false) => animateTo((frame ? target : Math.round(position)) + direction, focus),
    reset,
    dispose() {
      stopMotion();
      events.abort();
    },
  };
}
