import { database } from "@/db";
import { communityWrite, textField } from "@/lib/community-input";
import { requireVenue } from "@/lib/community-venues";
import { ApiError, boundary, json, requireUser } from "@/lib/server";
import type { VenueList } from "@/lib/venue-catalog";

export const GET = (req: Request) => boundary(async () => {
  const { id } = await requireUser(req);
  const rows = await database().prepare(`SELECT l.id,l.name,i.venue_id FROM venue_lists l
    LEFT JOIN venue_list_items i ON i.list_id=l.id WHERE l.user_id=?
    ORDER BY l.created_at DESC,i.added_at DESC`).bind(id).all<{ id: string; name: string; venue_id: string | null }>();
  const lists = new Map<string, VenueList>();
  for (const row of rows.results) {
    if (!lists.has(row.id)) lists.set(row.id, { id: row.id, name: row.name, venueIds: [] });
    if (row.venue_id) lists.get(row.id)!.venueIds.push(row.venue_id);
  }
  return json({ lists: [...lists.values()] });
});

export const POST = (req: Request) => boundary(async () => {
  const { user, data } = await communityWrite(req, "create-list", 30);
  const name = textField(data.name, "نام فهرست", 60);
  const venue = data.venueId ? await requireVenue(textField(data.venueId, "مکان", 150)) : null;
  const db = database();
  const id = crypto.randomUUID();
  const statements = [db.prepare(`INSERT INTO venue_lists(id,user_id,name,created_at) VALUES(?,?,?,?)
    ON CONFLICT(user_id,name) DO NOTHING RETURNING id`).bind(id, user.id, name, Date.now())];
  if (venue) statements.push(db.prepare(`INSERT INTO venue_list_items(list_id,venue_id,added_at)
    SELECT id,?,? FROM venue_lists WHERE id=? AND user_id=?`).bind(venue.id, Date.now(), id, user.id));
  const [created] = await db.batch(statements);
  if (!created.results.length) throw new ApiError(409, "فهرستی با این نام دارید.");
  return json({ id }, 201);
});

export const PATCH = (req: Request) => boundary(async () => {
  const { user, data } = await communityWrite(req, "edit-list", 180);
  const id = textField(data.id, "فهرست", 36);
  const db = database();
  const missing = new ApiError(404, "فهرست پیدا نشد.");
  if (data.action === "delete") {
    const deleted = await db.prepare("DELETE FROM venue_lists WHERE id=? AND user_id=? RETURNING id").bind(id, user.id).first();
    if (!deleted) throw missing;
  } else {
    if (!await db.prepare("SELECT id FROM venue_lists WHERE id=? AND user_id=?").bind(id, user.id).first()) throw missing;
    const venueId = textField(data.venueId, "مکان", 150);
    if (data.action === "add") {
      await requireVenue(venueId);
      await db.prepare("INSERT INTO venue_list_items(list_id,venue_id,added_at) VALUES(?,?,?) ON CONFLICT DO NOTHING")
        .bind(id, venueId, Date.now()).run();
    } else if (data.action === "remove") {
      await db.prepare("DELETE FROM venue_list_items WHERE list_id=? AND venue_id=?").bind(id, venueId).run();
    } else throw new ApiError(400, "عملیات فهرست معتبر نیست.");
  }
  return json({ saved: true });
});
