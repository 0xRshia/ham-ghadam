import { timingSafeEqual } from "node:crypto";
import { database } from "@/db";
import { listEventCategories } from "@/lib/event-categories";
import { discardEventRequest } from "@/lib/event-media";
import { fastCredentials, fastSession } from "@/lib/fast-auth";
import { analyticsToken } from "@/lib/ops-analytics";
import { listOpsScans, listOpsVisits, opsDailyStats, opsHistoryCounts } from "@/lib/ops-history";
import { listOpsJournal } from "@/lib/ops-journal";
import { listOpsLive, opsEventDaysCounts, opsLiveCounts, opsLiveKinds } from "@/lib/ops-live";
import { readOpsJson } from "@/lib/ops-request";
import { ApiError, boundary, currentUser, hash, json, rateLimit, sameOrigin } from "@/lib/server";
import { dayKey, isDay, shiftDay } from "@/ops-dashboard/public/model.js";
import { ranges } from "@/ops-dashboard/public/metrics.js";
import { opsAsset } from "@/ops-dashboard/server/assets";
import { insertTracking, normalizeTracking, queryMetrics } from "@/ops-dashboard/server/tracking.js";
import { getWorkspace, publishedCatalog, recordImport, updateWorkspace } from "@/ops-dashboard/server/workspace.js";

export const dynamic = "force-dynamic";

const headers = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};
const reply = (data: unknown, status = 200) => json(data, status, headers);
const maxImportBytes = 900_000;
type Context = { params: Promise<{ path?: string[] }> };
type OpsActor = { name: string; signIn: "account" | "fast"; writeLimitKey: string; canReadPrivate: boolean; canEditFast: boolean };
const loginRequired = "برای ادامه وارد حساب مجاز پنل شوید.";

async function opsActor(req: Request): Promise<OpsActor | null> {
  const user = await currentUser(req);
  const credentials = fastCredentials();
  const session = credentials ? await fastSession(req.headers.get("cookie")) : null;
  if (user?.canAccessOps) {
    return { name: user.name.trim() || "مدیر هم‌قدم", signIn: "account", writeLimitKey: `ops-write:${user.id}`,
      canReadPrivate: user.isAdmin, canEditFast: !!session };
  }
  return credentials && session ? { name: credentials.username, signIn: "fast", writeLimitKey: `fast-write:${session.hash}`,
    canReadPrivate: false, canEditFast: true } : null;
}

async function requireIngest(req: Request) {
  const token = analyticsToken();
  const supplied = req.headers.get("authorization") ?? "";
  if (token && supplied.length <= 1024) {
    const [first, second] = await Promise.all([hash(supplied), hash("Bearer " + token)]);
    if (timingSafeEqual(Buffer.from(first, "hex"), Buffer.from(second, "hex"))) return;
  }
  throw new ApiError(401, "دسترسی ثبت رویداد وجود ندارد.");
}

async function state({ name, signIn }: OpsActor) {
  const db = database();
  const [workspace, categories, siteEvents] = await Promise.all([
    getWorkspace(db),
    listEventCategories(),
    db.prepare("SELECT COUNT(*) total, COUNT(CASE WHEN published = 1 THEN 1 END) published FROM events WHERE sample = 0")
      .first<{ total: number; published: number }>(),
  ]);
  return reply({
    ...workspace,
    actor: { name, signIn },
    today: dayKey(),
    categories: categories.map(category => category.label),
    siteEvents,
    ingestEnabled: !!analyticsToken(),
  });
}

async function liveSummary(actor: OpsActor) {
  const db = database();
  const today = dayKey();
  const { state } = await getWorkspace(db);
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const daysUntilFriday = (5 - weekday + 7) % 7;
  const weekendDays = Array.from({ length: daysUntilFriday + 8 }, (_, offset) => offset)
    .filter(offset => state.settings.weekend.includes((weekday + offset) % 7));
  const thisWeek = weekendDays.filter(offset => offset <= daysUntilFriday);
  const dates = (thisWeek.length ? thisWeek : weekendDays).map(offset => shiftDay(today, offset));
  const [counts, history, journal, upcoming, categories, weekend] = await Promise.all([
    opsLiveCounts(db),
    opsHistoryCounts(db),
    listOpsJournal({ q: "", page: 1, canReadPrivate: actor.canReadPrivate }),
    listOpsLive(db, "events", { q: "", page: 1, ...actor, status: "published", from: today, sort: "upcoming" }),
    listEventCategories(),
    opsEventDaysCounts(db, dates),
  ]);
  const weekendCounts = new Map(weekend.map(row => [row.category, row.total]));
  return reply({
    counts: { ...counts, ...history, content: journal?.total ?? null },
    upcoming: upcoming.rows.slice(0, 8),
    weekendFrom: dates[0], weekendTo: dates.at(-1),
    weekend: categories.map(({ id, label }) => ({ category: label, total: (weekendCounts.get(id) ?? 0) + (id === label ? 0 : weekendCounts.get(label) ?? 0) })),
  });
}

