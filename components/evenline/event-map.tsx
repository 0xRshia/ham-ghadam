"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type * as Leaflet from "leaflet";
import Image from "next/image";
import "@/blog/landing-site/webapp-v16/filters.css";
import { AppLink, useAppNavigate } from "@/components/event/app-navigation";
import { Home, ChevronUp, ChevronDown, Search } from "lucide-react";
import { useVenueFavorites } from "@/hooks/use-venue-favorites";
import { useEventBrowse } from "@/components/event/event-browse-provider";
import { useEventCatalog } from "@/hooks/use-event-catalog";
import { useCatalogClock } from "@/hooks/use-catalog-clock";
import { useVenueCatalog } from "@/hooks/use-venue-catalog";
import { useVenueLocation } from "@/hooks/use-venue-location";
import { trackAnalytics } from "@/lib/analytics-client";
import { defaultCatalogFilters, filterEvents, hasEventCoordinates as hasCoordinates } from "@/lib/event-catalog";
import type { MapConfiguration } from "@/lib/map-configuration";
import { countVenueFilters, filterVenues, INITIAL_VENUE_FILTERS, type VenueFilterState } from "@/lib/venue-filters";
import { hasVenueCoordinates, type Venue } from "@/lib/venue-catalog";
import { fa, type EventItem } from "@/lib/types";
import { copy, venueFilterCopy } from "@/locales/fa";
import { FigmaIcon } from "./source-icon";
import { EventCard } from "./event-card";
import { Button, ErrorState, LoadingState } from "./primitives";
import { createMapOrigin, createMapPoster, mapRepresentative, type MapMarkerItem, type MapOrigin } from "./map-poster-marker";
import markerStyles from "./map-photos.module.css";
import { clusterMapEvents } from "@/lib/map-clusters";
import { MinimalMapCanvas } from "./minimal-map-canvas";
import { VuesaxIcon } from "./vuesax-icon";
import { VenueFilters } from "./venue-filters";
import { VenueResults } from "./venue-results";
import { clampMapPadding, mapDrawerHeights, mapFitPadding, mapRadiusPixels } from "@/lib/map-layout";
import { nextScheduleDay, tehranDay } from "@/lib/event-schedule";
import { countMapFilters, eventMapTopic, initialMapFilters, inMapPriceRange, mapDayOffsets, mapTopics, openMapEventFilters } from "@/blog/landing-site/webapp-v16/filters.js";

type Point = { lat: number; lng: number };
type LocatedMapMarker = MapMarkerItem & Point;
type MapView = { points: Point[]; zoom?: number; initial?: boolean; padding?: { top: number; bottom: number; left: number; right: number } };
type MapRuntime = { active: boolean; map: Leaflet.Map; leaflet: typeof Leaflet; markers: Leaflet.LayerGroup };
type DrawerSnap = "collapsed" | "preview" | "expanded";
type MapLayer = "events" | "places";
const drawerSnaps: DrawerSnap[] = ["collapsed", "preview", "expanded"];
const noVenues: Venue[] = [];
const dayLength = 86400000;
type MapFilters = typeof initialMapFilters;

function eventDayInRange(now: number, when: string) {
  const offset = mapDayOffsets(when, new Date(now + 210 * 60000).getUTCDay());
  if (!offset) return null;
  const today = tehranDay(now);
  return [Math.max(now, today + offset[0] * dayLength), today + (offset[1] + 1) * dayLength] as const;
}

function occursInRange(event: EventItem, range: readonly [number, number]) {
  const [start, end] = range;
  if (!event.schedule) return event.starts_at !== null && event.starts_at < end && event.ends_at !== null && event.ends_at > start;
  const next = nextScheduleDay(event, start);
  return next !== null && next < end;
}

function mapTicketPrice(event: EventItem) {
  const price = event.minimum_price || event.price;
  return price > 0 ? price : null;
}

function filterMapEvents<T extends EventItem>(events: T[], filters: MapFilters, now: number) {
  const range = eventDayInRange(now, filters.when);
  return events.filter(event =>
    (filters.topic === "all" || eventMapTopic(event.title, event.category) === filters.topic) &&
    inMapPriceRange(mapTicketPrice(event), filters) &&
    (!range || occursInRange(event, range)));
}

