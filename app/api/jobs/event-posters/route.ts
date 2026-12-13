import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { config, database } from "@/db";
import { readEventSubmission } from "@/lib/event-media";
import { saveEventPhotos } from "@/lib/event-photos";
import { decodeEvent, eventAvailable, eventSortTime, scheduleDateLabel } from "@/lib/event-schedule";
import { ApiError, boundary, json } from "@/lib/server";

// The data panel gets only this environment-specific capability. It cannot
// invoke the catalogue importer or select an arbitrary event to edit.
function authorize(req: Request) {
  const { CATALOG_IMPORT_SECRET: key, APP_ORIGIN: origin } = config();
  if (!origin || !key || key.length < 32) throw new ApiError(401, "Unauthorized");
  const secret = createHmac("sha256", key).update("event-posters:v1:" + origin).digest("hex");
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!timingSafeEqual(digest(req.headers.get("authorization") ?? ""), digest("Bearer " + secret)))
    throw new ApiError(401, "Unauthorized");
}

type Source = {
  eventId: string; externalId: string; title: string; city: string; image: string;
  card: string | null; framed: number; starts_at: number | null; ends_at: number | null; schedule_json: string | null;
};

async function posters() {
  const { results } = await database().prepare(`SELECT e.id AS eventId,l.external_id AS externalId,e.title,e.city,e.image,
    e.card_image AS card,e.card_framing IS NOT NULL AS framed,e.starts_at,e.ends_at,e.schedule_json
    FROM events e JOIN event_catalog_links l ON l.event_id=e.id
    JOIN event_media m ON m.event_id=e.id AND m.role='cover' AND e.image='/api/media/'||m.id
    WHERE e.published=1 AND e.sample=0`).all<Source>();
  const now = Date.now();
  return results.map(decodeEvent).filter(event => eventAvailable(event, now)).map(event => {
    const { externalId, eventId, image, title, city, card, framed } = event;
    const id = createHash("sha256").update(JSON.stringify([externalId, eventId, image])).digest("hex").slice(0, 24);
    return { id, eventId, externalId, image, title, city, card, framed: Boolean(framed),
      date: scheduleDateLabel(event), order: eventSortTime(event, now) };
  }).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

export const GET = (req: Request) => boundary(async () => {
  authorize(req);
  return json({ posters: await posters() });
});

export const POST = (req: Request) => boundary(async () => {
  authorize(req);
  const { data, uploads } = await readEventSubmission(req, 256, ["card"]);
  if (uploads.length !== 1 || typeof data.id !== "string" || !/^[a-f0-9]{24}$/.test(data.id))
    throw new ApiError(400, "شناسه و فایل کاور لازم است.");
  const poster = (await posters()).find(item => item.id === data.id);
  if (!poster || poster.card || poster.framed)
    throw new ApiError(409, "رویداد یا پوستر تغییر کرده یا قبلاً کاور دارد.");
  const saved = await saveEventPhotos(poster.eventId, {
    card: "replace", expected: { card_image: null, card_framing: null, poster_image: poster.image, poster_framing: null },
  }, uploads, poster.externalId);
  return json({ id: poster.id, card: saved.card_image });
});
