import { FastCategoryManager } from "@/components/fast/category-manager";
import { FastShell } from "@/components/fast/shell";
import { listEventCategories } from "@/lib/event-categories";
import { requireFastPage } from "@/lib/fast-page-auth";

export default async function Page() {
  await requireFastPage();
  return <FastShell><FastCategoryManager initialCategories={await listEventCategories()} /></FastShell>;
}
