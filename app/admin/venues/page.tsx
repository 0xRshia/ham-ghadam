"use client";
import { useState, type FormEvent } from "react";
import { AdminNav } from "@/components/content/admin-nav";
import styles from "@/components/content/admin-pages.module.css";
import { ReviewFields, venueFormValues } from "@/components/evenline/venue-review-fields";
import { AppLink, useAppNavigate } from "@/components/event/app-navigation";
import { useAuth } from "@/components/event/auth-context";
import { Blank, Loading } from "@/components/event/shared";
import { api } from "@/lib/client";
import { EVENT_COORDINATES_ERROR, parseEventCoordinates } from "@/lib/event-coordinates";
import { digits } from "@/lib/types";
import { cuisineLabels } from "@/lib/venue-catalog";
import { faContent } from "@/locales/domain-fa";

export default function AdminVenues() {
  const { user, loading } = useAuth();
  const navigate = useAppNavigate();
  const [kind, setKind] = useState("restaurant");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (loading) return <main className="container subpage"><Loading variant="host" /></main>;
  if (!user?.isAdmin) return <main className="container subpage">
    <Blank title={faContent.adminAccessRequired} description={faContent.venuesAdminOnly}>
      <AppLink className="button" href="/admin/login?next=/admin/venues">{faContent.adminLogin}</AppLink>
    </Blank>
  </main>;

  async function submit(event: FormEvent<HTMLFormElement>) {
    const { data, review } = venueFormValues(event);
    if (busy) return;
    const coordinates = parseEventCoordinates(data.lat, data.lng);
    if (coordinates === undefined) { setError(EVENT_COORDINATES_ERROR); return; }
    const price = digits(data.averagePrice.trim()).replace(/[,٬]/g, "");
    if (price && !/^\d+$/.test(price)) { setError("میانگین قیمت را به عدد وارد کنید."); return; }
    setBusy(true);
    setError("");
    try {
      const result = await api<{ id: string }>("/api/venues", {
        ...data, ...review, kind, tags: data.tags.split(/[,،#]/).map(tag => tag.trim()).filter(Boolean),
        averagePrice: price ? Number(price) : null, lat: coordinates?.lat, lng: coordinates?.lng,
      });
      navigate(`/cafes/${result.id}`, { replace: true });
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  return <main className={`container ${styles.adminPage}`}>
    <AdminNav active="/admin/venues" />
    <header className={styles.adminHeading}><div>
      <span className="eyebrow">{faContent.adminPanel}</span>
      <h1>{faContent.addVenue}</h1>
      <p>نام و نشانی را وارد کنید. پس از ثبت، مکان در فهرست عمومی نمایش داده می‌شود.</p>
    </div></header>
    <form className={styles.editorFields} onSubmit={submit}>
      <div className={styles.editorGrid}>
        <section className={`${styles.adminCard} ${styles.editorFields}`}>
          <h2>مشخصات مکان</h2>
          <label className={styles.editorField}>نام مکان<input name="name" required maxLength={100} /></label>
          <label className={styles.editorField}>نوع مکان<select value={kind} onChange={event => setKind(event.target.value)}>
            <option value="restaurant">رستوران</option><option value="cafe">کافه</option>
          </select></label>
          {kind === "restaurant" && <label className={styles.editorField}>نوع غذا<select name="cuisine">
            <option value="">سایر</option>
            {Object.entries(cuisineLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>}
          <label className={styles.editorField}>نشانی<input name="address" required maxLength={300} /></label>
          <details className={styles.coordinates}>
            <summary>مختصات برای نمایش روی نقشه</summary>
            <div className={styles.editorGrid}>
              <label className={styles.editorField}>عرض جغرافیایی<input name="lat" inputMode="decimal" dir="ltr" /></label>
              <label className={styles.editorField}>طول جغرافیایی<input name="lng" inputMode="decimal" dir="ltr" /></label>
            </div>
          </details>
        </section>
        <section className={`${styles.adminCard} ${styles.editorFields}`}>
          <h2>اطلاعات اختیاری</h2>
          <label className={styles.editorField}>میانگین قیمت هر نفر (تومان)<input name="averagePrice" inputMode="numeric" maxLength={14} /></label>
          <label className={styles.editorField}>پیوند منو<input name="menuUrl" type="url" dir="ltr" maxLength={1500} /></label>
          <label className={styles.editorField}>برچسب‌ها<input name="tags" maxLength={330} placeholder="با ویرگول جدا کنید" /></label>
          <div className={`${styles.editorField} ${styles.venueReview}`}><ReviewFields /></div>
        </section>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.adminActions}>
        <button className="button" disabled={busy} aria-busy={busy}>{busy ? faContent.saving : "ثبت مکان"}</button>
        <AppLink className="button outline" href="/admin">انصراف</AppLink>
      </div>
    </form>
  </main>;
}