function MapCanvas({ events, configuration, view, selected, onSelect, onMove, selectLocation, origin }: {
  events: LocatedMapMarker[];
  configuration: MapConfiguration;
  view: MapView;
  selected: string | null;
  onSelect: (id: string) => void;
  onMove: (point: Point, zoom: number) => void;
  selectLocation: boolean;
  origin: MapOrigin | null;
}) {
  const container = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onSelect, onMove, selectLocation });
  const [runtime, setRuntime] = useState<MapRuntime | null>(null);
  const [failed, setFailed] = useState(false);
  const initialViewApplied = useRef(false);
  useEffect(() => { callbacks.current = { onSelect, onMove, selectLocation }; }, [onSelect, onMove, selectLocation]);
  useEffect(() => {
    let active = true;
    let map: Leaflet.Map | undefined;
    let instance: MapRuntime | undefined;
    let observer: ResizeObserver | undefined;
    void import("@/lib/leaflet-client").then(({ default: L }) => {
      if (!active || !container.current) return;
      map = L.map(container.current, { zoomControl: false, attributionControl: false });
      map.on("click", event => { if (callbacks.current.selectLocation) map?.panTo(event.latlng, { animate: false }); });
      // A neutral world view remains usable when no catalog coordinates are available.
      map.setView([0, 0], 2);
      const attribution = document.createElement("a");
      attribution.href = configuration.attributionUrl;
      attribution.textContent = configuration.attributionLabel;
      attribution.target = "_blank";
      attribution.rel = "noopener noreferrer";
      L.control.attribution({ prefix: false, position: "bottomleft" }).addTo(map).addAttribution(attribution.outerHTML);
      const tiles = L.tileLayer(configuration.tileUrl, { maxZoom: 19, keepBuffer: 1, updateWhenIdle: true });
      tiles.on("tileerror", () => { if (active) setFailed(true); });
      tiles.on("tileload", () => { if (active) setFailed(false); });
      tiles.addTo(map);
      map.on("moveend", () => {
        const center = map!.getCenter().wrap();
        callbacks.current.onMove({ lat: center.lat, lng: center.lng }, map!.getZoom());
      });
      observer = new ResizeObserver(() => { if (active) map?.invalidateSize({ pan: false }); });
      observer.observe(container.current);
      instance = { active: true, map, leaflet: L, markers: L.layerGroup().addTo(map) };
      setRuntime(instance);
    }).catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      if (instance) instance.active = false;
      observer?.disconnect(); map?.remove();
    };
  }, [configuration]);

  useEffect(() => {
    if (!runtime?.active) return;
    const { map, leaflet: L, markers } = runtime;
    const render = () => {
      markers.clearLayers();
      const size = map.getSize();
      const clusters = clusterMapEvents(events, item => map.latLngToContainerPoint([item.lat, item.lng]), 76,
        { width: size.x, height: size.y, shouldCull: () => true });
      for (const cluster of clusters) {
        const button = createMapPoster(cluster.items, selected, origin && !selectLocation ? origin : map.getCenter().wrap());
        const select = () => {
          const event = mapRepresentative(cluster.items, selected);
          if (cluster.items.length > 1 && map.getZoom() < 17) {
            map.setView([cluster.lat, cluster.lng], Math.min(17, map.getZoom() + 3), { animate: false });
          } else map.setView([event.lat, event.lng], Math.max(14, map.getZoom()), { animate: false });
          callbacks.current.onSelect(event.id);
        };
        button.addEventListener("click", event => { event.stopPropagation(); select(); });
        L.marker([cluster.lat, cluster.lng], {
          keyboard: false, bubblingMouseEvents: false,
          icon: L.divIcon({ html: button, className: "el-map-poster-host", iconSize: [76, 76], iconAnchor: [38, 38] }),
          zIndexOffset: cluster.items.some(event => event.id === selected) ? 1000 : 0,
        }).addTo(markers);
      }
    };
    render(); map.on("moveend", render);
    return () => { map.off("moveend", render); markers.clearLayers(); };
  }, [runtime, events, selected, origin, selectLocation]);

  useEffect(() => {
    if (!runtime?.active || !origin) return;
    const { map, leaflet: L } = runtime;
    const marker = L.marker([origin.lat, origin.lng], {
      keyboard: false, interactive: false, zIndexOffset: 5000,
      icon: L.divIcon({ html: createMapOrigin(origin), className: "el-map-origin-host", iconSize: [18, 18] }),
    }).addTo(map);
    return () => { marker.remove(); };
  }, [runtime, origin]);

  useEffect(() => {
    if (!runtime?.active || !view.points.length) return;
    if (view.initial && initialViewApplied.current) return;
    initialViewApplied.current = true;
    const points = view.points.map(point => [point.lat, point.lng] as [number, number]);
    if (view.zoom !== undefined) runtime.map.setView(points[0], view.zoom, { animate: false });
    else {
      const size = runtime.map.getSize();
      const style = getComputedStyle(container.current!);
      const padding = view.padding ? clampMapPadding(size.x, size.y, view.padding)
        : mapFitPadding(size.x, size.y, callbacks.current.selectLocation,
          parseFloat(style.getPropertyValue("--map-safe-top")) || 0,
          parseFloat(style.getPropertyValue("--map-safe-bottom")) || 0);
      runtime.map.fitBounds(runtime.leaflet.latLngBounds(points), { paddingTopLeft: [padding.left, padding.top], paddingBottomRight: [padding.right, padding.bottom], maxZoom: 14, animate: false });
    }
  }, [runtime, view]);

  return <>
    <div className="el-map-canvas" ref={container} role="region" aria-label={copy.mapTab} aria-describedby={selectLocation ? "map-location-hint" : undefined} dir="ltr" />

    {failed && <p className="el-map-warning" role="status">{copy.mapUnavailable}</p>}
  </>;
}

