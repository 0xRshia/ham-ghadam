// The product aggregates and announces events. Catalog semantics stay in discovery
// mode: a stored zero price means "not specified", never "free".
export const DISCOVERY_ONLY = true;
export const NOT_PURCHASABLE_MESSAGE = "خرید بلیت برای این رویداد فعال نیست.";

// On-site ticketing requires an explicit price and one exact session.
// External events handle their own bookings; capacity is checked separately.
export function eventPurchasable(event: { price: number; starts_at: number | null; ends_at: number | null; external_booking_url?: string | null }) {
  return event.price > 0 && !event.external_booking_url && event.starts_at !== null && event.ends_at !== null;
}
