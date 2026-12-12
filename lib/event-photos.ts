import { database } from "@/db";
import { cleanupEventImages, saveEventImages, type EventMediaRow, type ValidatedImage } from "@/lib/event-media";
import { parseFraming, type PhotoFraming } from "@/lib/event-framing";
import { editRevision, fastEvent } from "@/lib/fast-events";
import { ApiError } from "@/lib/server";
import { fastCopy } from "@/locales/fast-fa";

const CARD_ACTIONS = ["keep", "remove", "replace"] as const;
const POSTER_ACTIONS = ["keep", "replace"] as const;

function framingInput(value: unknown): PhotoFraming | null | undefined {
  if (value === undefined) return undefined; // Unchanged.
  if (value === null) return null; // Back to the centred default.
  const framing = parseFraming(value);
  if (!framing) throw new ApiError(400, "قاب‌بندی عکس معتبر نیست.");
  return framing;
}

function action<T extends string>(value: unknown, allowed: readonly T[]): T {
  const chosen = value === undefined ? "keep" : value;
  if (typeof chosen !== "string" || !(allowed as readonly string[]).includes(chosen)) throw new ApiError(400, fastCopy.invalidMedia);
  return chosen as T;
}

/**
 * Save the photo editor: an optional card cover (role "card"), a replacement
 * original poster (role "cover"), and how each fills its frames. Framing and the
 * card cover do not change the event revision; replacing the poster does, so the
 * catalogue importer treats the event as admin-edited from then on.
 */
export async function saveEventPhotos(id: string, data: Record<string, unknown>, uploads: ValidatedImage[]) {
  const event = await fastEvent(id);
  const card = action(data.card, CARD_ACTIONS);
  const poster = action(data.poster, POSTER_ACTIONS);
  const cardUpload = uploads.find(item => item.role === "card");
  const posterUpload = uploads.find(item => item.role === "cover");
  if ((card === "replace") !== !!cardUpload || (poster === "replace") !== !!posterUpload || uploads.some(item => item.role === "gallery"))
    throw new ApiError(400, fastCopy.invalidMedia);
  if (poster === "replace" && event.sheet_managed) throw new ApiError(409, "پوستر اصلی این رویداد از شیت مدیریت می‌شود؛ کاور کارت را جداگانه بارگذاری کنید.");
  const revision = poster === "replace" ? editRevision(data.revision) : null;
  if (revision !== null && revision !== event.revision) throw new ApiError(409, fastCopy.conflict);
  const cardFraming = framingInput(data.card_framing);
  const posterFraming = framingInput(data.poster_framing);

  const media = await saveEventImages(id, [cardUpload, posterUpload].filter((item): item is ValidatedImage => !!item));
  const newCard = media.rows.find(row => row.role === "card");
  const newPoster = media.rows.find(row => row.role === "cover");
  const db = database();
  const sets: string[] = [];
  const values: unknown[] = [];
  const set = (column: string, value: unknown) => { sets.push(`${column}=?`); values.push(value); };
  if (card !== "keep") set("card_image", newCard ? `/api/media/${newCard.id}` : null);
  if (cardFraming !== undefined) set("card_framing", cardFraming ? JSON.stringify(cardFraming) : null);
  if (posterFraming !== undefined) set("poster_framing", posterFraming ? JSON.stringify(posterFraming) : null);
  if (newPoster) set("image", `/api/media/${newPoster.id}`);
  if (!sets.length) return event;
  const insert = (row: EventMediaRow) => db.prepare("INSERT INTO event_media(id,event_id,role,position,storage_key,content_type,byte_size,created_at) VALUES(?,?,?,?,?,?,?,?)")
    .bind(row.id, row.event_id, row.role, row.position, row.storage_key, row.content_type, row.byte_size, row.created_at);
  // A stale revision makes revision NULL, which aborts the whole batch (NOT NULL).
  if (revision !== null) { sets.push("revision=CASE WHEN revision=? THEN revision ELSE NULL END"); values.push(revision); }
  try {
    const result = await db.batch([
      db.prepare(`UPDATE events SET ${sets.join(",")} WHERE id=? RETURNING id`).bind(...values, id),
      // Replaced media rows go; their files stay so existing backups remain valid.
      ...(card !== "keep" ? [db.prepare("DELETE FROM event_media WHERE event_id=? AND role='card'").bind(id)] : []),
      ...(newPoster ? [db.prepare("DELETE FROM event_media WHERE event_id=? AND role='cover'").bind(id)] : []),
      ...media.rows.map(insert),
    ]);
    if (!result[0].results.length) throw new ApiError(404, fastCopy.conflict);
  } catch (error) {
    try { await cleanupEventImages(media.rows); } catch { console.error("Event photo cleanup failed", id); }
    if (String(error).includes("NOT NULL constraint failed: events.revision")) throw new ApiError(409, fastCopy.conflict);
    throw error;
  }
  return fastEvent(id);
}
