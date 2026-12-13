import { database } from "@/db";
import { cleanupEventImages, saveEventImages, type EventMediaRow, type ValidatedImage } from "@/lib/event-media";
import { parseFraming, type PhotoFraming } from "@/lib/event-framing";
import { eventThumbnail } from "@/lib/events";
import { checkEventImageTotal, editRevision, fastEvent, mediaBudgetGuard, mediaInsert } from "@/lib/fast-events";
import type { FastEvent } from "@/lib/fast-types";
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

function expectedPhotos(value: unknown, event: FastEvent) {
  // Older clients have no snapshot. Still protect them against changes between
  // the initial read and the write, including while file storage is in flight.
  if (value === undefined) return {
    card_image: event.card_image ?? null, card_framing: event.card_framing ?? null,
    poster_image: event.image ?? event.thumbnail, poster_framing: event.poster_framing ?? null,
  };
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ApiError(400, fastCopy.invalidMedia);
  const { card_image, card_framing, poster_image, poster_framing } = value as Record<string, unknown>;
  if ((card_image !== null && typeof card_image !== "string") || (poster_image !== null && typeof poster_image !== "string")
    || card_framing === undefined || poster_framing === undefined) throw new ApiError(400, fastCopy.invalidMedia);
  return { card_image, card_framing: framingInput(card_framing), poster_image, poster_framing: framingInput(poster_framing) };
}

/**
 * Save the photo editor: an optional card cover (role "card"), a replacement
 * original poster (role "cover"), and how each fills its frames. Framing and the
 * card cover do not change the event revision; replacing the poster does, so the
 * catalogue importer treats the event as admin-edited from then on.
 */
export async function saveEventPhotos(id: string, data: Record<string, unknown>, uploads: ValidatedImage[], catalogSource?: string) {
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
  const expected = expectedPhotos(data.expected, event);
  const db = database();
  if (uploads.length) {
    const { results } = await db.prepare("SELECT role,byte_size FROM event_media WHERE event_id=?").bind(id)
      .all<Pick<EventMediaRow, "role" | "byte_size">>();
    checkEventImageTotal(results.filter(row => row.role === "gallery" ||
      (row.role === "card" ? card === "keep" : poster === "keep")), uploads);
  }

  const media = await saveEventImages(id, uploads);
  const newCard = media.rows.find(row => row.role === "card");
  const newPoster = media.rows.find(row => row.role === "cover");
  const sets: string[] = [];
  const values: unknown[] = [];
  const set = (column: string, value: unknown) => { sets.push(`${column}=?`); values.push(value); };
  if (card !== "keep") set("card_image", newCard ? `/api/media/${newCard.id}` : null);
  if (cardFraming !== undefined) set("card_framing", cardFraming ? JSON.stringify(cardFraming) : null);
  if (posterFraming !== undefined) set("poster_framing", posterFraming ? JSON.stringify(posterFraming) : null);
  if (newPoster) set("image", `/api/media/${newPoster.id}`);
  if (!sets.length) return event;
  // Compare only the sides being edited, so disjoint edits can merge. A card
  // framed over its fallback also depends on which poster/gallery image it saw.
  const conditions: string[] = [];
  const guard = (condition: string, value: unknown) => { conditions.push(condition); values.push(value); };
  const editCard = card !== "keep" || cardFraming !== undefined;
  const editPoster = poster !== "keep" || posterFraming !== undefined;
  if (editCard) {
    guard("card_image IS ?", expected.card_image);
    guard("card_framing IS ?", expected.card_framing ? JSON.stringify(expected.card_framing) : null);
  }
  // A derivative must still belong to this published catalogue entry and poster
  // at commit time, even if the importer ran during the file write.
  if (catalogSource) guard("published=1 AND EXISTS(SELECT 1 FROM event_catalog_links WHERE event_id=e.id AND external_id=?)", catalogSource);
  if (catalogSource || editPoster || card === "remove" || (editCard && card === "keep" && !expected.card_image))
    guard(`${eventThumbnail} IS ?`, expected.poster_image);
  if (editPoster) guard("poster_framing IS ?", expected.poster_framing ? JSON.stringify(expected.poster_framing) : null);
  if (revision !== null) guard("revision=? AND NOT EXISTS(SELECT 1 FROM event_sheet_links WHERE event_id=e.id)", revision);
  // Stale input makes revision NULL, aborting the entire batch (NOT NULL).
  sets.push(`revision=CASE WHEN ${conditions.join(" AND ")} THEN revision ELSE NULL END`);
  try {
    const result = await db.batch([
      db.prepare(`UPDATE events AS e SET ${sets.join(",")} WHERE id=? RETURNING id`).bind(...values, id),
      // Replaced media rows go; their files stay so existing backups remain valid.
      ...(card !== "keep" ? [db.prepare("DELETE FROM event_media WHERE event_id=? AND role='card'").bind(id)] : []),
      ...(newPoster ? [db.prepare("DELETE FROM event_media WHERE event_id=? AND role='cover'").bind(id)] : []),
      ...media.rows.map(mediaInsert),
      ...(media.rows.length ? [mediaBudgetGuard(id)] : []),
    ]);
    if (!result[0].results.length) throw new ApiError(404, fastCopy.conflict);
  } catch (error) {
    const conflict = String(error).includes("NOT NULL constraint failed: events.revision");
    // D1 reports SQLITE_CONSTRAINT in its message. node:sqlite exposes the
    // same rollback separately in errstr, including trigger-raised failures.
    if (conflict || String(error).includes("SQLITE_CONSTRAINT") || (error as { errstr?: string })?.errstr === "constraint failed") {
      try { await cleanupEventImages(media.rows); } catch { console.error("Event photo cleanup failed", id); }
    } else if (media.rows.length) {
      // A response may be lost after commit. An unchanged revision cannot
      // disprove a card write. Preserve uncertain files for existing backups.
      try {
        const stored = await db.prepare("SELECT COUNT(*) count FROM event_media WHERE event_id=? AND id IN (SELECT value FROM json_each(?))")
          .bind(id, JSON.stringify(media.rows.map(row => row.id))).first<{ count: number }>();
        if (stored?.count === media.rows.length) return fastEvent(id);
      } catch { /* Keep immutable uploads if the database is unreachable. */ }
      console.error("Event photo outcome uncertain; preserve uploaded images", id);
    }
    if (conflict) throw new ApiError(409, fastCopy.conflict);
    throw error;
  }
  return fastEvent(id);
}
