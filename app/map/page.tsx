import { EventMap } from "@/components/evenline/event-map";
import { mapConfiguration } from "@/lib/map-configuration";
import { venueFiltersFromParams } from "@/lib/venue-filters";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const { intro, layout, layer, venue } = params;
  const places = intro !== "1" && layer === "places";
  const venueId = places && typeof venue === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(venue) ? venue : undefined;
  const venueFilters = places && !venueId ? venueFiltersFromParams(params) : undefined;
  return <EventMap key={places ? `places:${venueId ?? JSON.stringify(venueFilters)}` : "events"} configuration={mapConfiguration()} introductory={intro === "1"}
    initialVenueFilters={venueFilters}
    homeHref={layout === "v2" ? "/?layout=v2" : "/"} initialLayer={places ? "places" : "events"} initialVenueId={venueId} />;
}
