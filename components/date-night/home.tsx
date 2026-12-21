"use client";
import { useMemo } from "react";
import { BookMarked, CalendarHeart, ChevronLeft, Plus } from "lucide-react";
import { AppLink } from "@/components/event/app-navigation";
import { useAuth } from "@/components/event/auth-context";
import { ErrorState, Header, LoadingState, ProfileLink, SectionHeading } from "@/components/evenline/primitives";
import { EventCard } from "@/components/evenline/event-card";
import { VenueHighlights } from "@/components/evenline/venue-results";
import venueStyles from "@/components/evenline/venue-browser.module.css";
import { useEventCatalog } from "@/hooks/use-event-catalog";
import { useVenueCatalog } from "@/hooks/use-venue-catalog";
import { ResponsiveImage } from "@/components/ui/responsive-image";
import { bannerUrl, planStatus } from "@/lib/date-plans";
import { dateIdeas } from "@/lib/date-ideas";
import { popularVenues } from "@/lib/venue-filters";
import { date, clock } from "@/lib/types";
import { usePlans } from "./plan-reminder";
import styles from "./date-night.module.css";

function MyPlans() {
  const { data, error, reload } = usePlans();
  if (error) return <ErrorState message={error} retry={reload} />;
  if (!data?.plans.length) return null;
  return <section className={styles.myPlans}>
    <SectionHeading>قرارهای من</SectionHeading>
    <div className="el-carousel">
      {data.plans.map(plan => <AppLink key={plan.id} className={styles.myPlan} href={`/date-night/${plan.id}`}>
        <CalendarHeart size={23} />
        <span><strong>{plan.name}</strong>{date(plan.startsAt)}، {clock(plan.startsAt)}</span>
        <small>{plan.cancelledAt ? "لغو شده" : plan.startsAt <= data.serverNow ? "گذشته" : planStatus[plan.status]}</small>
      </AppLink>)}
    </div>
  </section>;
}

export function DateNight() {
  const { user } = useAuth();
  const events = useEventCatalog();
  const venues = useVenueCatalog();
  const ideas = useMemo(() => dateIdeas(venues.data?.venues ?? [], events.catalog?.events ?? [],
    events.catalog?.serverNow ?? 0), [venues.data, events.catalog]);
  const suggestions = useMemo(() => popularVenues(venues.data?.venues ?? []), [venues.data]);
  return <main className={styles.home}>
    <Header title="دیت نایت" actions={<ProfileLink />} />
    <div className={styles.toolbar}>
      <AppLink href="/date-night/new" className="el-button el-button-primary"><Plus size={19} />ساخت قرار</AppLink>
      <AppLink href="/date-night/lists"><BookMarked size={19} />فهرست‌های من</AppLink>
    </div>
    {user && <MyPlans key={user.id} />}
    <section>
      <SectionHeading>ایده‌های قرار</SectionHeading>
      {venues.error ? <ErrorState message={venues.error} retry={venues.reload} /> : venues.loading ? <LoadingState /> :
        <div className="el-carousel">
          {ideas.map((idea, index) => <AppLink className={styles.idea} href={`/date-night/new?idea=${encodeURIComponent(idea.key)}`} key={idea.key}>
            <div className={styles.art}>
              <ResponsiveImage src={bannerUrl(idea.banner)} alt="" sizes="340px" priority={index === 0} />
              <strong>{idea.name}</strong>
            </div>
            <div className={styles.route}>
              {idea.stops.map((stop, i) => <span key={i}>{stop.name}</span>)}
            </div>
            <span className={styles.link}>انتخاب برنامه<ChevronLeft size={16} /></span>
          </AppLink>)}
        </div>}
    </section>
    <section>
      <SectionHeading href="/events?view=all">رویدادهای پیش رو</SectionHeading>
      {events.error ? <ErrorState message={events.error} retry={events.reload} /> : events.loading ? <LoadingState />
        : events.catalog?.events.length ? <div className="el-carousel el-feature-carousel">
          {events.catalog.events.slice(0, 8).map(event => <div key={event.id} className={styles.event}>
            <EventCard event={event} variant="feature" />
            <AppLink className={styles.link} href={`/date-night/new?event=${encodeURIComponent(event.id)}`}>قرار در این رویداد<ChevronLeft size={16} /></AppLink>
          </div>)}
        </div> : <p className={styles.empty}>فعلاً رویدادی برای این روزها ثبت نشده است.</p>}
    </section>
    {!!suggestions.length && <div className={`el-venue-directory ${venueStyles.directory}`}>
      <VenueHighlights venues={suggestions} title="کافه و رستوران" href="/cafes" />
    </div>}
  </main>;
}
