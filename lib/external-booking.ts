import { eventAvailable, type ScheduledEvent } from "./event-schedule";
import { eventSoldOut } from "./registration";

export const MAX_EXTERNAL_BOOKING_URL_LENGTH = 2048;
export const EXTERNAL_BOOKING_URL_ERROR = "پیوند ثبت‌نام باید نشانی کامل یک صفحهٔ عمومی با https:// باشد.";

/** undefined rejects invalid input, null clears the destination. */
export function normalizeExternalBookingUrl(value: unknown): string | null | undefined {
  if (value == null) return null;
  if (typeof value !== "string" || value.length > MAX_EXTERNAL_BOOKING_URL_LENGTH || /[\u0000-\u001f\u007f-\u009f]/.test(value)) return undefined;
  const input = value.trim();
  if (!input) return null;
  const authority = /^https:\/\/([^/?#]+)/i.exec(input)?.[1];
  if (!authority || authority.includes("@") || /[\s\\]/.test(input)) return undefined;
  try {
    const url = new URL(input);
    const host = url.hostname;
    if (url.protocol !== "https:" || url.username || url.password || url.port || !host.includes(".") ||
        host.endsWith(".") || /\.(localhost|local|internal)$/.test(host) || /^\d+(\.\d+){3}$/.test(host) ||
        url.href.length > MAX_EXTERNAL_BOOKING_URL_LENGTH) return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}

export function externalBookingAvailability(event: ScheduledEvent & { registration_ends_at: number | null; remaining: number | null }, now: number) {
  if (!eventAvailable(event, now) || (event.registration_ends_at !== null && event.registration_ends_at <= now)) return "closed";
  return eventSoldOut(event) ? "sold_out" : "open";
}

/** Footer copy for an outside booking page: a payment, platform or contact link. */
export function externalBookingLabel(url: string | null, price: number) {
  const host = url ? new URL(url).hostname : "";
  if (/(^|\.)instagram\.com$/i.test(host)) return { note: "ثبت‌نام با پیام در", action: "ثبت‌نام در اینستاگرام" };
  if (/(^|\.)(t\.me|telegram\.me)$/i.test(host)) return { note: "ثبت‌نام با پیام در", action: "ثبت‌نام در تلگرام" };
  return price > 0 ? { note: "پرداخت در", action: "خرید بلیت در سایت دیگر" } : { note: "رزرو و جزئیات در", action: "ادامه در سایت دیگر" };
}
