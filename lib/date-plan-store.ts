import { database, config } from "@/db";
import { textField } from "./community-input";
import { requireVenue } from "./community-venues";
import { banners, type PlanStop, type DatePlan, type PlanSummary } from "./date-plans";
import { decodeEvent, eventAvailable, scheduleDateLabel, scheduleTimeLabel } from "./event-schedule";
import { parsePersianDate } from "./persian-date";
import { ApiError, randomToken } from "./server";

export const planNotFound = () => new ApiError(404, "قرار پیدا نشد یا به آن دسترسی ندارید.");
export const planClosed = () => new ApiError(409, "این قرار لغو شده یا زمان آن گذشته است.");

const accessible = `FROM date_plans p LEFT JOIN date_responses r ON p.id=r.plan_id AND r.user_id=?1
  WHERE (p.host_id=?1 OR r.user_id=?1)`;
const summary = `p.id,p.name,p.banner,p.starts_at startsAt,p.cancelled_at cancelledAt,
  CASE WHEN p.host_id=?1 THEN 'host' ELSE r.status END status`;

export async function planFeed(userId: string, nextOnly: boolean) {
  const serverNow = Date.now();
  const query = nextOnly
    ? "AND p.cancelled_at IS NULL AND (p.host_id=?1 OR r.status='accepted') AND p.starts_at>?2 ORDER BY p.starts_at LIMIT 1"
    : "ORDER BY (p.cancelled_at IS NULL AND p.starts_at>?2) DESC, CASE WHEN p.starts_at>?2 THEN p.starts_at ELSE -p.starts_at END";
  const { results } = await database().prepare(`SELECT ${summary} ${accessible} ${query}`)
    .bind(userId, serverNow).all<PlanSummary>();
  return { plans: results, serverNow };
}

export async function planDetail(userId: string, id: string): Promise<DatePlan> {
  const db = database();
  const plan = await db.prepare(`SELECT ${summary},p.description,p.stops,
    (SELECT name FROM users WHERE id=p.host_id) host,
    CASE WHEN p.host_id=?1 THEN p.invite_token END token
    ${accessible} AND p.id=?2`).bind(userId, id)
    .first<PlanSummary & { description: string; stops: string; host: string; token: string | null }>();
  if (!plan) throw planNotFound();
  const { results } = await db.prepare(`SELECT u.name FROM date_responses r JOIN users u ON u.id=r.user_id
    WHERE plan_id=? AND status='accepted' ORDER BY r.updated_at`).bind(id).all<{ name: string }>();
  const { token, ...details } = plan;
  return { ...details, stops: JSON.parse(plan.stops), attendees: results.map(row => row.name),
    ...(token && !plan.cancelledAt && { inviteToken: token }), serverNow: Date.now() };
}

// Resolve names and addresses from the public records. Preserve the itinerary if the catalog changes.
async function resolveStop(value: unknown, startsAt: number): Promise<PlanStop> {
  if (!value || typeof value !== "object") throw new ApiError(400, "بخش برنامه معتبر نیست.");
  const { kind, id, name } = value as Record<string, unknown>;
  if (kind === "activity") return { kind, name: textField(name, "فعالیت", 160) };
  const key = textField(id, "شناسه", 150);
  if (kind === "venue") {
    const venue = await requireVenue(key);
    return { kind, id: key, name: venue.name, detail: venue.address || "" };
  }
  if (kind !== "event") throw new ApiError(400, "نوع فعالیت را بررسی کنید.");
  const row = await database().prepare(`SELECT title,venue,city,starts_at,ends_at,schedule_json FROM events
    WHERE id=? AND published=1 AND (sample=0 OR ?=1)`).bind(key, Number(config().SEED_SAMPLE_EVENTS === "true"))
    .first<{ title: string; venue: string; city: string; starts_at: number | null; ends_at: number | null; schedule_json: string | null }>();
  const event = row && decodeEvent(row);
  if (!event || !eventAvailable(event, startsAt)) throw new ApiError(400, "رویداد در زمان قرار پایان یافته یا در دسترس نیست.");
  const detail = [event.city, event.venue, scheduleDateLabel(event, true), scheduleTimeLabel(event)].filter(Boolean).join("، ");
  return { kind, id: key, name: event.title, detail };
}

export async function createPlan(userId: string, data: Record<string, unknown>) {
  const id = crypto.randomUUID();
  const name = textField(data.name, "نام قرار", 80);
  const description = textField(data.description, "توضیحات", 1200);
  const startsAt = parsePersianDate(textField(data.date, "تاریخ", 10), textField(data.time, "ساعت", 5));
  if (!Number.isFinite(startsAt) || startsAt <= Date.now()) throw new ApiError(400, "تاریخ شمسی و ساعت آینده را به وقت تهران وارد کنید.");
  if (typeof data.banner !== "string" || !Object.hasOwn(banners, data.banner)) throw new ApiError(400, "یک تصویر برای قرار انتخاب کنید.");
  if (!Array.isArray(data.stops) || data.stops.length > 12) throw new ApiError(400, "حداکثر ۱۲ بخش به برنامه اضافه کنید.");
  const stops = await Promise.all(data.stops.map(stop => resolveStop(stop, startsAt)));
  await database().prepare(`INSERT INTO date_plans(id,host_id,name,description,starts_at,banner,stops,invite_token,created_at)
    VALUES(?,?,?,?,?,?,?,?,?)`).bind(id, userId, name, description, startsAt, data.banner, JSON.stringify(stops), randomToken(), Date.now()).run();
  return { id };
}

export async function openInvitation(userId: string, token: unknown) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) throw planNotFound();
  const db = database();
  const plan = await db.prepare("SELECT id,host_id FROM date_plans WHERE invite_token=?").bind(token).first<{ id: string; host_id: string }>();
  if (!plan) throw planNotFound();
  if (plan.host_id !== userId) {
    // Following an old link must never overwrite a previous RSVP or revive a cancelled plan.
    const now = Date.now();
    await db.prepare(`INSERT INTO date_responses(plan_id,user_id,status,updated_at)
      SELECT id,?1,'invited',?2 FROM date_plans WHERE id=?3 AND cancelled_at IS NULL AND starts_at>?2
      ON CONFLICT DO NOTHING`).bind(userId, now, plan.id).run();
    if (!await db.prepare("SELECT 1 FROM date_responses WHERE plan_id=? AND user_id=?").bind(plan.id, userId).first()) throw planClosed();
  }
  return { id: plan.id };
}

export async function changeAttendance(userId: string, id: string, action: unknown) {
  const db = database();
  const now = Date.now();
  if (action === "cancel") {
    const cancelled = await db.prepare(`UPDATE date_plans SET cancelled_at=? WHERE id=? AND host_id=? AND cancelled_at IS NULL RETURNING id`)
      .bind(now, id, userId).first();
    if (!cancelled) throw planNotFound();
  } else {
    if (action !== "accepted" && action !== "declined") throw new ApiError(400, "پاسخ دعوت معتبر نیست.");
    const changed = await db.prepare(`UPDATE date_responses SET status=?1,updated_at=?2 WHERE user_id=?3 AND plan_id=?4
      AND EXISTS(SELECT 1 FROM date_plans WHERE id=?4 AND cancelled_at IS NULL AND (starts_at>?2 OR ?1='declined'))
      RETURNING plan_id`).bind(action, now, userId, id).first();
    if (!changed) throw planClosed();
  }
  return { saved: true };
}
