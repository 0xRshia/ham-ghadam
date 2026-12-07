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
  check(initial.siteEvents.total === db.prepare("SELECT COUNT(*) total FROM events WHERE sample=0").get().total, "Dashboard reads live event totals without sample data");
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
  const livePath = ops + "/api/live/";
  status(await request(livePath + "summary", undefined, "GET", { cookie: "" }), 401, "Live records require an Operations session");
  const summary = status(await request(livePath + "summary", undefined, "GET", opsOptions), 200, "Dashboard overview reads live source totals");
  assert.equal(summary.counts.events, initial.siteEvents.total);
  for (const kind of ["events", "hosts", "venues", "bookings", "payments", "categories", "pages", "scans", "visits"]) {
    const listing = status(await request(livePath + kind, undefined, "GET", opsOptions), 200, `The ${kind} section reads its live source`);
    assert.ok(Array.isArray(listing.rows) && Number.isInteger(listing.total) && listing.page === 1);
  }
  for (const kind of ["users", "tickets"]) {
    const scoped = status(await request(livePath + kind, undefined, "GET", opsOptions), 200, "Dashboard-only access allows aggregate private record totals");
    assert.equal(scoped.restricted, true);
    assert.deepEqual(scoped.rows, []);
    const full = status(await request(livePath + kind, undefined, "GET", adminOptions), 200, "Site admin access allows the corresponding live listing");
    assert.equal(full.restricted ?? false, false);
    assert.ok(full.rows.every(row => !Object.hasOwn(row, "phone") && !Object.hasOwn(row, "email") && !Object.hasOwn(row, "body")));
  }
  status(await request(livePath + "events", { title: "آزمون غیرمجاز" }, "POST", opsOptions), 403, "Dashboard-only account cannot create live site events");
  const firstUser = db.prepare("SELECT id FROM users LIMIT 1").get();
  status(await request(livePath + "users/" + firstUser.id, undefined, "GET", opsOptions), 403, "Dashboard-only account cannot read private user detail");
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

  const dayPath = ops + "/api/analytics/day?day=";
  status(await request(dayPath + initial.today, undefined, "GET", { cookie: "" }), 401, "Daily analytics requires an Operations session");
  status(await request(dayPath + "2026-02-30"), 400, "The daily report rejects invalid calendar dates");
  status(await request(dayPath + "2999-01-01"), 400, "The daily report rejects future dates");
  const saveInstagram = record => request(recordPath, { kind: "instagram", record, revision: published.revision });
  status(await saveInstagram({ bioLinkTaps: 92, from: initial.today }), 400, "An Instagram reporting period requires both dates");
  const instagram = status(await saveInstagram({ bioLinkTaps: 92 }), 200, "An undated Instagram Insights total can be saved");
  assert.deepEqual(instagram.state.instagramReport, { bioLinkTaps: 92, source: "manual" });
  const untracked = status(await request(dayPath + "2024-01-01"), 200, "A day before tracking has unknown browser traffic");
  assert.equal(untracked.browser, null);
  assert.equal(untracked.archived, null);
  assert.deepEqual(untracked.instagramReport, instagram.state.instagramReport);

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

  const collector = "/api/analytics";
  const report = (events, headers = {}, origin = base) => request(collector, { events }, "POST", { cookie: "", headers, origin });
  status(await report([{ name: "landing_view" }], {}, "https://other.example.test"), 403, "The live collector rejects outside origins");
  const preflight = await request(collector, undefined, "OPTIONS", { cookie: "" });
  check(preflight.status === 204 && preflight.headers.get("access-control-allow-origin") === base, "The collector permits credentialed requests from the site");
  status(await report([{ name: "account_created" }]), 400, "Browsers cannot report server-verified conversions");
  status(await report([{ name: "landing_view" }], { DNT: "1" }), 204, "The collector respects tracking opt-out");
  status(await report([{ name: "landing_view" }], { "Sec-GPC": "1" }), 204, "The collector respects global privacy control");
  status(await report([{ name: "landing_view" }], { Cookie: adminCookie }), 204, "The collector excludes signed-in site administrators");
  check(db.prepare("SELECT COUNT(*) count FROM ops_tracking_events").get().count === 4, "Rejected, opted-out and staff requests leave analytics unchanged");
  const landing = await report([{ name: "landing_view", channel: "instagram" }]);
  check(landing.status === 204 && landing.headers.get("set-cookie")?.includes("HttpOnly; SameSite=Lax"), "A real browser event receives a private visitor cookie");
  const visitorCookie = landing.headers.get("set-cookie").split(";")[0];
  const syntheticEvent = "ops-collector-published-event";
  db.prepare("INSERT INTO events(id,title,description,category,venue,address,city,price,published,sample) VALUES(?,?,?,?,?,?,?,?,?,?)")
    .run(syntheticEvent, "آزمون آمار", "", "art", "محل آزمون", "", "تهران", 0, 1, 0);
  try {
    const browsing = await report([
      { name: "discovery_view" }, { name: "event_view", event_key: syntheticEvent },
      { name: "event_saved", event_key: syntheticEvent },
      { name: "event_view", event_key: "unknown-event" },
      { name: "search_no_results", detail: "private text" },
    ], { Cookie: visitorCookie });
    check(browsing.status === 204 && !browsing.headers.has("set-cookie"), "The next browser page keeps the visitor session");
    const rows = db.prepare("SELECT channel,event_key,detail FROM ops_tracking_events WHERE visitor_id=? ORDER BY rowid")
      .all(visitorCookie.split("=")[1].split(".")[0]);
    check(rows.length === 5 && rows.every(hit => hit.channel === "instagram" && hit.detail === ""), "Live analytics preserves coarse attribution and drops unlisted events and search text");
    const live = status(await request(ops + "/api/analytics?days=7"), 200, "The dashboard reads live browser activity");
    check(live.coverage.count === 9 && live.metrics.funnel.every(value => value === 2), "Live events contribute to the complete dashboard funnel");
    status(await report([{ name: "journal_view", event_key: "a-private-path", detail: "private text" }], { Cookie: visitorCookie }), 204, "The collector accepts journal visits");
    const journal = db.prepare("SELECT event_key,detail FROM ops_tracking_events WHERE name='journal_view'").get();
    check(journal?.event_key === "" && journal.detail === "", "Journal visit telemetry keeps article paths and text out of analytics");
    const visits = status(await request(livePath + "visits"), 200, "The visit history includes production analytics actions grouped by day");
    assert.ok(visits.rows.some(row => row.meta?.includes("مجله ۱")));
    const day = status(await request(dayPath + initial.today), 200, "Daily website analytics keeps Instagram visitors and bio link taps separate");
    assert.equal(day.browser.instagramVisitors, 1);
    assert.ok(day.browser.views >= 4);
    assert.equal(day.instagramReport.bioLinkTaps, 92);

    // Live analytics now includes real database registrations & site views in active events.
    assert.ok(live.real && Number.isInteger(live.real.totalUsers) && live.real.totalUsers >= 1);
    assert.equal(live.real.dates.length, 7);
    assert.equal(live.real.dailyRegistrations.length, 7);
    assert.ok(live.metrics.today >= 1, "Site visits count toward active visitors");

    // Live CRUD from the operations panel: events, categories, users, support, hosts, and clear instagram.
    const futureDay = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    const liveEventPayload = {
      title: "رویداد زنده پنل عملیات",
      category: "sports",
      city: "تهران",
      venue: "باشگاه آزمون",
      address: "نشانی آزمون زنده",
      maps_url: "https://maps.app.goo.gl/OpsLivePlace",
      startDate: futureDay,
      startTime: "18:00",
      endDate: futureDay,
      endTime: "20:00",
      price: 150000,
      external_booking_url: "https://example.test/tickets/ops-live",
      organizer_name: "تیم آزمون",
      description: "توضیح رویداد ایجادشده از پنل عملیات",
      published: false,
    };
    const createdLiveEvent = status(await request(livePath + "events", liveEventPayload, "POST", adminOptions), 201, "Site admin creates a live event from Operations").event;
    check(createdLiveEvent.external_booking_url === "https://example.test/tickets/ops-live" && !createdLiveEvent.published, "Live event persists external booking link and draft status");
    const eventDetail = status(await request(livePath + "events/" + createdLiveEvent.id, undefined, "GET", adminOptions), 200, "Site admin loads live event detail for editing");
    assert.equal(eventDetail.event.id, createdLiveEvent.id);
    const updatedLiveEvent = status(await request(livePath + "events/" + createdLiveEvent.id, {
      ...liveEventPayload, title: "رویداد ویرایش‌شده پنل عملیات", revision: createdLiveEvent.revision, published: true,
    }, "PUT", adminOptions), 200, "Site admin edits a live event from Operations").event;
    assert.equal(updatedLiveEvent.title, "رویداد ویرایش‌شده پنل عملیات");
    assert.equal(updatedLiveEvent.published, 1);
    const toggledDraft = status(await request(livePath + "events/" + createdLiveEvent.id, {
      published: false, revision: updatedLiveEvent.revision,
    }, "PATCH", adminOptions), 200, "Site admin toggles live event publish status").event;
    assert.equal(toggledDraft.published, 0);
    status(await request(livePath + "events/" + createdLiveEvent.id, { revision: toggledDraft.revision }, "DELETE", adminOptions), 200, "Site admin deletes an unused live event from Operations");
    check(!db.prepare("SELECT id FROM events WHERE id=?").get(createdLiveEvent.id), "Deleted live event is removed from the database");

    const customCat = status(await request(livePath + "categories", { label: "عکاسی آزمون پنل" }, "POST", adminOptions), 201, "Site admin creates a live event category").category;
    status(await request(livePath + "categories/" + customCat.id, undefined, "DELETE", adminOptions), 200, "Site admin deletes an unused custom category");

    const sampleUser = db.prepare("SELECT id, name FROM users LIMIT 1").get();
    const userDetail = status(await request(livePath + "users/" + sampleUser.id, undefined, "GET", adminOptions), 200, "Site admin loads full live user detail");
    assert.equal(userDetail.user.id, sampleUser.id);
    const updatedUser = status(await request(livePath + "users/" + sampleUser.id, {
      name: sampleUser.name, city: "تهران", bio: "تست پنل", onboarding_completed: true,
    }, "PATCH", adminOptions), 200, "Site admin edits live user profile");
    assert.equal(updatedUser.user.city, "تهران");

    const supportId = randomUUID();
    db.prepare("INSERT INTO contact_messages(id,name,phone,subject,message,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)")
      .run(supportId, "کاربر آزمون", "09120000001", "آزمون پشتیبانی پنل", "متن پیام آزمون", "new", Date.now(), Date.now());
    try {
      const supportDetail = status(await request(livePath + "tickets/" + supportId, undefined, "GET", adminOptions), 200, "Site admin reads full support message");
      assert.equal(supportDetail.ticket.message, "متن پیام آزمون");
      const resolvedTicket = status(await request(livePath + "tickets/" + supportId, { status: "resolved" }, "PATCH", adminOptions), 200, "Site admin updates support message status");
      assert.equal(resolvedTicket.ticket.status, "resolved");
    } finally {
      db.prepare("DELETE FROM contact_messages WHERE id=?").run(supportId);
    }

    const latestState = status(await request(statePath, undefined, "GET", adminOptions), 200, "Reloads updated state with live audit entries");
    const clearedIg = status(await request(recordPath, { kind: "instagram", record: { clear: true }, revision: latestState.revision }), 200, "Instagram Insights manual report can be cleared");
    assert.equal(clearedIg.state.instagramReport, undefined);
  } finally {
    db.prepare("DELETE FROM events WHERE id=?").run(syntheticEvent);
  }
}
