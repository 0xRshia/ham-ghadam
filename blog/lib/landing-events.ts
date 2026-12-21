import { origin } from "./config.ts";
import { journalAnalyticsOrigins } from "./journal-analytics.ts";
import { eventApp } from "./landing-content.ts";

export type LandingEvent = {
  id: string;
  title: string;
  category: string;
  city: string;
  venue: string;
  poster: string | null;
  /** The event app's card framing: focal point (percent) and zoom. */
  framing: { x: number; y: number; zoom: number } | null;
  href: string;
  endsAt: number | null;
  scheduleDate: string;
  scheduleTime: string;
  badge: { day: string; month: string } | null;
  showScheduleDate: boolean;
  featuredLabel: string;
  soldOut: boolean;
};

const date = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", day: "numeric", month: "long" });
const time = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

const dayNumber = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", day: "numeric" });
const monthName = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", month: "long" });

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? value as Record<string, unknown> : {};
}

function asText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function asTimestamp(value: unknown) {
  return typeof value === "number" && Number.isFinite(new Date(value).getTime()) ? value : null;
}

function dateBadge(schedule: Record<string, unknown>, start: number | null, end: number | null) {
  const dates = Array.isArray(schedule.dates) ? schedule.dates.map(asTimestamp).filter(value => value !== null) : [];
  const first = dates[0] ?? asTimestamp(schedule.range_start) ?? start;
  const last = dates.at(-1) ?? asTimestamp(schedule.range_end) ?? end;
  if (first === null) {
    if (last !== null) return { day: `تا ${dayNumber.format(last)}`, month: monthName.format(last) };
    if (!asText(schedule.date_text)) return null;
    return { day: "", month: Array.isArray(schedule.weekdays) && schedule.weekdays.length ? "هفتگی" : "زمان‌بندی" };
  }
  const day = dayNumber.format(first);
  const month = monthName.format(first);
  if (last === null || date.format(first) === date.format(last)) return { day, month };
  const lastMonth = monthName.format(last);
  return {
    day: `${day}${dates.length ? "،" : "–"}${dayNumber.format(last)}`,
    month: month === lastMonth ? month : `${month}–${lastMonth}`,
  };
}

function posterUrl(value: unknown, app: string) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value, app);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function framing(value: unknown) {
  const { x, y, zoom } = asRecord(value);
  const valid = [x, y, zoom].every(item => typeof item === "number" && Number.isFinite(item))
    && (x as number) >= 0 && (x as number) <= 100 && (y as number) >= 0 && (y as number) <= 100 && (zoom as number) >= 1 && (zoom as number) <= 4;
  return valid ? { x: x as number, y: y as number, zoom: zoom as number } : null;
}

export function landingCatalog(data: unknown, app: string, now = Date.now()) {
  const { events, categories } = asRecord(data);
  if (!Array.isArray(events)) return null;
  const topics = Array.isArray(categories) ? categories.flatMap(value => {
    const { id, label } = asRecord(value);
    return asText(id) && asText(label) ? [{ id: asText(id), label: asText(label) }] : [];
  }) : [];

  // Keep the app's public ordering, including events with flexible schedules.
  const tehran = new Map<string, LandingEvent>();
  for (const value of events) {
    const event = asRecord(value);
    const { id, title, category, city, venue } = event;
    const startsAt = asTimestamp(event.starts_at);
    const endsAt = asTimestamp(event.ends_at);
    if (typeof id !== "string" || !id || typeof title !== "string" || !title.trim()) continue;
    if (typeof city !== "string" || city.trim() !== "تهران" || (endsAt !== null && endsAt <= now)) continue;
    const schedule = asRecord(event.schedule);
    const start = startsAt === null ? "" : date.format(startsAt);
    const end = endsAt === null ? "" : date.format(endsAt);
    const soldOut = typeof event.remaining === "number" && event.remaining <= 0;
    // A zero catalog price denotes an unspecified amount in discovery mode.
    const price = typeof event.price === "number" && Number.isSafeInteger(event.price) && event.price > 0 ? event.price : null;
    tehran.set(id, {
      id, title, city: city.trim(), endsAt,
      category: asText(category),
      venue: asText(venue),
      // Same photo and framing as the event app's cards.
      poster: posterUrl(event.card_image, app) ?? posterUrl(event.thumbnail, app) ?? posterUrl(event.image, app),
      framing: framing(event.card_framing),
      href: `${app}/events/${encodeURIComponent(id)}`,
      badge: dateBadge(schedule, startsAt, endsAt),
      showScheduleDate: Boolean(asText(schedule.date_text)),
      featuredLabel: soldOut ? "تکمیل ظرفیت" : price ? `${price.toLocaleString("fa-IR")} تومان` : "جزئیات",
      soldOut,
      scheduleDate: asText(schedule.date_text) || (end && end !== start ? `${start} تا ${end}`.trim() : start),
      scheduleTime: asText(schedule.time_text) || (startsAt === null ? "" :
        endsAt === null ? time.format(startsAt) : `${time.format(startsAt)} تا ${time.format(endsAt)}`),
    });
  }
  return { events: [...tehran.values()], categories: topics, calendar: `${app}/events?view=all` };
}

export async function getLandingCatalog() {
  const app = journalAnalyticsOrigins[new URL(origin()).hostname] ?? eventApp;
  try {
    // Anonymous upstream request. Never forward a visitor's cookies or booking history.
    const response = await fetch(`${app}/api/events`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(8000),
    });
    return response.ok ? landingCatalog(await response.json(), app) : null;
  } catch {
    return null;
  }
}
