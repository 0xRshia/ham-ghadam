"use client";

import { lazy, Suspense, useRef, useState } from "react";
import { BookOpen, Coffee, Dumbbell, Gamepad2 } from "lucide-react";
import { AppLink } from "@/components/event/app-navigation";
import { useDeadlineClock } from "@/hooks/use-deadline-clock";
import { useResource } from "@/hooks/use-resource";
import { tehranDay } from "@/lib/event-schedule";
import { groupReservations, type ReservationTab } from "@/lib/reservation-history";
import { clock, date, fa, type Reservation } from "@/lib/types";
import { copy } from "@/locales/fa";
import type { EntryTicket } from "./entry-ticket";
import { Button, ErrorState, LoadingState } from "./primitives";
import { FigmaIcon } from "./source-icon";
import styles from "./ticket-list.module.css";

const TicketPicker = lazy(() => import("./ticket-picker"));
const dayMs = 86400000;
const calendar = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", ...options });
const shortDate = calendar({ day: "numeric", month: "short" });
const month = calendar({ month: "long", year: "numeric" });
const dayNumber = calendar({ day: "numeric" });
const weekday = calendar({ weekday: "short" });
const tabs = [
  { id: "upcoming", label: copy.upcomingTickets },
  { id: "past", label: copy.past },
  { id: "cancelled", label: copy.cancelled },
] as const;

export function TicketList({ embedded = false }: { embedded?: boolean }) {
  const bookings = useResource<{ reservations: Reservation[]; serverNow: number }>("/api/reservations");
  const passes = useResource<{ tickets: EntryTicket[] }>("/api/account/entry-tickets");
  const now = useDeadlineClock(undefined, 60000, bookings.data?.serverNow);
  const [tab, setTab] = useState<ReservationTab>("upcoming");
  const [day, setDay] = useState<number | null>(null);
  const reservations = bookings.data?.reservations ?? [];
  const tickets = passes.data?.tickets ?? [];
  const loading = now === null || bookings.loading || passes.loading;
  const groups = groupReservations(reservations, now ?? 0);
  const dates = new Set(groups[tab].map(item => tehranDay(item.starts_at)));
  const visible = groups[tab].filter(item => day === null || tehranDay(item.starts_at) === day);
  // An issued pass has no event date or expiry. Its issue date is never used as a session.
  const issued = tab === "upcoming" && day === null ? tickets : [];
  const hasTickets = tickets.length + reservations.length > 0;
  const showCalendar = !embedded || hasTickets;

  return <section className={embedded ? `el-tickets-page ${styles.embedded}` : styles.list} aria-label={copy.tickets}>
    {embedded && <AppLink href="/reservations" className={styles.heading}>
      <h2>{copy.tickets}</h2><span>{copy.all}<FigmaIcon screen={38} name="chevron-left" /></span>
    </AppLink>}
    {bookings.error && <ErrorState message={bookings.error} retry={bookings.reload} />}
    {passes.error && <ErrorState message={passes.error} retry={passes.reload} />}
    {loading ? !embedded && <LoadingState /> : showCalendar && <>
      <TicketCalendar key={tab} today={tehranDay(now)} dates={dates} day={day} onChange={setDay} />
      <div className="el-segmented" role="group" aria-label={copy.tickets}>
        {tabs.map(({ id, label }) => (id !== "cancelled" || groups.cancelled.length > 0) && (
          <button key={id} type="button" aria-pressed={tab === id}
            onClick={() => { setTab(id); setDay(null); }}>{label}</button>
        ))}
      </div>
      <div className="el-list-stack el-booking-list">
        {issued.map(ticket => <TicketStub key={ticket.id}
          href={`/account/ticket?id=${encodeURIComponent(ticket.id)}${embedded ? "" : "&from=reservations"}`}
          title={`${copy.entryPass} · ${ticket.attendee_name}`} timestamp={ticket.issued_at} issued badge={copy.confirmed} tone="success" />)}
        {visible.map(reservation => <BookingCard key={reservation.id} reservation={reservation} tab={tab} />)}
        {!visible.length && !issued.length && (hasTickets || (!passes.error && !bookings.error)) && (
          <div className={styles.empty} role="status">
            <p>{day === null ? copy.noTickets : copy.noTicketsOnDate}</p>
            {day !== null ? <Button variant="secondary" onClick={() => setDay(null)}>{copy.allDays}</Button>
              : <AppLink className="el-text-action" href="/events">{copy.findEvents}</AppLink>}
          </div>
        )}
      </div>
    </>}
  </section>;
}

