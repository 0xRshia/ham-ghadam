"use client";
import { useMemo, useState } from "react";
import { BookmarkPlus, Check, Plus, Trash2, X } from "lucide-react";
import { useAuth } from "@/components/event/auth-context";
import { AppLink } from "@/components/event/app-navigation";
import { SignedIn } from "@/components/event/signed-in";
import { Button, ErrorState, Header, LoadingState } from "@/components/evenline/primitives";
import { ConfirmSheet } from "@/components/evenline/confirm-sheet";
import { useResource } from "@/hooks/use-resource";
import { useVenueCatalog } from "@/hooks/use-venue-catalog";
import { api } from "@/lib/client";
import { authHref } from "@/lib/auth-navigation";
import { fa } from "@/lib/types";
import type { VenueList } from "@/lib/venue-catalog";
import styles from "./date-night.module.css";

export function VenueListsPage() {
  return <SignedIn><main className={styles.narrow}>
    <Header title="فهرست‌های من" back="/date-night" />
    <div className={styles.body}><ListEditor /></div>
  </main></SignedIn>;
}

export function SavePlace({ id }: { id: string }) {
  const { user, loading } = useAuth();
  const [open, setOpen] = useState(false);
  return <div className={styles.save}>
    <div className={styles.row}>
      {user ? <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}><BookmarkPlus size={18} />ذخیره در فهرست</button>
        : !loading && <AppLink href={authHref("/login", `/cafes/${id}`, null)}>ورود برای ذخیره در فهرست</AppLink>}
      <AppLink href={`/date-night/new?venue=${encodeURIComponent(id)}`}>ساخت قرار</AppLink>
    </div>
    {open && user && <ListEditor key={user.id} venueId={id} />}
  </div>;
}

function ListEditor({ venueId }: { venueId?: string }) {
  const { data, error, reload } = useResource<{ lists: VenueList[] }>("/api/venue-lists");
  const places = useVenueCatalog(!venueId);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<VenueList>();
  const byId = useMemo(() => new Map(places.data?.venues.map(venue => [venue.id, venue.name])), [places.data]);
  async function save(change?: { id: string; venueId?: string; action: "add" | "remove" | "delete" }) {
    setBusy(true);
    setMessage("");
    try {
      await api("/api/venue-lists", change ?? { name, venueId }, change ? "PATCH" : "POST");
      if (!change) setName("");
      reload();
    } catch (e) { setMessage((e as Error).message); }
    finally { setBusy(false); setDeleting(undefined); }
  }
  if (error || places.error) return <ErrorState message={error || places.error} retry={error ? reload : places.reload} />;
  if (!data || places.loading) return <LoadingState />;
  return <div className={styles.stack}>
    <form className={styles.inline} onSubmit={event => { event.preventDefault(); void save(); }}>
      <label>نام فهرست جدید<input value={name} onChange={event => setName(event.target.value)} required maxLength={60} /></label>
      <Button small disabled={busy}><Plus size={18} />{venueId ? "ساخت و افزودن" : "ساخت فهرست"}</Button>
    </form>
    {message && <p role="alert">{message}</p>}
    {data.lists.map(list => {
      const saved = !!venueId && list.venueIds.includes(venueId);
      return venueId ? <button key={list.id} type="button" className={styles.choice} aria-pressed={saved} disabled={busy}
        onClick={() => save({ id: list.id, venueId, action: saved ? "remove" : "add" })}>
        {list.name}{saved ? <Check size={18} /> : <Plus size={18} />}
      </button> : <section key={list.id}>
        <div className={styles.row}>
          <h2>{list.name} ({fa(list.venueIds.length)})</h2>
          <button type="button" aria-label={`حذف فهرست ${list.name}`} onClick={() => setDeleting(list)}><Trash2 size={18} /></button>
        </div>
        {list.venueIds.map(id => <div key={id} className={styles.row}>
          {byId.has(id) ? <AppLink href={`/cafes/${id}`}>{byId.get(id)}</AppLink> : <span>مکان از فهرست عمومی حذف شده است.</span>}
          <button type="button" disabled={busy} aria-label={`حذف ${byId.get(id) ?? "مکان"} از فهرست`}
            onClick={() => save({ id: list.id, venueId: id, action: "remove" })}><X size={18} /></button>
        </div>)}
      </section>;
    })}
    {venueId ? <AppLink className={styles.link} href="/date-night/lists">مشاهدهٔ فهرست‌ها</AppLink>
      : <AppLink className="el-button el-button-secondary" href="/cafes">انتخاب مکان برای فهرست</AppLink>}
    <ConfirmSheet open={!!deleting} title={`فهرست «${deleting?.name}» حذف شود؟`} action="حذف فهرست" busy={busy}
      onClose={() => setDeleting(undefined)} onConfirm={() => deleting && save({ id: deleting.id, action: "delete" })} />
  </div>;
}
