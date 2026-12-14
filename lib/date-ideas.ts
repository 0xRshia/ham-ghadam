import { type Banner, type PlanStop } from "./date-plans";
import { scheduleDateLabel, scheduleTimeLabel } from "./event-schedule";
import type { EventItem } from "./types";
import { getVenueDistanceKm, hasVenueCoordinates, type Venue } from "./venue-catalog";
import { popularVenues } from "./venue-filters";

export type DateIdea = { key: string; name: string; description: string; banner: Banner; stops: PlanStop[]; start?: number };

export function placeStop(venue: Venue): PlanStop {
  return { kind: "venue", id: venue.id, name: venue.name, detail: venue.address || "" };
}

export function eventStop(event: EventItem): PlanStop {
  return { kind: "event", id: event.id, name: event.title,
    detail: [event.city, event.venue, scheduleDateLabel(event, true), scheduleTimeLabel(event)].filter(Boolean).join("، ") };
}

export function dateIdeas(places: Venue[], events: EventItem[], now: number) {
  const ideas: DateIdea[] = [];
  const cafes = places.filter(place => place.kinds.includes("cafe"));
  const outdoor = popularVenues(cafes.filter(place => place.tags?.includes("outdoor_space_available")))[0];
  const games = popularVenues(cafes.filter(place => place.id !== outdoor?.id && place.tags?.includes("good_for_board_games")))[0];
  const dinner = popularVenues(places.filter(place => place.kinds.includes("restaurant")))[0];
  if (outdoor) ideas.push({
    key: "walk", name: "قهوه و قدم‌زدن", banner: "evening",
    description: "اول در فضای باز کافه قهوه می‌خوریم، بعد با هم در محله قدم می‌زنیم.",
    stops: [placeStop(outdoor), { kind: "activity", name: "قدم‌زدن در محله و گرفتن یک عکس یادگاری" }],
  });
  const future = events.filter(event => event.starts_at && event.starts_at > now);
  const upcoming = future.find(event => event.city === "تهران" && event.lat != null && event.lng != null) ?? future[0];
  if (upcoming) {
    const point = upcoming.lat != null && upcoming.lng != null ? { lat: upcoming.lat, lng: upcoming.lng } : null;
    const nearby = point && cafes.filter(hasVenueCoordinates).map(venue => ({ venue, distance: getVenueDistanceKm(venue, point)! }))
      .filter(item => item.distance <= 1.5).sort((a, b) => a.distance - b.distance)[0];
    ideas.push({
      key: `show-${upcoming.id}`, name: nearby ? "رویداد و کافه" : "رویداد و گپ", banner: "art", start: upcoming.starts_at!,
      description: nearby ? "بعد از رویداد، در کافه‌ای نزدیک درباره‌اش حرف می‌زنیم." : "بعد از رویداد، کمی قدم می‌زنیم و درباره‌اش حرف می‌زنیم.",
      stops: [eventStop(upcoming), ...(nearby ? [placeStop(nearby.venue)] : []), { kind: "activity", name: "انتخاب بخش محبوبمان از رویداد" }],
    });
  }
  if (games) ideas.push({
    key: "games", name: "شب بازی", banner: "games",
    description: "در کافه یک بازی دونفره انتخاب می‌کنیم. برنده دسر را انتخاب می‌کند.",
    stops: [placeStop(games), { kind: "activity", name: "یک دور بازی و دسر دونفره" }],
  });
  if (dinner) ideas.push({
    key: "dinner", name: "شام دونفره", banner: "iranian",
    description: "برای هم غذا سفارش می‌دهیم و آخر شب یک فهرست از سفرهای دلخواهمان می‌نویسیم.",
    stops: [placeStop(dinner), { kind: "activity", name: "انتخاب مقصد سفر بعدی" }],
  });
  return ideas;
}