function BookingCard({ reservation, tab }: { reservation: Reservation; tab: ReservationTab }) {
  const { id, status, title, starts_at, category, ticket_items, quantity } = reservation;
  const summary = ticket_items?.length
    ? ticket_items.map(item => `${item.name} × ${fa(item.quantity)}`).join("، ")
    : `${copy.regular} × ${fa(quantity)}`;
  const badge = tab === "past" ? copy.confirmed
    : tab === "cancelled" ? (status === "hold" || status === "expired" ? copy.expired : copy.cancelled)
    : status === "paid_unfulfilled" ? copy.paymentNeedsReview
    : status === "hold" ? copy.ticketPending : summary;
  return <TicketStub href={`/reservations/${encodeURIComponent(id)}`} title={title} category={category}
    timestamp={starts_at} badge={badge} past={tab !== "upcoming"}
    tone={tab === "past" ? "success" : status === "confirmed" ? "tier" : "status"} />;
}

function CategoryIcon({ category }: { category?: string }) {
  switch (category) {
    case "art": return <FigmaIcon screen={38} name="palette" />;
    case "music": return <FigmaIcon screen={38} name="music" />;
    case "books": return <BookOpen size={22} />;
    case "coffee": return <Coffee size={22} />;
    case "sports": return <Dumbbell size={22} />;
    case "games": return <Gamepad2 size={22} />;
    default: return <FigmaIcon screen={38} name="ticket" />;
  }
}

function TicketStub({ href, title, category, timestamp, issued, badge, past, tone }: {
  href: string; title: string; category?: string; timestamp: number; issued?: boolean;
  badge: string; past?: boolean; tone: "success" | "status" | "tier";
}) {
  return <article className={`el-booking-card ${styles.card}${past ? " el-booking-past" : ""}`}>
    <AppLink href={href}>
      <div className="el-booking-top">
        <h2>{title}</h2>
        <span className="el-booking-category" data-category={category} aria-hidden="true"><CategoryIcon category={category} /></span>
      </div>
      <div className="el-booking-bottom">
        <dl>
          {!issued && <div><dt>{copy.time}</dt><dd>{clock(timestamp)}</dd></div>}
          <div><dt>{issued ? copy.issuedOn : copy.ticketDate}</dt>
            <dd><time dateTime={new Date(timestamp).toISOString()}>{issued ? date(timestamp, true) : shortDate.format(timestamp)}</time></dd>
          </div>
        </dl>
        <span className="el-booking-tier" data-tone={tone} title={badge}>{badge}</span>
      </div>
    </AppLink>
  </article>;
}

function TicketCalendar({ today, dates, day, onChange }: {
  today: number; dates: Set<number>; day: number | null; onChange: (day: number | null) => void;
}) {
  const [center, setCenter] = useState(today);
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const days = Array.from({ length: 5 }, (_, index) => center + (index - 2) * dayMs);
  function move(direction: number) {
    setCenter(center + direction * 5 * dayMs);
    onChange(null);
  }
  function choose(value: number | null) {
    setCenter(value ?? today);
    onChange(value);
    dialog.current?.close();
  }
  return <>
    <div className={`el-ticket-calendar ${styles.calendar}`}>
      <div>
        <div className="el-calendar-month">
          <button type="button" className="el-icon-button" aria-label={copy.previousDates} onClick={() => move(-1)}><FigmaIcon screen={38} name="chevron-left" directional /></button>
          <h2 aria-live="polite">{month.format(center)}</h2>
          <button type="button" className="el-icon-button" aria-label={copy.nextDates} onClick={() => move(1)}><FigmaIcon screen={38} name="chevron-left" /></button>
        </div>
        <button type="button" className="el-icon-button" aria-label={copy.selectDate} aria-haspopup="dialog"
          onClick={() => { setOpen(true); dialog.current?.showModal(); }}><FigmaIcon screen={38} name="calendar" /></button>
      </div>
      <div className="el-calendar-dates">
        {days.map(time => <button key={time} type="button" aria-label={date(time, true)}
          aria-current={time === today ? "date" : undefined} aria-pressed={day === time}
          data-ticket={dates.has(time)} onClick={() => onChange(day === time ? null : time)}>
          <strong>{dayNumber.format(time)}</strong><span>{weekday.format(time)}</span>
        </button>)}
      </div>
      <span className="el-calendar-handle" />
    </div>
    <dialog ref={dialog} className="el-sheet" aria-label={copy.selectDate} onClose={() => setOpen(false)}>
      <header><h2>{copy.selectDate}</h2><button type="button" className="el-text-action" onClick={() => dialog.current?.close()}>{copy.close}</button></header>
      {open && <Suspense fallback={<LoadingState />}>
        <TicketPicker today={today} center={center} day={day} dates={dates} onSelect={choose} />
      </Suspense>}
      <Button variant="secondary" onClick={() => choose(null)}>{copy.allDays}</Button>
    </dialog>
  </>;
}
