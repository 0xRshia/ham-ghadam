import { database } from "@/db";
import { textField } from "./community-input";
import { ApiError } from "./server";
import { getVenueProfile, type VenueProfile } from "./venue-profile";
import { hasVenueCoordinates, isCuisine, type Venue, type VenueReview } from "./venue-catalog";

export async function findVenue(id: string): Promise<VenueProfile | null> {
  const profile = getVenueProfile(id);
  if (profile || !id.startsWith("local-")) return profile;
  const row = await database().prepare("SELECT details FROM community_venues WHERE id=?").bind(id).first<{ details: string }>();
  return row ? JSON.parse(row.details) : null;
}

export async function requireVenue(id: string) {
  const venue = await findVenue(id);
  if (!venue) throw new ApiError(404, "مکان پیدا نشد.");
  return venue;
}

export function readVenue(data: Record<string, unknown>): Venue {
  const { averagePrice, cuisine, lat, lng, tags, kind } = data;
  if (kind !== "restaurant" && kind !== "cafe") throw new ApiError(400, "نوع مکان را انتخاب کنید.");
  const venue: Venue = {
    id: `local-${crypto.randomUUID()}`, kinds: [kind],
    name: textField(data.name, "نام مکان", 100), address: textField(data.address, "نشانی", 300),
  };
  if (cuisine) {
    if (!isCuisine(cuisine) || kind !== "restaurant") throw new ApiError(400, "دستهٔ رستوران معتبر نیست.");
    venue.cuisine = cuisine;
  }
  if (averagePrice != null) {
    if (typeof averagePrice !== "number" || !Number.isSafeInteger(averagePrice) || averagePrice < 1 || averagePrice > 1e9)
      throw new ApiError(400, "میانگین قیمت هر نفر را به تومان وارد کنید.");
    venue.averagePrice = averagePrice;
  }
  if (lat != null || lng != null) {
    if (typeof lat !== "number" || typeof lng !== "number" || !hasVenueCoordinates({ lat, lng }))
      throw new ApiError(400, "طول و عرض جغرافیایی را بررسی کنید.");
    venue.lat = lat;
    venue.lng = lng;
  }
  const link = textField(data.menuUrl, "پیوند منو", 1500, true);
  if (link) {
    const url = URL.canParse(link) ? new URL(link) : null;
    if (!url || !["https:", "http:"].includes(url.protocol) || url.username || url.password || /[\s\\]/u.test(link))
      throw new ApiError(400, "پیوند کامل منو را با https یا http وارد کنید.");
    venue.menuUrl = url.href;
  }
  if (tags != null) {
    if (!Array.isArray(tags) || tags.length > 10) throw new ApiError(400, "تا ۱۰ برچسب انتخاب کنید.");
    venue.tags = [...new Set(tags.map(tag => textField(tag, "برچسب", 32)))];
  }
  return venue;
}

export function readReview(data: Record<string, unknown>): VenueReview {
  const rating = data.rating ?? null;
  if (rating !== null && (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5))
    throw new ApiError(400, "امتیاز باید بین ۱ تا ۵ باشد.");
  return { rating, comment: textField(data.comment, "نظر", 1000, true) };
}

export function saveReview(venueId: string, userId: string, { rating, comment }: VenueReview) {
  return database().prepare(`INSERT INTO venue_reviews (venue_id,user_id,rating,comment,updated_at)
    VALUES(?,?,?,?,?) ON CONFLICT(venue_id,user_id) DO UPDATE SET
    rating=excluded.rating,comment=excluded.comment,updated_at=excluded.updated_at`)
    .bind(venueId, userId, rating, comment, Date.now());
}
