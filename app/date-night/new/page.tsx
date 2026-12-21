import { PlanEditor } from "@/components/date-night/plan-editor";
import { SignedIn } from "@/components/event/signed-in";

export const metadata = { title: "ساخت قرار" };
export default async function Page({ searchParams }: { searchParams: Promise<{ idea?: string; event?: string; venue?: string }> }) {
  const { idea, event, venue } = await searchParams;
  return <SignedIn><PlanEditor idea={idea} event={event} venue={venue} /></SignedIn>;
}
