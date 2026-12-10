import { createHash, timingSafeEqual } from "node:crypto";
import { config } from "@/db";
import { boundary, body, json } from "@/lib/server";
import { importCatalogRecords, retainCatalogEvents } from "@/lib/catalog-import";

// Called by scripts/import-event-catalog.mjs inside the app container, never by browsers.
export const POST = (req: Request) => boundary(async () => {
  const data = await body(req, 512_000);
  const secret = config().CATALOG_IMPORT_SECRET;
  const supplied = req.headers.get("authorization") ?? "";
  if (!secret || secret.length < 32 || !timingSafeEqual(createHash("sha256").update(supplied).digest(), createHash("sha256").update(`Bearer ${secret}`).digest())) return json({ error: "Unauthorized" }, 401);
  if (Array.isArray(data.records) === Array.isArray(data.retain)) return json({ error: "Send either records or retain" }, 400);
  return json(Array.isArray(data.records) ? { results: await importCatalogRecords(data.records) } : await retainCatalogEvents(data.retain));
});
