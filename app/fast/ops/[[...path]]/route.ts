import { timingSafeEqual } from "node:crypto";
import { database } from "@/db";
import { listEventCategories } from "@/lib/event-categories";
import { discardEventRequest } from "@/lib/event-media";
import { fastCredentials, fastSession } from "@/lib/fast-auth";
import { fastOrganizers } from "@/lib/fast-events";
import { analyticsToken } from "@/lib/ops-analytics";
import { listOpsScans, listOpsVisits, opsDailyStats, opsHistoryCounts, opsRealAnalytics } from "@/lib/ops-history";
import { createOpsJournalPost, deleteOpsJournalPost, getOpsJournalPost, listOpsJournal, updateOpsJournalPost, uploadOpsJournalMedia } from "@/lib/ops-journal";
import { listOpsLive, opsEventDaysCounts, opsLiveCounts, opsLiveKinds } from "@/lib/ops-live";
import {
  createOpsCategory, createOpsEvent, deleteOpsCategory, deleteOpsEvent,
  getOpsEventDetail, getOpsHostDetail, getOpsSupportDetail, getOpsUserDetail,
  saveOpsHost, toggleOpsEventPublished, updateOpsEvent, updateOpsSupportStatus, updateOpsUser,
} from "@/lib/ops-live-mutations";
import { readOpsJson } from "@/lib/ops-request";
import { ApiError, boundary, currentUser, hash, json, rateLimit, sameOrigin } from "@/lib/server";
import { dayKey, isDay, shiftDay } from "@/ops-dashboard/public/model.js";
import { ranges } from "@/ops-dashboard/public/metrics.js";
import { opsAsset } from "@/ops-dashboard/server/assets";
import { insertTracking, normalizeTracking, queryMetrics } from "@/ops-dashboard/server/tracking.js";
import { getWorkspace, publishedCatalog, recordImport, recordOpsAudit, updateWorkspace } from "@/ops-dashboard/server/workspace.js";

export const dynamic = "force-dynamic";

const headers = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};
const reply = (data: unknown, status = 200) => json(data, status, headers);
const maxImportBytes = 900_000;
const maxMediaBytes = 8 * 1024 * 1024;
type Context = { params: Promise<{ path?: string[] }> };
type OpsActor = {
  name: string;
  signIn: "account" | "fast";
  writeLimitKey: string;
  canReadPrivate: boolean;
  canManageSite: boolean;
  canEditFast: boolean;
};
const loginRequired = "برای ادامه وارد حساب مجاز پنل شوید.";
const manageRequired = "دسترسی ویرایش مستقیم داده‌های سایت برای این حساب فعال نیست.";

async function opsActor(req: Request): Promise<OpsActor | null> {
  const user = await currentUser(req);
  const credentials = fastCredentials();
  const session = credentials ? await fastSession(req.headers.get("cookie")) : null;
  if (user?.canAccessOps) {
    return {
      name: user.name.trim() || "مدیر هم‌قدم",
      signIn: "account",
      writeLimitKey: `ops-write:${user.id}`,
      canReadPrivate: user.isAdmin,
      canManageSite: user.isAdmin || !!session,
      canEditFast: !!session,
    };
  }
  return credentials && session ? {
    name: credentials.username,
    signIn: "fast",
    writeLimitKey: `fast-write:${session.hash}`,
    canReadPrivate: true,
    canManageSite: true,
    canEditFast: true,
  } : null;
}

function requireSiteManager(actor: OpsActor) {
  if (!actor.canManageSite) throw new ApiError(403, manageRequired);
}

