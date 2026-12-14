import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { nodeSourceModules } from "./node-source-module.mjs";

const directory = mkdtempSync(join(tmpdir(), "hamghadam-venue-filters-"));
const load = nodeSourceModules(directory);
const [{ countVenueFilters, filterVenues, INITIAL_VENUE_FILTERS, popularVenues, venueMapHref, venueFiltersFromParams }, { formatVenueDistance, getVenueDistanceKm }] =
  await Promise.all([load("lib/venue-filters.ts"), load("lib/venue-catalog.ts")])
    .finally(() => rmSync(directory, { recursive: true, force: true }));

const venues = [
  { id: "unknown", name: "اول", kinds: ["cafe"], lat: 91, lng: 0 },
  { id: "restaurant", name: "رستوران", kinds: ["restaurant"], tags: ["smoke_allowed"], priceLevel: 2, lat: 1, lng: 0 },
  { id: "both", name: "کافه‌سعدی", address: "كوچهٔ ۲", kinds: ["cafe", "restaurant"], tags: ["cozy", "outdoor_space_available"], priceLevel: 1, lat: 0, lng: 0 },
  { id: "cafe", name: "فضای خلوت", kinds: ["cafe"], tags: ["cozy"], priceLevel: 4, lat: 4, lng: 2 },
];
const originalIds = venues.map(venue => venue.id);
const ids = (filters, point) => filterVenues(venues, { ...INITIAL_VENUE_FILTERS, ...filters }, point).map(venue => venue.id);

assert.deepEqual(ids(), originalIds, "Default filters retain venues with missing metadata and preserve input order");
assert.deepEqual(ids({ query: "كافه سعدي" }), ["both"], "Search accepts Arabic letter variants and spacing around Persian half-spaces");
assert.deepEqual(ids({ query: "کوچه 2" }), ["both"], "Address search accepts Persian and Arabic digits and marks");
assert.deepEqual(ids({ kind: "restaurant" }), ["restaurant", "both"], "A café-restaurant appears in either kind");
assert.deepEqual(ids({ amenities: ["cozy", "outdoor_space_available"] }), ["both"], "A venue must have every selected amenity");
assert.deepEqual(ids({ amenities: ["smoke_allowed", "outdoor_space_available"] }), []);
assert.deepEqual(ids({ priceLevel: 2 }), ["restaurant"], "Price filters include only known matching price bands");
assert.deepEqual(ids({ sort: "name" }), ["unknown", "restaurant", "cafe", "both"], "Names sort in Persian alphabetical order");
assert.deepEqual(ids({ sort: "price" }), ["both", "restaurant", "cafe", "unknown"], "Missing prices sort after known bands");
assert.deepEqual(ids({ sort: "distance" }, { lat: 0, lng: 0 }), ["both", "restaurant", "cafe", "unknown"], "Distance accepts zero coordinates and ranks invalid coordinates last");
assert.deepEqual(ids({ sort: "distance" }), originalIds, "Distance mode retains the default order without a reference point");
assert.deepEqual(ids({ sort: "distance" }, { lat: NaN, lng: 0 }), originalIds, "Invalid origin retains the default order");
assert.equal(getVenueDistanceKm(venues[1], null), null, "No GPS reading means no distance");
assert.equal(getVenueDistanceKm({}, { lat: 0, lng: 0 }), null, "No venue coordinates means no distance");
assert.equal(getVenueDistanceKm(venues[0], { lat: 0, lng: 0 }), null, "Out-of-range venue coordinates mean no distance");
assert.equal(getVenueDistanceKm(venues[2], { lat: 0, lng: 0 }), 0, "A same-point distance is displayed as zero");
assert.ok(Math.abs(getVenueDistanceKm(venues[1], { lat: 0, lng: 0 }) - 111.195) < 0.01);
assert.ok(Math.abs(getVenueDistanceKm({ lat: 88.4, lng: 180 }, { lat: -88.4, lng: 0 }) - Math.PI * 6371) < 0.01,
  "Floating-point rounding at antipodes still yields a finite distance");
assert.equal(formatVenueDistance(0.3248), "۰٫۳۲ کیلومتر");
assert.equal(formatVenueDistance(12.5), "۱۲٫۵ کیلومتر");
assert.equal(countVenueFilters({ ...INITIAL_VENUE_FILTERS, query: "الف", sort: "price", priceLevel: 1, amenities: ["cozy", "smoke_allowed"] }), 5);
assert.equal(countVenueFilters(INITIAL_VENUE_FILTERS), 0);
assert.deepEqual(venues.map(venue => venue.id), originalIds, "Filtering and sorting do not mutate the catalog");

