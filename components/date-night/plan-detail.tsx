"use client";
import { useEffect, useState } from "react";
import { CalendarDays, Check, Copy, Download, Share2, Users } from "lucide-react";
import { AppLink } from "@/components/event/app-navigation";
import { ResponsiveImage } from "@/components/ui/responsive-image";
import { Button, ErrorState, Header, LoadingState } from "@/components/evenline/primitives";
import { ConfirmSheet } from "@/components/evenline/confirm-sheet";
import { useResource } from "@/hooks/use-resource";
import { useDeadlineClock } from "@/hooks/use-deadline-clock";
import { api } from "@/lib/client";
import { bannerUrl, planChange, type DatePlan } from "@/lib/date-plans";
import { date, clock, fa } from "@/lib/types";
import styles from "./date-night.module.css";

export function PlanDetail({ id }: { id: string }) {
  const path = `/api/date-plans/${encodeURIComponent(id)}`;
  const { data: plan, error, reload } = useResource<DatePlan>(path);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState("");
  const [shareLink, setShareLink] = useState("");
  const now = useDeadlineClock(plan?.startsAt, 60000, plan?.serverNow);
  useEffect(() => {
    const refresh = () => { if (!document.hidden) reload(); };
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [reload]);
  async function respond(action: "accepted" | "declined" | "cancel") {
    setBusy(true);
    setMessage("");
    try {
      await api(path, { action }, "PATCH");
      window.dispatchEvent(new Event(planChange));
      reload();
    } catch (e) { setMessage((e as Error).message); reload(); }
    finally { setBusy(false); setConfirm(false); }
  }
  if (error || !plan) return <><Header title="جزئیات قرار" back="/date-night" />
    {error ? <ErrorState message={error} retry={reload} /> : <LoadingState />}</>;
  const host = plan.status === "host";
  const accepted = plan.status === "accepted";
  const past = plan.startsAt <= (now ?? plan.serverNow);
  const active = !plan.cancelledAt && !past;
  const link = plan.inviteToken && active ? `${location.origin}/date-night/invite#${plan.inviteToken}` : undefined;
  async function share(url: string, native: boolean) {
    setMessage("");
    try {
      if (native) await navigator.share({ title: plan!.name, url });
      else {
        await navigator.clipboard.writeText(url);
        setMessage("پیوند دعوت کپی شد.");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") { setShareLink(url); setMessage("پیوند را انتخاب و کپی کنید."); }
    }
  }
  async function download() {
    setBusy(true);
    setMessage("");
    try {
      const { planCard } = await import("@/lib/date-plan-pdf");
      const file = await planCard(plan!, link);
      const anchor = document.createElement("a");
      anchor.href = URL.createObjectURL(file);
      anchor.download = `hamghadam-${id}.pdf`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(anchor.href), 30000);
    } catch { setMessage("کارت ساخته نشد. اتصال را بررسی کنید و دوباره تلاش کنید."); }
    finally { setBusy(false); }
  }
  return <main className={styles.narrow}>
    <Header title="جزئیات قرار" back="/date-night" />
    <article className={styles.body}>
      <div className={styles.art}><ResponsiveImage src={bannerUrl(plan.banner)} alt="" priority sizes="560px" />
        <strong>{plan.cancelledAt ? "لغو شده" : "دیت نایت"}</strong>
      </div>
      <header className={styles.title}>
        <h2>{plan.name}</h2>
        <p>میزبان  {plan.host || "کاربر هم‌قدم"}</p>
        <span><CalendarDays size={18} />{date(plan.startsAt, true)}، ساعت {clock(plan.startsAt)} به وقت تهران</span>
      </header>
      <p className={styles.description}>{plan.description}</p>
      {!!plan.stops.length && <ol className={styles.itinerary}>
        {plan.stops.map((stop, index) => <li key={index} className={styles.stop}>
          <b>{fa(index + 1)}</b>{stop.kind === "activity" ? <span>{stop.name}</span> :
            <AppLink href={`/${stop.kind === "venue" ? "cafes" : "events"}/${encodeURIComponent(stop.id)}`}>
              {stop.name}<small>{stop.detail}</small>
            </AppLink>}
        </li>)}
      </ol>}
      <section className={styles.people}>
        <h3><Users size={19} />مهمان‌هایی که می‌آیند ({fa(plan.attendees.length)})</h3>
        <ul>{plan.attendees.map((name, i) => <li key={i}><Check size={14} />{name || "کاربر هم‌قدم"}</li>)}</ul>
      </section>
      {plan.cancelledAt ? <p role="status">میزبان این قرار را لغو کرده است.</p> : <>
        {past && <p>زمان شروع قرار گذشته است.</p>}
        {link && <section className={styles.stack}>
          <p>هر کسی که پیوند یا کارت را داشته باشد، پس از ورود می‌تواند برنامه و نام مهمان‌ها را ببیند و پاسخ دهد.</p>
          <Button onClick={() => share(link, false)}><Copy size={18} />کپی پیوند دعوت</Button>
          {typeof navigator.share === "function" && <Button variant="secondary" onClick={() => share(link, true)}><Share2 size={18} />ارسال دعوت</Button>}
          {shareLink && <label>پیوند دعوت<input dir="ltr" readOnly value={shareLink} onFocus={event => event.target.select()} /></label>}
        </section>}
        {!host && (active || accepted) && <>
          {accepted ? <p role="status">دعوت را پذیرفته‌اید.</p> : <>
            <p>{plan.status === "declined" ? "دعوت را رد کرده‌اید. " : ""}با پذیرش دعوت، نام شما برای بقیهٔ مهمان‌ها نمایش داده می‌شود.</p>
            <Button disabled={busy} onClick={() => respond("accepted")}>می‌آیم</Button>
          </>}
          {plan.status !== "declined" && <Button variant="secondary" disabled={busy}
            onClick={() => respond("declined")}>{accepted ? "لغو حضور" : "نمی‌آیم"}</Button>}
        </>}
        <Button variant="secondary" disabled={busy} onClick={download}><Download size={18} />دریافت کارت PDF</Button>
        {host && <button className={styles.cancel} disabled={busy} onClick={() => setConfirm(true)}>لغو قرار</button>}
      </>}
      {message && <p role="status">{message}</p>}
      <ConfirmSheet open={confirm} title="این قرار برای همه لغو شود؟" action="لغو قرار" busy={busy}
        onClose={() => setConfirm(false)} onConfirm={() => respond("cancel")} />
    </article>
  </main>;
}
