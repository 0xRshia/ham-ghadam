"use client";
import { ResponsiveImage } from "@/components/ui/responsive-image";
import { eventSortTime } from "@/lib/event-schedule";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppLink } from "@/components/event/app-navigation";
import { useEventBrowse } from "@/components/event/event-browse-provider";
import { useEventCatalog } from "@/hooks/use-event-catalog";
import { useCatalogClock } from "@/hooks/use-catalog-clock";
import { useResource } from "@/hooks/use-resource";
import { filterEvents } from "@/lib/event-catalog";
import { trackAnalytics, useAnalyticsView } from "@/lib/analytics-client";
import { fa } from "@/lib/types";
import type { Collection, Organizer } from "@/lib/community-types";
import { copy, categoryCopy, categoryLines } from "@/locales/fa";
import { CollectionCard, OrganizerRow, EmptyContent } from "./community";
import { EventCard } from "./event-card";
import { Header, SectionHeading, ErrorState, LoadingState } from "./primitives";
import { VuesaxIcon } from "./vuesax-icon";

const normalize = (value: string) => value.replace(/ي/g,"ی").replace(/ك/g,"ک").trim().toLocaleLowerCase("fa");
const categoryBanners = new Set(["music", "art", "books", "games", "coffee"]);
type ResultKind = "all" | "events" | "collections" | "organizers";
export function Explorer({ showResults = false, freeOnly = false }: { showResults?: boolean; freeOnly?: boolean }) {
  const {filters,updateFilters}=useEventBrowse();
  const [searching,setSearching]=useState(false),[kind,setKind]=useState<ResultKind>(showResults ? "events" : "all");
  const {catalog,loading,error,reload}=useEventCatalog();
  useAnalyticsView("discovery_view", Boolean(catalog) && !loading && !error);
  const now=useCatalogClock(catalog);
  const resultsMode=searching || !!filters.query || filters.category!=="all" || showResults;
  const collections=useResource<{collections:Collection[]}>(resultsMode && (kind === "all" || kind === "collections") ? "/api/collections?discover=true" : null);
  const organizers=useResource<{organizers:Organizer[]}>(resultsMode && (kind === "all" || kind === "organizers") ? "/api/organizers" : null);
  const events=useMemo(()=>filterEvents(catalog?.events??[],freeOnly ? {...filters,free:true} : filters,now??0),[catalog,filters,now,freeOnly]);
  const counts=useMemo(()=>filterEvents(catalog?.events??[],{...filters,category:"all",query:""},now??0),[catalog,filters,now]);
  const query=normalize(filters.query);
  const matchingCollections=collections.data?.collections.filter(item=>normalize(`${item.title} ${item.description} ${item.owner_name}`).includes(query))??[];
  const matchingOrganizers=organizers.data?.organizers.filter(item=>normalize(`${item.name} ${item.bio} ${item.city}`).includes(query))??[];
  const visibleEvents=query || filters.sort === "distance" ? events : [...events].sort((a,b)=>b.attendees-a.attendees || eventSortTime(a, now ?? 0)-eventSortTime(b, now ?? 0));
  const lastSearch = useRef("");
  const resultStatus = {
    events: { loading: loading || now === null, error, count: visibleEvents.length },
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
  return <main className="el-explorer"><Header title={freeOnly ? copy.freeEvents : copy.explore} actions={<AppLink href="/filters" className="el-icon-button" aria-label={copy.filters}><VuesaxIcon name="setting-4"/></AppLink>}/>
    <form className="el-search" onSubmit={event=>{event.preventDefault();setSearching(true);}}><VuesaxIcon name="search-normal"/><input aria-label={copy.searchLabel} placeholder={copy.searchEverything} value={filters.query} onFocus={()=>setSearching(true)} onChange={event=>updateFilters({query:event.target.value})}/>{resultsMode && <button type="button" className="el-icon-button" aria-label={copy.clearSearch} onClick={()=>{updateFilters({query:"",category:"all"});setSearching(false);setKind("all");}}><VuesaxIcon name="close-circle"/></button>}</form>
    {!resultsMode ? <section className="el-category-browser"><SectionHeading>{copy.browseCategories}</SectionHeading><div className="el-category-list">{(catalog?.categories ?? categoryCopy).filter(item=>item.id!=="all").map((category,index)=>{
      return <button key={category.id} className="el-category el-category-3d" onClick={()=>{updateFilters({category:category.id});setKind("events");}}>
        <ResponsiveImage priority={index === 0} sizes="(max-width: 375px) calc(100vw - 48px), 327px" src={`/banners/squirrel/${categoryBanners.has(category.id) ? category.id : "uncategorized"}.webp`} width={1983} height={793} alt=""/>
        <strong dir="auto">{categoryLines(category.label)}</strong><span>{fa(counts.filter(event=>event.category===category.id).length)} {copy.upcomingCount}</span>
      </button>;
    })}</div><AppLink className="el-button el-button-secondary" href="/events?view=all">{copy.browseAllEvents}</AppLink>{loading && <LoadingState/>}{error && <ErrorState message={error} retry={reload}/>}</section> : <>
      <div className="el-filter-chips" role="group" aria-label={copy.searchResults}>{([{id:"all",label:copy.allResults},{id:"events",label:copy.events},{id:"collections",label:copy.collections},{id:"organizers",label:copy.organizers}] as const).map(tab=><button key={tab.id} aria-pressed={kind===tab.id} onClick={()=>setKind(tab.id)}>{tab.id==="all" && <VuesaxIcon name="flash"/>}{tab.label}</button>)}</div>
      {(kind==="all"||kind==="events") && <section className="el-search-section"><SectionHeading actions={kind === "all" && visibleEvents.length > 3 ? <button type="button" className="el-text-action" onClick={() => setKind("events")}>{copy.all}</button> : undefined}>{query||filters.category!=="all"?copy.searchResults:copy.popularSearches}</SectionHeading>{loading || now===null ? <LoadingState/> : error ? <ErrorState message={error} retry={reload}/> : visibleEvents.length ? <div className="el-search-events">{visibleEvents.slice(0,kind==="all"?3:100).map(event=><EventCard key={event.id} event={event} variant="list"/>)}</div> : <EmptyContent title={copy.empty}/>}</section>}
      {(kind==="all"||kind==="collections") && <section className="el-search-section"><SectionHeading>{copy.collections}</SectionHeading>{collections.loading ? <LoadingState/> : collections.error ? <ErrorState message={collections.error} retry={collections.reload}/> : matchingCollections.length ? <div className="el-collection-carousel">{matchingCollections.map(collection=><CollectionCard key={collection.id} collection={collection}/>)}</div> : <p className="el-muted">{copy.noSearchResults}</p>}</section>}
      {(kind==="all"||kind==="organizers") && <section className="el-search-section"><SectionHeading>{copy.organizers}</SectionHeading>{organizers.loading ? <LoadingState/> : organizers.error ? <ErrorState message={organizers.error} retry={organizers.reload}/> : matchingOrganizers.length ? matchingOrganizers.map(organizer=><OrganizerRow key={organizer.id} organizer={organizer}/>) : <p className="el-muted">{copy.noSearchResults}</p>}</section>}
    </>}
  </main>;
}
