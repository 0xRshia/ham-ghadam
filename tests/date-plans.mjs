import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { nodeSourceModules } from "./node-source-module.mjs";
import catalog from "../public/data/venues.json" with { type: "json" };

const directory = mkdtempSync(join(tmpdir(), "hm-date-plans-"));
const origin = "http://127.0.0.1:5196";
process.env.DATABASE_PATH = join(directory, "events.sqlite");
process.env.APP_ORIGIN = origin;
process.env.SEED_SAMPLE_EVENTS = "false";
process.env.HOST_PHONES = "09990000000";
process.env.OPS_ADMIN_PHONES = "09990000002";
process.env.ADMIN_PHONES = "09990000003";
const load = nodeSourceModules(directory);
const now = Date.now(), day = 86400000;
try {
  for (let i = 0; i < 2; i++) execFileSync(process.execPath, ["scripts/migrate-node.mjs"]);
  const db = new DatabaseSync(process.env.DATABASE_PATH);
  const sessions = {};
  for (const [i, id] of ["host", "guest", "other", "admin"].entries()) {
    const token = randomBytes(32).toString("hex");
    db.prepare("INSERT INTO users(id,name,phone,created_at) VALUES(?,?,?,?)").run(id, id, `0999000000${i}`, now);
    db.prepare("INSERT INTO sessions(hash,user_id,expires_at) VALUES(?,?,?)").run(createHash("sha256").update(token).digest("hex"), id, now + day);
    sessions[id] = `hg_session=${token}`;
  }
  db.prepare(`INSERT INTO events(id,title,description,category,venue,address,city,price,published,sample,starts_at,ends_at)
    VALUES('event','گفتگو','','books','باغ','تهران','تهران',0,1,0,?,?)`).run(now + day * 3, now + day * 4);
  const [venues, reviews, lists, plans, joinPlan, detail, dates, { showReminder }, { loginDestination }] = await Promise.all([
    "app/api/venues/route.ts", "app/api/venues/[id]/reviews/route.ts", "app/api/venue-lists/route.ts",
    "app/api/date-plans/route.ts", "app/api/date-plans/join/route.ts", "app/api/date-plans/[id]/route.ts",
    "lib/persian-date.ts", "lib/date-plans.ts", "lib/login-destination.ts",
  ].map(load));
  async function call(route, method, user, data, status = 200, id = "", query = "", from = origin) {
    const response = await route[method](new Request(origin + "/api/" + query, {
      method, headers: { origin: from, cookie: sessions[user] ?? "", "content-type": "application/json" },
      body: JSON.stringify(data),
    }), { params: Promise.resolve({ id }) });
    const result = await response.json();
    assert.equal(response.status, status, `${method} ${id} as ${user} ${JSON.stringify(result).slice(0, 200)}`);
    return result;
  }
  const place = { kind: "restaurant", name: "باغ", address: "تهران", cuisine: "iranian", averagePrice: 120000, tags: ["سنتی"],
    menuUrl: "https://example.org/menu", rating: 5, comment: "آرام" };
  await call(venues, "POST", null, place, 401);
  for (const user of ["guest", "host", "other"]) await call(venues, "POST", user, { ...place, isAdmin: true }, 403);
  await call(venues, "POST", "admin", place, 403, "", "", "https://other.invalid");
  assert.deepEqual((await call(venues, "GET")).additions, []);
  for (const invalid of [{ lat: 1 }, { rating: 5.5 }, { averagePrice: -1 }, { menuUrl: "javascript:alert(0)" }, { name: "" }])
    await call(venues, "POST", "admin", { ...place, ...invalid }, 400);
  const venueId = (await call(venues, "POST", "admin", place, 201)).id;
  assert.equal(db.prepare("SELECT creator_id FROM community_venues WHERE id=?").get(venueId).creator_id, "admin");
  await call(reviews, "PUT", null, { rating: 5, comment: "خوب" }, 401, venueId);
  for (const invalid of [{ rating: 0 }, { rating: 6 }, { rating: 2.5 }, { comment: "  " }])
    await call(reviews, "PUT", "guest", invalid, 400, venueId);
  await call(reviews, "PUT", "guest", { rating: 1 }, 200, venueId);
  await call(reviews, "PUT", "guest", { rating: 3, comment: "دنج" }, 200, venueId);
  await call(reviews, "PUT", "other", { comment: "خوب" }, 200, venueId);
  await call(reviews, "PUT", "guest", { rating: 3 }, 404, "missing");
  const imported = catalog.venues[0].id;
  await call(reviews, "PUT", "host", { rating: 4 }, 200, imported);
  const updates = await call(venues, "GET");
  assert.deepEqual(updates.scores[venueId], { score: 4, votes: 2 });
  assert.equal(updates.additions.length, 1);
  assert.equal(updates.additions[0].averagePrice, place.averagePrice);
  const read = await call(reviews, "GET", "guest", undefined, 200, venueId);
  assert.equal(read.reviews.length, 3);
  assert.deepEqual(read.mine, { rating: 3, comment: "دنج" });
  const publicReviews = await call(reviews, "GET", null, undefined, 200, venueId);
  assert.equal(publicReviews.mine, null);
  assert.ok(publicReviews.reviews.some(review => review.rating === 3 && review.comment === "دنج"));
  assert(!JSON.stringify(read).includes("0999"));
  const list = await call(lists, "POST", "host", { name: "عصر", venueId }, 201);
  await call(lists, "POST", "host", { name: "عصر" }, 409);
  await call(lists, "PATCH", "guest", { ...list, venueId, action: "remove" }, 404);
  assert.deepEqual((await call(lists, "GET", "guest")).lists, []);
  await call(lists, "PATCH", "host", { ...list, venueId: imported, action: "add" });
  assert.equal((await call(lists, "GET", "host")).lists[0].venueIds.length, 2);
  await call(lists, "PATCH", "host", { ...list, action: "delete" });
  assert.equal(db.prepare("SELECT COUNT(*) n FROM venue_list_items").get().n, 0);

  const draft = { name: "جمعه", description: "با هم", date: dates.persianInput(now + day), time: "۱۹:۲۰", banner: "evening",
    stops: [{ kind: "venue", id: venueId, name: "spoof" }, { kind: "event", id: "event" }, { kind: "activity", name: "پیاده‌روی" }] };
  for (const invalid of [{ date: "1400/01/01" }, { time: "24:00" }, { banner: "unknown" }, { date: "1406/07/31" }, { stops: [{ kind: "event", id: "private" }] }])
    await call(plans, "POST", "host", { ...draft, ...invalid }, 400);
  const { id } = await call(plans, "POST", "host", draft, 201);
  const get = (user, status) => call(detail, "GET", user, undefined, status, id);
  const respond = (user, action, status) => call(detail, "PATCH", user, { action }, status, id);
  const next = async user => (await call(plans, "GET", user, undefined, 200, "", "?next=1")).plans;
  await get(null, 401);
  await get("guest", 404);
  await respond("other", "accepted", 409);
  const host = await get("host");
  assert.equal(host.stops[0].name, place.name);
  assert.equal(host.stops[1].name, "گفتگو");
  assert.equal(host.startsAt, dates.parsePersianDate(draft.date, draft.time));
  const invite = { token: host.inviteToken };
  await call(joinPlan, "POST", null, invite, 401);
  await call(joinPlan, "POST", "guest", { token: id }, 404);
  await call(joinPlan, "POST", "guest", invite);
  assert.equal((await get("guest")).status, "invited");
  assert.deepEqual(await next("guest"), []);
  await respond("guest", "cancel", 404);
  await respond("guest", "declined");
  await call(joinPlan, "POST", "guest", invite);
  assert.equal((await get("guest")).status, "declined");
  await respond("guest", "accepted");
  await call(joinPlan, "POST", "other", invite);
  const other = await get("other");
  assert.deepEqual(other.attendees, ["guest"]);
  assert(!JSON.stringify(other).includes(invite.token));
  const [plan] = await next("guest");
  assert.equal(showReminder(plan, plan.startsAt - day - 1), false);
  assert.equal(showReminder(plan, plan.startsAt - day), true);
  assert.equal(showReminder(plan, plan.startsAt), false);
  await respond("guest", "declined");
  assert.deepEqual((await get("host")).attendees, []);
  assert.deepEqual(await next("guest"), []);
  await respond("guest", "accepted");
  await respond("host", "cancel");
  assert.deepEqual(await next("guest"), []);
  assert.deepEqual(await next("host"), []);
  await respond("other", "accepted", 409);
  assert((await get("guest")).cancelledAt);
  assert.equal(loginDestination("/date-night/invite", true), "/date-night/invite");
  assert.equal(loginDestination("/date-night/invite?next=//invalid"), "/account");
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  db.close();
  console.log("PASS venue creation, scores, lists, Jalali dates, invitation privacy, attendance, cancellation and 24-hour boundaries");
} finally { rmSync(directory, { recursive: true, force: true }); }
