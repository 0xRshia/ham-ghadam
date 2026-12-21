"use client";
import { useMemo, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Check, Plus, X } from "lucide-react";
import { EventDateTimeField } from "@/components/event/event-date-time-field";
import { useAppNavigate } from "@/components/event/app-navigation";
import { Button, ErrorState, Header, LoadingState } from "@/components/evenline/primitives";
import { ResponsiveImage } from "@/components/ui/responsive-image";
import { useEventCatalog } from "@/hooks/use-event-catalog";
import { useResource } from "@/hooks/use-resource";
import { useVenueCatalog } from "@/hooks/use-venue-catalog";
import { api } from "@/lib/client";
import { banners, bannerUrl, planChange, type Banner, type PlanStop } from "@/lib/date-plans";
import { dateIdeas, eventStop, placeStop, type DateIdea } from "@/lib/date-ideas";
import { persianInput } from "@/lib/persian-date";
import { clock, digits, fa, type EventItem } from "@/lib/types";
import type { Venue, VenueList } from "@/lib/venue-catalog";
import { filterVenues, INITIAL_VENUE_FILTERS } from "@/lib/venue-filters";
import styles from "./date-night.module.css";

type Selection = { idea?: string; event?: string; venue?: string };

export function PlanEditor(selection: Selection) {
  const events = useEventCatalog();
  const venues = useVenueCatalog();
  const [openedAt] = useState(Date.now);
  if (venues.error || events.error) return <ErrorState message={venues.error || events.error} retry={venues.error ? venues.reload : events.reload} />;
  if (!venues.data || !events.catalog) return <LoadingState />;
  const places = venues.data.venues;
  const catalog = events.catalog.events;
  const idea = selection.idea ? dateIdeas(places, catalog, openedAt).find(item => item.key === selection.idea) : undefined;
  const event = catalog.find(item => item.id === selection.event);
  const venue = places.find(item => item.id === selection.venue);
  const selected = event ? eventStop(event) : venue ? placeStop(venue) : null;
  const missing = !!(selection.idea || selection.event || selection.venue) && !idea && !selected;
  return <main className={styles.narrow}>
    <Header title="ساخت قرار" back="/date-night" />
    {missing && <p className={styles.empty} role="alert">این انتخاب دیگر در دسترس نیست. برنامه را از نو بسازید.</p>}
    <Editor key={JSON.stringify(selection)} places={places} events={catalog} initial={idea ?? {
      key: "custom", name: selected?.name.slice(0, 80) ?? "", description: "", stops: selected ? [selected] : [],
      banner: "evening", start: event?.starts_at ?? undefined,
    }} />
  </main>;
}

