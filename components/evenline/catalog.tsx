"use client";

import { useMemo } from "react";
import { AppLink } from "@/components/event/app-navigation";
import { useAuth } from "@/components/event/auth-context";
import { useEventBrowse } from "@/components/event/event-browse-provider";
import { ThemeMenu } from "@/components/event/theme-menu";
import { WalletLink } from "@/components/event/wallet-link";
import { useCatalogClock } from "@/hooks/use-catalog-clock";
import { useEventCatalog } from "@/hooks/use-event-catalog";
import { useResource } from "@/hooks/use-resource";
import { useAnalyticsView } from "@/lib/analytics-client";
import type { NotificationItem } from "@/lib/community-types";
import { filterEvents, groupEvents } from "@/lib/event-catalog";
import { eventSortTime } from "@/lib/event-schedule";
import type { EventCatalog, EventItem } from "@/lib/types";
import { copy } from "@/locales/fa";
import { assets } from "./assets";
import { EventCard } from "./event-card";
import { CategoryGrid, DiscoverySearch, SearchResults } from "./explorer";
import { HomeOrganizers } from "./home-organizers";
import { ErrorState, Header, LoadingState, ProfileLink, SectionHeading, SourceIcon, useFavorites } from "./primitives";
import { CatalogSkeleton, HomeHeaderSkeleton } from "./skeleton";
import { Illustration } from "./source-icon";
import { UpcomingCountdown } from "./upcoming-countdown";
import { VuesaxIcon } from "./vuesax-icon";

type Layout = "v1" | "v2";

function HomeHeader({ loading }: { loading: boolean }) {
  const { user } = useAuth();
  const { filters } = useEventBrowse();
  const notifications = useResource<{ notifications: NotificationItem[] }>(user ? "/api/notifications" : null);
  const city = filters.city === "all" ? copy.chooseCity : filters.city === "nearby" ? copy.nearby : filters.city;
  return <header className="el-home-header">
    <AppLink href="/map" aria-label={copy.chooseCity}>
      {loading ? <HomeHeaderSkeleton /> : <>
        <span>{copy.near}</span>
        <h1><bdi>{city}</bdi><VuesaxIcon name="arrow-down" /></h1>
      </>}
    </AppLink>
    <div className="el-home-actions">
      <WalletLink className="el-home-action" />
      <ThemeMenu className="el-home-action" />
      <AppLink href="/notifications" className="el-home-action el-notification" aria-label={copy.notifications}>
        <SourceIcon asset={assets.home.imgNotification} dark={assets["home-dark"].imgNotification} />
        {notifications.data?.notifications.some(item => item.read_at === null) && <i className="el-notification-dot" aria-hidden="true" />}
      </AppLink>
      <ProfileLink />
    </div>
  </header>;
}

