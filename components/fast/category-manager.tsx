"use client";

import { useState, type FormEvent } from "react";
import { invalidateEventCatalog } from "@/hooks/use-event-catalog";
import { api } from "@/lib/client";
import type { EventCategory } from "@/lib/types";
import styles from "./fast.module.css";

export function FastCategoryManager({ initialCategories }: { initialCategories: EventCategory[] }) {
  const [categories, setCategories] = useState(initialCategories);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [createdLabel, setCreatedLabel] = useState("");

  async function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !label.trim()) return;
    setBusy(true);
    setError("");
    setCreatedLabel("");
    try {
      const { category } = await api<{ category: EventCategory }>("/api/fast/categories", { label });
      invalidateEventCatalog();
      setCategories(current => [...current, category]);
      setCreatedLabel(category.label);
      setLabel("");
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <div className={styles.heading}><h1>دسته‌بندی رویدادها</h1></div>
    <form className={styles.card} onSubmit={addCategory} aria-busy={busy}>
      <div className={styles.categoryForm}>
        <label className={styles.field} htmlFor="category-label">نام دسته‌بندی
          <input id="category-label" dir="auto" required maxLength={60} readOnly={busy} aria-describedby={error ? "category-error" : undefined} value={label} onChange={event => setLabel(event.target.value)} />
        </label>
        <button className="button" type="submit" disabled={busy || !label.trim()}>{busy ? "در حال افزودن…" : "افزودن دسته‌بندی"}</button>
      </div>
      {error && <p className={styles.error} id="category-error" role="alert">{error}</p>}
      {createdLabel && <p className={styles.success} role="status">دسته‌بندی «<bdi>{createdLabel}</bdi>» اضافه شد.</p>}
    </form>
    <section className={styles.card}>
      <h2>دسته‌بندی‌های موجود</h2>
      <ul className={styles.categoryList}>{categories.map(category => <li key={category.id}><bdi>{category.label}</bdi></li>)}</ul>
    </section>
  </>;
}
