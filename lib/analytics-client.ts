"use client";

import { useEffect, useRef } from "react";

type AnalyticsView = "discovery_view" | "event_view";
type AnalyticsAction =
  | AnalyticsView
  | "search_submitted"
  | "search_no_results"
  | "event_saved"
  | "map_pin_opened"
  | "directions_clicked"
  | "booking_started";

type AnalyticsDetail = { name: AnalyticsAction; event_key?: string };
type AnalyticsWindow = Window & {
  HamghadamAnalyticsQueue?: AnalyticsDetail[];
  HamghadamAnalyticsReady?: boolean;
};

export function trackAnalytics(name: AnalyticsAction, eventKey?: string) {
  if (typeof window === "undefined") return;
  const analytics = window as AnalyticsWindow;
  const detail: AnalyticsDetail = eventKey === undefined ? { name } : { name, event_key: eventKey };
  if (analytics.HamghadamAnalyticsReady) {
    analytics.dispatchEvent(new CustomEvent("hmghadam:analytics", { detail }));
  } else {
    // A client can hydrate before the transport script finishes downloading.
    const queue = analytics.HamghadamAnalyticsQueue ??= [];
    if (queue.length < 20) queue.push(detail);
  }
}

export function useAnalyticsView(name: AnalyticsView, ready: boolean, eventKey?: string) {
  const last = useRef<string | null>(null);
  useEffect(() => {
    const key = eventKey ?? name;
    if (!ready || last.current === key) return;
    last.current = key;
    trackAnalytics(name, eventKey);
  }, [name, ready, eventKey]);
}
