import { digits } from "./types";
import { isManshaVenue } from "./mansha-navigation";
import { getVenueDistanceKm, hasVenueCoordinates, type Venue, type VenuePosition } from "./venue-catalog";

export const VENUE_AMENITIES = [
  "cozy",
  "outdoor_space_available",
  "good_for_work_or_study",
  "smoke_allowed",
  "good_for_groups",
  "spacious",
  "good_for_board_games",
  "good_for_photography",
  "power_outlets_available",
  "parking_difficult",
] as const;

export type VenueAmenity = (typeof VENUE_AMENITIES)[number];

// These are address keywords, not inferred district boundaries. Both languages
// occur in the public catalog, sometimes as different spellings of one area.
export const VENUE_AREAS = {
  "اکباتان": ["ekbatan"],
  "انقلاب": ["enghelab", "enqelab"],
  "پاسداران": ["pasdaran"],
  "تجریش": ["tajrish"],
  "تهرانپارس": ["tehranpars"],
  "جنت‌آباد": ["jannatabad", "janatabad"],
  "سعادت‌آباد": ["saadatabad"],
  "شریعتی": ["shariati"],
  "شهرک غرب": ["shahrakegharb", "shahrakgharb"],
  "صادقیه": ["sadeghieh"],
  "فاطمی": ["fatemi"],
  "میرداماد": ["mirdamad"],
  "نازی‌آباد": ["naziabad"],
  "نارمک": ["narmak"],
  "نیاوران": ["niavaran"],
  "ولیعصر": ["valiasr", "valieasr"],
  "ونک": ["vanak"],
  "یوسف‌آباد": ["yousefabad", "yusefabad"],
};
export type VenueArea = keyof typeof VENUE_AREAS;

export type VenueFilterState = {
  query: string;
  kind: "all" | Venue["kinds"][number];
  area: VenueArea | "";
  withMenu: boolean;
  minLikes: number;
  savedOnly: boolean;
  radiusKm: number;
  amenities: VenueAmenity[];
  priceLevel: number | null;
  sort: "recommended" | "distance" | "price" | "name";
};

export const INITIAL_VENUE_FILTERS: VenueFilterState = {
  query: "",
  kind: "all",
  area: "",
  withMenu: false,
  minLikes: 0,
  savedOnly: false,
  radiusKm: 0,
  amenities: [],
  priceLevel: null,
  sort: "recommended",
};

export function countVenueFilters(filters: VenueFilterState) {
  return Number(Boolean(filters.query.trim())) + Number(filters.kind !== "all") +
    Number(Boolean(filters.area)) + Number(filters.withMenu) + Number(filters.minLikes > 0) +
    Number(filters.savedOnly) + Number(filters.radiusKm > 0) +
    filters.amenities.length + Number(filters.priceLevel !== null) +
    Number(filters.sort !== "recommended");
}

/** Pass the directory's filters to the places layer without exposing GPS coordinates. */
export function venueMapHref(filters: VenueFilterState) {
  const params = new URLSearchParams({ layer: "places" });
  if (filters.query.trim()) params.set("q", filters.query.trim());
  if (filters.area) params.set("area", filters.area);
  if (filters.kind !== "all") params.set("kind", filters.kind);
  if (filters.withMenu) params.set("menu", "1");
  if (filters.savedOnly) params.set("saved", "1");
  if (filters.minLikes) params.set("likes", String(filters.minLikes));
  if (filters.priceLevel) params.set("price", String(filters.priceLevel));
  if (filters.amenities.length) params.set("features", filters.amenities.join(","));
  if (filters.sort !== "recommended") params.set("sort", filters.sort);
  return `/map?${params}`;
}

export function venueFiltersFromParams(params: Record<string, string | string[] | undefined>): VenueFilterState {
  const { q, kind, area, menu, price, features, sort, likes } = params;
  const tags = typeof features === "string" ? features.split(",") : [];
  return {
    query: typeof q === "string" ? q : "",
    area: typeof area === "string" && Object.hasOwn(VENUE_AREAS, area) ? area as VenueArea : "",
    kind: kind === "cafe" || kind === "restaurant" ? kind : "all",
    withMenu: menu === "1",
    savedOnly: params.saved === "1",
    radiusKm: 0,
    minLikes: typeof likes === "string" && /^(50|70|90)$/.test(likes) ? Number(likes) : 0,
    priceLevel: typeof price === "string" && /^[1-4]$/.test(price) ? Number(price) : null,
    amenities: VENUE_AMENITIES.filter(key => tags.includes(key)),
    sort: sort === "name" || sort === "price" || sort === "distance" ? sort : "recommended",
  };
}

const nameCollator = new Intl.Collator("fa", { numeric: true });

function normalizeSearch(value: string) {
  return digits(value.toLowerCase().normalize("NFKC")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\u064b-\u065f\u0670\u200c\u200d\s]/g, ""));
}

export function filterVenues<T extends Venue>(venues: readonly T[], filters: VenueFilterState, position?: VenuePosition | null, savedIds?: ReadonlySet<string>) {
  const { kind, area, priceLevel, amenities, sort } = filters;
  const query = normalizeSearch(filters.query);
  const terms = area ? [normalizeSearch(area), ...VENUE_AREAS[area]] : [];
  const matches = venues.filter(venue =>
    (kind === "all" || venue.kinds.includes(kind)) &&
    (!filters.savedOnly || savedIds?.has(venue.id)) &&
    (!filters.radiusKm || (getVenueDistanceKm(venue, position) ?? Infinity) <= filters.radiusKm) &&
    (!filters.withMenu || venue.menuUrl || isManshaVenue(venue.name)) &&
    (!filters.minLikes || (venue.reviewRating?.likedPercent ?? 0) >= filters.minLikes) &&
    (priceLevel === null || venue.priceLevel === priceLevel) &&
    amenities.every(amenity => venue.tags?.includes(amenity)) &&
    (!area || matchesArea(venue.address ?? "", terms)) &&
    (!query || normalizeSearch(`${venue.name} ${venue.address ?? ""}`).includes(query)),
  );

  if (sort === "recommended") return matches;
  const byName = (a: T, b: T) => nameCollator.compare(a.name, b.name);
  if (sort === "name") return matches.sort(byName);
  if (sort === "price") {
    return matches.sort((a, b) => (a.priceLevel ?? Infinity) - (b.priceLevel ?? Infinity) || byName(a, b));
  }

  if (!position || !hasVenueCoordinates(position)) return matches;
  const ranked = matches.map(venue => ({
    venue,
    distance: getVenueDistanceKm(venue, position) ?? Infinity,
  }));
  return ranked.sort((a, b) => a.distance - b.distance || byName(a.venue, b.venue)).map(entry => entry.venue);
}

function matchesArea(address: string, terms: string[]) {
  const normalized = normalizeSearch(address).replace(/[-'’]/g, "");
  return terms.some(term => normalized.includes(term));
}

/** Highlight photographed venues with an established majority of positive reactions. */
export function popularVenues(venues: readonly Venue[]) {
  return venues.filter((venue): venue is Venue & Required<Pick<Venue, "reviewRating">> => !!venue.image && !!venue.reviewRating &&
    venue.reviewRating.reviewCount >= 3 && venue.reviewRating.likedPercent > 50)
    .sort((a, b) => b.reviewRating.reviewCount * b.reviewRating.likedPercent -
      a.reviewRating.reviewCount * a.reviewRating.likedPercent)
    .slice(0, 8);
}
