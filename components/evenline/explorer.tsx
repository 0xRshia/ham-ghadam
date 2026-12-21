"use client";

import { useEffect, useRef, useState } from "react";
import { AppLink, useAppNavigate } from "@/components/event/app-navigation";
import { useEventBrowse } from "@/components/event/event-browse-provider";
import { ResponsiveImage } from "@/components/ui/responsive-image";
import { useResource } from "@/hooks/use-resource";
import { trackAnalytics } from "@/lib/analytics-client";
import type { Collection, Organizer } from "@/lib/community-types";
import { fa, type EventItem } from "@/lib/types";
import { copy, homeTopics } from "@/locales/fa";
import { CollectionCard, OrganizerRow } from "./community";
import { EventCard } from "./event-card";
import { ErrorState, LoadingState, SectionHeading } from "./primitives";
import { VuesaxIcon } from "./vuesax-icon";

const normalize = (value: string) => value.replace(/ي/g, "ی").replace(/ك/g, "ک").trim().toLocaleLowerCase("fa");

export function CategoryGrid({ events }: { events: EventItem[] | null }) {
  const { filters, updateFilters } = useEventBrowse();
  const counts = new Map<string, number>();
  for (const event of events ?? []) counts.set(event.category, (counts.get(event.category) ?? 0) + 1);

  return <section className="el-category-browser" aria-label={copy.categories}>
    <SectionHeading actions={<AppLink href="/events?view=all" onNavigate={() => updateFilters({ category: "all" })}>
      {copy.browseAllEvents}
    </AppLink>}>{copy.explore}</SectionHeading>
    <div className="el-category-list">
      {homeTopics.map(({ id, label }, index) => {
        const selected = filters.category === id;
        const banner = id === "sports" ? "uncategorized" : id;
        return <button key={id} type="button" className="el-category" aria-pressed={selected}
          onClick={() => updateFilters({ category: selected ? "all" : id })}>
          <ResponsiveImage priority={index === 0} sizes="(max-width: 720px) 42vw, 260px"
            src={`/banners/squirrel/${banner}.webp`} width={1983} height={793} alt="" />
          <strong>{label}</strong>
          <small>{events && copy.topicCount(fa(counts.get(id) ?? 0))}</small>
        </button>;
      })}
    </div>
  </section>;
}

export function DiscoverySearch() {
  const { filters, updateFilters } = useEventBrowse();
  const navigate = useAppNavigate();
  return <form className="el-search" role="search" onSubmit={event => {
    event.preventDefault();
    if (!filters.query.trim()) navigate("/events?view=all");
  }}>
    <VuesaxIcon name="search-normal" />
    <input aria-label={copy.searchLabel} placeholder={copy.searchEverything} value={filters.query}
      onChange={event => updateFilters({ query: event.target.value })} />
    {(filters.query || filters.category !== "all") && <button type="button" className="el-icon-button"
      aria-label={copy.clearSearch} onClick={() => updateFilters({ query: "", category: "all" })}>
      <VuesaxIcon name="close-circle" />
    </button>}
    <AppLink href="/filters" className="el-icon-button" aria-label={copy.filters}><VuesaxIcon name="setting-4" /></AppLink>
  </form>;
}

const resultKinds = [
  { id: "all", label: copy.allResults }, { id: "events", label: copy.events },
  { id: "collections", label: copy.collections }, { id: "organizers", label: copy.organizers },
] as const;
type ResultKind = typeof resultKinds[number]["id"];

