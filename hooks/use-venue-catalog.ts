"use client";
import { useMemo } from "react";
import { VENUE_CATALOG_URL, type VenueCatalog, type VenueUpdates } from "@/lib/venue-catalog";
import { useResource } from "./use-resource";

export function useVenueCatalog(enabled = true) {
  const catalog = useResource<VenueCatalog>(enabled ? VENUE_CATALOG_URL : null);
  const updates = useResource<VenueUpdates>(enabled ? "/api/venues" : null);
  const data = useMemo(() => {
    if (!catalog.data || !updates.data) return null;
    const { additions, scores } = updates.data;
    const venues = [...additions, ...catalog.data.venues].map(venue =>
      Object.hasOwn(scores, venue.id) ? { ...venue, ...scores[venue.id] } : venue);
    return { venues, asOf: catalog.data.asOf };
  }, [catalog.data, updates.data]);
  return { data, error: catalog.error || updates.error, loading: catalog.loading || updates.loading,
    reload() { catalog.reload(); updates.reload(); } };
}
