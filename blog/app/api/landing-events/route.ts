import { json } from "@/lib/http";
import { getLandingCatalog } from "@/lib/landing-events";

export const dynamic = "force-dynamic";

export async function GET() {
  const catalog = await getLandingCatalog();
  return catalog ? json(catalog) : json({ status: "unavailable" }, 503);
}
