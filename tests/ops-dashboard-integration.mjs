import assert from "node:assert/strict";
import fs from "node:fs";

export async function testOpsDashboard({ db, base, request, check, status, hostCookie, cookie, ingestToken }) {
  const ops = "/fast/ops";
  const statePath = ops + "/api/state";
  const recordPath = ops + "/api/record";
  const redirected = await request(ops, undefined, "GET", { cookie: "" });
  check(redirected.status === 303 && redirected.headers.get("location") === "/fast/login?next=ops", "The operations dashboard requires sign-in and returns to its own entry point");
  status(await request(statePath, undefined, "GET", {
    cookie: hostCookie,
    headers: { "oai-authenticated-user-id": "untrusted", "oai-authenticated-user-full-name": "Workspace Owner" },
  }), 401, "Host accounts and spoofed identity headers cannot read the operations workspace");
  status(await request(ops + "/app.js", undefined, "GET", { cookie: "" }), 401, "Dashboard assets also require the fast-admin session");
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
  const venue = { id: "ops-venue", title: "محل آزمون پنل", status: "active" };
  const afterVenue = status(await request(recordPath, { kind: "venues", record: venue, revision: initial.revision }), 200, "A workspace venue can be saved from a fresh dashboard");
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
