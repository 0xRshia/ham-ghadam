"use client";

import { useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/icon";
import { eventCalendar, topics, type Topic } from "@/lib/landing-content";
import type { LandingEvent } from "@/lib/landing-events";
import { plainClick, PosterWall, topicHref } from "./poster-wall";

const chipOrder = ["music", "art", "books", "games", "coffee"] as const;
function searchableText(value: string) {
  return value.normalize("NFKC").toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/gu, "")
    .replace(/[يى]/gu, "ی").replace(/ك/gu, "ک").replace(/[أإآ]/gu, "ا")
    .replace(/[۰-۹٠-٩]/gu, digit => String("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩".indexOf(digit) % 10))
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .replace(/گفت *و *گو/gu, "گفتگو").trim();
}

/** Fill the frame proportionally around the event app's focal point and zoom. */
function framingStyle(framing: LandingEvent["framing"]): React.CSSProperties | undefined {
  if (!framing) return undefined;
  const origin = `${framing.x}% ${framing.y}%`;
  return { objectPosition: origin, ...(framing.zoom > 1 ? { transform: `scale(${framing.zoom})`, transformOrigin: origin } : {}) };
}

function posterSources(poster: string, href: string) {
  const url = new URL(poster);
  if (url.origin !== new URL(href).origin || !/^\/api\/media\/[^/]+$/.test(url.pathname)) return undefined;
  // Match the event app's public image rendition widths and version.
  url.searchParams.set("poster", "1");
  return [96, 192, 384, 640, 960].map(width => {
    url.searchParams.set("w", String(width));
    url.searchParams.set("v", "1");
    return `${url.href} ${width}w`;
  }).join(", ");
}

function EventCards({ events, compact = false }: { events: LandingEvent[]; compact?: boolean }) {
  return <div className={compact ? "event-list" : "event-carousel"} aria-label="پوستر رویدادها" role="group">
    {events.map(event => {
      const poster = event.poster && {
        src: event.poster, srcSet: posterSources(event.poster, event.href),
        sizes: compact ? "88px" : "(max-width: 347px) 72vw, 250px",
        onError: (e: React.SyntheticEvent<HTMLImageElement>) => e.currentTarget.removeAttribute("srcset"),
        style: framingStyle(event.framing),
      };
      const label = compact ? "جزئیات رویداد" : event.featuredLabel;
      return <a key={event.id} href={event.href}
        aria-label={[event.title, event.city, event.venue, event.scheduleDate, event.scheduleTime, label].filter(Boolean).join("، ")}
        className={`event-card${poster ? "" : " without-poster"}${!compact && event.soldOut ? " sold-out" : ""}`}>
        <span className="event-print">
          {poster && <img className="poster" {...poster} loading="lazy" decoding="async" alt="" />}
        </span>
        {!compact && event.badge && <span className="event-badge" aria-hidden="true">
          <strong>{event.badge.day}</strong><span>{event.badge.month}</span>
        </span>}
        <div className="event-details">
          <h3>{event.title}</h3>
          <div className="event-schedule">
            {(compact || !event.badge || event.showScheduleDate) && <span className="event-date">{event.scheduleDate}</span>}
            {!compact && <span className="event-city">{event.city}</span>}
            <bdi dir="rtl">{event.scheduleTime}</bdi>
          </div>
          <div className="event-bottom">
            <span className="event-meta"><Icon name="pin" className="ico" /><span>{event.city}</span>
              {compact && event.venue && <span className="sr-only">{event.venue}</span>}
            </span>
            <span className="event-cta">{label}</span>
          </div>
        </div>
      </a>;
    })}
  </div>;
}