export function EventMap({ configuration, introductory = false, homeHref = "/", initialLayer = "events", initialVenueId, initialVenueFilters }: {
  configuration: MapConfiguration;
  introductory?: boolean;
  homeHref?: "/" | "/?layout=v2";
  initialLayer?: MapLayer;
  initialVenueId?: string;
  initialVenueFilters?: VenueFilterState;
}) {
  const navigate = useAppNavigate();
  const { filters, updateFilters, completeMapIntroduction } = useEventBrowse();
  const { catalog, loading, error, reload } = useEventCatalog();
  const now = useCatalogClock(catalog);
  const [draft, setDraft] = useState(filters);
  const [mapFilters, setMapFilters] = useState(initialMapFilters);
  const closeMapFilters = useRef<(() => void) | null>(null);
  useEffect(() => () => closeMapFilters.current?.(), []);
  const [selectLocation, setSelectLocation] = useState(introductory);
  const [selected, setSelected] = useState<string | null>(initialVenueId ?? null);
  const [venueFilters, setVenueFilters] = useState(initialVenueFilters ?? INITIAL_VENUE_FILTERS);
  const [venueFiltersOpen, setVenueFiltersOpen] = useState(false);
  const venueResource = useVenueCatalog(initialLayer === "places");
  const [point, setPoint] = useState<Point | null>(filters.point);
  const [zoom, setZoom] = useState(0);
  const venueFavorites = useVenueFavorites();
  const [requestedView, setRequestedView] = useState<MapView | null>(null);
  const [locationError, setLocationError] = useState("");
  const [locating, setLocating] = useState(false);
  const { requestLocation } = useVenueLocation();
  const [drawerSnap, setDrawerSnap] = useState<DrawerSnap>(introductory ? "collapsed" : "preview");
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const page = useRef<HTMLElement>(null);
  const drawer = useRef<HTMLElement>(null);
  const [viewport, setViewport] = useState<{ height: number; safeTop: number; safeBottom: number } | null>(null);
  const dragStart = useRef<{ pointer: number; y: number; height: number; lastY: number; time: number; velocity: number } | null>(null);
  const dragged = useRef(false);
  const locationRequest = useRef(0);
  const beforeSelection = useRef<{ draft: typeof draft; mapFilters: MapFilters; view: MapView; selected: string | null } | null>(null);
  const resultList = useRef<HTMLDivElement>(null);
  useEffect(() => () => { locationRequest.current++; }, []);
  useEffect(() => {
    const element = page.current;
    if (!element) return;
    let active = true;
    const observer = new ResizeObserver(([entry]) => {
      if (!active) return;
      const style = getComputedStyle(element);
      setViewport({ height: entry.contentRect.height,
        safeTop: parseFloat(style.getPropertyValue("--map-safe-top")) || 0,
        safeBottom: parseFloat(style.getPropertyValue("--map-safe-bottom")) || 0 });
    });
    observer.observe(element);
    return () => { active = false; observer.disconnect(); };
  }, []);
  const cities = useMemo(() => [...new Set(catalog?.events.map(event => event.city))].sort(), [catalog]);
  const cityEvents = useMemo(() => (catalog?.events ?? []).filter(hasCoordinates).filter(event =>
    draft.city === "all" || draft.city === "nearby" || event.city === draft.city), [catalog, draft.city]);
  const showingPlaces = initialLayer === "places" && !selectLocation;
  const venues = venueResource.data?.venues ?? noVenues;
  const venueFilterCount = countVenueFilters(venueFilters);
  const venueSortPoint = venueFilters.sort === "distance" || venueFilters.radiusKm ? point : null;
  const venueResults = useMemo(() => filterVenues(venues, venueFilters, venueSortPoint, venueFavorites),
    [venues, venueFilters, venueSortPoint, venueFavorites]);
  const venueMarkers = useMemo<LocatedMapMarker[]>(() => venueResults.filter(hasVenueCoordinates).map(venue => ({
    id: venue.id,
    title: venue.name,
    image: venue.image,
    category: venueFilters.kind === "restaurant" ? "restaurant" : venue.kinds.includes("cafe") ? "cafe" : "restaurant",
    kind: "venue",
    lat: venue.lat,
    lng: venue.lng,
  })), [venueFilters.kind, venueResults]);
  const initialVenue = useMemo(() => venues.find(venue => venue.id === initialVenueId), [venues, initialVenueId]);
  const initialView = useMemo<MapView>(() => {
    if (showingPlaces && initialVenueId && !venues.length) return { points: [], initial: true };
    if (showingPlaces && initialVenue && hasVenueCoordinates(initialVenue)) return { points: [initialVenue], zoom: 17, initial: true };
    if (showingPlaces && initialVenueFilters && countVenueFilters(initialVenueFilters)) return { points: venueMarkers, initial: true };
    if (filters.point) return { points: [filters.point], zoom: introductory || showingPlaces ? 14 : undefined, initial: true };
    return { points: showingPlaces ? venueMarkers : cityEvents, initial: true };
  }, [showingPlaces, introductory, initialVenueId, initialVenue, initialVenueFilters, venues.length, filters.point, venueMarkers, cityEvents]);
  // A viewport resize must not replay a previously requested camera movement.
  const view = requestedView ?? initialView;
  // Keep all matching markers visible; distance ranking must not move the map or hide pins.
  const candidateEvents = useMemo(() => filterEvents(catalog?.events ?? [], {
    ...draft, city: draft.city === "nearby" ? "all" : draft.city, point: null,
  }, now ?? 0), [catalog, draft, now]);
  const events = useMemo(() => filterMapEvents(candidateEvents, mapFilters, now ?? 0).filter(hasCoordinates), [candidateEvents, mapFilters, now]);
  const markers = showingPlaces ? venueMarkers : events;
  // Panning explores the area without moving a confirmed location. During
  // selection the fixed center pin previews distances from the new point.
  const origin = showingPlaces ? null : draft.point;
  const distanceFrom = selectLocation ? point : origin ?? point;
  const nearbyEvents = useMemo(() => {
    if (mapFilters.sort === "recent") return [...events].sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0));
    if (mapFilters.sort === "price") return [...events].sort((a, b) => (mapTicketPrice(a) ?? Infinity) - (mapTicketPrice(b) ?? Infinity));
    if (mapFilters.sort === "soon") {
      const start = eventDayInRange(now ?? 0, mapFilters.when)?.[0] ?? now ?? 0;
      const days = new Map(events.map(event => [event.id, nextScheduleDay(event, start) ?? Infinity]));
      return [...events].sort((a, b) => days.get(a.id)! - days.get(b.id)!);
    }
    return filterEvents(events, { ...defaultCatalogFilters, point: distanceFrom ? { ...distanceFrom, label: copy.mapPoint } : null, sort: "distance" }, now ?? 0);
  }, [events, mapFilters, distanceFrom, now]);
  const selectedEvent = nearbyEvents.find(event => event.id === selected);
  const selectedMarker = showingPlaces ? selected : selectedEvent?.id ?? null;
  useEffect(() => { resultList.current?.scrollTo({ top: 0, behavior: "instant" }); }, [selectedMarker, showingPlaces]);
  const ordered = selectedEvent ? [selectedEvent, ...nearbyEvents.filter(event => event.id !== selected)] : nearbyEvents;
  const onMove = useCallback((nextPoint: Point, nextZoom: number) => {
    setZoom(nextZoom);
    setPoint(current => current?.lat === nextPoint.lat && current.lng === nextPoint.lng ? current : nextPoint);
    if (!selectLocation) return;
    setSelected(current => {
      const event = events.find(event => event.id === current);
      return event && Math.abs(event.lat - nextPoint.lat) < 0.00001 && Math.abs(event.lng - nextPoint.lng) < 0.00001 ? current : null;
    });
  }, [events, selectLocation]);

  function chooseCity(city: string) {
    locationRequest.current++;
    setLocating(false); setLocationError(""); setSelected(null);
    setDraft(current => ({ ...current, city, point: null, sort: "soon" }));
    setMapFilters(initialMapFilters);
    setPoint(null);
    setRequestedView({ points: (catalog?.events ?? []).filter(hasCoordinates).filter(event => city === "all" || event.city === city) });
  }
  function showNearby(next: MapOrigin) {
    setDraft(current => ({ ...current, city: "all", sort: "distance", point: next }));
    setMapFilters(current => ({ ...current, sort: "nearest" }));
    setSelected(null);
    resultList.current?.scrollTo({ top: 0, behavior: "instant" });
    const matches = filterEvents(catalog?.events ?? [], { ...draft, city: "all", sort: "distance", point: next }, now ?? 0);
    const closest = filterMapEvents(matches, mapFilters, now ?? 0).find(hasCoordinates);
    setRequestedView({ points: closest ? [next, closest] : [next] });
    setDrawerSnap("preview");
  }
  async function locate() {
    const request = ++locationRequest.current;
    setLocating(true); setLocationError("");
    const next = await requestLocation();
    if (request !== locationRequest.current) return;
    setLocating(false);
    if (!next) { setLocationError(showingPlaces ? copy.venueLocationUnavailable : copy.mapLocationUnavailable); return; }
    setPoint(next);
    if (!showingPlaces && !selectLocation) {
      showNearby({ ...next, label: copy.currentLocation });
      return;
    }
    if (selectLocation) {
      setDraft(current => ({ ...current, city: "all", point: { ...next, label: copy.currentLocation } }));
      setSelected(null);
    }
    setRequestedView({ points: [next], zoom: 14 });
  }
  function chooseLocation() {
    beforeSelection.current = { draft, mapFilters, selected, view: point ? { points: [point], zoom } : view };
    locationRequest.current++;
    setLocating(false);
    setLocationError("");
    setSelected(null);
    setMapFilters(current => ({ ...current, sort: "nearest" }));
    setSelectLocation(true);
    setDrawerSnap("collapsed");
    if (origin) {
      setPoint(origin);
      setRequestedView({ points: [origin], zoom: 14 });
    }
  }
  function cancelSelection() {
    const previous = beforeSelection.current;
    if (!previous) return;
    locationRequest.current++;
    setLocating(false);
    setLocationError("");
    setDraft(previous.draft);
    setMapFilters(previous.mapFilters);
    setSelected(previous.selected);
    setRequestedView(previous.view);
    setSelectLocation(false);
    setDrawerSnap("preview");
    beforeSelection.current = null;
  }
  function previewLocation() {
    beforeSelection.current = null;
    setSelectLocation(false);
    setLocationError("");
    if (point) showNearby({ ...point, label: copy.mapPoint });
    else setDrawerSnap("preview");
  }
  function confirmLocation() {
    if (!point) return;
    updateFilters({ ...draft, point: { ...point, label: copy.mapPoint }, city: "all", sort: "distance" });
    completeMapIntroduction();
    // Keep the selected point in the mounted browsing context. Loading the
    // separate discovery document would discard it before showing results.
    navigate(homeHref === "/" ? "/events?view=all" : homeHref, { replace: introductory });
  }
  function skipLocation() {
    locationRequest.current++;
    completeMapIntroduction();
    navigate(homeHref, { replace: true });
  }
  function openFilters() {
    if (selectLocation) {
      updateFilters({ ...draft, point: point ? { ...point, label: copy.mapPoint } : null });
      navigate(`/filters?from=map${introductory ? "&intro=1" : ""}${homeHref.includes("layout=v2") ? "&layout=v2" : ""}`);
      return;
    }
    const candidates = filterEvents(catalog?.events ?? [], {
      ...draft, category: "all", when: "all", city: draft.city === "nearby" ? "all" : draft.city, point: null,
    }, now ?? 0).filter(hasCoordinates);
    const prices = catalog?.events.flatMap(event => {
      const price = mapTicketPrice(event);
      return price !== null && (draft.city === "all" || draft.city === "nearby" || event.city === draft.city) ? [price] : [];
    }) ?? [];
    closeMapFilters.current = openMapEventFilters({
      filters: mapFilters,
      prices,
      city: draft.city === "all" || draft.city === "nearby" ? "" : draft.city,
      count: next => filterMapEvents(candidates, next, now ?? 0).length,
      apply: next => {
        setDraft(current => ({ ...current, category: "all", when: "all" }));
        setMapFilters(next);
        setSelected(null);
        setDrawerSnap("preview");
        resultList.current?.scrollTo({ top: 0, behavior: "instant" });
      },
    });
  }
  function selectMarker(id: string) {
    if (!showingPlaces && !selectLocation && events.some(event => event.id === id && event.sample !== 1)) {
      trackAnalytics("map_pin_opened", id);
    }
    setSelected(id);
    setVenueFiltersOpen(false);
    setDrawerSnap("preview");
  }
  function showVenueOnMap(venue: Venue & Point) {
    selectMarker(venue.id);
    setRequestedView({ points: [venue], zoom: 17 });
  }
  function toggleVenueFilters() {
    const open = !venueFiltersOpen || !drawerOpen;
    if (!open && venueFilters.radiusKm && point) {
      const size = page.current?.getBoundingClientRect();
      const desiredRadius = Math.min(size?.width ?? 375, size?.height ?? 760) * 0.4;
      const scale = mapRadiusPixels(venueFilters.radiusKm, point.lat, 0, !!configuration.styleUrl);
      setRequestedView({ points: [point], zoom: Math.min(17, Math.floor(Math.log2(desiredRadius / scale))) });
    }
    setDrawerSnap(open ? "expanded" : venueFilters.radiusKm ? "collapsed" : "preview");
    setVenueFiltersOpen(open);
    resultList.current?.scrollTo({ top: 0, behavior: "instant" });
  }
  function snapHeights() {
    const height = page.current?.clientHeight ?? window.innerHeight;
    const style = getComputedStyle(page.current!);
    return mapDrawerHeights(height, selectLocation,
      parseFloat(style.getPropertyValue("--map-safe-top")) || 0,
      parseFloat(style.getPropertyValue("--map-safe-bottom")) || 0);
  }
  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    const height = drawer.current!.getBoundingClientRect().height;
    dragStart.current = { pointer: event.pointerId, y: event.clientY, height, lastY: event.clientY, time: event.timeStamp, velocity: 0 };
    dragged.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragHeight(height);
  }
  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragStart.current;
    if (!drag || drag.pointer !== event.pointerId) return;
    if (Math.abs(event.clientY - drag.y) > 4) dragged.current = true;
    drag.velocity = (drag.lastY - event.clientY) / Math.max(1, event.timeStamp - drag.time);
    drag.lastY = event.clientY; drag.time = event.timeStamp;
    const heights = snapHeights();
    setDragHeight(Math.max(heights.collapsed, Math.min(heights.expanded, drag.height + drag.y - event.clientY)));
  }
  function endDrag(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragStart.current;
    if (!drag || drag.pointer !== event.pointerId) return;
    if (dragged.current) {
      const heights = snapHeights();
      const height = Math.max(heights.collapsed, Math.min(heights.expanded, drag.height + drag.y - event.clientY));
      const velocity = event.timeStamp - drag.time < 100 ? drag.velocity : 0;
      const projected = height + velocity * 160;
      setDrawerSnap(drawerSnaps.reduce((nearest, snap) => Math.abs(heights[snap] - projected) < Math.abs(heights[nearest] - projected) ? snap : nearest, "collapsed"));
    }
    dragStart.current = null; setDragHeight(null);
  }
  const drawerOpen = drawerSnap !== "collapsed" || dragHeight !== null;
  const drawerLabel = showingPlaces
    ? (drawerOpen ? copy.mapCollapsePlaces : copy.mapExpandPlaces)
    : (drawerOpen ? copy.mapCollapseEvents : copy.mapExpandEvents);
  const heights = viewport ? mapDrawerHeights(viewport.height, selectLocation, viewport.safeTop, viewport.safeBottom) : null;
  const panelStyle = {
    ...(heights ? { "--map-collapsed-height": `${heights.collapsed}px`, "--map-preview-height": `${heights.preview}px`, "--map-expanded-height": `${heights.expanded}px` } : {}),
    ...(dragHeight !== null ? { "--map-panel-height": `${dragHeight}px` } : {}),
  } as CSSProperties;
  const Canvas = configuration.styleUrl ? MinimalMapCanvas : MapCanvas;
  return <main ref={page} className={`el-map-page el-map-fullscreen${dragHeight !== null ? " is-dragging" : ""}`} data-drawer={drawerSnap} data-select-location={selectLocation}
    style={panelStyle}>
    <header className="el-map-floating-header">
      <h1 className="el-sr-only">{selectLocation ? copy.mapHeading : showingPlaces ? copy.mapPlaces : copy.mapBrowseHeading}</h1>
      <div className="el-map-toolbar">
        <AppLink className="el-icon-button el-map-home" href={homeHref} aria-label={copy.home} onNavigate={introductory ? event => { event.preventDefault(); skipLocation(); } : undefined}><Home size={20} aria-hidden="true" /></AppLink>
        {!showingPlaces ? <div className="el-map-search">
          <label className="el-map-city"><VuesaxIcon name="location" /><span className="el-sr-only">{copy.city}</span><select aria-label={copy.city} value={draft.city} onChange={event => chooseCity(event.target.value)}><option value="all">{copy.allCities}</option>{draft.city === "nearby" && <option value="nearby">{copy.nearby}</option>}{cities.map(city => <option key={city} value={city}>{city}</option>)}</select></label>
          <input type="search" aria-label={copy.searchLabel} placeholder={copy.searchLabel} value={draft.query} onChange={event => setDraft(current => ({ ...current, query: event.target.value }))} />
          {draft.query ? <button className="el-icon-button" aria-label={copy.clearSearch} onClick={() => setDraft(current => ({ ...current, query: "" }))}><FigmaIcon screen={33} name="x" /></button> : <VuesaxIcon name="search-normal" />}
        </div> : null}
        <button className="el-icon-button el-map-filter" onClick={showingPlaces ? toggleVenueFilters : openFilters}
          aria-label={showingPlaces ? copy.venueFilters : selectLocation ? copy.filters : "فیلترهای نقشه"}
          aria-expanded={showingPlaces ? venueFiltersOpen && drawerOpen : undefined}
          aria-controls={showingPlaces ? "map-venue-filters" : undefined}><VuesaxIcon name="setting-4" />
          {(showingPlaces ? venueFilterCount : countMapFilters(mapFilters)) > 0 && <span className="el-map-active-filter-count" aria-hidden="true">{fa(showingPlaces ? venueFilterCount : countMapFilters(mapFilters))}</span>}
        </button>
      </div>
      {selectLocation && <div className="el-filter-chips el-map-category-chips" role="group" aria-label={copy.categories}>
        {(catalog?.categories ?? []).filter(category => category.id !== "coffee").map(category => <button key={category.id} aria-pressed={draft.category === category.id}
          onClick={() => { setMapFilters(initialMapFilters); setDraft(current => ({ ...current, category: category.id })); }}>
          {category.label}
        </button>)}
      </div>}
      {!showingPlaces && !selectLocation && <div className="el-filter-chips el-map-category-chips" role="group" aria-label={copy.categories}>
        {mapTopics.map(([topic, label]) => <button key={topic} aria-pressed={mapFilters.topic === topic}
          onClick={() => {
            setDraft(current => ({ ...current, category: "all" }));
            setMapFilters(current => ({ ...current, topic }));
            setSelected(null);
          }}>
          <Image src={`/map-discovery/${topic}.webp`} width={22} height={22} alt="" unoptimized />{label}
        </button>)}
      </div>}
      {showingPlaces && !venueFiltersOpen && <form className={markerStyles.search} role="search" onSubmit={event => {
        event.preventDefault();
        if (venueMarkers.length && !venueFilters.radiusKm) setRequestedView({ points: venueMarkers });
        setDrawerSnap("preview");
      }}>
        <Search size={18} aria-hidden="true" />
        <input type="search" value={venueFilters.query} aria-label={venueFilterCopy.search} placeholder={venueFilterCopy.searchPlaceholder}
          onChange={event => { setVenueFilters({ ...venueFilters, query: event.target.value }); setSelected(null); setDrawerSnap("preview"); }} />
        {venueFilters.radiusKm > 0 && <button type="button" aria-label={venueFilterCopy.noRadius}
          onClick={() => setVenueFilters({ ...venueFilters, radiusKm: 0 })}>{fa(venueFilters.radiusKm)} {copy.kilometers} ×</button>}
      </form>}
    </header>
    <div className={`el-map-stage ${markerStyles.photos}`}>
      <Canvas events={markers} configuration={configuration} view={view} selected={selectedMarker} onSelect={selectMarker} onMove={onMove} selectLocation={selectLocation} origin={origin} />
      {showingPlaces && point && venueFilters.radiusKm > 0 && <span className={markerStyles.radius} aria-hidden="true"
        style={{ width: 2 * mapRadiusPixels(venueFilters.radiusKm, point.lat, zoom, !!configuration.styleUrl) }} />}
      {selectLocation && <span className="el-map-center-pin" aria-hidden="true"><span className="el-map-center-core" /></span>}
      <button className="el-map-locate" disabled={locating} aria-label={locating ? copy.mapLocating : copy.locationShort} aria-busy={locating} title={copy.locationShort} onClick={locate}><FigmaIcon screen={13} name="current-location" /></button>
      {!introductory && !showingPlaces && <button className="el-map-mode" onClick={selectLocation ? cancelSelection : chooseLocation}>
        {!selectLocation && <VuesaxIcon name="location" />}{selectLocation ? copy.cancel : copy.mapChooseLocation}
      </button>}
      {locationError && <p className="el-map-warning" role="alert">{locationError}</p>}
    </div>
    <section ref={drawer} className="el-map-drawer" aria-label={showingPlaces ? copy.mapPlaces : copy.mapEvents}>
      <button className="el-map-drawer-handle" aria-label={drawerLabel} aria-expanded={drawerOpen} aria-controls="map-drawer-content"
        onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag}
        onPointerCancel={() => { dragStart.current = null; dragged.current = true; setDragHeight(null); }}
        onLostPointerCapture={() => { dragStart.current = null; setDragHeight(null); }}
        onClick={() => { if (!dragged.current) setDrawerSnap(current => current === "collapsed" ? "preview" : "collapsed"); dragged.current = false; }}
        onKeyDown={event => { if (event.key === "ArrowUp" || event.key === "ArrowDown" || event.key === "Escape") { event.preventDefault(); setDrawerSnap(current => event.key === "Escape" ? "collapsed" : drawerSnaps[Math.max(0, Math.min(2, drawerSnaps.indexOf(current) + (event.key === "ArrowUp" ? 1 : -1)))]); } }}><span aria-hidden="true" />{drawerOpen ? <ChevronDown size={18} aria-hidden="true" /> : <ChevronUp size={18} aria-hidden="true" />}</button>
      <div className="el-map-drawer-content" id="map-drawer-content" hidden={!drawerOpen} ref={resultList}>
      <div className="el-map-results">
      {showingPlaces ? <>
        <div className="el-map-results-heading"><h2>{copy.venueResults}{venueResource.data && <> <span aria-live="polite">({fa(venueResults.length)})</span></>}</h2>
          <button className="el-text-action" disabled={!venueMarkers.length} onClick={() => { setRequestedView({ points: venueMarkers }); setVenueFiltersOpen(false); setDrawerSnap("preview"); }}>{copy.venueShowAllOnMap}</button></div>
        <div id="map-venue-filters" hidden={!venueFiltersOpen}>
          {venueResource.data && <VenueFilters filters={venueFilters} onChange={filters => { setVenueFilters(filters); setSelected(null); }}
            canSortByDistance={point !== null} onApply={toggleVenueFilters} />}
        </div>
        {venueResource.error ? <ErrorState message={venueResource.error} retry={venueResource.reload} /> : venueResource.loading ? <LoadingState /> : venueResults.length ?
          <>
            {point && !selectedMarker && <p className="el-venue-map-distance-label">{copy.venueDistanceFromMap}</p>}
            <VenueResults key={JSON.stringify(venueFilters)} venues={venueResults} selected={selectedMarker} origin={point} onShowOnMap={showVenueOnMap} />
          </> :
          <div className="el-map-places-empty"><VuesaxIcon name="coffee" /><p>{copy.noMatchingVenues}</p></div>}
      </> : <>
        <div className="el-map-results-heading"><h2>{origin?.label === copy.currentLocation && !selectLocation ? copy.mapNearMe : copy.mapNearbyEvents} <span aria-live="polite">({fa(events.length)})</span></h2><button className="el-text-action" disabled={!events.length} onClick={() => { setRequestedView({ points: events }); setDrawerSnap("preview"); }}>{copy.mapShowAll}</button></div>
        {error ? <ErrorState message={error} retry={reload} /> : loading || now === null ? <LoadingState /> : !ordered.length ? <div className="el-map-empty"><p>{copy.noMapEvents}</p><button className="el-text-action" onClick={() => { setDraft(defaultCatalogFilters); setMapFilters(initialMapFilters); setSelected(null); setRequestedView({ points: (catalog?.events ?? []).filter(hasCoordinates) }); }}>{copy.mapReset}</button></div> : <div className="el-map-result-list">{ordered.map(event => <div key={event.id} className={event.id === selected ? "el-map-selected" : ""}><EventCard event={event} variant="list" /></div>)}</div>}
      </>}
      </div></div>
      {selectLocation && <div className="el-map-location-selection"><p className="el-map-intro" id="map-location-hint">{copy.mapHint}</p><div className="el-map-drawer-actions">
      <Button disabled={!point || locating} onClick={confirmLocation}>{copy.mapConfirmLocation}</Button>
      {!introductory && <button className="el-text-action" disabled={locating} onClick={previewLocation}>{copy.mapBrowseMode}</button>}
      {introductory && <button className="el-text-action" onClick={skipLocation}>{copy.skip}</button>}
      </div></div>}
    </section>
  </main>;
}
