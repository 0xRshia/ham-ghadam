"use client";
import { useState, type FormEvent } from "react";
import { Star } from "lucide-react";
import { fa } from "@/lib/types";
import type { VenueReview } from "@/lib/venue-catalog";
import styles from "./venue-community.module.css";

export function ReviewFields({ initial }: { initial?: VenueReview | null }) {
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

export function venueFormValues(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
  return { data, review: { rating: Number(data.rating) || null, comment: data.comment } };
}
