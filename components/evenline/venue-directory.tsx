"use client";

import { BookOpen, ChevronDown, ChevronLeft, Coffee, Heart, LayoutGrid, LocateFixed, Map, Search, SlidersHorizontal, Trees, Utensils } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { AppLink } from "@/components/event/app-navigation";
import { useResource } from "@/hooks/use-resource";
import { useVenueFavorites } from "@/hooks/use-venue-favorites";
import { useVenueLocation } from "@/hooks/use-venue-location";
import { VENUE_CATALOG_URL, type Venue, type VenueCatalog } from "@/lib/venue-catalog";
import { countVenueFilters, filterVenues, INITIAL_VENUE_FILTERS, popularVenues, venueMapHref, type VenueFilterState } from "@/lib/venue-filters";
import { fa } from "@/lib/types";
import { copy, venueFilterCopy as labels } from "@/locales/fa";
import { ErrorState, Header, LoadingState } from "./primitives";
import { VenueAreaSelect, VenueFilters } from "./venue-filters";
import { VenueHighlights, VenueResults } from "./venue-results";
import styles from "./venue-browser.module.css";

const noVenues: Venue[] = [];

export function VenueDirectory() {
  const { data, error, loading, reload } = useResource<VenueCatalog>(VENUE_CATALOG_URL);
  const [filters, setFilters] = useState(INITIAL_VENUE_FILTERS);
  const deferred = useDeferredValue(filters);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { savedOnly } = filters;
  const savedIds = useVenueFavorites();
  const { origin, locating, error: locationError, requestLocation } = useVenueLocation();
  const venues = data?.venues ?? noVenues;
  const results = useMemo(() => filterVenues(venues, deferred, origin, savedIds), [venues, deferred, origin, savedIds]);
  const searching = !!deferred.query.trim() || savedOnly;
  const highlights = useMemo(() => searching || deferred.sort !== "recommended" ? [] : popularVenues(results), [results, searching, deferred.sort]);
  const activeCount = countVenueFilters({ ...filters, query: "", sort: "recommended" });
  const outdoor = filters.amenities.includes("outdoor_space_available");
  const categories = [
    { label: copy.allResults, Icon: LayoutGrid, active: filters.kind === "all" && !filters.withMenu && !outdoor,
      onClick: () => setFilters({ ...filters, kind: "all", withMenu: false, amenities: filters.amenities.filter(value => value !== "outdoor_space_available") }) },
    { label: copy.cafe, Icon: Coffee, active: filters.kind === "cafe",
      onClick: () => setFilters({ ...filters, kind: filters.kind === "cafe" ? "all" : "cafe" }) },
    { label: copy.restaurant, Icon: Utensils, active: filters.kind === "restaurant",
      onClick: () => setFilters({ ...filters, kind: filters.kind === "restaurant" ? "all" : "restaurant" }) },
    { label: labels.withMenu, Icon: BookOpen, active: filters.withMenu,
      onClick: () => setFilters({ ...filters, withMenu: !filters.withMenu }) },
    { label: labels.amenities.outdoor_space_available, Icon: Trees, active: outdoor,
      onClick: () => setFilters({ ...filters, amenities: outdoor
        ? filters.amenities.filter(value => value !== "outdoor_space_available") : [...filters.amenities, "outdoor_space_available"] }) },
  ];

  return <>
    <Header title={copy.cafeHopping} actions={<button className={styles.saved} type="button"
      aria-pressed={savedOnly} aria-label={labels.savedOnDevice} title={labels.savedOnDevice}
      onClick={() => setFilters({ ...filters, savedOnly: !savedOnly })}>
      <Heart size={21} fill={savedOnly ? "currentColor" : "none"} aria-hidden="true" />
      {savedIds.size > 0 && <span>{fa(savedIds.size)}</span>}
    </button>} />
    <section className={`el-venue-directory ${styles.directory}`} aria-labelledby="venue-results-heading">
      {data && <div className={`el-venue-directory-controls ${styles.controls}`}>
        <div className={styles.location}>
          <VenueAreaSelect filters={filters} onChange={setFilters} />
          <button type="button" data-active={!!origin} disabled={locating} aria-busy={locating} onClick={requestLocation}>
            <LocateFixed size={16} aria-hidden="true" />{locating ? copy.mapLocating : copy.locationShort}
          </button>
          <AppLink href={venueMapHref(filters)} aria-label={copy.venueOpenMap}><Map size={16} aria-hidden="true" />{copy.mapTab}</AppLink>
        </div>
        {locationError && <p className="el-venue-location-status" role="status">
          {locationError === "timeout" ? copy.venueLocationTimeout : copy.venueLocationUnavailable}
        </p>}
        <h2 className={styles.prompt}>{savedOnly ? labels.saved : labels.discover}</h2>
        <div className={styles.searchRow}>
          <div className="el-search el-venue-search" role="search" aria-label={labels.search}>
            <Search size={19} aria-hidden="true" />
            <input type="search" aria-label={labels.search} placeholder={labels.searchPlaceholder} value={filters.query}
              onChange={event => setFilters({ ...filters, query: event.target.value })} />
          </div>
          <button type="button" className={styles.filter} aria-label={copy.filters} aria-expanded={filtersOpen}
            aria-controls="directory-venue-filters" onClick={() => setFiltersOpen(open => !open)}>
            <SlidersHorizontal size={21} aria-hidden="true" />{activeCount > 0 && <span>{fa(activeCount)}</span>}
          </button>
        </div>
        <div className={styles.categories} role="group" aria-label={copy.categories}>
          {categories.map(({ label, Icon, active, onClick }) => <button type="button" key={label}
            aria-pressed={active} onClick={onClick}><span><Icon size={21} aria-hidden="true" /></span>{label}</button>)}
        </div>
        <div id="directory-venue-filters" hidden={!filtersOpen}>
          <VenueFilters filters={filters} onChange={setFilters} facetsOnly onApply={() => setFiltersOpen(false)} />
        </div>
      </div>}
      {highlights.length > 0 && !filtersOpen && <VenueHighlights venues={highlights} />}
      <div className={styles.heading} id="venue-results">
        <h2 id="venue-results-heading">{searching ? copy.searchResults : copy.venueResults}
          {data && <small aria-live="polite">{fa(results.length)} {labels.found}</small>}
        </h2>
        {data && <label className="el-venue-tool el-venue-sort" data-active={filters.sort !== "recommended"}>
          <select aria-label={labels.sortLabel} value={filters.sort}
            onChange={event => setFilters({ ...filters, sort: event.target.value as VenueFilterState["sort"] })}>
            <option value="recommended">{labels.sortLabel}</option>
            <option value="name">{labels.sort.name}</option>
            {origin && <option value="distance">{labels.sort.distance}</option>}
            <option value="price">{labels.sort.price}</option>
          </select>
          <ChevronDown size={14} aria-hidden="true" />
        </label>}
      </div>
      {error ? <ErrorState message={error} retry={reload} /> : loading ? <LoadingState /> : results.length
        ? <VenueResults key={JSON.stringify(deferred)} venues={results} origin={origin} grid={searching} />
        : <div className="el-status">
          <p>{savedOnly && !savedIds.size ? labels.emptySaved : copy.noMatchingVenues}</p>
          <button type="button" className="el-text-action" onClick={() => setFilters(INITIAL_VENUE_FILTERS)}>
            {copy.reset}<ChevronLeft size={16} aria-hidden="true" />
          </button>
        </div>}
    </section>
  </>;
}
