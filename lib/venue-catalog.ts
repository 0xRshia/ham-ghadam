import { distanceKm } from "./types";

export type VenueKind = "cafe" | "restaurant";
export type VenuePosition = { lat: number; lng: number };

export type Venue = {
  id: string;
  name: string;
  kinds: VenueKind[];
  address?: string;
  lat?: number;
  lng?: number;
  tags?: string[];
  priceLevel?: number;
  averagePrice?: number;
  cuisine?: Cuisine;
  score?: number;
  votes?: number;
  reviewRating?: { likedPercent: number; reviewCount: number };
  url?: string;
  menuUrl?: string;
  image?: string;
};

export type VenueCatalog = { asOf: string; venues: Venue[] };

export const VENUE_CATALOG_URL = "/data/venues.json";

export function hasVenueCoordinates<T extends Partial<VenuePosition>>(point: T): point is T & VenuePosition {
  return typeof point.lat === "number" && point.lat >= -90 && point.lat <= 90 &&
    typeof point.lng === "number" && point.lng >= -180 && point.lng <= 180;
}

export function getVenueDistanceKm(venue: Partial<VenuePosition>, origin?: VenuePosition | null): number | null {
  if (!origin || !hasVenueCoordinates(origin) || !hasVenueCoordinates(venue)) return null;
  return distanceKm(origin.lat, origin.lng, venue.lat, venue.lng);
}

const venueKilometers = new Intl.NumberFormat("fa-IR", { style: "unit", unit: "kilometer", unitDisplay: "long", maximumFractionDigits: 2 });

export function formatVenueDistance(kilometers: number): string {
  return venueKilometers.format(kilometers);
}

export const cuisineLabels = { iranian: "ایرانی", pizza: "پیتزا و پاستا", burger: "فست‌فود" } as const;
export type Cuisine = keyof typeof cuisineLabels;
export function isCuisine(value: unknown): value is Cuisine {
  return typeof value === "string" && Object.hasOwn(cuisineLabels, value);
}

export type VenueScore = { score: number; votes: number };
export type VenueUpdates = { additions: Venue[]; scores: Record<string, VenueScore> };
export type VenueReview = { rating: number | null; comment: string };
export type VenueReviews = {
  reviews: (VenueReview & { name: string; updatedAt: number })[];
  score: number | null;
  votes: number;
  mine: VenueReview | null;
  totalPages: number;
};
export type VenueList = { id: string; name: string; venueIds: string[] };