const places = [
  { ...venues[0], address: "تهران، سعادت آباد", image: "/1", reviewRating: { likedPercent: 100, reviewCount: 1 } },
  { ...venues[1], address: "Saadat-Abad, Tehran", image: "/2", reviewRating: { likedPercent: 75, reviewCount: 12 }, menuUrl: "/menu" },
  { ...venues[2], name: "عمارت منشا", image: "/3", reviewRating: { likedPercent: 90, reviewCount: 5 } },
  { ...venues[3], name: "کافه سعادت آباد" },
];
const selected = (filters, position, saved) => filterVenues(places, { ...INITIAL_VENUE_FILTERS, ...filters }, position, saved).map(venue => venue.id);
assert.deepEqual(selected({ area: "سعادت‌آباد" }), ["unknown", "restaurant"], "Area labels match multilingual address tokens only");
assert.deepEqual(selected({ withMenu: true }), ["restaurant", "both"], "Menus include both the in-app and external providers");
assert.deepEqual(selected({ minLikes: 90 }), ["unknown", "both"]);
assert.deepEqual(selected({ savedOnly: true }, null, new Set(["cafe"])), ["cafe"]);
assert.deepEqual(selected({ radiusKm: 1 }, { lat: 0, lng: 0 }), ["both"]);
assert.deepEqual(selected({ radiusKm: 1 }), [], "A distance filter requires a known center");
assert.deepEqual(popularVenues(places).map(place => place.id), ["restaurant", "both"], "Popularity uses positive reactions with sufficient reviews");
const active = { query: "کافه", kind: "cafe", area: "تجریش", withMenu: true, savedOnly: true, priceLevel: 1, minLikes: 70, amenities: ["cozy"], sort: "name", radiusKm: 0 };
assert.equal(venueMapHref(INITIAL_VENUE_FILTERS), "/map?layer=places");
assert.deepEqual(venueFiltersFromParams(Object.fromEntries(new URL(venueMapHref(active), "https://test.invalid").searchParams)), active);
assert.deepEqual(venueFiltersFromParams({ q: ["x"], area: "__proto__", features: "unknown", kind: "x", price: "9", sort: "x", likes: "101" }), INITIAL_VENUE_FILTERS);

const community = [
  { ...venues[1], id: "pizza", name: "پیتزا", averagePrice: 300000, tags: ["گیاهی"], score: 4.5 },
  { ...venues[1], id: "burger", cuisine: "burger", averagePrice: 200000, score: 3 },
  venues[0], venues[2], venues[3],
];
const order = options => filterVenues(community, { ...INITIAL_VENUE_FILTERS, ...options }).map(venue => venue.id);
assert.deepEqual(order({ sort: "price" }), ["burger", "pizza", "both", "cafe", "unknown"]);
assert.deepEqual(order({ sort: "expensive" }), ["pizza", "burger", "cafe", "both", "unknown"]);
assert.deepEqual(order({ maxPrice: 200000 }), ["burger"]);
assert.deepEqual(order({ sort: "score", minScore: 4 }), ["pizza"]);
assert.deepEqual(order({ cuisine: "burger" }), ["burger"]);
assert.deepEqual(order({ query: "گياهي" }), ["pizza"]);
assert.deepEqual(order({ cuisine: "pizza" }), ["pizza"]);
const foodFilter = { ...INITIAL_VENUE_FILTERS, minScore: 4, cuisine: "iranian", sort: "expensive", maxPrice: 500000 };
assert.deepEqual(venueFiltersFromParams(Object.fromEntries(new URL(venueMapHref(foodFilter), "https://test.invalid").searchParams)), foodFilter);

// The public export contains qualitative reactions. A venue with only neutral
// and negative reactions has a measured zero. An unrated venue has no rating.
const importDirectory = mkdtempSync(join(tmpdir(), "hamghadam-venue-import-"));
try {
  const stores = [
    { place_id: "mixed", photos: [
      { kind: "venue", role: "original", place_id: "mixed", position: 1, url: "https://media.invara.top/media/place_photos/photos/front.webp" },
      { kind: "review", role: "original", place_id: "mixed", url: "https://media.invara.top/media/place_photos/photos/personal.webp" },
      { kind: "venue", role: "original", place_id: "other", url: "https://media.invara.top/media/place_photos/photos/elsewhere.webp" },
      { kind: "venue", role: "original", place_id: "mixed", url: "https://other.invalid/photo.jpg" },
    ], nearest_metro: { name: "مترو", lines: [4, -1, 3, 4] }, reviews: [
      { reaction: "liked", body: "private fixture text" }, { reaction: "liked" },
      { reaction: "fine" }, { reaction: "unknown" }, { reaction: null },
    ] },
    { place_id: "zero", reviews: [{ reaction: "disliked" }, { reaction: "fine" }] },
    { place_id: "unrated", reviews: [{ reaction: null }] },
    { place_id: "empty" },
  ].map(store => ({ name: "کافه", categories: ["cafe"], ...store }));
  const report = { origin: "https://invara.top", exported_store_count: stores.length, exported_at: "2026-10-25T00:00:00Z" };
  const source = join(importDirectory, "invara.json"), output = join(importDirectory, "venues.json");
  writeFileSync(source, JSON.stringify({ report, stores }));
  execFileSync(process.execPath, [fileURLToPath(new URL("../scripts/import-venues.mjs", import.meta.url)), source, output]);
  const imported = JSON.parse(readFileSync(output, "utf8")).venues;
  const profiles = JSON.parse(readFileSync(join(importDirectory, "venue-profiles.json"), "utf8"));
  assert.equal(profiles.asOf, new Date(report.exported_at).toISOString());
  assert.deepEqual(profiles.profiles, {
    mixed: { photos: ["https://media.invara.top/media/place_photos/photos/front.webp"], metro: { name: "مترو", lines: [3, 4] } },
  }, "Profiles publish only the venue's own original photos and known metro lines");
  const ratingFor = id => imported.find(venue => venue.id === id).reviewRating;
  assert.deepEqual(ratingFor("mixed"), { likedPercent: 67, reviewCount: 3 });
  assert.deepEqual(ratingFor("zero"), { likedPercent: 0, reviewCount: 2 });
  assert.equal(ratingFor("unrated"), undefined);
  assert.equal(ratingFor("empty"), undefined);
  assert.ok(imported.every(venue => !("reviews" in venue)), "Only aggregates belong in the public catalog");
} finally {
  rmSync(importDirectory, { force: true, recursive: true });
}

console.log("PASS venue filters, Persian search, localized distance and public review aggregates");
