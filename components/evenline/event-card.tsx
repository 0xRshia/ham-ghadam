"use client";
import { ResponsiveImage } from "@/components/ui/responsive-image";
import { useId, useState } from "react";
import { AppLink } from "@/components/event/app-navigation";
import { type EventItem, fa } from "@/lib/types";
import { copy } from "@/locales/fa";
import { CalendarDays, ImageIcon, MapPin } from "lucide-react";
import { DISCOVERY_ONLY } from "@/lib/product-mode";
import { eventSoldOut } from "@/lib/registration";
import { TicketPrice } from "./ticket-price";
import { Price } from "./price";
import styles from "./event-feature.module.css";
import { scheduleDateLabel, scheduleTimeLabel, tehranDay, type FlexibleSchedule } from "@/lib/event-schedule";
import { framingStyle, type PhotoFraming } from "@/lib/event-framing";

export { Price };
// In discovery mode only an explicitly entered event price is announced. A stored
// zero means "not specified" there, so it must never be presented as free.
export function listedPrice(event: Pick<EventItem, "price" | "minimum_price">) {
  if (DISCOVERY_ONLY) return event.price > 0 ? event.price : null;
  return event.minimum_price ?? event.price;
}
export function ListedPrice({ value, originalPrice }: { value: number; originalPrice?: number | null }) {
  return <TicketPrice price={value} originalPrice={originalPrice} />;
}
const badgeDay = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", day: "numeric" });
const badgeMonth = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", month: "long" });
export function DateBadge({ value, endsAt, schedule }: { value: number | null; endsAt?: number | null; schedule?: FlexibleSchedule | null }) {
  if (value === null && !schedule) return null;
  const day = (time: number) => badgeDay.format(time);
  const month = (time: number) => badgeMonth.format(time);
  const knownDates = schedule?.dates ?? [];
  const first = schedule ? knownDates[0] ?? schedule.range_start ?? schedule.range_end : value;
  const last = schedule ? knownDates.at(-1) ?? schedule.range_end
    : value !== null && endsAt != null && tehranDay(value) !== tehranDay(endsAt) ? endsAt : value;
  const label = scheduleDateLabel({ starts_at: value, ends_at: endsAt ?? null, schedule }, true);
  let days = first == null ? "" : day(first);
  let months = first == null ? schedule?.weekdays.length ? "هفتگی" : "زمان‌بندی" : month(first);
  if (first != null) {
    if (schedule && !knownDates.length && schedule.range_start === null && schedule.range_end !== null) days = `تا ${days}`;
    else if (last != null && last !== first) {
      days = `${days}${knownDates.length ? "،" : "–"}${day(last)}`;
      if (month(first) !== month(last)) months = `${month(first)}–${month(last)}`;
    }
  }
  const className = `el-date-badge${days.length > 2 || months.length > 9 ? " el-date-badge-wide" : ""}`;
  const content = <>{days ? <strong>{days}</strong> : <CalendarDays size={16} aria-hidden="true" />}<span>{months}</span></>;
  return first != null && (!schedule || knownDates.length === 1) ? <time className={className} dateTime={new Date(first).toISOString()} aria-label={label} title={label}>{content}</time> : <span className={className} aria-label={label} title={label}>{content}</span>;
}
/** A photo that fills its frame proportionally around the admin's focal point and zoom. */
export function EventPoster({ src, alt = "", sizes, priority = false, framing }: {
  src?: string | null; alt?: string; sizes: string; priority?: boolean; framing?: PhotoFraming | null;
}) {
  const [failedImage, setFailedImage] = useState<string | null>(null);
  if (!src || src === failedImage) return <span className="el-event-placeholder" aria-hidden="true"><ImageIcon size={32}/></span>;
  return <ResponsiveImage poster src={src} sizes={sizes} priority={priority} className="el-poster-art"
    style={framingStyle(framing)} alt={alt} onError={() => setFailedImage(src)} />;
}

export function EventCard({ event, variant = "card", priority = false }: {
  event: EventItem;
  variant?: "card" | "list" | "feature";
  priority?: boolean;
}) {
  const href = `/events/${encodeURIComponent(event.id)}`;
  // An admin-made card cover takes precedence over the original poster in every card frame.
  const image = event.card_image || (variant === "feature" ? event.image || event.thumbnail : event.thumbnail || event.image);
  const scheduleId = useId();
  const timeLabel = scheduleTimeLabel(event);
  const soldOut = eventSoldOut(event);
  if (variant === "feature") {
    const price = listedPrice(event);
    const titleId = `${scheduleId}-title`;
    return <article className={`el-event-feature el-poster-card ${styles.feature}`}>
      <AppLink className="el-event-image" href={href} aria-labelledby={titleId} aria-describedby={scheduleId}>
        <EventPoster src={image} framing={event.card_framing} priority={priority} sizes="250px" />
        <DateBadge value={event.starts_at} endsAt={event.ends_at} schedule={event.schedule} />
        <div className="el-event-copy">
          <h3 id={titleId}>{event.title}</h3>
          <div className="el-event-bottom" id={scheduleId}>
            <div className="el-event-time">
              <span className={event.schedule || event.starts_at === null ? styles.schedule : "el-sr-only"}>{scheduleDateLabel(event)}</span>
              <span className={styles.city}>{event.city}</span>
              {timeLabel && <bdi dir="rtl">{timeLabel}</bdi>}
            </div>
            <span className={styles.badge} data-sold-out={soldOut}>
              {soldOut ? copy.soldOut : price !== null ? <Price value={price} /> : copy.eventCardDetails}
            </span>
          </div>
        </div>
      </AppLink>
    </article>;
  }
  return <article className={`el-event-${variant} el-poster-card`}>
    <AppLink className="el-event-image" href={href} tabIndex={-1} aria-hidden="true">
      <EventPoster src={image} framing={event.card_framing} priority={priority} sizes={variant === "list" ? "88px" : "240px"} />
    </AppLink>
    <div className="el-event-copy">
      <h3><AppLink href={href} aria-describedby={scheduleId}>{event.title}</AppLink></h3>
      <div className="el-event-time" id={scheduleId}>
        <span>{scheduleDateLabel(event)}</span>
        {timeLabel && <span>{timeLabel}</span>}
        {soldOut && <span className="el-sold-out">{copy.soldOut}</span>}
      </div>
      {variant === "list" && event.distance !== undefined && <p className="el-event-distance">{copy.approximateDistance} {fa(Math.round(event.distance * 10) / 10)} {copy.kilometers}</p>}
      <div className="el-event-bottom">
        <span className="el-location"><MapPin size={14} aria-hidden="true" /><span>{event.city}</span></span>
        {variant === "list" && <AppLink className="el-button el-button-primary el-button-small" href={href}>{DISCOVERY_ONLY ? "جزئیات رویداد" : copy.join}</AppLink>}
      </div>
    </div>
  </article>;
}
