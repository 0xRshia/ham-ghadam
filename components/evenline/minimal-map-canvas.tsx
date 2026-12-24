"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import type { MapConfiguration } from "@/lib/map-configuration";
import { createMapOrigin, createMapPoster, mapRepresentative, type MapMarkerItem, type MapOrigin } from "./map-poster-marker";
import { clusterMapEvents } from "@/lib/map-clusters";
import { ensureMapRtl } from "@/lib/map-rtl";
import { copy } from "@/locales/fa";
import { clampMapPadding, mapFitPadding } from "@/lib/map-layout";
import { mapAttributionControl } from "@/lib/map-attribution";

type Point = { lat: number; lng: number };
type LocatedMapMarker = MapMarkerItem & Point;
type Runtime = { map: MapLibreMap; sdk: typeof import("maplibre-gl"); active: boolean };
const emptyMarkers: LocatedMapMarker[] = [];

export function MinimalMapCanvas({ configuration, view, events: markers = emptyMarkers, selected = null, onSelect, onMove, interactive = true, showPoint = false, selectLocation = false, origin }: {
  configuration: MapConfiguration;
  view: { points: Point[]; zoom?: number; initial?: boolean; padding?: { top: number; bottom: number; left: number; right: number } };
  events?: LocatedMapMarker[];
  selected?: string | null;
  onSelect?: (id: string) => void;
  onMove?: (point: Point, zoom: number) => void;
  interactive?: boolean;
  showPoint?: boolean;
  selectLocation?: boolean;
  origin?: MapOrigin | null;
}) {
  const element = useRef<HTMLDivElement & HTMLSpanElement>(null);
  const callbacks = useRef({ onSelect, onMove, selectLocation });
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const theme = useRef(dark);
  const appliedStyle = useRef("");
  const initialApplied = useRef(false);
  const [runtime, setRuntime] = useState<Runtime | null>(null);
  const [failed, setFailed] = useState(false);
  const { styleUrl, darkStyleUrl } = configuration;
  const { attributionLabel, attributionUrl } = configuration;
  useEffect(() => { callbacks.current = { onSelect, onMove, selectLocation }; }, [onSelect, onMove, selectLocation]);
  useEffect(() => { theme.current = dark; }, [dark]);

  useEffect(() => {
    let active = true, started = false;
    let instance: Runtime | undefined;
    let resize: ResizeObserver | undefined;
    const start = () => {
      if (started) return;
      started = true;
      void import("@/lib/maplibre-client").then(async ({ default: sdk }) => {
        await ensureMapRtl(sdk);
        if (!active || !element.current || !styleUrl) return;
        const style = theme.current ? darkStyleUrl ?? styleUrl : styleUrl;
        const map = new sdk.Map({ container: element.current, style, center: [53, 32], zoom: 4,
          maxZoom: 18, interactive, attributionControl: false, dragRotate: false,
          pitchWithRotate: false, touchPitch: false,
          locale: { "NavigationControl.ZoomIn": copy.mapZoomIn, "NavigationControl.ZoomOut": copy.mapZoomOut, "Map.Title": copy.map } });
        map.touchZoomRotate.disableRotation();
        initialApplied.current = false;
        appliedStyle.current = style;
        instance = { map, sdk, active: true };
        // Previews have one linked footer beside the map; full-screen maps own
        // their control. Do not also render MapLibre's repeated source credits.
        if (interactive) map.addControl(mapAttributionControl({ tileUrl: "", styleUrl, attributionLabel, attributionUrl }), "bottom-left");
        map.on("style.load", () => {
          // Hide route-number shields while preserving street and place names.
          for (const layer of map.getStyle().layers) {
            if (layer.type === "symbol" && (/shield/i.test(layer.id) || layer.id === "highway_name_motorway")) map.setLayoutProperty(layer.id, "visibility", "none");
            // Match the reference's blue-gray map while retaining provider geometry and labels.
            if (interactive && theme.current) {
              if (layer.type === "background") map.setPaintProperty(layer.id, "background-color", "#1f2937");
              else if (layer.type === "fill") {
                map.setPaintProperty(layer.id, "fill-color", layer.id === "water" ? "#172334" : /park|wood/.test(layer.id) ? "#23353b" : "#202c3b");
                if (layer.id === "building") map.setPaintProperty(layer.id, "fill-outline-color", "#2d3b4f");
              } else if (layer.type === "line") {
                map.setPaintProperty(layer.id, "line-color", /water/.test(layer.id) ? "#172334" : /casing|boundary/.test(layer.id) ? "#40506a" : "#303e52");
              } else if (layer.type === "symbol" && layer.layout?.["text-field"]) {
                map.setPaintProperty(layer.id, "text-color", "#9aa6b6");
                map.setPaintProperty(layer.id, "text-halo-color", "#1f2937");
              }
            }
          }
        });
        if (interactive) {
          map.on("click", event => { if (callbacks.current.selectLocation) map.jumpTo({ center: event.lngLat }); });
        } else map.getCanvas().tabIndex = -1;
        map.on("moveend", () => {
          const center = map.getCenter().wrap();
          callbacks.current.onMove?.({ lat: center.lat, lng: center.lng }, map.getZoom());
        });
        map.on("error", () => { if (active) setFailed(true); });
        map.on("idle", () => { if (active && map.areTilesLoaded()) setFailed(false); });
        resize = new ResizeObserver(() => { if (active) map.resize(); });
        resize.observe(element.current);
        setRuntime(instance);
      }).catch(() => { if (active) setFailed(true); });
    };
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); start(); }
    });
    if (interactive) start(); else if (element.current) observer.observe(element.current);
    return () => {
      active = false; observer.disconnect(); resize?.disconnect();
      if (instance) { instance.active = false; instance.map.remove(); }
    };
  }, [styleUrl, darkStyleUrl, interactive, attributionLabel, attributionUrl]);

  useEffect(() => {
    const next = dark ? darkStyleUrl ?? styleUrl : styleUrl;
    if (runtime?.active && next && appliedStyle.current !== next) {
      appliedStyle.current = next;
      runtime.map.setStyle(next);
    }
  }, [runtime, dark, styleUrl, darkStyleUrl]);

  useEffect(() => {
    if (!runtime?.active || !view.points.length || (view.initial && initialApplied.current)) return;
    initialApplied.current = true;
    const points = view.points.map(point => [point.lng, point.lat] as [number, number]);
    if (view.zoom !== undefined) runtime.map.jumpTo({ center: points[0], zoom: view.zoom });
    else {
      const bounds = new runtime.sdk.LngLatBounds(points[0], points[0]);
      points.forEach(point => bounds.extend(point));
      const width = element.current!.clientWidth, height = element.current!.clientHeight;
      const style = getComputedStyle(element.current!);
      const padding = view.padding ? clampMapPadding(width, height, view.padding)
        : mapFitPadding(width, height, callbacks.current.selectLocation,
          parseFloat(style.getPropertyValue("--map-safe-top")) || 0,
          parseFloat(style.getPropertyValue("--map-safe-bottom")) || 0);
      runtime.map.fitBounds(bounds, { padding, maxZoom: 14, duration: 0 });
    }
  }, [runtime, view]);

  useEffect(() => {
    if (!runtime?.active) return;
    const { map, sdk } = runtime;
    let pins: Marker[] = [];
    const render = () => {
      pins.forEach(pin => pin.remove());
      pins = [];
      const { clientWidth, clientHeight } = map.getContainer();
      const center = map.getCenter();
      const wrappedCenter = center.wrap();
      const renderWorldCopies = map.getRenderWorldCopies();
      const clusters = clusterMapEvents(markers, marker => {
        const lng = renderWorldCopies
          ? marker.lng + Math.round((center.lng - marker.lng) / 360) * 360
          : marker.lng;
        return map.project([lng, marker.lat]);
      }, 76, { width: clientWidth, height: clientHeight, shouldCull: () => true });
      for (const cluster of clusters) {
        const { items } = cluster;
        const grouped = items.length > 1;
        const button = createMapPoster(items, selected, origin && !selectLocation ? origin : wrappedCenter);
        const select = () => {
          const marker = mapRepresentative(items, selected);
          const zoom = map.getZoom();
          map.getCanvas().focus({ preventScroll: true });
          if (grouped && zoom < 17) {
            map.jumpTo({ center: [cluster.lng, cluster.lat], zoom: Math.min(17, zoom + 3) });
          } else {
            map.jumpTo({ center: [marker.lng, marker.lat], zoom: Math.max(14, zoom) });
          }
          callbacks.current.onSelect?.(marker.id);
        };
        button.addEventListener("click", event => { event.stopPropagation(); select(); });
        button.addEventListener("keydown", event => {
          if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); select(); }
        });
        pins.push(new sdk.Marker({ element: button }).setLngLat([cluster.lng, cluster.lat]).addTo(map));
      }
    };
    render();
    map.on("moveend", render);
    return () => { map.off("moveend", render); pins.forEach(pin => pin.remove()); };
  }, [runtime, markers, selected, origin, selectLocation]);

  useEffect(() => {
    if (!runtime?.active || !origin) return;
    const marker = new runtime.sdk.Marker({ element: createMapOrigin(origin) })
      .setLngLat([origin.lng, origin.lat]).addTo(runtime.map);
    return () => { marker.remove(); };
  }, [runtime, origin]);

  useEffect(() => {
    if (!runtime?.active || !showPoint || !view.points[0]) return;
    const point = view.points[0];
    const dot = document.createElement("span"); dot.className = "el-map-preview-point";
    dot.setAttribute("aria-hidden", "true");
    const marker = new runtime.sdk.Marker({ element: dot }).setLngLat([point.lng, point.lat]).addTo(runtime.map);
    return () => { marker.remove(); };
  }, [runtime, showPoint, view]);

  const Container = interactive ? "div" : "span";
  return <><Container ref={element} className={interactive ? "el-map-canvas" : "el-map-preview"} role="region" aria-label={interactive ? copy.mapTab : copy.map} aria-describedby={selectLocation ? "map-location-hint" : undefined} dir="ltr" />
    {failed && <span className={interactive ? "el-map-warning" : "el-preview-error"} role="status">{copy.mapUnavailable}</span>}</>;
}
