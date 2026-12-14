"use client";
import { useState, type FormEvent } from "react";
import { Star } from "lucide-react";
import { useAuth } from "@/components/event/auth-context";
import { AppLink, useAppNavigate } from "@/components/event/app-navigation";
import { SignedIn } from "@/components/event/signed-in";
import { useResource } from "@/hooks/use-resource";
import { EVENT_COORDINATES_ERROR, parseEventCoordinates } from "@/lib/event-coordinates";
import { api } from "@/lib/client";
import { authHref } from "@/lib/auth-navigation";
import { date, digits, fa } from "@/lib/types";
import { cuisineLabels, type VenueReview, type VenueReviews } from "@/lib/venue-catalog";
import { Button, ErrorState, Header, LoadingState } from "./primitives";
import styles from "./venue-community.module.css";

function ReviewFields({ initial }: { initial?: VenueReview | null }) {
  const [rating, setRating] = useState(initial?.rating ?? null);
  return <>
    <fieldset>
      <legend>امتیاز شما</legend>
      <div className={styles.stars}>
        {[1, 2, 3, 4, 5].map(value => <button key={value} type="button" aria-pressed={value === rating}
          aria-label={`${fa(value)} ستاره`} onClick={() => setRating(value === rating ? null : value)}>
          <Star fill={(rating ?? 0) >= value ? "currentColor" : "none"} />
        </button>)}
      </div>
      <input type="hidden" name="rating" value={rating ?? ""} />
    </fieldset>
    <label>نظر شما<textarea name="comment" rows={3} maxLength={1000} defaultValue={initial?.comment} /></label>
    <small>نظر و امتیاز با نام نمایشی شما در صفحهٔ مکان منتشر می‌شود.</small>
  </>;
}

function fields(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
  return { data, review: { rating: Number(data.rating) || null, comment: data.comment } };
}

export function AddVenue() {
  const navigate = useAppNavigate();
  const [kind, setKind] = useState("restaurant");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    const { data, review } = fields(event);
    const coordinates = parseEventCoordinates(data.lat, data.lng);
    if (coordinates === undefined) { setError(EVENT_COORDINATES_ERROR); return; }
    setBusy(true);
    setError("");
    try {
      const result = await api<{ id: string }>("/api/venues", {
        ...data, ...review, kind, tags: data.tags.split(/[,،#]/).map(tag => tag.trim()).filter(Boolean),
        averagePrice: data.averagePrice ? Number(digits(data.averagePrice).replace(/[,٬]/g, "")) : null,
        lat: coordinates?.lat, lng: coordinates?.lng,
      });
      navigate(`/cafes/${result.id}`, { replace: true });
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return <SignedIn><main className={styles.newVenue}>
    <Header title="افزودن مکان" back="/cafes" />
    <form className={styles.fields} onSubmit={submit}>
      <label>نام مکان<input name="name" required maxLength={100} /></label>
      <div className={styles.pair}>
        <label>نوع مکان<select value={kind} onChange={event => setKind(event.target.value)}>
          <option value="restaurant">رستوران</option><option value="cafe">کافه</option>
        </select></label>
        {kind === "restaurant" && <label>نوع غذا<select name="cuisine">
          <option value="">سایر</option>
          {Object.entries(cuisineLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select></label>}
      </div>
      <label>نشانی<input name="address" required maxLength={300} /></label>
      <small>فقط نام و نشانی الزامی‌اند. اطلاعات این مکان عمومی است.</small>
      <details>
        <summary>مختصات برای نمایش روی نقشه</summary>
        <div className={styles.pair}>
          <label>عرض جغرافیایی<input name="lat" inputMode="decimal" dir="ltr" /></label>
          <label>طول جغرافیایی<input name="lng" inputMode="decimal" dir="ltr" /></label>
        </div>
      </details>
      <label>میانگین قیمت هر نفر (تومان)<input name="averagePrice" inputMode="numeric" maxLength={14} /></label>
      <label>پیوند منو<input name="menuUrl" type="url" dir="ltr" maxLength={1500} /></label>
      <label>برچسب‌ها<input name="tags" maxLength={330} placeholder="با ویرگول جدا کنید" /></label>
      <ReviewFields />
      {error && <p role="alert">{error}</p>}
      <Button disabled={busy}>ثبت مکان</Button>
    </form>
  </main></SignedIn>;
}

export function PlaceReviews({ id }: { id: string }) {
  const { user, loading: authLoading } = useAuth();
  const [page, setPage] = useState(1);
  const path = `/api/venues/${encodeURIComponent(id)}/reviews`;
  const { data, error, reload } = useResource<VenueReviews>(authLoading ? null : `${path}?page=${page}`);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    const { review } = fields(event);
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
