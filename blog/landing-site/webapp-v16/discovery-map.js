"use strict";

// The vector layer, posters and bundled Tehran image share one Web Mercator
// camera. Keep pan, pinch and poster selection available while tiles load.
window.DiscoveryMap = (() => {
  const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
  const degrees = 180 / Math.PI;
  function project([lat, lng]) {
    const y = Math.asinh(Math.tan(clamp(lat, -85.051129, 85.051129) / degrees));
    return { x: lng / 360, y: -y / (2 * Math.PI) };
  }
  function coordinates({ x, y }) {
    return [degrees * Math.atan(Math.sinh(-y * 2 * Math.PI)), x * 360];
  }
  const tehran = project([35.711, 51.395]);
  const imageScale = 3950 * 360;
  const world = (zoom) => 512 * 2 ** zoom;

  // Raster tiles use the same Mercator projection, with a 256px tile instead
  // of MapLibre's 512px tile. Never request tiles beyond the visible surface.
  function visibleTiles(camera, box) {
    const zoom = Math.floor(camera.zoom) + 1;
    const side = 2 ** zoom;
    const size = world(camera.zoom) / side;
    const x0 = (camera.x + 0.5) * side - box.x / size;
    const y0 = (camera.y + 0.5) * side - box.y / size;
    const tiles = [];
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(side, x0 + box.w / size); x++) {
      for (let y = Math.max(0, Math.floor(y0)); y < Math.min(side, y0 + box.bottom / size); y++) {
        tiles.push({ key: `${zoom}/${x}/${y}`, x: x / side - 0.5, y: y / side - 0.5, side });
      }
    }
    return tiles;
  }

  // Use the app's OpenStreetMap raster fallback without requiring WebGL. Keep
  // the current tiles aligned during gestures and load only the settled view.
  function rasterLayer(base, panel) {
    const images = new Map();
    let timer;
    function position({ x, y, side, image }, camera, box) {
      const scale = world(camera.zoom);
      const left = box.x + (x - camera.x) * scale;
      const top = box.y + (y - camera.y) * scale;
      const size = scale / side;
      image.style.left = Math.round(left) + "px";
      image.style.top = Math.round(top) + "px";
      image.width = Math.round(left + size) - Math.round(left);
      image.height = Math.round(top + size) - Math.round(top);
    }
    function check() {
      const missing = [...images.values()].some(({ image }) => image.complete && !image.naturalWidth);
      panel.classList.toggle("map-unavailable", missing);
    }
    function load(camera, box) {
      const tiles = visibleTiles(camera, box);
      const keep = new Set(tiles.map(tile => tile.key));
      for (const [key, tile] of images) {
        if (keep.has(key)) continue;
        tile.image.remove();
        images.delete(key);
      }
      for (const tile of tiles) {
        if (images.has(tile.key)) continue;
        const image = new Image();
        image.alt = "";
        image.onload = image.onerror = () => {
          if (!image.isConnected) return;
          image.hidden = !image.naturalWidth;
          check();
        };
        image.src = "https://tile.openstreetmap.org/" + tile.key + ".png";
        tile.image = image;
        images.set(tile.key, tile);
        position(tile, camera, box);
        base.append(image);
      }
      check();
    }
    return {
      draw(camera, box) {
        for (const tile of images.values()) position(tile, camera, box);
        clearTimeout(timer);
        timer = setTimeout(() => load(camera, box), 120);
      },
      destroy() {
        clearTimeout(timer);
        base.replaceChildren();
        images.clear();
      },
    };
  }

  // Use great-circle distances for rankings, independent of the camera and zoom.
  function distanceKm([lat, lng], [a, b]) {
    const h = Math.sin((a - lat) / (2 * degrees)) ** 2 +
      Math.cos(lat / degrees) * Math.cos(a / degrees) * Math.sin((b - lng) / (2 * degrees)) ** 2;
    return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
  }

  function byDistance(rows, origin) {
    return rows.map(item => ({
      ...item, distance: item.coordinates ? distanceKm(origin, item.coordinates) : Infinity,
    })).sort((a, b) => a.distance - b.distance);
  }

  function frame(points, width, height, overview) {
    if (!points.length) return { ...tehran, zoom: 12 };
    const xs = points.map((p) => p.x).sort((a, b) => a - b);
    const ys = points.map((p) => p.y).sort((a, b) => a - b);
    const scale = Math.min(width / (xs.at(-1) - xs[0]), height / (ys.at(-1) - ys[0]));
    const zoom = clamp(Math.log2(scale / 512), 1, 15);
    // A remote outlier can collapse an entire city's posters into one pin.
    // Open dense cities near the median event, with a separate fit-all action.
    const cityZoom = height < 105 ? 11 : 12.75;
    if (!overview && zoom < cityZoom && points.length > 12) {
      const mid = Math.floor(points.length / 2);
      const distance = (p) => Math.hypot(p.x - xs[mid], p.y - ys[mid]);
      const nearest = points.reduce((a, b) => distance(a) < distance(b) ? a : b);
      return { x: nearest.x, y: nearest.y, zoom: cityZoom, lead: nearest.item };
    }
    return { x: (xs[0] + xs.at(-1)) / 2, y: (ys[0] + ys.at(-1)) / 2, zoom };
  }

  function groupPosters(points, scale) {
    const width = 65 / scale, height = 80 / scale;
    const groups = [];
    for (const { x, y, item } of points) {
      const group = { x, y, items: [item] };
      // A centroid shift can create another collision. Keep the full weight
      // of previously merged groups, including events at the same address.
      let index;
      while ((index = groups.findIndex((g) => Math.abs(g.x - group.x) < width && Math.abs(g.y - group.y) < height)) >= 0) {
        const [other] = groups.splice(index, 1);
        const ratio = other.items.length / (other.items.length + group.items.length);
        group.x += (other.x - group.x) * ratio;
        group.y += (other.y - group.y) * ratio;
        group.items.unshift(...other.items);
      }
      groups.push(group);
    }
    for (const group of groups) {
      group.cover = group.items.find((e) => e.thumbSrc) || group.items[0];
    }
    return groups;
  }

  // Cluster in Mercator space before clipping. Panning past a control or a
  // screen edge must never move a centroid, swap a cover or split a group.
  function posterLayout(points) {
    let groups, level;
    function at(zoom) {
      // Round down so posters still fit at the smallest zoom in each step.
      const next = Math.floor(zoom * 4) / 4;
      if (level !== next) {
        level = next;
        groups = groupPosters(points, world(level));
      }
      return groups;
    }
    function onScreen(camera, box, selected) {
      const scale = world(camera.zoom);
      const result = [];
      for (const group of at(camera.zoom)) {
        const x = box.x + (group.x - camera.x) * scale;
        const y = box.y + (group.y - camera.y) * scale;
        if (x < 30 || x > box.right - 38 || y < box.top + 78 || y > box.bottom) continue;
        if (x < 88 && y < box.controls) continue;
        const cover = group.items.find(item => item.id === selected) || group.cover;
        result.push({ x, y, cover, items: group.items });
      }
      return result;
    }
    // On short screens a group's centroid can be behind the results sheet
    // even when the selected venue is dead center. Pan only as far as needed.
    function centered(target, box, item) {
      const group = at(target.zoom).find(group => group.items.includes(item));
      if (!group) return target;
      const scale = world(target.zoom);
      const dx = box.width / (2 * scale), dy = box.height / (2 * scale);
      return {
        x: clamp(target.x, group.x - dx, group.x + dx),
        y: clamp(target.y, group.y - dy, group.y + dy),
        zoom: target.zoom,
      };
    }
    function nearby(position, box) {
      const nearest = points[0];
      if (!nearest) return { ...position, zoom: 14 };
      const scale = Math.min(box.width / (2 * Math.abs(nearest.x - position.x)),
        box.height / (2 * Math.abs(nearest.y - position.y)));
      const view = { ...position, zoom: clamp(Math.log2(scale / 512), 1, 14) };
      // The origin must stay centered. A group can be farther away than its
      // nearest venue, so check the actual poster before settling on a zoom.
      while (view.zoom > 1 && !onScreen(view, box, nearest.item.id).some(pin => pin.cover === nearest.item)) {
        view.zoom = Math.max(1, view.zoom - 0.5);
      }
      return view;
    }
    return { onScreen, centered, nearby };
  }

  let sdkReady;
  function loadSdk() {
    sdkReady ??= import("./assets/vendor/maplibre-gl-5.24.0.js").then(async () => {
      const sdk = window.maplibregl;
      await sdk.setRTLTextPlugin(new URL("assets/vendor/mapbox-gl-rtl-text-0.3.0.js", document.baseURI).href, false);
      return sdk;
    });
    return sdkReady;
  }

  function mount(surface, { dark, select, explore, describe, choose, toast }) {
    const panel = surface.parentElement;
    const paper = surface.querySelector(".map-art");
    const layer = surface.querySelector("#mapPins");
    const base = surface.querySelector(".map-base");
    const near = panel.querySelector("#near");
    const plus = panel.querySelector('[data-do="zoom:1"]');
    const minus = panel.querySelector('[data-do="zoom:-1"]');
    const fit = panel.querySelector('.mapSearch [data-do="recenter"]');
    const hint = panel.querySelector(".mapHint");
    const dot = surface.querySelector(".mapOrigin");
    const picker = surface.querySelector(".mapPicker");
    const tools = document.querySelector(".map-tools");
    const locate = tools.querySelector(".myLocation");
    const manual = tools.querySelector(".chooseLocation");
    let position, beforePick, locationRequest = 0;
    const pins = new Map();
    const pointers = new Map();
    let camera = { ...tehran, zoom: 12 };
    let items = [], layout = posterLayout(items), selected = "", visible = [], box, gesture, map, ready = false;
    let animation, pending, settle, timeout, destroyed = false;
    let raster, request;

    function measure() {
      const w = surface.clientWidth, h = surface.clientHeight;
      const side = w >= 820;
      const search = panel.querySelector(".mapSearch"), zoom = panel.querySelector(".zoom");
      const top = search.offsetTop + search.offsetHeight;
      const controls = zoom.offsetTop + zoom.offsetHeight + 78;
      const sheetTop = Math.round(near.getBoundingClientRect().top - surface.getBoundingClientRect().top);
      const bottom = side || beforePick ? h - 24 : sheetTop - 24;
      const right = w - (side && !beforePick ? near.offsetWidth + 26 : 0);
      // Reserve space above each anchor for the entire poster and its badge.
      const left = 58;
      const x = beforePick ? w / 2 : (left + right) / 2;
      const y = beforePick ? h / 2 : (top + bottom + 76) / 2;
      box = {
        w, h, top, bottom, right, controls, x, y,
        width: Math.max(12, right - left - 88),
        height: Math.max(12, bottom - top - 102),
      };
    }
    function mapView() {
      const scale = world(camera.zoom);
      const center = coordinates({
        x: camera.x + (box.w / 2 - box.x) / scale,
        y: camera.y + (box.h / 2 - box.y) / scale,
      });
      return { center: center.reverse(), zoom: camera.zoom };
    }
    function startRaster() {
      if (destroyed || raster) return;
      request.abort();
      clearTimeout(timeout);
      ready = false;
      panel.classList.remove("live-map");
      panel.classList.add("raster-map");
      const instance = map;
      map = null;
      instance?.remove();
      raster = rasterLayer(base, panel);
      draw();
    }
    async function startBase() {
      const controller = new AbortController();
      request = controller;
      const { signal } = controller;
      timeout = setTimeout(startRaster, 12000);
      try {
        const url = "https://tiles.openfreemap.org/styles/" + (dark ? "dark" : "positron");
        const [sdk, style] = await Promise.all([
          loadSdk(),
          fetch(url, { signal }).then(response => {
            if (!response.ok) throw new Error("Map style HTTP " + response.status);
            return response.json();
          }),
        ]);
        if (signal.aborted) return;
        const instance = new sdk.Map({
          container: base, ...mapView(), interactive: false, attributionControl: false, renderWorldCopies: false,
          style,
        });
        map = instance;
        instance.on("style.load", () => {
          for (const layer of instance.getStyle().layers) {
            if (layer.type === "symbol" && (/shield/i.test(layer.id) || layer.id === "highway_name_motorway"))
              instance.setLayoutProperty(layer.id, "visibility", "none");
          }
        });
        // A missing glyph or sprite should not discard a usable street map.
        const needsTiles = Object.keys(style.sources).length > 0;
        let loadedTile = false;
        instance.on("sourcedata", ({ tile }) => {
          if (tile?.state === "loaded") loadedTile = true;
        });
        instance.on("error", ({ tile, sourceId }) => {
          if (!signal.aborted && (tile || sourceId) && (!loadedTile || ready)) startRaster();
        });
        instance.once("webglcontextlost", startRaster);
        instance.once("load", () => {
          if (signal.aborted) return;
          if (needsTiles && !loadedTile) return startRaster();
          clearTimeout(timeout);
          ready = true;
          panel.classList.add("live-map");
          draw();
        });
      } catch {
        if (!signal.aborted) startRaster();
      }
    }
    panel.querySelector(".mapRetry").onclick = () => {
      raster?.destroy();
      raster = null;
      panel.classList.remove("map-unavailable", "raster-map");
      startBase();
    };

    function syncPins(groups) {
      const keep = new Set();
      const focused = layer.contains(document.activeElement);
      for (const group of groups) {
        const e = group.cover;
        let pin = pins.get(e.id);
        if (!pin) {
          pin = document.createElement("button");
          pin.className = "pin posterPin";
          pin.innerHTML = '<img alt="" draggable="false"><b></b>';
          layer.append(pin);
          pins.set(e.id, pin);
        }
        keep.add(e.id);
        pin.style.left = group.x + "px";
        pin.style.top = group.y + "px";
        pin.setAttribute("aria-pressed", e.id === selected);
        if (pin.item === e && pin.members === group.items) continue;
        pin.members = group.items;
        pin.onclick = (event) => {
          if (event.detail && gesture?.dragging) return;
          select(e, group.items);
        };
        pin.item = e;
        pin.count = group.items.length;
        const { label, badge, icon } = describe(e, pin.count);
        pin.title = label;
        pin.setAttribute("aria-label", label);
        const photo = pin.firstElementChild;
        const src = e.thumbSrc || e.src;
        if (photo.getAttribute("src") !== src) {
          pin.querySelector("svg")?.remove();
          // A newly exposed pin stays recognizable even on a slow or failed request.
          photo.hidden = true;
          photo.insertAdjacentHTML("afterend", icon);
          photo.onload = () => {
            photo.hidden = false;
            pin.querySelector("svg")?.remove();
          };
          photo.src = src;
        }
        photo.style.cssText = Poster.cropCss(e, false);
        pin.lastElementChild.textContent = badge;
      }
      for (const [id, pin] of pins) {
        if (keep.has(id)) continue;
        pin.remove();
        pins.delete(id);
      }
      if (focused && !layer.contains(document.activeElement)) (pins.get(selected) || surface).focus({ preventScroll: true });
    }

    function draw() {
      if (destroyed) return;
      const scale = world(camera.zoom);
      const { x, y, w, h } = box;
      camera.x = clamp(camera.x, -0.5, 0.5);
      camera.y = clamp(camera.y, -0.5, 0.5);
      // draw() already runs on the gesture frame. Waiting for MapLibre's next
      // frame would leave the streets one frame behind the posters.
      if (ready) map.jumpTo(mapView()).redraw();
      else {
        const ratio = scale / imageScale;
        const left = x + (tehran.x - camera.x) * scale - 312 * ratio;
        const up = y + (tehran.y - camera.y) * scale - 333 * ratio;
        paper.style.transform = `translate(${left}px,${up}px) scale(${ratio})`;
        paper.hidden = left >= w || up >= h || left + 850 * ratio <= 0 || up + 486 * ratio <= 0;
        raster?.draw(camera, box);
      }
      if (position) {
        dot.style.left = x + (position.x - camera.x) * scale + "px";
        dot.style.top = y + (position.y - camera.y) * scale + "px";
      }
      const groups = layout.onScreen(camera, box, selected);
      visible = groups.flatMap(group => group.items);
      syncPins(groups);
      minus.disabled = camera.zoom <= 1;
      plus.disabled = camera.zoom >= 18;
      fit.disabled = !items.length;
      hint.hidden = !items.length || !!visible.length;
      const count = panel.querySelector(".areaCount");
      const label = items.length ? fa(visible.length) + " در این محدوده" : "بدون مختصات";
      if (count && count.textContent !== label) count.textContent = label;
    }
    function queue() {
      if (pending) return;
      pending = requestAnimationFrame(() => {
        pending = null;
        draw();
      });
    }
    function stop() {
      cancelAnimationFrame(animation);
      clearTimeout(settle);
    }
    function move(next, animate = true) {
      stop();
      // Avoid requesting streets along the entire journey between distant cities.
      const travel = Math.hypot(next.x - camera.x, next.y - camera.y) * world(Math.min(next.zoom, camera.zoom));
      if (!animate || MotionUI.off() || travel > 2 * Math.max(box.w, box.h) || Math.abs(next.zoom - camera.zoom) > 2) {
        camera = next;
        draw();
        return;
      }
      const start = performance.now(), from = camera;
      function tick(now) {
        const t = clamp((now - start) / MotionUI.ms.move, 0, 1);
        const k = t * t * (3 - 2 * t);
        const between = (a, b) => a + (b - a) * k;
        camera = { x: between(from.x, next.x), y: between(from.y, next.y), zoom: between(from.zoom, next.zoom) };
        draw();
        if (t < 1) animation = requestAnimationFrame(tick);
      }
      animation = requestAnimationFrame(tick);
    }
    function overview(animate = true, all = true) {
      if (!items.length) return draw();
      const next = frame(items, box.width, box.height, all);
      if (next.lead && next.lead.id !== selected && explore([next.lead])) {
        selected = next.lead.id;
      }
      move(next.lead ? layout.centered(next, box, next.lead) : next, animate);
    }
    function focus(item, zoomIn = false) {
      selected = item.id;
      stop();
      if (!item.coordinates) return draw();
      const zoom = zoomIn ? Math.min(camera.zoom + 1.5, 18) : Math.max(camera.zoom, 13);
      move(layout.centered({ ...project(item.coordinates), zoom }, box, item));
    }
    function exploreArea() {
      clearTimeout(settle);
      settle = setTimeout(() => {
        if (pointers.size || !visible.length || position || beforePick) return;
        const distance = (item) => {
          const p = project(item.coordinates);
          return Math.hypot(p.x - camera.x, p.y - camera.y);
        };
        const rows = visible.slice().sort((a, b) => distance(a) - distance(b));
        if (explore(rows)) {
          selected = rows[0].id;
          draw();
        }
      }, 180);
    }
    function zoomBy(delta, x = box.x, y = box.y) {
      stop();
      const zoom = clamp(camera.zoom + delta, 1, 18);
      const shift = 1 / world(camera.zoom) - 1 / world(zoom);
      camera = { x: camera.x + (x - box.x) * shift, y: camera.y + (y - box.y) * shift, zoom };
      queue();
      exploreArea();
    }
    surface.addEventListener("wheel", (event) => {
      if (!event.deltaY) return;
      event.preventDefault();
      const rect = surface.getBoundingClientRect();
      zoomBy(-clamp(event.deltaY * (event.deltaMode ? 0.15 : 0.006), -1, 1), event.clientX - rect.left, event.clientY - rect.top);
    }, { passive: false });
    surface.onkeydown = (event) => {
      const direction = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key];
      if (direction) {
        event.preventDefault();
        stop();
        camera.x += direction[0] * 64 / world(camera.zoom);
        camera.y += direction[1] * 64 / world(camera.zoom);
        queue();
        exploreArea();
      } else if (event.key === "+" || event.key === "-") {
        event.preventDefault();
        zoomBy(event.key === "+" ? 1 : -1);
      }
    };

    function pointerState() {
      const [a, b = a] = pointers.values();
      const rect = surface.getBoundingClientRect();
      return {
        x: (a.clientX + b.clientX) / 2 - rect.left - box.x,
        y: (a.clientY + b.clientY) / 2 - rect.top - box.y,
        distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
      };
    }
    function begin(dragging) {
      const p = pointerState();
      gesture = {
        ...p, dragging, zoom: camera.zoom,
        anchorX: camera.x + p.x / world(camera.zoom),
        anchorY: camera.y + p.y / world(camera.zoom),
      };
    }
    surface.onpointerdown = (event) => {
      if (event.button !== 0 || pointers.size >= 2) return;
      stop();
      pointers.set(event.pointerId, event);
      begin(pointers.size > 1);
      if (gesture.dragging || !event.target.closest(".pin")) surface.setPointerCapture(event.pointerId);
    };
    surface.onpointermove = (event) => {
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, event);
      const p = pointerState();
      if (!gesture.dragging && Math.hypot(p.x - gesture.x, p.y - gesture.y) < 5) return;
      gesture.dragging = true;
      for (const id of pointers.keys()) surface.setPointerCapture(id);
      const zoom = gesture.distance ? clamp(gesture.zoom + Math.log2(p.distance / gesture.distance), 1, 18) : gesture.zoom;
      camera = { x: gesture.anchorX - p.x / world(zoom), y: gesture.anchorY - p.y / world(zoom), zoom };
      queue();
    };
    surface.onpointerup = surface.onpointercancel = (event) => {
      if (!pointers.delete(event.pointerId)) return;
      if (pointers.size) begin(true);
      else if (gesture.dragging) exploreArea();
      else if (beforePick && event.type === "pointerup") {
        move({ x: gesture.anchorX, y: gesture.anchorY, zoom: camera.zoom }, false);
      }
    };
    surface.onpointerleave = (event) => {
      if (!surface.hasPointerCapture(event.pointerId)) surface.onpointercancel(event);
    };

    function picking(active) {
      stop();
      const previous = beforePick;
      beforePick = active ? { ...camera } : null;
      panel.classList.toggle("picking", active);
      tools.classList.toggle("picking", active);
      picker.hidden = !active;
      layer.inert = active;
      if (active) surface.setAttribute("aria-describedby", "pickHelp");
      else surface.removeAttribute("aria-describedby");
      if (previous) camera = previous;
      measure();
      draw();
      (active ? surface : manual).focus({ preventScroll: true });
    }
    function cancelLocation() {
      locationRequest++;
      locate.disabled = false;
      locate.removeAttribute("aria-busy");
    }
    manual.onclick = () => {
      cancelLocation();
      picking(true);
    };
    tools.querySelector(".cancelLocation").onclick = () => picking(false);
    tools.querySelector(".confirmLocation").onclick = () => {
      const point = coordinates(camera);
      picking(false);
      choose(point, false);
    };
    locate.onclick = () => {
      const request = ++locationRequest;
      locate.disabled = true;
      locate.setAttribute("aria-busy", "true");
      const done = (coords) => {
        if (destroyed || request !== locationRequest) return;
        cancelLocation();
        if (!coords || !Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude) ||
            Math.abs(coords.latitude) > 90 || Math.abs(coords.longitude) > 180) {
          toast("موقعیتت در دسترس نیست. روی نقشه انتخابش کن.");
          return;
        }
        choose([coords.latitude, coords.longitude], true);
      };
      try {
        navigator.geolocation.getCurrentPosition(result => done(result.coords), () => done(),
          { timeout: 10000, maximumAge: 60000, enableHighAccuracy: false });
      } catch {
        done();
      }
    };

    const resize = new ResizeObserver(() => {
      measure();
      map?.resize();
      queue();
    });
    resize.observe(surface);
    resize.observe(near);
    measure();
    startBase();
    return {
      get picking() { return !!beforePick; },
      cancelPick: () => picking(false),
      overview, focus, zoomBy,
      update(rows, id, { preserve = false, all = true, animate = false, origin } = {}) {
        stop();
        const initial = !items.length;
        position = origin && project(origin.coordinates);
        dot.hidden = !origin;
        if (origin) {
          dot.classList.toggle("manual", !origin.device);
          dot.setAttribute("aria-label", origin.device ? "موقعیت من" : "موقعیت انتخاب‌شده");
        }
        items = rows.filter((item) => item.coordinates).map((item) => ({ item, ...project(item.coordinates) }));
        layout = posterLayout(items);
        selected = id;
        measure();
        if (beforePick || (preserve && !initial)) draw();
        else if (position) move(layout.nearby(position, box), animate);
        else overview(animate, all);
      },
      destroy() {
        destroyed = true;
        stop();
        clearTimeout(timeout);
        request.abort();
        cancelAnimationFrame(pending);
        resize.disconnect();
        map?.remove();
        raster?.destroy();
        pins.clear();
      },
    };
  }
  return { mount, project, coordinates, frame, posterLayout, byDistance, visibleTiles };
})();