export function SearchResults({ events, loading, error, reload, category, listing }: {
  events: EventItem[]; loading: boolean; error: string; reload: () => void; category?: string; listing: boolean;
}) {
  const { filters } = useEventBrowse();
  const query = normalize(filters.query);
  const [selectedKind, setKind] = useState<ResultKind>(listing || filters.category !== "all" ? "events" : "all");
  const showTabs = listing || Boolean(query);
  const kind = showTabs ? selectedKind : "events";
  const collections = useResource<{ collections: Collection[] }>(kind === "all" || kind === "collections" ? "/api/collections?discover=true" : null);
  const organizers = useResource<{ organizers: Organizer[] }>(kind === "all" || kind === "organizers" ? "/api/organizers" : null);
  const matchingCollections = collections.data?.collections.filter(item => normalize(`${item.title} ${item.description} ${item.owner_name}`).includes(query)) ?? [];
  const matchingOrganizers = organizers.data?.organizers.filter(item => normalize(`${item.name} ${item.bio} ${item.city}`).includes(query)) ?? [];
  // The catalog already breaks attendance ties by upcoming event time.
  const visibleEvents = query || filters.sort === "distance" ? events : [...events].sort((a, b) => b.attendees - a.attendees);
  const lastSearch = useRef("");
  const resultStatus = {
    events: { loading, error, count: visibleEvents.length },
    collections: { loading: collections.loading, error: collections.error, count: matchingCollections.length },
    organizers: { loading: organizers.loading, error: organizers.error, count: matchingOrganizers.length },
  };
  const displayedResults = kind === "all" ? Object.values(resultStatus) : [resultStatus[kind]];
  const searchReady = displayedResults.every(result => !result.loading && !result.error);
  const searchEmpty = displayedResults.every(result => result.count === 0);
  useEffect(() => {
    if (!query) { lastSearch.current = ""; return; }
    if (!searchReady || lastSearch.current === query) return;
    const timer = setTimeout(() => {
      lastSearch.current = query;
      trackAnalytics("search_submitted");
      if (searchEmpty) trackAnalytics("search_no_results");
    }, 500);
    return () => clearTimeout(timer);
  }, [query, searchReady, searchEmpty]);

  return <>
    {showTabs && <div className="el-filter-chips" role="group" aria-label={copy.searchResults}>
      {resultKinds.map(tab => <button key={tab.id} aria-pressed={kind === tab.id} onClick={() => setKind(tab.id)}>
        {tab.id === "all" && <VuesaxIcon name="flash" />}{tab.label}
      </button>)}
    </div>}
    {(kind === "all" || kind === "events") && <section className="el-search-section">
      <SectionHeading actions={kind === "all" && visibleEvents.length > 3
        ? <button type="button" className="el-text-action" onClick={() => setKind("events")}>{copy.all}</button> : undefined}>
        {category ?? (query ? copy.searchResults : copy.popularSearches)}
      </SectionHeading>
      {loading ? <LoadingState /> : error ? <ErrorState message={error} retry={reload} /> : visibleEvents.length
        ? <div className="el-search-events">{visibleEvents.slice(0, kind === "all" ? 3 : 100).map(event => <EventCard key={event.id} event={event} variant="list" />)}</div>
        : <p className="el-muted">{copy.noSearchResults}</p>}
    </section>}
    {(kind === "all" || kind === "collections") && <section className="el-search-section">
      <SectionHeading>{copy.collections}</SectionHeading>
      {collections.loading ? <LoadingState /> : collections.error ? <ErrorState message={collections.error} retry={collections.reload} /> : matchingCollections.length
        ? <div className="el-collection-carousel">{matchingCollections.map(collection => <CollectionCard key={collection.id} collection={collection} />)}</div>
        : <p className="el-muted">{copy.noSearchResults}</p>}
    </section>}
    {(kind === "all" || kind === "organizers") && <section className="el-search-section">
      <SectionHeading>{copy.organizers}</SectionHeading>
      {organizers.loading ? <LoadingState /> : organizers.error ? <ErrorState message={organizers.error} retry={organizers.reload} /> : matchingOrganizers.length
        ? matchingOrganizers.map(organizer => <OrganizerRow key={organizer.id} organizer={organizer} />)
        : <p className="el-muted">{copy.noSearchResults}</p>}
    </section>}
  </>;
}
