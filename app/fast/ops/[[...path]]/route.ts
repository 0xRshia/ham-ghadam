import { timingSafeEqual } from "node:crypto";
import { database } from "@/db";
import { listEventCategories } from "@/lib/event-categories";
import { discardEventRequest } from "@/lib/event-media";
import { fastCredentials, fastSession } from "@/lib/fast-auth";
import { analyticsToken } from "@/lib/ops-analytics";
import { readOpsJson } from "@/lib/ops-request";
import { ApiError, boundary, currentUser, hash, json, rateLimit, sameOrigin } from "@/lib/server";
import { dayKey } from "@/ops-dashboard/public/model.js";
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
type OpsActor = { name: string; signIn: "account" | "fast"; writeLimitKey: string };
const loginRequired = "برای ادامه وارد حساب مجاز پنل شوید.";

async function opsActor(req: Request): Promise<OpsActor | null> {
  const user = await currentUser(req);
  if (user?.canAccessOps) {
    return { name: user.name.trim() || "مدیر هم‌قدم", signIn: "account", writeLimitKey: `ops-write:${user.id}` };
  }
  const credentials = fastCredentials();
  if (!credentials) return null;
  const session = await fastSession(req.headers.get("cookie"));
  return session ? { name: credentials.username, signIn: "fast", writeLimitKey: `fast-write:${session.hash}` } : null;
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
    db.prepare("SELECT COUNT(*) total, COUNT(CASE WHEN published = 1 THEN 1 END) published FROM events")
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
  switch (path) {
    case "api/state": return state(actor);
    case "api/analytics": return analytics(req);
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
