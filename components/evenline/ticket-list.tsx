"use client";

import { lazy, Suspense, useRef, useState } from "react";
import { CalendarDays, Check, ChevronLeft, MapPin, Ticket, Users } from "lucide-react";
import { AppLink } from "@/components/event/app-navigation";
import { useDeadlineClock } from "@/hooks/use-deadline-clock";
import { useResource } from "@/hooks/use-resource";
import { tehranDay } from "@/lib/event-schedule";
import { groupReservations, type ReservationTab } from "@/lib/reservation-history";
import { clock, date, fa, type Reservation } from "@/lib/types";
import { formatCountdown } from "@/lib/otp-resend";
import { EventPoster } from "./event-card";
import { Price } from "./price";
import { copy } from "@/locales/fa";
import type { EntryTicket } from "./entry-ticket";
import { Button, DestinationLink, ErrorState, LoadingState } from "./primitives";
import { FigmaIcon } from "./source-icon";
import styles from "./ticket-list.module.css";

const TicketPicker = lazy(() => import("./ticket-picker"));
const dayMs = 86400000;
const calendar = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", ...options });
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
  const [tab, setTab] = useState<ReservationTab>("upcoming");
  const [day, setDay] = useState<number | null>(null);
  const reservations = bookings.data?.reservations ?? [];
  const tickets = passes.data?.tickets ?? [];
  // One clock keeps active payment timers and the move to expired orders in sync.
  const lastHold = reservations.reduce((latest, item) =>
    item.status === "hold" ? Math.max(latest, item.expires_at ?? 0) : latest, 0);
  const now = useDeadlineClock(lastHold || undefined, 1000, bookings.data?.serverNow);
  const groups = groupReservations(reservations, now ?? 0);
  const dates = new Set(groups[tab].map(item => tehranDay(item.starts_at)));
  const visible = groups[tab].filter(item => day === null || tehranDay(item.starts_at) === day);
  // Admission passes have no session date. Never filter them by their date of issue.
  const issued = tab === "upcoming" && day === null ? tickets : [];
  const orders = embedded ? visible.slice(0, 3) : visible;
  const entries = embedded ? issued.slice(0, 3 - orders.length) : issued;

  return <section className={embedded ? styles.embedded : styles.list} aria-label={copy.tickets}>
    {embedded && <AppLink href="/reservations" className={styles.heading}>
      <h2>{copy.reservationsTitle}</h2><span>{copy.all}</span>
    </AppLink>}
    {bookings.error && <ErrorState message={bookings.error} retry={bookings.reload} />}
    {passes.error && <ErrorState message={passes.error} retry={passes.reload} />}
    {now === null || bookings.loading || passes.loading ? <LoadingState /> : <>
      {!embedded && <>
        <TicketCalendar key={tab} today={tehranDay(now)} dates={dates} day={day} onChange={setDay} />
        <div className={styles.tabs} role="group" aria-label={copy.tickets}>
          {tabs.map(({ id, label }) => (id !== "cancelled" || groups.cancelled.length > 0) && (
            <button key={id} type="button" aria-pressed={tab === id}
              onClick={() => { setTab(id); setDay(null); }}>
              {label}<span aria-hidden="true">{fa(groups[id].length + (id === "upcoming" ? tickets.length : 0))}</span>
            </button>
          ))}
        </div>
      </>}
      <div className={styles.cards}>
        {orders.map(item => <BookingCard key={item.id} reservation={item} tab={tab} compact={embedded} now={now} />)}
        {entries.map(ticket => <article key={ticket.id} className={`el-booking-card ${styles.card}`}>
          <AppLink className={styles.summary} href={`/account/ticket?id=${encodeURIComponent(ticket.id)}${embedded ? "" : "&from=reservations"}`}>
            <span className={styles.passIcon}><Ticket size={24} aria-hidden="true" /></span>
            <div>
              <h3>{copy.entryPass} · {ticket.attendee_name}</h3>
              <p>{copy.issuedOn} · {date(ticket.issued_at, true)}</p>
            </div>
            <span className={styles.badge}>{copy.confirmed}</span>
          </AppLink>
        </article>)}
        {!visible.length && !issued.length && !passes.error && !bookings.error && (
          <div className={styles.empty} role="status">
            <p>{day === null ? copy.noTickets : copy.noTicketsOnDate}</p>
            {day !== null ? <Button variant="secondary" onClick={() => setDay(null)}>{copy.allDays}</Button>
              : <DestinationLink href="/">{copy.findEvents}</DestinationLink>}
          </div>
        )}
      </div>
    </>}
  </section>;
}

function BookingCard({ reservation, tab, compact, now }: {
  reservation: Reservation; tab: ReservationTab; compact: boolean; now: number;
}) {
  const { id, status, title, starts_at, venue, address, image, ticket_items, quantity, total, expires_at } = reservation;
  const location = [venue, address].filter(Boolean).join("، ");
  const pending = status === "hold" && tab === "upcoming";
  const confirmed = status === "confirmed";
  const badge = confirmed ? copy.confirmed : pending ? copy.ticketPending
    : status === "paid_unfulfilled" ? copy.paymentNeedsReview
    : status === "hold" || status === "expired" ? copy.expired : copy.cancelled;
  const summary = ticket_items?.length
    ? ticket_items.map(item => `${item.name} × ${fa(item.quantity)}`).join("، ")
    : `${copy.regular} × ${fa(quantity)}`;
  const poster = <div className={styles.poster}><EventPoster src={image} sizes={compact ? "56px" : "96px"} /></div>;
  const statusLabel = <span className={styles.badge} data-pending={pending}>{badge}</span>;
  return <article className={`el-booking-card ${styles.card}${tab === "past" ? " el-booking-past" : ""}`}>
    <AppLink className={compact ? styles.summary : styles.order} href={`/reservations/${encodeURIComponent(id)}`}>
      {compact ? <>
        {poster}
        <div><h3>{title}</h3><p>{date(starts_at)} · {clock(starts_at)} · {venue}</p></div>
        {statusLabel}
      </> : <>
        <div className={styles.details}>
          <div>
            {statusLabel}
            <h2>{title}</h2>
            {location && <p><MapPin size={14} aria-hidden="true" />{location}</p>}
            <p><CalendarDays size={14} aria-hidden="true" />{date(starts_at)} · {copy.time} {clock(starts_at)}</p>
            <p><Users size={14} aria-hidden="true" />{summary}</p>
          </div>
          {poster}
        </div>
        {(pending || confirmed) && <div className={styles.progress}>
          <span><Check size={14} aria-hidden="true" />{copy.reservationPlaced}</span>
          {total > 0 && <span data-current={pending}>{confirmed && <Check size={14} aria-hidden="true" />}{copy.payment}</span>}
          <span data-current={confirmed && tab === "upcoming"} data-waiting={pending}>
            {tab === "past" && <Check size={14} aria-hidden="true" />}{copy.eventHeld}
          </span>
        </div>}
        <div className={styles.amount}>
          <span>{pending ? copy.payable : copy.total}</span>
          <strong><Price value={total} /></strong>
          {pending && expires_at && <bdi dir="ltr" role="timer" aria-label={copy.paymentTimeLeft}>
            {formatCountdown(Math.ceil((expires_at - now) / 1000))}
          </bdi>}
        </div>
        <span className={styles.action}>
          {pending ? copy.continuePayment : confirmed ? copy.ticketDetail : copy.details}
          <ChevronLeft size={17} aria-hidden="true" />
        </span>
      </>}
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
