import { redirect } from "next/navigation";
import { HomeEntry } from "@/components/evenline/home-entry";

export default async function Page({ searchParams }: { searchParams: Promise<{ layout?: string; map?: string }> }) {
  const { layout, map } = await searchParams;
  // Standalone Node runs without the discovery proxy. Keep its Map tab usable.
  if (!layout && (map === "events" || map === "places")) redirect("/map");
  return <HomeEntry layout={layout === "v1" ? "v1" : "v2"} />;
}
