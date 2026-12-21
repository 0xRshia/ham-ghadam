import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function moduleUrl(file, imports = {}) {
  let source = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  for (const [specifier, url] of Object.entries(imports)) source = source.replaceAll(`"${specifier}"`, `"${url}"`);
  return `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
}
const types = moduleUrl("lib/types.ts", { "@/locales/domain-fa": moduleUrl("locales/domain-fa.ts") });
const locale = moduleUrl("locales/fa.ts");
const { createMapPoster, mapRepresentative } = await import(moduleUrl("components/evenline/map-poster-marker.ts", {
  "@/lib/event-framing": moduleUrl("lib/event-framing.ts"), "@/lib/image-policy": moduleUrl("lib/image-policy.ts"),
  "@/lib/types": types, "@/locales/fa": locale,
}));

// Only DOM construction is needed: no markup parsing or remote media is involved.
class Element {
  constructor(tagName) {
    this.tagName = tagName;
    this.children = [];
    this.attributes = {};
    this.dataset = {};
    this.style = { setProperty(name, value) { this[name] = value; } };
  }
  appendChild(child) { this.children.push(child); return child; }
  remove() { this.removed = true; }
  setAttribute(name, value) { this.attributes[name] = value; }
}
globalThis.document = { createElement: tagName => new Element(tagName) };
const child = (element, name) => element.children.find(item => item.className === name);
const event = { id: "a", title: "<img src=x onerror=alert(1)>", category: "music", lat: 0, lng: 1 };
const marker = createMapPoster([event], null, { lat: 0, lng: 0 });
assert.equal(child(marker, "el-map-category-distance").textContent, "۱۱۱٫۲ کیلومتر", "The marker uses the real approximate distance from the supplied center");
assert.equal(marker.dataset.eventCount, "1");
assert.equal(marker.attributes["aria-pressed"], "false");
assert.ok(marker.attributes["aria-label"].includes(event.title), "An untrusted event title is kept as accessible text");
assert.ok(marker.attributes["aria-label"].includes("فاصلهٔ تقریبی:"));
assert.equal(child(marker, "el-map-category-badge").children.length, 1, "An event without a poster uses its category icon alone");
assert.equal(child(marker, "el-map-category-badge").children[0].style.maskImage, 'url("/icons/vuesax/music.svg")');

const selected = { ...event, id: "b", title: "رویداد دوم", category: "art", lat: 0, lng: 0 };
const grouped = createMapPoster([event, selected], "b", { lat: 0, lng: 0 });
assert.equal(grouped.attributes["aria-pressed"], "true");
assert.equal(child(grouped, "el-map-category-count").textContent, "۲", "A selected group keeps its full event count");
assert.equal(child(grouped, "el-map-category-distance").textContent, "۰ کیلومتر", "Zero coordinates and zero distance remain valid");
assert.ok(grouped.attributes["aria-label"].startsWith(selected.title));
assert.ok(grouped.attributes["aria-label"].includes(event.title), "Grouped event titles remain accessible");
assert.equal(child(grouped, "el-map-category-badge").children[0].style.maskImage, 'url("/icons/vuesax/brush.svg")');

const unavailable = createMapPoster([{ ...event, lat: null }], null, { lat: 0, lng: 0 });
assert.equal(child(unavailable, "el-map-category-distance").textContent, "موسیقی", "Missing coordinates never fabricate a distance");
assert.equal(createMapPoster([event], null).attributes["aria-label"], event.title, "Callers without a point still get an accessible category marker");
const unknown = createMapPoster([{ ...event, category: "unrecognized" }], null, { lat: Number.NaN, lng: 0 });
assert.equal(child(unknown, "el-map-category-distance").textContent, "رویدادها");
assert.equal(child(unknown, "el-map-category-badge").children[0].style.maskImage, 'url("/icons/vuesax/location.svg")');

const cafe = { id: "cafe-a", title: "آرام", kind: "venue", category: "cafe", lat: 0, lng: 0 };
const restaurant = { id: "restaurant-b", title: "آشپزخانه", kind: "venue", category: "restaurant", lat: 0, lng: 1 };
const cafePin = createMapPoster([cafe], null, { lat: 0, lng: 0 });
assert.equal(cafePin.dataset.venueCategory, "cafe");
assert.equal(cafePin.dataset.venueCount, "1");
assert.equal(cafePin.dataset.eventCount, undefined);
assert.ok(cafePin.attributes["aria-label"].includes("آرام؛ کافه"));
assert.equal(child(cafePin, "el-map-category-badge").children[0].style.maskImage, 'url("/icons/vuesax/coffee.svg")');

const venues = createMapPoster([cafe, restaurant], restaurant.id);
assert.equal(venues.dataset.venueCategory, "restaurant");
assert.equal(venues.dataset.venueCount, "2");
assert.equal(venues.attributes["aria-pressed"], "true");
assert.equal(child(venues, "el-map-category-distance").textContent, "رستوران");
assert.equal(child(venues, "el-map-category-count").textContent, "۲");
assert.ok(venues.attributes["aria-label"].includes("آشپزخانه؛ آرام؛ ۲ مکان"));
assert.equal(child(venues, "el-map-category-badge").children[0].style.maskImage, 'url("/icons/restaurant.svg")');
assert.notEqual(venues.style["--el-map-marker-color"], cafePin.style["--el-map-marker-color"]);

const denseVenues = createMapPoster([cafe, restaurant,
  { ...cafe, id: "cafe-b", title: "دنج" }, { ...cafe, id: "cafe-c", title: "کافهٔ چهارم" },
], cafe.id);
assert.ok(denseVenues.attributes["aria-label"].includes("۴ مکان"), "Dense clusters announce their full size");
assert.ok(!denseVenues.attributes["aria-label"].includes("کافهٔ چهارم"), "Venue clusters announce a few examples instead of reading every name");

const mixed = createMapPoster([event, cafe], null);
assert.equal(mixed.dataset.eventCount, "1");
assert.equal(mixed.dataset.venueCount, "1");
assert.ok(mixed.attributes["aria-label"].includes("۱ رویداد؛ ۱ مکان"));
const photoOf = marker => child(marker, "el-map-category-badge").children.find(element => element.tagName === "img");
const framed = { ...selected, image: "/original.jpg", thumbnail: "/small.jpg", card_image: "/cover.jpg",
  card_framing: { x: 15, y: 80, zoom: 1.5 } };
const photos = createMapPoster([event, framed], null);
const cover = photoOf(photos);
assert.equal(mapRepresentative([event, framed], null), framed, "The marker opens the item shown on its cover");
assert.equal(cover.src, "/cover.jpg");
assert.equal(cover.style.objectPosition, "15% 80%");
assert.equal(cover.style.transform, "scale(1.5)");
assert.equal(cover.alt, "");
assert.equal(cover.loading, "lazy");
assert.equal(cover.referrerPolicy, "no-referrer");
assert.equal(cover.style.opacity, "0");
cover.onload();
assert.equal(cover.style.opacity, "1");
assert.equal(photoOf(createMapPoster([event, framed], event.id)), undefined, "A selected item never borrows another item's photo");
assert.equal(photoOf(createMapPoster([{ ...framed, card_image: null }], null)).src, framed.thumbnail);
assert.equal(photoOf(createMapPoster([{ ...framed, card_image: null, thumbnail: null }], null)).src, framed.image);
const cafePhoto = { ...cafe, image: "https://media.invara.top/media/place_photos/photos/cafe.webp" };
const placeGroup = createMapPoster([restaurant, cafePhoto], null);
assert.equal(photoOf(placeGroup).src, cafePhoto.image);
assert.equal(placeGroup.dataset.venueCount, "2");
photoOf(placeGroup).onerror();
assert.equal(photoOf(placeGroup).removed, true);
assert.equal(child(placeGroup, "el-map-category-badge").children[0].style.maskImage, 'url("/icons/vuesax/coffee.svg")');
delete globalThis.document;
console.log("PASS map photo markers, cover framing, icon fallback, distances, cluster counts and accessible titles");