function requirePrivateAccess(actor: OpsActor) {
  if (!actor.canReadPrivate) throw new ApiError(403, manageRequired);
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

async function state(actor: OpsActor) {
  const db = database();
  const [workspace, categories, organizers, siteEvents] = await Promise.all([
    getWorkspace(db),
    listEventCategories(),
    actor.canManageSite ? fastOrganizers() : Promise.resolve([]),
    db.prepare("SELECT COUNT(*) total, COUNT(CASE WHEN published = 1 THEN 1 END) published FROM events WHERE sample = 0")
      .first<{ total: number; published: number }>(),
  ]);
  return reply({
    ...workspace,
    actor: { name: actor.name, signIn: actor.signIn },
    capabilities: {
      canManageSite: actor.canManageSite,
      canReadPrivate: actor.canReadPrivate,
      canEditFast: actor.canEditFast,
    },
    today: dayKey(),
    categories: categories.map(category => category.label),
    categoryItems: categories,
    organizers: organizers.map(o => ({ id: o.id, name: o.name, instagram_handle: o.instagram_handle ?? null })),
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
  const [counts, history, journal, upcoming, drafts, supportOpen, categories, weekend] = await Promise.all([
    opsLiveCounts(db),
    opsHistoryCounts(db),
    listOpsJournal({ q: "", page: 1, canReadPrivate: actor.canReadPrivate, includeAll: actor.canManageSite }),
    listOpsLive(db, "events", { q: "", page: 1, ...actor, status: "published", from: today, sort: "upcoming" }),
    listOpsLive(db, "events", { q: "", page: 1, ...actor, status: "draft" }),
    actor.canReadPrivate
      ? listOpsLive(db, "tickets", { q: "", page: 1, ...actor, status: "new" })
      : Promise.resolve({ rows: [], total: 0, page: 1, pageSize: 20 }),
    listEventCategories(),
    opsEventDaysCounts(db, dates),
  ]);
  const weekendCounts = new Map(weekend.map(row => [row.category, row.total]));
  return reply({
    counts: { ...counts, ...history, content: journal?.total ?? null, blogDrafts: journal?.privateCounts?.drafts ?? 0, blogScheduled: journal?.privateCounts?.scheduled ?? 0 },
    upcoming: upcoming.rows.slice(0, 8),
    draftEvents: drafts.rows.slice(0, 5),
    openSupportItems: supportOpen.rows.slice(0, 5),
    weekendFrom: dates[0], weekendTo: dates.at(-1),
    weekend: categories.map(({ id, label }) => ({ category: label, total: (weekendCounts.get(id) ?? 0) + (id === label ? 0 : weekendCounts.get(label) ?? 0) })),
  });
}

async function liveGet(req: Request, subpath: string, actor: OpsActor) {
  if (subpath === "summary") return liveSummary(actor);

  const detailMatch = /^([^/]+)\/([^/]+)$/.exec(subpath);
  if (detailMatch) {
    const [, kind, rawId] = detailMatch;
    const id = decodeURIComponent(rawId);
    if (kind === "events") {
      requireSiteManager(actor);
      return reply(await getOpsEventDetail(id));
    }
    if (kind === "content") {
      requireSiteManager(actor);
      return reply(await getOpsJournalPost(id));
    }
    if (kind === "users") {
      requirePrivateAccess(actor);
      return reply(await getOpsUserDetail(id));
    }
    if (kind === "tickets") {
      requirePrivateAccess(actor);
      return reply(await getOpsSupportDetail(id));
    }
    if (kind === "hosts") {
      requireSiteManager(actor);
      return reply(await getOpsHostDetail(id));
    }
    return reply({ error: "این مسیر پیدا نشد." }, 404);
  }

  const params = new URL(req.url).searchParams;
  const requestedPage = Number(params.get("page"));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 100_000) : 1;
  const q = params.get("q")?.trim().slice(0, 160) ?? "";
  const status = params.get("status")?.slice(0, 30) ?? undefined;
  const filters = { q, page, status, canReadPrivate: actor.canReadPrivate, canEditFast: actor.canEditFast };
  if (subpath === "content") {
    const journal = await listOpsJournal({ ...filters, includeAll: actor.canManageSite });
    return journal ? reply(journal) : reply({ error: "اتصال به مجله در دسترس نیست." }, 503);
  }
  if (subpath === "scans") return reply(await listOpsScans(database(), filters));
  if (subpath === "visits") return reply(await listOpsVisits(database(), filters));
  const kind = opsLiveKinds.find(k => k === subpath);
  if (!kind) return reply({ error: "این مسیر پیدا نشد." }, 404);
  const from = params.get("from") ?? undefined;
  const to = params.get("to") ?? undefined;
  return reply(await listOpsLive(database(), kind, {
    ...filters,
    category: params.get("category")?.slice(0, 100),
    from: isDay(from) ? from : undefined,
    to: isDay(to) ? to : undefined,
  }));
}

async function analytics(req: Request) {
  const requested = Number(new URL(req.url).searchParams.get("days"));
  const days = ranges.includes(requested) ? requested : 7;
  const today = dayKey();
  const db = database();
  const { state } = await getWorkspace(db);
  const [metrics, coverage, real] = await Promise.all([
    queryMetrics(db, days, today, state.settings.tracked),
    db.prepare("SELECT MIN(day) first, MAX(day) last, COUNT(*) count FROM ops_tracking_events").first(),
    opsRealAnalytics(db, days, today),
  ]);
  return reply({ metrics, coverage, real });
}

async function dailyAnalytics(req: Request) {
  const today = dayKey();
  const day = new URL(req.url).searchParams.get("day") ?? today;
  if (!isDay(day) || day > today) return reply({ error: "تاریخ گزارش معتبر نیست." }, 400);
  const db = database();
  const [report, { state }] = await Promise.all([opsDailyStats(db, day), getWorkspace(db)]);
  return reply({ ...report, instagramReport: state.instagramReport });
}

async function requireWriteActor(req: Request): Promise<OpsActor> {
  sameOrigin(req);
  const actor = await opsActor(req);
  if (!actor) throw new ApiError(401, loginRequired);
  await rateLimit(actor.writeLimitKey, 100, 100);
  return actor;
}

function handleKnownError(error: unknown) {
  if (error instanceof Error && "status" in error && typeof error.status === "number" && error.status < 500) {
    return reply({ error: error.message }, error.status);
  }
  throw error;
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
  try {
    if (path.startsWith("api/live/")) return await liveGet(req, path.slice("api/live/".length), actor);
    switch (path) {
      case "api/state": return await state(actor);
      case "api/analytics": return await analytics(req);
      case "api/analytics/day": return await dailyAnalytics(req);
      case "api/catalog": return reply(await publishedCatalog(database()));
      default: return reply({ error: "این مسیر پیدا نشد." }, 404);
    }
  } catch (error) {
    return handleKnownError(error);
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
      actor = await requireWriteActor(req);
    }
    const db = database();

    if (path === "api/live/content/media" && actor) {
      requireSiteManager(actor);
      const contentType = req.headers.get("content-type") ?? "";
      if (Number(req.headers.get("content-length") ?? 0) > maxMediaBytes) {
        throw new ApiError(413, "اندازهٔ تصویر بیش از حد مجاز است.");
      }
      const bytes = await req.arrayBuffer();
      if (!bytes.byteLength || bytes.byteLength > maxMediaBytes) {
        throw new ApiError(413, "اندازهٔ تصویر بیش از حد مجاز است.");
      }
      return reply(await uploadOpsJournalMedia(bytes, contentType), 201);
    }

    if (path === "api/live/events" && actor) {
      requireSiteManager(actor);
      const data = await readOpsJson(req, 150_000);
      const created = await createOpsEvent(data);
      await recordOpsAudit(db, actor.name, "create", "events", created.id, created.title);
      return reply({ event: created }, 201);
    }

    if (path === "api/live/categories" && actor) {
      requireSiteManager(actor);
      const data = await readOpsJson(req, 4_000);
      const category = await createOpsCategory(data.label);
      await recordOpsAudit(db, actor.name, "create", "categories", category.id, category.label);
      return reply({ category }, 201);
    }

    if (path === "api/live/content" && actor) {
      requireSiteManager(actor);
      const data = await readOpsJson(req, 250_000);
      const result = await createOpsJournalPost({ post: (data.post ?? data) as Record<string, unknown>, publishNow: Boolean(data.publishNow) });
      await recordOpsAudit(db, actor.name, "create", "content", result.post.id, result.post.title);
      return reply(result, 201);
    }

    if (path === "api/live/hosts" && actor) {
      requireSiteManager(actor);
      const data = await readOpsJson(req, 16_000);
      const result = await saveOpsHost(data);
      await recordOpsAudit(db, actor.name, "create", "hosts", result.host.id, result.host.name);
      return reply(result, 201);
    }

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
    return handleKnownError(error);
  } finally {
    await discardEventRequest(req, maxImportBytes);
  }
});

