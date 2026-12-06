import { config } from "@/db";
import { discardEventRequest } from "@/lib/event-media";
import { analyticsOptOut, analyticsRateKey, analyticsToken, collectAnalytics, parseAnalyticsEvents } from "@/lib/ops-analytics";
import { readOpsJson } from "@/lib/ops-request";
import { ApiError, currentUser, rateLimit } from "@/lib/server";

const maxBytes = 4096;
const landingOrigins: Record<string, string> = {
  "https://web.hmghadam.app": "https://hmghadam.app",
  "https://stage.hmghadam.app": "https://blog-stage.hmghadam.app",
};

function collectorOrigin(req: Request) {
  const app = config().APP_ORIGIN?.replace(/\/$/, "") || new URL(req.url).origin;
  const origin = req.headers.get("origin");
  return origin && (origin === app || origin === landingOrigins[app]) ? origin : null;
}

function response(status: number, origin: string | null, cookie?: string) {
  const headers = new Headers({ "Cache-Control": "no-store", Vary: "Origin" });
  if (origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set("Access-Control-Allow-Methods", "POST");
    headers.set("Access-Control-Allow-Headers", "Content-Type");
  }
  if (cookie) headers.set("Set-Cookie", cookie);
  return new Response(null, { status, headers });
}

export function OPTIONS(req: Request) {
  const origin = collectorOrigin(req);
  return response(origin ? 204 : 403, origin);
}

export async function POST(req: Request) {
  const origin = collectorOrigin(req);
  try {
    if (!origin) return response(403, null);
    const secret = analyticsToken();
    if (!secret || analyticsOptOut(req)) return response(204, origin);
    const events = parseAnalyticsEvents((await readOpsJson(req, maxBytes)).events);
    if (!events) return response(400, origin);
    const user = await currentUser(req);
    if (user?.canAccessOps || user?.isAdmin) return response(204, origin);
    await rateLimit(await analyticsRateKey(req, secret), 360);
    const cookie = await collectAnalytics(req, secret, events);
    return response(204, origin, cookie);
  } catch (error) {
    if (error instanceof ApiError) return response(error.status, origin);
    console.warn("Unable to ingest operations browser analytics.");
    return response(503, origin);
  } finally {
    await discardEventRequest(req, maxBytes);
  }
}
