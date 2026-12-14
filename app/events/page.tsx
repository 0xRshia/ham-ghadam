import { redirect } from "next/navigation";
import { Catalog } from "@/components/evenline/catalog";

export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  if ((await searchParams).view !== "all") redirect("/");
  return <Catalog listing />;
}
