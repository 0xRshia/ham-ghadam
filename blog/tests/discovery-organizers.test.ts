import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../landing-site/webapp-v16/live.js", import.meta.url), "utf8");
const globals = { URL, AbortController, setTimeout, clearTimeout, en: (s: string) => s.replace(/[۰-۹]/g, c => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))) };

test("the catalog and other pages never wait for the organizer rail", async () => {
  const calls: string[] = [];
  type Slot = { isConnected: boolean };
  let intersect: (entries: { target: Slot; isIntersecting: boolean }[]) => void;
  let observed: Slot | null = null;
  class IntersectionObserver {
    constructor(callback: typeof intersect) { intersect = callback; }
    observe(slot: Slot) { observed = slot; }
    disconnect() { observed = null; }
  }
  const organizer = { id: "host-1", event_count: 3, following: true };
  const response = Promise.withResolvers<Response>();
  const liveCatalog = runInNewContext(source + "\nwindow.liveCatalog", {
    ...globals, window: {}, IntersectionObserver,
    fetch: (path: string) => {
      calls.push(path);
      return path === "/api/events" ? Response.json({ events: [] }) : response.promise;
    },
  });
  const ready = Promise.withResolvers<unknown[]>();
  const { watchOrganizers, loadFavorites } = await liveCatalog();
  assert.equal((await loadFavorites()).length, 0, "guests never request account data");
  const observe = watchOrganizers(ready.resolve);
  const slot = { isConnected: true };
  observe(slot);
  assert.equal(observed, slot);
  intersect!([{ target: slot, isIntersecting: false }]);
  observe(null);
  assert.equal(observed, null);
  intersect!([{ target: { isConnected: false }, isIntersecting: true }]);
  assert.deepEqual(calls, ["/api/events"]);

  observe(slot);
  intersect!([{ target: slot, isIntersecting: true }]);
  observe(slot);
  assert.equal(observed, null, "navigation while loading does not schedule a duplicate request");
  response.resolve(Response.json({ organizers: [organizer, { ...organizer, id: "../bad" }, { ...organizer, event_count: 0 }] }));
  assert.deepEqual([...(await ready.promise)], [organizer]);
  assert.deepEqual(calls, ["/api/events", "/api/organizers"]);
});

test("browsers without IntersectionObserver load only on eligible pages and tolerate failure", async () => {
  const calls: string[] = [];
  const watchOrganizers = runInNewContext(source + "\nwatchOrganizers", {
    ...globals, window: {},
    fetch: (path: string) => { calls.push(path); return new Response(null, { status: 503 }); },
  });
  const ready = Promise.withResolvers<unknown[]>();
  const observe = watchOrganizers(ready.resolve);
  observe(null);
  assert.equal(calls.length, 0);
  observe({});
  assert.equal((await ready.promise).length, 0);
  assert.deepEqual(calls, ["/api/organizers"]);
});