export const PUT = (req: Request, ctx: Context) => boundary(async () => {
  const path = (await ctx.params).path?.join("/") ?? "";
  try {
    const actor = await requireWriteActor(req);
    requireSiteManager(actor);
    const db = database();
    const match = /^api\/live\/([^/]+)\/([^/]+)$/.exec(path);
    if (!match) return reply({ error: "این مسیر پیدا نشد." }, 404);
    const [, kind, rawId] = match;
    const id = decodeURIComponent(rawId);

    if (kind === "events") {
      const data = await readOpsJson(req, 150_000);
      const updated = await updateOpsEvent(id, data);
      await recordOpsAudit(db, actor.name, "update", "events", updated.id, updated.title);
      return reply({ event: updated });
    }
    if (kind === "content") {
      const data = await readOpsJson(req, 250_000);
      const result = await updateOpsJournalPost(id, { post: (data.post ?? data) as Record<string, unknown>, publishNow: Boolean(data.publishNow) });
      await recordOpsAudit(db, actor.name, "update", "content", result.post.id, result.post.title);
      return reply(result);
    }
    return reply({ error: "این مسیر پیدا نشد." }, 404);
  } catch (error) {
    return handleKnownError(error);
  } finally {
    await discardEventRequest(req, 250_000);
  }
});