export function Catalog({ listing = false, favorites = false, layout = "v1" }: { listing?: boolean; favorites?: boolean; layout?: Layout }) {
  const { user } = useAuth();
  const { catalog, loading, error, refreshError, reload } = useEventCatalog();
  useAnalyticsView("discovery_view", !favorites && Boolean(catalog) && !loading && !error);
  const now = useCatalogClock(catalog);
  const { filters } = useEventBrowse();
  const home = !favorites && !listing;
  const searching = Boolean(filters.query.trim());
  const showResults = !favorites && (listing || searching || filters.category !== "all");
  // Count every topic under the same date and location filters, including when a tile is selected.
  const matches = useMemo(() => filterEvents(catalog?.events ?? [], { ...filters, category: "all" }, now ?? 0), [catalog, filters, now]);
  const events = filters.category === "all" ? matches : matches.filter(event => event.category === filters.category);
  const pending = loading || (!error && now === null);
  let content;
  if (showResults) {
    const category = filters.category === "all" ? undefined : catalog?.categories?.find(item => item.id === filters.category);
    content = <SearchResults key={filters.category} events={events} loading={pending} error={error}
      reload={reload} category={category?.label} listing={listing} />;
  } else if (error) {
    content = <ErrorState message={error} retry={reload} />;
  } else if (pending || !catalog || now === null) {
    content = home ? <CatalogSkeleton layout={layout} /> : <LoadingState />;
  } else {
    content = favorites ? <FavoriteEvents events={events} /> : <HomeFeed layout={layout} events={events} catalog={catalog} now={now} />;
  }

  return <main className={`el-catalog el-catalog-${layout}${favorites ? "" : " el-discovery"}`}>
    {home ? <HomeHeader loading={loading} /> : <Header title={favorites ? copy.favorites : copy.browseAllEvents} actions={<>
      {favorites && <AppLink className="el-text-action" href="/filters">{copy.filters}</AppLink>}
      <ProfileLink />
    </>} />}
    {!favorites && <DiscoverySearch />}
    {home && !searching && <CategoryGrid events={catalog && now !== null ? matches : null} />}
    {refreshError && <ErrorState message={refreshError} retry={reload} />}
    {content}
    {home && !showResults && <HomeOrganizers key={user?.id ?? "guest"} userId={user?.id} />}
  </main>;
}

function FavoriteEvents({ events }: { events: EventItem[] }) {
  const { ids, loading, error } = useFavorites();
  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} />;
  const favorites = events.filter(event => ids.includes(event.id));
  if (!favorites.length) return <div className="el-empty">
    <Illustration kind="events" /><h2>{copy.favoriteEmpty}</h2><p>{copy.favoriteDescription}</p>
    <AppLink className="el-button el-button-primary" href="/">{copy.findEvents}</AppLink>
  </div>;
  return <div className="el-list-stack">{favorites.map(event => <EventCard key={event.id} event={event} variant="list" />)}</div>;
}

function HomeFeed({ layout, events, catalog, now }: { layout: Layout; events: EventItem[]; catalog: EventCatalog; now: number }) {
  const { filters } = useEventBrowse();
  const suggestions = useMemo(() => groupEvents(events, catalog.suggestions, now, filters.sort).suggested, [events, catalog, now, filters.sort]);
  if (!events.length) return <div className="el-empty el-empty-compact">
    <Illustration kind="events" /><h2>{copy.empty}</h2><p>{copy.emptyDescription}</p>
    <AppLink className="el-button el-button-primary" href="/filters">{copy.filters}</AppLink>
  </div>;
  const upcoming = filters.sort === "distance" ? events : [...events].sort((a, b) => eventSortTime(a, now) - eventSortTime(b, now));
  const first = upcoming[0];
  const countdown = first.starts_at !== null && first.starts_at > now && !first.schedule ? <UpcomingCountdown startsAt={first.starts_at} now={now} /> : undefined;
  const featured = layout === "v2" ? upcoming : [...upcoming].sort((a, b) => b.attendees - a.attendees);
  return <>
    {layout === "v1" && <section className="el-upcoming">
      <SectionHeading actions={countdown}>{copy.upcoming}</SectionHeading>
      <EventCard event={first} variant="list" priority />
    </section>}
    <section className="el-popular">
      <SectionHeading href="/events?view=all">{layout === "v2" ? copy.upcoming : copy.popular}</SectionHeading>
      <div className={layout === "v2" ? "el-carousel el-feature-carousel" : "el-carousel"}>
        {featured.slice(0, 8).map((event, index) => <EventCard key={event.id} event={event} variant={layout === "v2" ? "feature" : "card"} priority={index === 0} />)}
      </div>
    </section>
    {!!suggestions.length && <section className="el-search-section">
      <SectionHeading href={layout === "v1" ? "/events?view=all" : undefined}>{copy.suggestions}</SectionHeading>
      <div className="el-search-events">{suggestions.slice(0, 3).map(({ event }) => <EventCard key={event.id} event={event} variant="list" />)}</div>
    </section>}
  </>;
}
