import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import fs from "node:fs";
import { termsAcceptance } from "./legal-fixtures.mjs";

export async function testOpsDashboard({ db, base, request, check, status, hostCookie, adminCookie, cookie, ingestToken, otpSecret, opsPhone }) {
  const ops = "/fast/ops";
  const statePath = ops + "/api/state";
  const recordPath = ops + "/api/record";
  const redirected = await request(ops, undefined, "GET", { cookie: "" });
  check(redirected.status === 303 && redirected.headers.get("location") === "/admin/login?next=%2Ffast%2Fops", "The operations dashboard redirects guests to the existing administrator sign-in");
  status(await request(statePath, undefined, "GET", {
    cookie: hostCookie,
    headers: { "oai-authenticated-user-id": "untrusted", "oai-authenticated-user-full-name": "Workspace Owner" },
  }), 401, "Host accounts and spoofed identity headers cannot read the operations workspace");
  status(await request(ops + "/app.js", undefined, "GET", { cookie: "" }), 401, "Dashboard assets also require authorized access");
  status(await request(recordPath, {}, "POST", { origin: "https://other.example.test" }), 403, "Ops workspace changes require the same origin");

  const html = await request(ops);
  const document = status(html, 200, "Authenticated dashboard document loads");
  check(/dir="rtl"/.test(document.text) && document.text.includes(ops + "/app.js") && html.headers.get("cache-control") === "no-store", "Dashboard HTML uses the asset subpath and remains private");
  check(html.headers.get("content-security-policy").includes("frame-ancestors 'none'"), "Dashboard cannot be embedded by other sites");
  const script = await request(ops + "/app.js");
  check(script.status === 200 && script.headers.get("content-type").startsWith("text/javascript") && script.data.text.includes("from './model.js'"), "Dashboard ES module is served with a JavaScript media type");
  const font = await fetch(base + ops + "/assets/darbareh.woff2", { headers: { Cookie: cookie }, signal: AbortSignal.timeout(10000) });
  check(font.ok && font.headers.get("content-type") === "font/woff2", "Dashboard binary assets are packaged with the app");
  assert.deepEqual(Buffer.from(await font.arrayBuffer()), fs.readFileSync("ops-dashboard/public/assets/darbareh.woff2"));

  const initial = status(await request(statePath), 200, "Reads the operations workspace and live event totals");
  check(initial.state.settings.source === "imported" && initial.state.events.length === 0 && initial.state.users.length === 0, "Production dashboard starts an empty workspace with imported analytics");
  check(initial.siteEvents.total === db.prepare("SELECT COUNT(*) total FROM events").get().total, "Dashboard reads live event totals from the site");
  check(initial.categories.includes("ورزشی"), "The operations form uses the site's category list");
  const adminOptions = { cookie: adminCookie };
  status(await request(ops, undefined, "GET", adminOptions), 200, "An existing site-admin session opens the dashboard");
  const adminState = status(await request(statePath, undefined, "GET", adminOptions), 200, "The dashboard accepts the same cookie as the site admin");
  check(adminState.actor.signIn === "account" && adminState.actor.name === "آزمایش 99", "The existing account identifies the dashboard actor");
  status(await request("/api/fast/wallet", undefined, "GET", adminOptions), 401, "Sharing dashboard sign-in does not grant wallet administration");

  const challengeId = randomUUID();
  const code = "735941";
  const otpHash = createHmac("sha256", otpSecret).update(`${challengeId}:${opsPhone}:${code}`).digest("hex");
  db.prepare("INSERT INTO challenges(id,phone,hash,expires_at) VALUES(?,?,?,?)").run(challengeId, opsPhone, otpHash, Date.now() + 300000);
  const login = await request("/api/auth/verify", { ...termsAcceptance, challengeId, code }, "POST", { cookie: "" });
  const { user: opsUser } = status(login, 200, "An explicitly authorized dashboard user signs in with the standard OTP");
  check(opsUser.canAccessOps && !opsUser.isAdmin, "A dashboard-specific grant does not change the site's admin role");
  check(login.headers.get("set-cookie").startsWith("hg_session="), "OTP grants the same site account session");
  const opsOptions = { cookie: login.headers.get("set-cookie").split(";")[0] };
  status(await request(ops + "/app.js", undefined, "GET", opsOptions), 200, "Dashboard modules accept an authorized account session");
  status(await request("/api/admin/content", undefined, "GET", opsOptions), 403, "A dashboard-only account cannot administer site content");
  status(await request("/api/fast/wallet", undefined, "GET", opsOptions), 401, "A dashboard-only account cannot administer the wallet");
  const venue = { id: "ops-venue", title: "محل آزمون پنل", status: "active" };
  status(await request(recordPath, { kind: "venues", record: venue, revision: initial.revision }, "POST", {
    ...opsOptions, origin: "https://other.example.test",
  }), 403, "Shared sign-in preserves write origin checks");
  const afterVenue = status(await request(recordPath, { kind: "venues", record: venue, revision: initial.revision }, "POST", opsOptions), 200, "The dashboard-only account can make dashboard changes");
  check(afterVenue.state.audit[0].actor === opsUser.name, "Shared account writes are attributed to the signed-in person");
  status(await request("/api/auth/logout", undefined, "POST", opsOptions), 200, "Signing out of the site account revokes dashboard access");
  status(await request(statePath, undefined, "GET", opsOptions), 401, "The revoked account cookie cannot read the dashboard");
  const event = { id: "ops-event", title: "رویداد آزمون پنل", category: "ورزشی", status: "draft", date: initial.today };
  const draft = status(await request(recordPath, { kind: "events", record: event, revision: afterVenue.revision }), 200, "A workspace event can be saved as a draft");
  status(await request(recordPath, { kind: "events", record: event, revision: afterVenue.revision }), 409, "Stale workspace revisions cannot overwrite changes");
  const published = status(await request(recordPath, {
    kind: "events", revision: draft.revision, record: { ...event, status: "published", venueId: venue.id, address: "نشانی آزمون" },
  }), 200, "Workspace catalog publication accepts a valid event");
  check(published.state.audit[0].action === "published" && !db.prepare("SELECT id FROM events WHERE id=?").get(event.id), "Workspace publishing records an audit and keeps public events separate");
  const catalog = status(await request(ops + "/api/catalog"), 200, "Workspace catalog export responds");
  check(catalog.events.some(item => item.id === event.id) && !("users" in catalog) && !("tickets" in catalog), "Catalog export includes published items and excludes private support data");

  const hits = ["landing_view", "discovery_view", "event_view", "event_saved"].map((name, i) => ({
    event_id: "ops-hit-" + i, visitor_id: "ops-visitor", name, channel: "direct",
    happened_at: new Date(Date.now() - (4 - i) * 5000).toISOString(),
  }));
  status(await request(ops + "/api/ingest", { events: hits }), 401, "Service ingestion requires the independent configured token");
  const imported = status(await request(ops + "/api/import", { events: hits }), 200, "Operations analytics file import accepts tracking events");
  assert.deepEqual(imported, { inserted: 4, ignored: 0, duplicates: 0 });
  const duplicate = status(await request(ops + "/api/ingest", { events: hits }, "POST", {
    cookie: "", authorization: "Bearer " + ingestToken,
  }), 200, "Configured service token authenticates analytics ingestion");
  assert.deepEqual(duplicate, { inserted: 0, ignored: 0, duplicates: 4 });
  const analytics = status(await request(ops + "/api/analytics?days=7"), 200, "Dashboard analytics query responds");
  check(analytics.coverage.count === 4 && analytics.metrics.funnel.every(value => value === 1), "Imported events are deduplicated and build an ordered funnel");
}
