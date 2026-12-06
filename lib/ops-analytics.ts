import { timingSafeEqual } from "node:crypto";
import { config, database } from "@/db";
import { channels, dayKey } from "@/ops-dashboard/public/model.js";
import { insertTracking } from "@/ops-dashboard/server/tracking.js";

const cookieName = "hg_analytics";
const cookieAge = 30 * 86400;
const identifier = /^[a-zA-Z0-9._:-]{1,120}$/;
const visitNames = new Set(["landing_view", "journal_view", "discovery_view", "search_submitted", "search_no_results"]);
const eventNames = new Set(["event_view", "map_pin_opened", "event_saved", "directions_clicked", "booking_started"]);
type Channel = keyof typeof channels;
type Visit = { visitorId: string; channel: Channel; cookie?: string };
type BrowserEvent = { name: string; eventKey?: string; channel: Channel };

export function analyticsToken() {
  const token = config().OPS_ANALYTICS_INGEST_TOKEN;
  return token && token.length >= 32 ? token : null;
}

export function analyticsOptOut(req: Request) {
  return req.headers.get("dnt") === "1" || req.headers.get("sec-gpc") === "1" ||
    /bot\b|crawler|spider|headlesschrome|preview/i.test(req.headers.get("user-agent") ?? "");
}

async function sign(secret: string, value: string) {
  const encode = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encode.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encode.encode(value));
  return Buffer.from(signature).toString("hex");
}

export async function analyticsRateKey(req: Request, secret: string) {
  const ip = req.headers.get("cf-connecting-ip") ?? "local";
  return "ops-collect:" + await sign(secret, "rate:" + ip);
}

function isChannel(value: unknown): value is Channel {
  return typeof value === "string" && Object.hasOwn(channels, value);
}

async function existingVisit(req: Request, secret: string): Promise<Visit | null> {
  const value = req.headers.get("cookie")?.split(";").map(part => part.trim())
    .find(part => part.startsWith(cookieName + "="))?.slice(cookieName.length + 1);
  const parsed = value && /^([0-9a-f-]{36})\.([a-z]+)\.(\d{10})\.([0-9a-f]{64})$/.exec(value);
  if (!parsed) return null;
  const [, visitorId, channel, expires, signature] = parsed;
  if (!isChannel(channel) || Number(expires) <= Math.floor(Date.now() / 1000)) return null;
  const expected = await sign(secret, `visit:${visitorId}.${channel}.${expires}`);
  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(signature, "hex")) ? { visitorId, channel } : null;
}

async function newVisit(req: Request, secret: string, channel: Channel): Promise<Visit> {
  const visitorId = crypto.randomUUID();
  const expires = Math.floor(Date.now() / 1000) + cookieAge;
  const value = `${visitorId}.${channel}.${expires}`;
  const signature = await sign(secret, "visit:" + value);
  // Both production properties post to the event host. Keep the cookie confined to that host.
  const secure = new URL(req.url).protocol === "https:" || config().APP_ORIGIN?.startsWith("https://");
  const cookie = `${cookieName}=${value}.${signature}; Path=/; Max-Age=${cookieAge}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
  return { visitorId, channel, cookie };
}

export function parseAnalyticsEvents(value: unknown): BrowserEvent[] | null {
  if (!Array.isArray(value) || !value.length || value.length > 10) return null;
  const result: BrowserEvent[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const { name, event_key: eventKey, channel } = item as Record<string, unknown>;
    if (typeof name !== "string" || (!visitNames.has(name) && !eventNames.has(name))) return null;
    if (eventNames.has(name) && (typeof eventKey !== "string" || !identifier.test(eventKey))) return null;
    result.push({ name, eventKey: eventNames.has(name) ? eventKey as string : undefined, channel: isChannel(channel) ? channel : "direct" });
  }
  return result;
}

function trackingRow(visit: Visit, name: string, key: string, eventId: string) {
  const occurred = new Date();
  const happened_at = occurred.toISOString();
  return { event_id: eventId, visitor_id: visit.visitorId, name, day: dayKey(occurred),
    happened_at, channel: visit.channel, event_key: key, detail: "" };
}

export async function collectAnalytics(req: Request, secret: string, events: BrowserEvent[]) {
  const db = database();
  const ids = [...new Set(events.flatMap(event => event.eventKey ? [event.eventKey] : []))];
  const valid = ids.length ? new Set((await db.prepare(
    "SELECT id FROM events WHERE published=1 AND sample=0 AND id IN (SELECT value FROM json_each(?))",
  ).bind(JSON.stringify(ids)).all<{ id: string }>()).results.map(event => event.id)) : new Set<string>();
  const accepted = events.filter(event => !event.eventKey || valid.has(event.eventKey));
  if (!accepted.length) return;
  const visit = await existingVisit(req, secret) ?? await newVisit(req, secret, accepted[0].channel);
  await insertTracking(db, accepted.map(event => trackingRow(visit, event.name, event.eventKey ?? "", crypto.randomUUID())));
  return visit.cookie;
}

export async function recordOpsConversion(
  req: Request,
  name: "account_created" | "booking_confirmed",
  dedupKey: string,
  eventKey = "",
) {
  try {
    const secret = analyticsToken();
    if (!secret || analyticsOptOut(req)) return;
    const visit = await existingVisit(req, secret);
    if (!visit) return;
    const eventId = await sign(secret, `conversion:${name}:${dedupKey}`);
    await insertTracking(database(), [trackingRow(visit, name, eventKey, eventId)]);
  } catch {
    // Analytics may fail independently of account creation or a verified payment.
    console.warn("Unable to record an operations analytics conversion.");
  }
}
