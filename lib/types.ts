import { faContent } from "@/locales/domain-fa";
import type { Organizer } from "./community-types";
export type EventCategory = { id: string; label: string };
export type EventItem = {
  schedule?: import("./event-schedule").FlexibleSchedule | null;
  sheet_managed?: boolean;
  id: string;
  host_id: string | null;
  organizer_id?: string | null;
  organizer_instagram?: string | null;
  organizer_name?: string | null;
  instagram_url?: string | null;
  teaser?: string | null;
  teaser_url?: string | null;
  external_booking_url?: string | null;
  title: string;
  description: string;
  category: string;
  category_label?: string | null;
  venue: string;
  address: string;
  city: string;
  lat: number | null;
  lng: number | null;
  maps_url: string | null;
  starts_at: number | null;
  ends_at: number | null;
  registration_ends_at: number | null;
  price: number;
  original_price?: number | null;
  minimum_price?: number;
  capacity: number | null;
  image: string | null;
  thumbnail: string | null;
  /** Optional cover made for card frames; cards fall back to image. */
  card_image?: string | null;
  card_framing?: import("./event-framing").PhotoFraming | null;
  poster_framing?: import("./event-framing").PhotoFraming | null;
  published: number;
  sample: number;
  created_at: number | null;
  remaining: number | null;
  attendees: number;
  distance?: number;
  rating_count?: number;
  rating_average?: number | null;
};
export type TicketTier = { id: string; event_id: string; name: string; description: string; price: number; original_price?: number | null; capacity: number | null; remaining: number | null; active: number; position: number };
export type TicketSelection = { tierId: string; quantity: number };
export type AgendaItem = { id: string; title: string; speaker: string; image_url: string | null; starts_at: number; ends_at: number };
export type EventProgram = { video_url: string | null; series_id: string | null; agenda: AgendaItem[]; revision: number };
export type EventEdition = Pick<EventItem, "id" | "title" | "starts_at" | "ends_at" | "registration_ends_at" | "remaining" | "price" | "minimum_price">;
export type EventDetailData = EventItem & {
  program?: EventProgram;
  editions?: EventEdition[];
  ticketTiers?: TicketTier[];
  organizer?: Organizer | null;
  gallery: { id: string; url: string }[];
  serverNow?: number;
};
export type EventSuggestion = {
  eventId: string;
  reason: "category" | "popular" | "latest" | null;
};
export type EventCatalog = {
  viewerId: string | null;
  events: EventItem[];
  suggestions: EventSuggestion[];
  serverNow?: number;
  categories?: EventCategory[];
};
export type User = { id: string; phone: string; name: string; isHost: boolean; isAdmin: boolean; canAccessOps: boolean };
// TODO(PRODUCTION): REMOVE_TEMP_LOGIN — remove the immediate-user response when retiring demo login.
export type AuthRequestResponse =
  | { user: User }
  | { challengeId: string; resendAfter: number; expiresIn: number; serverNow: number; expiresAt: number; resendAt: number };
export type Reservation = {
  category?: string;
  ticket_items?: { name: string; quantity: number }[];
  id: string;
  event_id: string;
  quantity: number;
  total: number;
  status: string;
  created_at: number;
  expires_at: number | null;
  reference: string | null;
  payment_state: string;
  title: string;
  venue: string;
  address?: string;
  maps_url: string | null;
  lat: number | null;
  lng: number | null;
  image: string | null;
  starts_at: number;
  ends_at: number;
  phone?: string;
  name?: string;
};
export const categories: EventCategory[] = [
  { id: "all", label: faContent.allEventsLegacy },
  { id: "music", label: faContent.music },
  { id: "art", label: faContent.art },
  { id: "books", label: faContent.books },
  { id: "games", label: faContent.games },
  { id: "coffee", label: faContent.coffee },
  { id: "sports", label: faContent.sports },
  { id: "uncategorized", label: "بدون دسته‌بندی" },
];
const numberFormatter = new Intl.NumberFormat("fa-IR");
export const fa = (n: number) => numberFormatter.format(n);
export const faDigits = (value: string | number) =>
  String(value).replace(/[0-9]/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
const shortDateFormatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", day: "numeric", month: "long", weekday: "short" });
const fullDateFormatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", day: "numeric", month: "long", year: "numeric", weekday: "long" });
const timeFormatter = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit" });
export const date = (time: number | null, full = false) => time === null ? "تاریخ نامشخص" : (full ? fullDateFormatter : shortDateFormatter).format(time);
export const clock = (time: number | null) => time === null ? "ساعت نامشخص" : timeFormatter.format(time);
export const digits = (s: string) =>
  s.replace(/[۰-۹٠-٩]/g, (c) =>
    String(
      "۰۱۲۳۴۵۶۷۸۹".includes(c)
        ? "۰۱۲۳۴۵۶۷۸۹".indexOf(c)
        : "٠١٢٣٤٥٦٧٨٩".indexOf(c),
    ),
  );
export function distanceKm(lat: number, lng: number, a: number, b: number) {
  const r = Math.PI / 180;
  const x =
    Math.sin(((a - lat) * r) / 2) ** 2 +
    Math.cos(lat * r) * Math.cos(a * r) * Math.sin(((b - lng) * r) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(Math.max(0, 1 - x)));
}
