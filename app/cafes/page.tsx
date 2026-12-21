import type { Metadata } from "next";
import { VenueDirectory } from "@/components/evenline/venue-directory";
import { copy } from "@/locales/fa";

export const metadata: Metadata = { title: copy.cafeHopping };

export default function CafesPage() {
  return <main>
    <VenueDirectory />
  </main>;
}
