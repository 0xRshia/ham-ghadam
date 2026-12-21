"use client";
import { useState, type FormEvent } from "react";
import { ReviewFields, venueFormValues } from "./venue-review-fields";
import { useAuth } from "@/components/event/auth-context";
import { AppLink } from "@/components/event/app-navigation";
import { useResource } from "@/hooks/use-resource";
import { api } from "@/lib/client";
import { authHref } from "@/lib/auth-navigation";
import { date, fa } from "@/lib/types";
import type { VenueReviews } from "@/lib/venue-catalog";
import { Button, ErrorState, LoadingState } from "./primitives";
import styles from "./venue-community.module.css";

export function PlaceReviews({ id }: { id: string }) {
  const { user, loading: authLoading } = useAuth();
  const [page, setPage] = useState(1);
  const path = `/api/venues/${encodeURIComponent(id)}/reviews`;
  const { data, error, reload } = useResource<VenueReviews>(authLoading ? null : `${path}?page=${page}`);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    const { review } = venueFormValues(event);
    setBusy(true);
    setMessage("");
    try {
      await api(path, review, "PUT");
      setPage(1);
      reload();
      setMessage("نظر شما ثبت شد.");
    } catch (e) { setMessage((e as Error).message); }
    finally { setBusy(false); }
  }
  return <section className="el-detail-section">
    <h2>نظرهای هم‌قدم</h2>
    {error ? <ErrorState message={error} retry={reload} /> : !data ? <LoadingState /> : <>
      {data.score !== null && <p className={styles.score}>★ {fa(data.score)} از ۵ با {fa(data.votes)} امتیاز</p>}
      {user ? <form className={styles.fields} onSubmit={submit}>
        <ReviewFields key={JSON.stringify(data.mine)} initial={data.mine} />
        <Button disabled={busy}>{data.mine ? "ویرایش نظر" : "ثبت نظر"}</Button>
        {message && <p role="status">{message}</p>}
      </form> : <AppLink className="el-button el-button-secondary" href={authHref("/login", `/cafes/${id}`, null)}>ورود برای ثبت نظر</AppLink>}
      {data.reviews.map((review, index) => <article key={index} className={styles.review}>
        <header><strong>{review.name || "کاربر هم‌قدم"}</strong>
          {review.rating && <span>★ {fa(review.rating)}</span>}<time>{date(review.updatedAt, true)}</time>
        </header>
        {review.comment && <p>{review.comment}</p>}
      </article>)}
      <div className={styles.pages}>
        {page > 1 && <button onClick={() => setPage(page - 1)}>نظرهای جدیدتر</button>}
        {page < data.totalPages && <button onClick={() => setPage(page + 1)}>نظرهای قدیمی‌تر</button>}
      </div>
    </>}
  </section>;
}