async function live(req: Request, path: string, actor: OpsActor) {
  if (path === "summary") return liveSummary(actor);
  const params = new URL(req.url).searchParams;
  const requestedPage = Number(params.get("page"));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 100_000) : 1;
  const q = params.get("q")?.trim().slice(0, 160) ?? "";
  const filters = { q, page, canReadPrivate: actor.canReadPrivate, canEditFast: actor.canEditFast };
  if (path === "content") {
    const journal = await listOpsJournal(filters);
    return journal ? reply(journal) : reply({ error: "اتصال به مجله در دسترس نیست." }, 503);
  }
  if (path === "scans") return reply(await listOpsScans(database(), filters));
  if (path === "visits") return reply(await listOpsVisits(database(), filters));
  const kind = opsLiveKinds.find(kind => kind === path);
  if (!kind) return reply({ error: "این مسیر پیدا نشد." }, 404);
  const from = params.get("from") ?? undefined;
  const to = params.get("to") ?? undefined;
  return reply(await listOpsLive(database(), kind, {
    ...filters,
    status: params.get("status")?.slice(0, 30),
    category: params.get("category")?.slice(0, 100),
    from: isDay(from) ? from : undefined,
    to: isDay(to) ? to : undefined,
  }));
}

async function analytics(req: Request) {
  const requested = Number(new URL(req.url).searchParams.get("days"));
  const days = ranges.includes(requested) ? requested : 7;
  const db = database();
  const { state } = await getWorkspace(db);
  const [metrics, coverage] = await Promise.all([
    queryMetrics(db, days, dayKey(), state.settings.tracked),
    db.prepare("SELECT MIN(day) first, MAX(day) last, COUNT(*) count FROM ops_tracking_events").first(),
  ]);
  return reply({ metrics, coverage });
}

async function dailyAnalytics(req: Request) {
  const today = dayKey();
  const day = new URL(req.url).searchParams.get("day") ?? today;
  if (!isDay(day) || day > today) return reply({ error: "تاریخ گزارش معتبر نیست." }, 400);
  const db = database();
  const [report, { state }] = await Promise.all([opsDailyStats(db, day), getWorkspace(db)]);
  return reply({ ...report, instagramReport: state.instagramReport });
}

export const GET = (req: Request, ctx: Context) => boundary(async () => {
  const path = (await ctx.params).path?.join("/") ?? "";
  const actor = await opsActor(req);
  if (!actor) {
    if (path) return reply({ error: loginRequired }, 401);
    return new Response(null, {
      status: 303,
      headers: { ...headers, "Cache-Control": "no-store", Location: "/admin/login?next=%2Ffast%2Fops" },
    });
  }
  const file = opsAsset(path, req.method === "HEAD", headers);
  if (file) return file;
  if (path.startsWith("api/live/")) return live(req, path.slice("api/live/".length), actor);
  switch (path) {
    case "api/state": return state(actor);
    case "api/analytics": return analytics(req);
    case "api/analytics/day": return dailyAnalytics(req);
    case "api/catalog": return reply(await publishedCatalog(database()));
    default: return reply({ error: "این مسیر پیدا نشد." }, 404);
  }
});

export const POST = (req: Request, ctx: Context) => boundary(async () => {
  const path = (await ctx.params).path?.join("/") ?? "";
  const isIngest = path === "api/ingest";
  try {
    let actor: OpsActor | null = null;
    if (isIngest) {
      await requireIngest(req);
    } else {
      sameOrigin(req);
      actor = await opsActor(req);
      if (!actor) throw new ApiError(401, loginRequired);
      await rateLimit(actor.writeLimitKey, 100, 100);
    }
    const db = database();
    if (path === "api/record" && actor) {
      const data = await readOpsJson(req, 150_000);
      const categories = await listEventCategories();
      return reply(await updateWorkspace(db, actor.name, data, categories.map(category => category.label)));
    }
    if (isIngest || path === "api/import") {
      const data = await readOpsJson(req, maxImportBytes);
      let checked;
      try {
        checked = normalizeTracking(data.events);
      } catch (error) {
        throw new ApiError(400, (error as Error).message);
      }
      const inserted = await insertTracking(db, checked.result);
      if (actor) await recordImport(db, actor.name, inserted);
      return reply({ inserted, ignored: checked.ignored, duplicates: checked.result.length - inserted });
    }
    return reply({ error: "این مسیر پیدا نشد." }, 404);
  } catch (error) {
    if (error instanceof Error && "status" in error && typeof error.status === "number" && error.status < 500) {
      return reply({ error: error.message }, error.status);
    }
    throw error;
  } finally {
    await discardEventRequest(req, maxImportBytes);
  }
});
