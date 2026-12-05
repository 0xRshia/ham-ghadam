import { requireFastPage } from "@/lib/fast-page-auth";
import { fastOrganizers } from "@/lib/fast-events";
import { FastShell } from "@/components/fast/shell";
import { FastEventEditor } from "@/components/fast/event-editor";
import { listEventCategories } from "@/lib/event-categories";
export default async function Page() {
  await requireFastPage();
  const [organizers, categories] = await Promise.all([fastOrganizers(), listEventCategories()]);
  return <FastShell><FastEventEditor organizers={organizers} categories={categories} /></FastShell>;
}