export const PATCH = (req: Request, ctx: Context) => boundary(async () => {
  const path = (await ctx.params).path?.join("/") ?? "";
  try {
    const actor = await requireWriteActor(req);
    requireSiteManager(actor);
    const db = database();
    const match = /^api\/live\/([^/]+)\/([^/]+)$/.exec(path);
    if (!match) return reply({ error: "این مسیر پیدا نشد." }, 404);
    const [, kind, rawId] = match;
    const id = decodeURIComponent(rawId);
    const data = await readOpsJson(req, 50_000);

    if (kind === "events") {
      if (typeof data.published !== "boolean") throw new ApiError(400, "وضعیت انتشار معتبر نیست.");
      const updated = await toggleOpsEventPublished(id, data.published, data.revision);
      await recordOpsAudit(db, actor.name, data.published ? "published" : "draft", "events", updated.id, updated.title);
      return reply({ event: updated });
    }
    if (kind === "users") {
      requirePrivateAccess(actor);
      const result = await updateOpsUser(id, data);
      const label = "user" in result ? (result.user.name || result.user.phone) : result.name;
      await recordOpsAudit(db, actor.name, "update", "users", id, label);
      return reply(result);
    }
    if (kind === "tickets") {
      requirePrivateAccess(actor);
      const updated = await updateOpsSupportStatus(id, data.status);
      await recordOpsAudit(db, actor.name, updated.status, "tickets", updated.id, updated.subject);
      return reply({ ticket: updated });
    }
    if (kind === "hosts") {
      const result = await saveOpsHost(data, id);
      await recordOpsAudit(db, actor.name, "update", "hosts", result.host.id, result.host.name);
      return reply(result);
    }
    return reply({ error: "این مسیر پیدا نشد." }, 404);
  } catch (error) {
    return handleKnownError(error);
  } finally {
    await discardEventRequest(req, 50_000);
  }
});

export const DELETE = (req: Request, ctx: Context) => boundary(async () => {
  const path = (await ctx.params).path?.join("/") ?? "";
  try {
    const actor = await requireWriteActor(req);
    requireSiteManager(actor);
    const db = database();
    const match = /^api\/live\/([^/]+)\/([^/]+)$/.exec(path);
    if (!match) return reply({ error: "این مسیر پیدا نشد." }, 404);
    const [, kind, rawId] = match;
    const id = decodeURIComponent(rawId);

    if (kind === "events") {
      const data = await readOpsJson(req, 4_000);
      const result = await deleteOpsEvent(id, data.revision);
      await recordOpsAudit(db, actor.name, "delete", "events", id, result.title);
      return reply(result);
    }
    if (kind === "categories") {
      const result = await deleteOpsCategory(id);
      await recordOpsAudit(db, actor.name, "delete", "categories", id, result.label);
      return reply(result);
    }
    if (kind === "content") {
      const data = await readOpsJson(req, 4_000);
      const result = await deleteOpsJournalPost(id, Number(data.version));
      await recordOpsAudit(db, actor.name, "delete", "content", id, String(data.title ?? id));
      return reply(result);
    }
    return reply({ error: "این مسیر پیدا نشد." }, 404);
  } catch (error) {
    return handleKnownError(error);
  } finally {
    await discardEventRequest(req, 4_000);
  }
});
