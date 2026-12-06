import { faContent } from "@/locales/domain-fa";
import { database, config } from "@/db";
import { digits, type User } from "@/lib/types";
import { temporaryAccount } from "@/lib/temporary-login";
import { TERMS_VERSION } from "@/lib/legal-versions";
export function requireTermsAcceptance(data: Record<string, unknown>) {
  if (data.acceptTerms !== true || data.termsVersion !== TERMS_VERSION)
    throw new ApiError(400, "برای ادامه، شرایط و مقررات استفاده از هم‌قدم را مطالعه و تأیید کنید.");
  return TERMS_VERSION;
}
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    // Extra response fields and headers clients need to recover, e.g. a resend deadline.
    public details: Record<string, unknown> = {},
    public headers: Record<string, string> = {},
  ) {
    super(message);
  }
}
export function json(
  data: unknown,
  status = 200,
  headers: Record<string, string> = {},
) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}
export async function boundary(work: () => Promise<Response>, failure?: { operation: string; message: string }) {
  try {
    return await work();
  } catch (e) {
    if (e instanceof ApiError) return json({ ...e.details, error: e.message }, e.status, e.headers);
    if (failure) {
      const reference = crypto.randomUUID();
      console.error("Request failed", { operation: failure.operation, reference, error: e });
      return json({ error: `${failure.message} شناسهٔ پیگیری: ${reference}` }, 503);
    }
    console.error("Request failed", e instanceof Error ? e.name : "Unknown");
    return json(
      { error: faContent.serviceUnavailable },
      503,
    );
  }
}
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const expected = new URL(req.url).origin;
  if (origin !== expected && origin !== config().APP_ORIGIN)
    throw new ApiError(403, faContent.invalidRequestReload);
  if (!origin) throw new ApiError(403, faContent.invalidRequest);
}
export async function body(req: Request, maxBytes = 16000) {
  if (Number(req.headers.get("content-length") ?? 0) > maxBytes)
    throw new ApiError(413, faContent.enteredTextTooLong);
  const text = await req.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes)
    throw new ApiError(413, faContent.enteredTextTooLong);
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== "object" || Array.isArray(value))
      throw new Error("Invalid JSON object");
    return value;
  } catch {
    throw new ApiError(400, faContent.invalidRequestInformation);
  }
}
export function phoneNumber(value: unknown) {
  if (typeof value !== "string")
    throw new ApiError(400, faContent.phoneRequired);
  let p = digits(value).replace(/[\s-]/g, "");
  if (p.startsWith("+98")) p = "0" + p.slice(3);
  else if (p.startsWith("0098")) p = "0" + p.slice(4);
  if (!/^09\d{9}$/.test(p))
    throw new ApiError(400, faContent.phoneFormat);
  return p;
}
export function randomToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}
export async function hash(value: string) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
}
export async function otpHash(id: string, phone: string, code: string) {
  const secret = config().OTP_SECRET;
  if (!secret || secret.length < 32)
    throw new ApiError(
      503,
      faContent.smsUnavailable,
    );
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return Array.from(
    new Uint8Array(
      await crypto.subtle.sign(
        "HMAC",
        key,
        new TextEncoder().encode(`${id}:${phone}:${code}`),
      ),
    ),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
}
export function isHost(phone: string) {
  // TODO(PRODUCTION): REMOVE_TEMP_LOGIN — temporary roles must also apply to session lookups.
  const temporary = temporaryAccount(phone);
  if (temporary) return temporary.isHost;
  return (config().HOST_PHONES ?? "")
    .split(",")
    .map((x) => x.trim())
    .includes(phone);
}
function phoneAllowed(numbers: string | undefined, phone: string) {
  return (numbers ?? "").split(",").some((value) => {
    try { return phoneNumber(value.trim()) === phone; }
    catch { return false; }
  });
}

export function isAdmin(phone: string) {
  return phoneAllowed(config().ADMIN_PHONES, phone);
}

function accountRoles(phone: string) {
  const admin = isAdmin(phone);
  return {
    isHost: isHost(phone),
    isAdmin: admin,
    canAccessOps: admin || phoneAllowed(config().OPS_ADMIN_PHONES, phone),
  };
}

export async function requireAdmin(req: Request) {
  const user = await requireUser(req);
  if (!user.isAdmin) throw new ApiError(403, faContent.adminAccessInactive);
  return user;
}
export async function requestSessionHash(req: Request): Promise<string | null> {
  const token = req.headers
    .get("cookie")
    ?.split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith("hg_session="))
    ?.slice(11);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return hash(token);
}
export async function currentUser(req: Request): Promise<User | null> {
  const sessionHash = await requestSessionHash(req);
  if (!sessionHash) return null;
  const user = await database()
    .prepare(
      "SELECT u.id,u.phone,u.name FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=? AND s.expires_at>?",
    )
    .bind(sessionHash, Date.now())
    .first<{ id: string; phone: string; name: string }>();
  return user ? { ...user, ...accountRoles(user.phone) } : null;
}
export async function requireUser(req: Request, host = false) {
  const user = await currentUser(req);
  if (!user) throw new ApiError(401, faContent.loginRequired);
  if (host && !user.isHost)
    throw new ApiError(403, faContent.hostUnverified);
  return user;
}
export function sessionCookie(req: Request, token: string, age: number) {
  return `hg_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${age}${new URL(req.url).protocol === "https:" ? "; Secure" : ""}`;
}
export async function createSession(
  req: Request,
  phone: string,
  suppliedName: unknown,
  termsVersion: string,
  defaultName = "",
) {
  if (termsVersion !== TERMS_VERSION) throw new ApiError(400, "نسخه شرایط استفاده تغییر کرده است. صفحه را تازه کنید.");
  const db = database();
  const token = randomToken();
  const newUserId = crypto.randomUUID();
  const now = Date.now();
  const age = 30 * 86400;
  const name =
    (typeof suppliedName === "string" ? suppliedName.trim().slice(0, 80) : "") ||
    defaultName;
  await db.batch([
    db
      .prepare(
        "INSERT INTO users(id,phone,name,created_at) VALUES(?,?,?,?) ON CONFLICT(phone) DO UPDATE SET name=CASE WHEN users.name='' THEN excluded.name ELSE users.name END",
      )
      .bind(newUserId, phone, name, now),
    db.prepare("INSERT INTO user_terms_acceptances(user_id,version,accepted_at) SELECT id,?,? FROM users WHERE phone=? ON CONFLICT(user_id,version) DO NOTHING")
      .bind(termsVersion, now, phone),
    db
      .prepare(
        "INSERT INTO sessions(hash,user_id,expires_at) SELECT ?,id,? FROM users WHERE phone=?",
      )
      .bind(await hash(token), now + age * 1000, phone),
  ]);
  const user = await db
    .prepare("SELECT id,phone,name FROM users WHERE phone=?")
    .bind(phone)
    .first<Pick<User, "id" | "phone" | "name">>();
  if (!user) throw new Error("Session user unavailable");
  const roles = accountRoles(phone);
  if (user.id === newUserId && !roles.canAccessOps && !temporaryAccount(phone)) {
    try {
      const { recordOpsConversion } = await import("@/lib/ops-analytics");
      await recordOpsConversion(req, "account_created", user.id);
    } catch {
      // The account and session are already committed. Analytics is best effort.
    }
  }
  return json({ user: { ...user, ...roles } }, 200, {
    "Set-Cookie": sessionCookie(req, token, age),
  });
}
export async function rateLimit(key: string, max: number, cooldown = 0) {
  const now = Date.now();
  const result = await database()
    .prepare(
      `INSERT INTO rate_limits(key,count,resets_at,last_at) VALUES(?1,1,?2,?3) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN resets_at<=?3 THEN 1 ELSE count+1 END,resets_at=CASE WHEN resets_at<=?3 THEN ?2 ELSE resets_at END,last_at=?3 WHERE (resets_at<=?3 OR count<?4) AND last_at<=?5 RETURNING key`,
    )
    .bind(key, now + 3600000, now, max, now - cooldown)
    .first();
  if (!result)
    throw new ApiError(
      429,
      faContent.rateLimit,
    );
}
export const OTP_RESEND_COOLDOWN_MS = 120_000;
const OTP_PHONE_HOURLY_LIMIT = 5;
const otpPhoneKey = (phone: string) => "otp-phone:" + phone;
/**
 * Atomically reserves the next SMS code for a phone: at most one send per
 * cooldown and OTP_PHONE_HOURLY_LIMIT per hour. Returns the claim time, which
 * is the authoritative start of the resend cooldown. A rejection carries the
 * server's resendAt so clients can show the exact remaining wait.
 */