export function Discovery({ masthead, events, calendar = eventCalendar, initialTopic, initialQuery }: {
  masthead: ReactNode;
  events: LandingEvent[];
  calendar?: string;
  initialTopic: Topic | "all";
  initialQuery: string;
}) {
  const [topic, setTopic] = useState(initialTopic);
  const [query, setQuery] = useState(initialQuery);
  const catalog = useRef<HTMLElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const terms = searchableText(query).split(" ").filter(Boolean);
  const filtered = topic !== "all" || Boolean(query.trim());
  const shown = events.filter(event => {
    if (topic !== "all" && topic !== event.category) return false;
    if (!terms.length) return true;
    const category = topics.find(item => item.id === event.category)?.title;
    const text = searchableText([event.title, event.city, event.venue, category, event.scheduleDate, event.scheduleTime].join(" "));
    const compact = text.replaceAll(" ", "");
    return terms.every(term => text.includes(term) || compact.includes(term));
  });
  const emptyTitle = query.trim() ? "نتیجه‌ای برای این جست‌وجو پیدا نشد."
    : topic !== "all" ? "فعلاً رویدادی در این موضوع نداریم." : "قرار بعدی‌ات رو توی تقویم پیدا کن.";

  return <>
    <section className="weekend-hero">
      {masthead}
      <PosterWall initialTopic={initialTopic} onExplore={value => {
        setTopic(value);
        setQuery("");
        results.current?.focus({ preventScroll: true });
        catalog.current?.scrollIntoView({ block: "start" });
      }} />
    </section>

    <section className="wrap catalog" id="experiences" ref={catalog} aria-labelledby="catalog-title">
      <div className="section-head">
        <h2 id="catalog-title">رویدادهای پیش رو</h2>
        <a className="inline-link" href={calendar}>مشاهدهٔ همه <Icon name="chevron-left" className="ico" /></a>
      </div>
      <div className="catalog-toolbar">
        <form className="search-box" role="search" action="/#experiences"
          onSubmit={event => { event.preventDefault(); results.current?.focus(); }}>
          <span className="app-icon icon-search" aria-hidden="true" />
          <label className="sr-only" htmlFor="event-search">جست‌وجو در رویدادها بر اساس نام، موضوع یا محل</label>
          <input id="event-search" name="q" ref={search} value={query} onChange={event => setQuery(event.target.value)}
            autoComplete="off" type="search" placeholder="جست‌وجو در رویدادهای تهران…" enterKeyHint="search" maxLength={120} />
          {topic !== "all" && <input type="hidden" name="topic" value={topic} />}
          {query && <button type="button" className="search-clear" aria-label="پاک کردن جست‌وجو"
            onClick={() => { setQuery(""); search.current?.focus(); }}><Icon name="close" className="ico" /></button>}
        </form>
        <nav className="chips" aria-label="دسته‌بندی رویدادها">
          {(["all", ...chipOrder] as const).map(value => {
            const label = value === "all" ? "برای تو" : topics.find(item => item.id === value)?.title;
            const params = new URLSearchParams();
            if (value !== "all") params.set("topic", value);
            if (query.trim()) params.set("q", query.trim());
            const href = params.size ? `/?${params}#experiences` : topicHref(value);
            return <a key={value} href={href} className="chip" aria-current={topic === value ? "true" : undefined}
              onClick={event => { if (plainClick(event)) { event.preventDefault(); setTopic(value); } }}>
              {value === "all" && <Icon name="bolt" className="ico" />}{label}
            </a>;
          })}
        </nav>
      </div>
      <div ref={results} tabIndex={-1} aria-label="نتایج رویدادها" role="region">
        <p className="sr-only" role="status">{filtered ? `${shown.length.toLocaleString("fa-IR")} رویداد پیدا شد.` : ""}</p>
        {shown.length > 0 ? <EventCards events={filtered ? shown : shown.slice(0, 8)} compact={filtered} /> : <>
          <div className="landing-empty">
            <div className="empty-guide">
              <span className="theme-mark" aria-hidden="true" />
              <div><h3>{emptyTitle}</h3>
                <p>{filtered ? "موضوع دیگه‌ای رو امتحان کن یا تقویم کامل رو ببین." : "برای دیدن تازه‌ترین برنامه‌ها، به تقویم هم‌قدم سر بزن."}</p>
              </div>
            </div>
            <div className="empty-actions">
              {filtered && <a className="landing-button quiet" href={topicHref("all")} onClick={event => {
                if (!plainClick(event)) return;
                event.preventDefault();
                setTopic("all");
                setQuery("");
                search.current?.focus();
              }}>پاک کردن فیلترها</a>}
              <a className="landing-button primary" href={calendar}>کشف در وب‌اپ <Icon name="arrow-up-left" className="ico" /></a>
            </div>
          </div>
          {filtered && events.length > 0 && <section className="other-events" aria-label="پیشنهادهای دیگر تهران">
            <div className="section-head"><h3>پیشنهادهای دیگر تهران</h3></div>
            <EventCards events={events.slice(0, 8)} />
          </section>}
        </>}
      </div>
    </section>
  </>;
}
