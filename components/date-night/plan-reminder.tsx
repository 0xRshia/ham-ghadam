"use client";
import { useEffect } from "react";
import { CalendarHeart, ChevronLeft } from "lucide-react";
import { AppLink } from "@/components/event/app-navigation";
import { useDeadlineClock } from "@/hooks/use-deadline-clock";
import { useResource } from "@/hooks/use-resource";
import { date, clock } from "@/lib/types";
import { planChange, showReminder, type PlanFeed } from "@/lib/date-plans";
import styles from "./date-night.module.css";

export function usePlans(next = false) {
  const resource = useResource<PlanFeed>(`/api/date-plans${next ? "?next=1" : ""}`);
  const { reload } = resource;
  useEffect(() => {
    const refresh = () => { if (!document.hidden) reload(); };
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener(planChange, reload);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener(planChange, reload);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [reload]);
  return resource;
}

export function PlanReminder() {
  const { data } = usePlans(true);
  const plan = data?.plans[0];
  const now = useDeadlineClock(plan?.startsAt, 60000, data?.serverNow);
  if (!plan || !now || !showReminder(plan, now)) return null;
  return <aside className={styles.reminder} aria-label="قرار پیش رو">
    <AppLink href={`/date-night/${plan.id}`}>
      <CalendarHeart size={22} aria-hidden="true" />
      <span><strong><bdi>{plan.name}</bdi></strong>{date(plan.startsAt)}</span>
      <time dateTime={new Date(plan.startsAt).toISOString()} dir="ltr">{clock(plan.startsAt)}</time>
      <ChevronLeft size={18} aria-hidden="true" />
    </AppLink>
  </aside>;
}
