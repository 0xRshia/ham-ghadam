(() => {
  if (typeof window === "undefined" || window.HamghadamAnalyticsReady) return;

  const queued = window.HamghadamAnalyticsQueue;
  window.HamghadamAnalyticsReady = true;
  delete window.HamghadamAnalyticsQueue;

  const { hostname, origin, pathname, protocol, search } = window.location;
  const landingTargets = new Map([
    ["hmghadam.app", "https://web.hmghadam.app"],
    ["blog-stage.hmghadam.app", "https://stage.hmghadam.app"],
  ]);
  const eventHosts = new Set(["web.hmghadam.app", "stage.hmghadam.app"]);
  const loopback = new Set(["localhost", "127.0.0.1", "[::1]"]);
  const landingTarget = landingTargets.get(hostname);
  const pageView = !landingTarget ? null : pathname === "/" ? "landing_view"
    : /^\/blog(?:\/[^/]+)?\/?$/.test(pathname) ? "journal_view" : null;
  const endpoint = protocol === "https:" && landingTarget
    ? `${landingTarget}/api/analytics`
    : (protocol === "https:" && eventHosts.has(hostname)) || (protocol === "http:" && loopback.has(hostname))
      ? `${origin}/api/analytics`
      : null;
  const { navigator } = window;
  const doNotTrack = [navigator.doNotTrack, window.doNotTrack, navigator.msDoNotTrack]
    .some(value => value === "1" || value === "yes");
  if (!endpoint || doNotTrack || navigator.globalPrivacyControl === true || navigator.webdriver ||
    /bot\b|crawler|spider|headlesschrome|slurp|facebookexternalhit/i.test(navigator.userAgent)) return;

  const sources = new Map([
    ["instagram", "instagram"], ["ig", "instagram"], ["telegram", "telegram"], ["tg", "telegram"],
    ["google", "search"], ["bing", "search"], ["duckduckgo", "search"], ["yahoo", "search"], ["yandex", "search"],
  ]);
  const belongsTo = (host, suffix) => host === suffix || host.endsWith(`.${suffix}`);
  function sourceChannel() {
    const campaign = new URLSearchParams(search).get("utm_source")?.trim().toLowerCase();
    if (sources.has(campaign)) return sources.get(campaign);
    if (!document.referrer) return "direct";
    try {
      const host = new URL(document.referrer).hostname;
      if (belongsTo(host, "hmghadam.app")) return undefined;
      if (belongsTo(host, "instagram.com")) return "instagram";
      if (belongsTo(host, "t.me") || belongsTo(host, "telegram.org")) return "telegram";
      if (/(?:^|\.)google\.(?:com(?:\.[a-z]{2})?|[a-z]{2}(?:\.[a-z]{2})?)$/i.test(host) ||
        ["bing.com", "duckduckgo.com", "yahoo.com", "yandex.com", "yandex.ru"].some(domain => belongsTo(host, domain))) {
        return "search";
      }
      return "referral";
    } catch {
      return "other";
    }
  }

  const channel = sourceChannel();
  const names = new Set([
    "landing_view", "journal_view", "discovery_view", "search_submitted", "search_no_results", "event_view",
    "map_pin_opened", "event_saved", "directions_clicked", "booking_started",
  ]);
  const maxPending = 20;
  const maxBatch = 10;
  const duplicateWindowMs = 2_000;
  const pending = [];
  const recent = new Map();
  let timer;
  let inFlight = false;
  let wasVisible = false;
  let pageViewRecorded = false;

  function flush() {
    window.clearTimeout(timer);
    timer = undefined;
    if (!wasVisible || inFlight || !pending.length) return;
    inFlight = true;
    const events = pending.splice(0, maxBatch);
    // Wait for the collector to set the browser's visitor cookie before the next batch.
    const settle = () => {
      inFlight = false;
      flush();
    };
    void window.fetch(endpoint, {
      method: "POST",
      mode: "cors",
      credentials: "include",
      referrerPolicy: "no-referrer",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events }),
    }).then(settle, settle);
  }

  function record(detail) {
    const name = detail?.name;
    if (!names.has(name) || pending.length >= maxPending) return;
    const eventKey = detail.event_key;
    if (eventKey !== undefined && (typeof eventKey !== "string" || !/^[a-zA-Z0-9._:-]{1,120}$/.test(eventKey))) return;
    const now = Date.now();
    for (const [key, time] of recent) {
      if (now - time > duplicateWindowMs) recent.delete(key);
    }
    const key = `${name}:${eventKey ?? ""}`;
    if (recent.has(key)) return;
    if (recent.size >= 128) recent.delete(recent.keys().next().value);
    recent.set(key, now);
    pending.push({ name, event_key: eventKey, channel });
    if (document.visibilityState !== "visible" || inFlight) return;
    // Start the keepalive request before following an outbound booking or directions link.
    if (name === "booking_started" || name === "directions_clicked") flush();
    else if (timer === undefined) timer = window.setTimeout(flush, 0);
  }

  function observeVisibility() {
    if (document.visibilityState !== "visible") {
      flush();
      return;
    }
    wasVisible = true;
    if (pageView && !pageViewRecorded) {
      pageViewRecorded = true;
      record({ name: pageView });
    }
    if (pending.length && !inFlight && timer === undefined) timer = window.setTimeout(flush, 0);
  }

  window.addEventListener("hmghadam:analytics", event => record(event.detail));
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", observeVisibility);
  observeVisibility();
  if (Array.isArray(queued)) queued.slice(0, maxPending).forEach(record);
})();