function Editor({ places, events, initial }: { places: Venue[]; events: EventItem[]; initial: DateIdea }) {
  const navigate = useAppNavigate();
  const [stops, setStops] = useState(initial.stops);
  const [banner, setBanner] = useState(initial.banner);
  const [day, setDay] = useState(initial.start ? persianInput(initial.start) : "");
  const [time, setTime] = useState(initial.start ? digits(clock(initial.start)) : "19:00");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  function move(index: number, offset: number) {
    const next = [...stops];
    next.splice(index + offset, 0, ...next.splice(index, 1));
    setStops(next);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result = await api<{ id: string }>("/api/date-plans", {
        name: form.get("name"), description: form.get("description"), date: day, time, banner,
        stops: stops.map(stop => stop.kind === "activity" ? stop : { kind: stop.kind, id: stop.id }),
      });
      window.dispatchEvent(new Event(planChange));
      navigate(`/date-night/${result.id}`, { replace: true });
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return <form className={styles.body} onSubmit={submit}>
    <fieldset className={styles.gallery}>
      <legend>تصویر دعوت‌نامه</legend>
      <div>{(Object.keys(banners) as Banner[]).map(key => <button key={key} type="button" aria-pressed={key === banner}
        onClick={() => setBanner(key)}>
        <ResponsiveImage src={bannerUrl(key)} alt="" sizes="156px" /><span>{banners[key]}</span>
        {banner === key && <Check size={18} />}
      </button>)}</div>
    </fieldset>
    <label>نام قرار<input name="name" required maxLength={80} defaultValue={initial.name} /></label>
    <label>توضیحات<textarea name="description" rows={3} required maxLength={1200} defaultValue={initial.description} /></label>
    <fieldset className={styles.calendar}>
      <legend>زمان قرار به وقت تهران</legend>
      <EventDateTimeField label="تاریخ شمسی" dateValue={day} time={time} onDateChange={setDay} onTimeChange={setTime} />
    </fieldset>
    <section className={styles.stack}>
      <h2>برنامهٔ قرار</h2>
      {stops.map((stop, index) => <div key={index} className={styles.stop}>
        <b>{fa(index + 1)}</b><span>{stop.name}{stop.kind !== "activity" && <small>{stop.detail}</small>}</span>
        <div>
          {index > 0 && <button type="button" aria-label="انتقال به بالا" onClick={() => move(index, -1)}><ArrowUp size={16} /></button>}
          {index < stops.length - 1 && <button type="button" aria-label="انتقال به پایین" onClick={() => move(index, 1)}><ArrowDown size={16} /></button>}
          <button type="button" aria-label={`حذف ${stop.name}`} onClick={() => setStops(stops.filter((_, i) => i !== index))}><X size={16} /></button>
        </div>
      </div>)}
      {stops.length < 12 && <StopPicker places={places} events={events} add={stop => setStops([...stops, stop])} />}
    </section>
    {error && <p role="alert">{error}</p>}
    <Button disabled={busy}>ساخت قرار و دریافت پیوند دعوت</Button>
  </form>;
}

function StopPicker({ places, events, add }: { places: Venue[]; events: EventItem[]; add: (stop: PlanStop) => void }) {
  const [kind, setKind] = useState<PlanStop["kind"]>("venue");
  const [list, setList] = useState("");
  const [query, setQuery] = useState("");
  const lists = useResource<{ lists: VenueList[] }>("/api/venue-lists");
  const matches = useMemo(() => {
    if (kind === "event") return events.filter(event => [event.title, event.venue, event.city].some(value =>
      value.includes(query.trim()))).slice(0, 12).map(eventStop);
    if (kind !== "venue" || (!list && !query.trim())) return [];
    const ids = new Set(lists.data?.lists.find(item => item.id === list)?.venueIds);
    return filterVenues(places, { ...INITIAL_VENUE_FILTERS, query, savedOnly: !!list }, null, ids).slice(0, 12).map(placeStop);
  }, [kind, query, list, lists.data, places, events]);
  function select(stop: PlanStop) { add(stop); setQuery(""); setList(""); }
  return <div className={styles.picker}>
    <div className={styles.tabs}>
      {(["venue", "event", "activity"] as const).map(key => <button key={key} type="button"
        aria-pressed={kind === key} onClick={() => { setKind(key); setQuery(""); setList(""); }}>
        {{ venue: "مکان", event: "رویداد", activity: "فعالیت" }[key]}
      </button>)}
    </div>
    {kind === "venue" && !!lists.data?.lists.length && <label>انتخاب از فهرست
      <select value={list} onChange={event => setList(event.target.value)}><option value="">همهٔ مکان‌ها</option>
        {lists.data.lists.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
      </select></label>}
    {lists.error && <ErrorState message={lists.error} retry={lists.reload} />}
    <div className={styles.inline}>
      <label>{kind === "activity" ? "فعالیت دلخواه" : kind === "event" ? "جستجوی رویداد" : "جستجوی کافه و رستوران"}
        <input value={query} onChange={event => setQuery(event.target.value)} maxLength={160}
          onKeyDown={event => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            if (kind === "activity" && query.trim()) select({ kind, name: query.trim() });
          }} /></label>
      {kind === "activity" && <Button type="button" disabled={!query.trim()} small onClick={() => select({ kind, name: query.trim() })}>افزودن</Button>}
    </div>
    {kind !== "activity" && <div className={styles.matches}>
      {matches.map((stop, i) => <button key={i} type="button" className={styles.choice} onClick={() => select(stop)}>
        <span>{stop.name}{stop.kind !== "activity" && <small>{stop.detail}</small>}</span><Plus size={18} />
      </button>)}
      {!matches.length && (kind === "event" || list || query.trim()) && <p>موردی پیدا نشد.</p>}
    </div>}
  </div>;
}
