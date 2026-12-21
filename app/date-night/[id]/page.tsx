import { PlanDetail } from "@/components/date-night/plan-detail";
import { SignedIn } from "@/components/event/signed-in";

export const metadata = { title: "جزئیات قرار", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SignedIn><PlanDetail key={id} id={id} /></SignedIn>;
}
