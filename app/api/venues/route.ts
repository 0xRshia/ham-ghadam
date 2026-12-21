import { database } from "@/db";
import { readReview, readVenue, saveReview } from "@/lib/community-venues";
import { body, boundary, json, rateLimit, requireAdmin, sameOrigin } from "@/lib/server";
import type { VenueScore, VenueUpdates } from "@/lib/venue-catalog";

export const GET = () => boundary(async () => {
  const db = database();
  const [submitted, ratings] = await Promise.all([
    db.prepare("SELECT details FROM community_venues ORDER BY created_at DESC").all<{ details: string }>(),
    db.prepare(`SELECT venue_id,ROUND(AVG(rating),1) score,COUNT(rating) votes FROM venue_reviews
      WHERE rating IS NOT NULL GROUP BY venue_id`).all<VenueScore & { venue_id: string }>(),
  ]);
  return json({
    additions: submitted.results.map(row => JSON.parse(row.details)),
    scores: Object.fromEntries(ratings.results.map(({ venue_id, score, votes }) => [venue_id, { score, votes }])),
  } satisfies VenueUpdates);
});

export const POST = (req: Request) => boundary(async () => {
  sameOrigin(req);
  const admin = await requireAdmin(req);
  await rateLimit(`add-venue:${admin.id}`, 10);
  const data = await body(req);
  const venue = readVenue(data);
  const review = readReview(data);
  const db = database();
  const create = db.prepare("INSERT INTO community_venues(id,creator_id,details,created_at) VALUES(?,?,?,?)")
    .bind(venue.id, admin.id, JSON.stringify(venue), Date.now());
  const statements = [create];
  if (review.rating || review.comment) statements.push(saveReview(venue.id, admin.id, review));
  await db.batch(statements);
  return json({ id: venue.id }, 201);
});
