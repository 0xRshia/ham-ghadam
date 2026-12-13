import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const source = ts.transpileModule(readFileSync("lib/map-clusters.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { clusterMapEvents } = await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);
const events = [
  { id: "a", lat: 35, lng: 51 },
  { id: "b", lat: 35.01, lng: 51.01 },
  { id: "c", lat: 36, lng: 52 },
];
const toPixels = point => ({ x: 47 + (point.lng - 51) * 200, y: 20 + (point.lat - 35) * 180 });
const groups = clusterMapEvents(events, toPixels);
assert.deepEqual(groups.map(group => group.items.map(event => event.id)), [["a", "b"], ["c"]], "Close pins merge across screen-grid boundaries, distant pins stay separate");
assert.ok(Math.abs(groups[0].lat - 35.005) < 1e-8, "The group stays centered on its event coordinates");
assert.deepEqual(clusterMapEvents(events, point => ({ x: point.lng * 20000, y: point.lat * 18000 })).map(group => group.items.length), [1, 1, 1], "Zooming separates previously overlapping markers");
const coincident = Array.from({ length: 30 }, (_, id) => ({ id, lat: 0, lng: 0 }));
assert.equal(clusterMapEvents(coincident, () => ({ x: 0, y: 0 }))[0].items.length, 30, "Identical API coordinates remain a counted group");
assert.equal(clusterMapEvents([...coincident, { id: 30, lat: 0, lng: 0 }], () => ({ x: 0, y: 0 }))[0].items.length, 31, "New API events are included in cluster counts");
assert.deepEqual(clusterMapEvents([], () => ({ x: 0, y: 0 })), []);
assert.equal(events[0].lat, 35, "Clustering does not alter backend coordinates");

// The first two points initially group at x=0. Their center at x=35 would
// overlap the third point, even though the original anchors were far apart.
const dense = [0, 70, 100, 245].map((lng, id) => ({ lat: 0, lng, id }));
const project = point => ({ x: point.lng, y: point.lat });
const merged = clusterMapEvents(dense, project, 76);
assert.deepEqual(merged.map(group => group.items.map(item => item.id)), [[0, 1, 2], [3]]);
assert.equal(merged[0].lng, 170 / 3);
assert.equal(clusterMapEvents(dense, point => ({ x: point.lng * 4, y: 0 }), 76).length, 4);
assert.equal(clusterMapEvents([{ lat: 0, lng: 0 }, { lat: 60, lng: 60 }], project, 76).length, 1,
  "Diagonal neighbors must leave enough room for square photo pins");

const visibleVenue = { id: "visible", lat: 20, lng: 1, kind: "venue" };
const edgeVenue = { ...visibleVenue, id: "edge", lng: -45 };
const offscreenVenues = Array.from({ length: 8_690 }, (_, id) => ({
  ...visibleVenue, id: `venue-${id}`, lng: 400 + (id * 48),
}));
const offscreenEvent = { ...events[2], lng: 400 };
const viewport = { width: 300, height: 400, shouldCull: item => item.kind === "venue" };
const scoped = clusterMapEvents([visibleVenue, edgeVenue, ...offscreenVenues, offscreenEvent], project, 48, viewport);
assert.deepEqual(scoped.map(group => group.items.map(item => item.id)), [["visible", "edge"], ["c"]], "Only visible and nearby venues enter clustering, while other markers remain");
const panned = clusterMapEvents(offscreenVenues.slice(0, 2), point => ({ x: point.lng - 400, y: point.lat }), 48, viewport);
assert.deepEqual(panned.map(group => group.items.map(item => item.id)), [["venue-0"], ["venue-1"]], "Panning into range makes previously culled venues available");
assert.equal(clusterMapEvents([visibleVenue, edgeVenue], project, 48, { ...viewport, margin: 0 })[0].items.length, 1);
assert.equal(clusterMapEvents([visibleVenue, { ...offscreenVenues[0], lat: 449, lng: 1 }], project, 48, viewport).length, 1, "Culling applies to vertical bounds");
console.log("PASS nearby pins, grid edges, zoom, coincident coordinates, API additions and venue viewport culling");
