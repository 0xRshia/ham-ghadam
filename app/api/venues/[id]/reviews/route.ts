import { database } from "@/db";
import { communityWrite } from "@/lib/community-input";
import { readReview, requireVenue, saveReview } from "@/lib/community-venues";
import { readPage } from "@/lib/pagination";
import { ApiError, boundary, currentUser, json } from "@/lib/server";
import type { VenueReview, VenueReviews } from "@/lib/venue-catalog";

type Context = { params: Promise<{ id: string }> };

export const GET = (req: Request, { params }: Context) => boundary(async () => {
  const { id } = await params;
  await requireVenue(id);
  const viewer = await currentUser(req);
  const db = database();
  const { pageSize, offset } = readPage(new URL(req.url), 10);
  const [summary, reviews, mine] = await Promise.all([
    db.prepare("SELECT ROUND(AVG(rating),1) score,COUNT(rating) votes,COUNT(*) total FROM venue_reviews WHERE venue_id=?")
      .bind(id).first<{ score: number | null; votes: number; total: number }>(),
    db.prepare(`SELECT u.name,r.rating,r.comment,r.updated_at updatedAt FROM venue_reviews r JOIN users u ON u.id=r.user_id
      WHERE r.venue_id=? ORDER BY r.updated_at DESC,r.user_id LIMIT ? OFFSET ?`)
      .bind(id, pageSize, offset).all<VenueReviews["reviews"][number]>(),
    viewer ? db.prepare("SELECT rating,comment FROM venue_reviews WHERE venue_id=? AND user_id=?")
      .bind(id, viewer.id).first<VenueReview>() : null,
  ]);
  return json({ score: summary!.score, votes: summary!.votes, reviews: reviews.results, mine,
    totalPages: Math.ceil(summary!.total / pageSize) } satisfies VenueReviews);
});

export const PUT = (req: Request, { params }: Context) => boundary(async () => {
  const { user, data } = await communityWrite(req, "review-venue", 40);
  const { id } = await params;
  await requireVenue(id);
  const review = readReview(data);
  if (!review.rating && !review.comment) throw new ApiError(400, "امتیاز بدهید یا نظرتان را بنویسید.");
  await saveReview(id, user.id, review).run();
  return json({ saved: true });
});