export async function claimOtpSend(phone: string) {
  const key = otpPhoneKey(phone);
  const now = Date.now();
  const db = database();
  const claimed = await db
    .prepare(
      `INSERT INTO rate_limits(key,count,resets_at,last_at) VALUES(?1,1,?2,?3) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN resets_at<=?3 THEN 1 ELSE count+1 END,resets_at=CASE WHEN resets_at<=?3 THEN ?2 ELSE resets_at END,last_at=?3 WHERE (resets_at<=?3 OR count<?4) AND last_at<=?5 RETURNING key`,
    )
    .bind(key, now + 3600000, now, OTP_PHONE_HOURLY_LIMIT, now - OTP_RESEND_COOLDOWN_MS)
    .first();
  if (claimed) return now;
  const limit = await db
    .prepare("SELECT count,resets_at,last_at FROM rate_limits WHERE key=?")
    .bind(key)
    .first<{ count: number; resets_at: number; last_at: number }>();
  const cooldownEndsAt = (limit?.last_at ?? 0) + OTP_RESEND_COOLDOWN_MS;
  const quotaEndsAt = limit && limit.resets_at > now && limit.count >= OTP_PHONE_HOURLY_LIMIT ? limit.resets_at : 0;
  const resendAt = Math.max(cooldownEndsAt, quotaEndsAt, now);
  const resendAfter = Math.ceil((resendAt - now) / 1000);
  throw new ApiError(
    429,
    quotaEndsAt > cooldownEndsAt ? faContent.rateLimit : faContent.otpResendCooldown,
    { resendAt, resendAfter, serverNow: now },
    { "Retry-After": String(resendAfter) },
  );
}
/** Lets the user retry at once when the claimed SMS was not delivered. */
export async function releaseOtpSend(phone: string, claimedAt: number, providerRejected: boolean) {
  await database()
    .prepare("UPDATE rate_limits SET last_at=0,count=MAX(0,count-?) WHERE key=? AND last_at=?")
    .bind(providerRejected ? 1 : 0, otpPhoneKey(phone), claimedAt)
    .run();
}
export function smsReady() {
  const c = config();
  return !!(
    c.IDEKAVAN_API_KEY &&
    c.IDEKAVAN_SENDER &&
    c.OTP_SECRET &&
    c.OTP_SECRET.length >= 32
  );
}
export function paymentReady() {
  const c = config();
  return !!(c.ZARINPAL_MERCHANT_ID && c.APP_ORIGIN?.startsWith("https://"));
}
export function skipPayDevEnabled() {
  return config().SKIP_PAY_DEV === "true";
}
