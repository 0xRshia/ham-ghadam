import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { randomBytes } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { DatabaseSync } from "node:sqlite";
import ts from "typescript";
import { nodeSourceModules } from "./node-source-module.mjs";
import { organizerMigrationSeed, organizerMigrationTables, assertOrganizerMigration } from "./organizer-migration-fixture.mjs";
import { organizerAgreement } from "./legal-fixtures.mjs";
import "./organizer-navigation.mjs";

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "hamghadam-discovery-"));
process.env.DATABASE_PATH = path.join(directory, "events.sqlite");
process.env.MEDIA_PATH = path.join(directory, "media");
process.env.TEMP_LOGIN_ENABLED = "false";
process.env.SEED_SAMPLE_EVENTS = "false";
process.env.HOST_PHONES = "09990000001";
process.env.FAST_ADMIN_USERNAME = "discovery-tests";
const load = nodeSourceModules(path.join(directory, "modules"));
const db = new DatabaseSync(process.env.DATABASE_PATH);
db.exec("PRAGMA foreign_keys=ON");
let adapter;
try {
  const { entries } = JSON.parse(fs.readFileSync("drizzle/meta/_journal.json", "utf8"));
  const registryIndex = entries.findIndex(entry => entry.tag === "0020_organizer_registry");
  assert.ok(registryIndex > 0);
  for (const entry of entries.slice(0, registryIndex)) db.exec(fs.readFileSync(`drizzle/${entry.tag}.sql`, "utf8"));
  db.exec(organizerMigrationSeed);
  db.exec("INSERT INTO events(id,host_id,organizer_name,title,description,category,venue,address,city,starts_at,ends_at,price,capacity,published) VALUES('organizer-name-event',NULL,'برگزارکنندهٔ قبلی مستقل','رویداد نام مستقل','توضیح','books','محل','نشانی','تهران',100,200,0,10,1);");
  db.exec("INSERT INTO users(id,phone,name,created_at) VALUES('reader','09990000002','خواننده',1); INSERT INTO organizer_follows VALUES('reader','host',1);");
  // Exercise the upgrade from populated main, including its Instagram/discount columns.
  db.exec("UPDATE events SET instagram_url='https://www.instagram.com/legacy.event/',original_price=2000 WHERE id='organizer-event'; UPDATE events SET revision=7 WHERE id='organizer-event'; UPDATE event_ticket_tiers SET original_price=2000 WHERE id='organizer-tier';");
  const snapshot = () => organizerMigrationTables.map(table => JSON.parse(JSON.stringify(db.prepare(`SELECT * FROM ${table} ORDER BY 1,2`).all())));
  const before = snapshot();
  const followsBefore = JSON.parse(JSON.stringify(db.prepare("SELECT * FROM organizer_follows").all()));
  for (const entry of entries.slice(registryIndex)) {
    db.exec("BEGIN IMMEDIATE");
    db.exec(fs.readFileSync(`drizzle/${entry.tag}.sql`, "utf8"));
    db.exec("COMMIT");
  }
  assertOrganizerMigration(before, snapshot());
  assert.deepEqual(JSON.parse(JSON.stringify(db.prepare("SELECT * FROM organizer_follows").all())), followsBefore);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  assert.equal(db.prepare("SELECT organizer_id FROM events WHERE id='organizer-event'").get().organizer_id, "host");
  console.log("PASS populated main upgrade preserves event Instagram, discounts, purchases, tickets, scanner credentials, follows, revisions and foreign keys");

  assert.equal(db.prepare("SELECT teaser_url AS teaser FROM events WHERE id='organizer-event'").get().teaser, null);
  const { normalizeEventTeaser } = await load("lib/event-teaser.ts");
  const teaser = "https://www.instagram.com/reel/TeaserExample/?igsh=shared";
  const externalBookingUrl = "https://tickets.example.test/workshop?session=2#book";
  const videoTeaser = "https://media.example.test/teaser.mp4?token=signed";
  for (const value of [teaser, videoTeaser, "https://youtu.be/TeaserExample", "https://www.instagram.com/p/TeaserExample/"])
    assert.equal(normalizeEventTeaser(` ${value} `), value);
  for (const value of [null, undefined, "", "   "]) assert.equal(normalizeEventTeaser(value), null);
  for (const value of [3, {}, "@profile", "javascript:alert(1)", "data:video/mp4;base64,AAAA", "http://video.example.test/test.mp4", "https://user:password@video.example.test/clip", "https://localhost/video.mp4", "https://127.0.0.1/video.mp4", "https://[::1]/video.mp4", "https://video.local/clip", "https://video.example.test:8443/clip", "https://video.example.test/a b", "https://video.example.test/\nclip", "https://video.example.test/" + "x".repeat(2048)])
    assert.equal(normalizeEventTeaser(value), undefined, String(value));
  console.log("PASS teaser accepts Instagram and video HTTPS links, rejects invalid destinations, and defaults legacy events to null");

  const { normalizeInstagramHandle, instagramUrl } = await load("lib/instagram.ts");
  const { descriptionParagraphs } = await load("lib/event-description.ts");
  assert.equal(normalizeInstagramHandle(" @Book.Club "), "book.club");
  assert.equal(normalizeInstagramHandle("https://www.instagram.com/BOOK.CLUB/?igsh=example"), "book.club");
  assert.equal(instagramUrl("@Book.Club"), "https://www.instagram.com/book.club/");
  for (const value of [null, 3, "", "x".repeat(31), "a..b", ".book", "book.", "javascript:alert(1)", "https://instagram.com.evil.test/book", "https://evil.test/book", "https://instagram.com/p/id", "https://a:b@instagram.com/book", "http://instagram.com/book", "@کتاب"]) assert.equal(normalizeInstagramHandle(value), null, String(value));
  assert.deepEqual(descriptionParagraphs(" اول\r\nخط دوم\r\n\r\nپاراگراف دوم\r\n\r\n  \r\nپاراگراف سوم "), ["اول\nخط دوم", "پاراگراف دوم", "پاراگراف سوم"]);
  console.log("PASS Instagram canonicalization, safe profile destinations, invalid URL rejection and multiline paragraph normalization");

  adapter = (await load("db/node.ts")).database();
  const { hashPassword } = await load("lib/passwords.ts");
  const { hash } = await load("lib/server.ts");
  process.env.FAST_ADMIN_PASSWORD_HASH = await hashPassword("discovery-tests-password");
  const session = await load("app/api/fast/session/route.ts");
  const events = await load("app/api/fast/events/route.ts");
  const event = await load("app/api/fast/events/[id]/route.ts");
  const publicEvent = await load("app/api/events/[id]/route.ts");
  const publicEvents = await load("app/api/events/route.ts");
  const fastCategories = await load("app/api/fast/categories/route.ts");
  const hostEvents = await load("app/api/host/route.ts");
  const publicDirectory = await load("app/api/organizers/route.ts");
  const publicProfile = await load("app/api/organizers/[id]/route.ts");
  const follow = await load("app/api/organizers/[id]/follow/route.ts");
  const reservations = await load("app/api/reservations/route.ts");
  const reservation = await load("app/api/reservations/[id]/route.ts");
  const origin = "https://discovery.example.test";
  let cookie = "";
  async function call(handler, method, route, data, id, expected = 200, credentials = cookie) {
    if (method !== "GET" && route.startsWith("/api/fast/")) await setTimeout(115);
    const response = await handler(new Request(origin + route, { method, headers: { Origin: origin, Cookie: credentials, ...(data ? { "Content-Type": "application/json" } : {}) }, ...(data ? { body: JSON.stringify(data) } : {}) }), { params: Promise.resolve({ id }) });
    const result = await response.json();
    assert.equal(response.status, expected, `${method} ${route}: ${JSON.stringify(result)}`);
    return { result, response };
  }
  const login = await call(session.POST, "POST", "/api/fast/session", { username: process.env.FAST_ADMIN_USERNAME, password: "discovery-tests-password" });
  cookie = login.response.headers.get("set-cookie").split(";")[0];
  const { persianInput } = await load("lib/persian-date.ts");
  const day = persianInput(Date.now() + 3 * 86400000);
  const input = { title: "رویداد آزمایشی", description: "پاراگراف اول\n\nپاراگراف دوم\nخط دوم", category: "books", host_id: null, organizer_name: "باشگاه کتاب", instagram_handle: "@Book.Club", venue: "خانهٔ کتاب", address: "نشانی", city: "تهران", maps_url: "https://maps.app.goo.gl/Example", date: day, time: "18:00", endDate: day, endTime: "20:00", registrationDate: day, registrationTime: "17:00", capacity: "20" };
  const usersBefore = db.prepare("SELECT COUNT(*) n FROM users").get().n;
  let first = (await call(events.POST, "POST", "/api/fast/events", input, undefined, 201)).result.event;
  assert.equal(first.teaser, null);
  first = (await call(event.PUT, "PUT", `/api/fast/events/${first.id}`, { ...input, revision: first.revision, teaser }, first.id)).result.event;
  assert.equal(first.teaser, teaser);
  assert.equal(first.teaser_url, teaser, "Both response names expose the same stored link");
  const canonicalTeaser = "https://www.instagram.com/p/MergedTeaser/";
  first = (await call(event.PUT, "PUT", `/api/fast/events/${first.id}`, { ...input, revision: first.revision, teaser_url: "https://instagram.com/p/MergedTeaser/?igsh=tracking" }, first.id)).result.event;
  assert.equal(first.teaser, canonicalTeaser);
  assert.equal(first.teaser_url, canonicalTeaser);
  await call(event.PUT, "PUT", `/api/fast/events/${first.id}`, { ...input, revision: first.revision, teaser: videoTeaser, teaser_url: canonicalTeaser }, first.id, 400);
  assert.equal(db.prepare("SELECT teaser_url FROM events WHERE id=?").get(first.id).teaser_url, canonicalTeaser, "Conflicting aliases never replace the saved link");
  first = (await call(event.PUT, "PUT", `/api/fast/events/${first.id}`, { ...input, revision: first.revision, teaser: null, teaser_url: null }, first.id)).result.event;
  assert.equal(first.teaser, null);
  assert.equal(first.teaser_url, null);
  first = (await call(event.PUT, "PUT", `/api/fast/events/${first.id}`, { ...input, revision: first.revision, teaser }, first.id)).result.event;
  console.log("PASS both teaser request formats share one value, preserve their validation, reject conflicting aliases and clear together");
  let second = (await call(events.POST, "POST", "/api/fast/events", { ...input, title: "رویداد دوم", organizer_name: "نام متفاوت برای همان آیدی", instagram_handle: "https://instagram.com/BOOK.CLUB/" }, undefined, 201)).result.event;
  assert.equal(first.organizer_id, second.organizer_id);
  assert.equal(second.organizer_name, first.organizer_name);
  assert.equal(first.organizer_instagram, "book.club");
  assert.equal(first.price, 0, "New events do not need a price");
  assert.equal(db.prepare("SELECT COUNT(*) n FROM organizers WHERE instagram_handle='book.club'").get().n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM users").get().n, usersBefore, "External organizers must not create fake login accounts");
  first = (await call(event.PATCH, "PATCH", `/api/fast/events/${first.id}`, { revision: first.revision, published: true }, first.id)).result.event;
  second = (await call(event.PATCH, "PATCH", `/api/fast/events/${second.id}`, { revision: second.revision, published: true }, second.id)).result.event;
  const profile = (await call(publicProfile.GET, "GET", `/api/organizers/${first.organizer_id}`, undefined, first.organizer_id, 200, "")).result;
  assert.equal(profile.events.length, 2);
  assert.equal(profile.organizer.instagram_handle, "book.club");
  assert.equal(profile.organizer.event_count, 2);
  assert.equal("phone" in profile.organizer, false);
  assert.equal("user_id" in profile.organizer, false);
  const directoryResult = (await call(publicDirectory.GET, "GET", "/api/organizers", undefined, undefined, 200, "")).result;
  assert.equal(directoryResult.organizers.filter(organizer => organizer.id === first.organizer_id).length, 1);
  // Exercise the installed framework's different page/API parameter handling.
  // A direct handler call with a raw ID misses namespaced IDs being encoded twice.
  const { createAppRscRouteMatcher } = await import(new URL("server/app-rsc-route-matching.js", import.meta.resolve("vinext")));
  const matcher = createAppRscRouteMatcher([
    { pattern: "/organizers/:id", patternParts: ["organizers", ":id"] },
    { pattern: "/api/organizers/:id", patternParts: ["api", "organizers", ":id"], routeHandler: {} },
    { pattern: "/api/organizers/:id/follow", patternParts: ["api", "organizers", ":id", "follow"], routeHandler: {} },
  ]);
  const organizerPageFile = path.join(directory, "organizer-page.mjs");
  const organizerPageSource = ts.transpileModule(fs.readFileSync("app/organizers/[id]/page.tsx", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
    .replaceAll('"react/jsx-runtime"', JSON.stringify(import.meta.resolve("react/jsx-runtime")))
    .replaceAll('"@/components/evenline/community"', JSON.stringify("data:text/javascript,export function OrganizerPage(){return null}"));
  fs.writeFileSync(organizerPageFile, organizerPageSource);
  const { default: organizerPage } = await import(pathToFileURL(organizerPageFile).href);
  async function organizerNavigation(id) {
    const pagePath = `/organizers/${encodeURIComponent(id)}`;
    const pageMatch = matcher.matchRequestRoute(pagePath);
    const element = await organizerPage({ params: Promise.resolve(pageMatch.params) });
    assert.equal(element.props.id, id, "The page must pass the raw organizer identity to its client component");
    const apiPath = `/api/organizers/${encodeURIComponent(element.props.id)}`;
    const apiId = matcher.matchRequestRoute(apiPath).params.id;
    assert.equal(apiId, id, "Client API navigation must encode a namespaced identity exactly once");
    return (await call(publicProfile.GET, "GET", apiPath, undefined, apiId, 200, "")).result;
  }
  for (const id of [first.organizer_id, "host", "legacy:organizer-name-event"]) {
    assert.equal((await organizerNavigation(id)).organizer.id, id);
  }
  assert.equal((await organizerPage({ params: Promise.resolve({ id: "invalid%escape" }) })).props.id, "invalid%escape");
  console.log("PASS real vinext page-to-API navigation preserves Instagram, migrated name-only and linked-account organizer identities");
  const detail = (await call(publicEvent.GET, "GET", `/api/events/${first.id}`, undefined, first.id, 200, "")).result.event;
  assert.equal(detail.organizer.id, first.organizer_id);
  assert.equal(detail.description, input.description);
  assert.equal(detail.teaser, teaser);
  console.log("PASS two published events reuse one public organizer and Instagram link, without creating customer accounts or exposing private fields");

  const { categories } = await load("lib/types.ts");
  const { categoryCopy } = await load("locales/fa.ts");
  assert(!categories.some(item => item.id === "halloween"));
  assert(!categoryCopy.some(item => item.id === "halloween"));
  const retiredInput = { ...input, title: "دورهمی هالووین", organizer_id: first.organizer_id, published: true };
  await call(events.POST, "POST", "/api/fast/events", { ...retiredInput, category: "halloween" }, undefined, 400);
  const retiredEvent = (await call(events.POST, "POST", "/api/fast/events", retiredInput, undefined, 201)).result.event;
  db.prepare("UPDATE events SET category='halloween' WHERE id=?").run(retiredEvent.id);
  const { revision: legacyRevision } = db.prepare("SELECT revision FROM events WHERE id=?").get(retiredEvent.id);
  db.prepare("INSERT INTO user_profiles(user_id,interests,updated_at) VALUES ('reader',?,1)").run('["books","halloween","music"]');
  const retireTopic = fs.readFileSync("drizzle/0032_retire_halloween_topic.sql", "utf8");
  db.exec(retireTopic);
  db.exec(retireTopic);
  const migrated = (await call(publicEvent.GET, "GET", `/api/events/${retiredEvent.id}`, undefined, retiredEvent.id, 200, "")).result.event;
  assert.equal(migrated.category, "uncategorized");
  const catalog = (await call(publicEvents.GET, "GET", "/api/events", undefined, undefined, 200, "")).result;
  assert.equal(catalog.events.find(item => item.id === retiredEvent.id)?.category, "uncategorized");
  assert.equal(migrated.title, retiredEvent.title);
  assert.equal(migrated.revision, legacyRevision + 1);
  assert.deepEqual(JSON.parse(db.prepare("SELECT interests FROM user_profiles WHERE user_id='reader'").get().interests), ["books","music"]);
  const edited = (await call(event.PUT, "PUT", `/api/fast/events/${retiredEvent.id}`, { ...retiredInput, category: "art", revision: migrated.revision }, retiredEvent.id)).result.event;
  assert.equal(edited.category, "art");
  assert.ok(catalog.categories.some(category => category.id === "sports" && category.label === "ورزشی"));
  const categoryPath = "/api/fast/categories";
  await call(fastCategories.POST, "POST", categoryPath, { label: "کوهنوردی" }, undefined, 401, "");
  await call(fastCategories.POST, "POST", categoryPath, { label: "ورزشی" }, undefined, 409);
  await call(fastCategories.POST, "POST", categoryPath, { label: "\u202eوارونه" }, undefined, 400);
  const custom = (await call(fastCategories.POST, "POST", categoryPath, { label: "  کوهنوردی  " }, undefined, 201)).result.category;
  assert.equal(custom.label, "کوهنوردی");
  await call(fastCategories.POST, "POST", categoryPath, { label: "كوهنوردي" }, undefined, 409);
  const customEvent = (await call(event.PUT, "PUT", `/api/fast/events/${edited.id}`, { ...retiredInput, category: custom.id, revision: edited.revision }, edited.id)).result.event;
  assert.equal(customEvent.category_label, custom.label);
  const updatedCatalog = (await call(publicEvents.GET, "GET", "/api/events", undefined, undefined, 200, "")).result;
  assert.deepEqual(updatedCatalog.categories.find(category => category.id === custom.id), custom);
  const { filterEvents, defaultCatalogFilters } = await load("lib/event-catalog.ts");
  assert.deepEqual(filterEvents(updatedCatalog.events, { ...defaultCatalogFilters, query: "كوهنوردي" }, Date.now()).map(item => item.id), [edited.id]);
  assert.deepEqual(filterEvents(updatedCatalog.events, { ...defaultCatalogFilters, category: custom.id }, Date.now()).map(item => item.id), [edited.id]);
  const hostToken = randomBytes(32).toString("hex");
  db.prepare("INSERT INTO sessions(hash,user_id,expires_at) VALUES(?,'host',?)").run(await hash(hostToken), Date.now() + 60000);
  const hostCategories = (await call(hostEvents.GET, "GET", "/api/host", undefined, undefined, 200, `hg_session=${hostToken}`)).result.categories;
  assert.deepEqual(hostCategories.find(category => category.id === custom.id), custom);
  console.log("PASS authorized custom categories, normalized duplicate checks, public sports category, and category filtering and search");
  await call(hostEvents.POST, "POST", "/api/host", { ...input, category: "halloween", organizerAgreement }, undefined, 400, `hg_session=${hostToken}`);
  const hostArt = (await call(hostEvents.POST, "POST", "/api/host", { ...input, category: "art", teaser: videoTeaser, external_booking_url: externalBookingUrl, organizerAgreement }, undefined, 201, `hg_session=${hostToken}`)).result;
  const hostArtPublic = (await call(publicEvent.GET, "GET", `/api/events/${hostArt.id}`, undefined, hostArt.id, 200, "")).result.event;
  assert.equal(hostArtPublic.teaser, videoTeaser);
  assert.equal(hostArtPublic.external_booking_url, externalBookingUrl);
  await call(hostEvents.POST, "POST", "/api/host", { ...input, teaser: "javascript:alert(1)", organizerAgreement }, undefined, 400, `hg_session=${hostToken}`);
  console.log("PASS retiring Halloween preserves existing events, allows edits, removes obsolete interests and rejects new assignment");

  const { saveFastEvent } = await load("lib/fast-events.ts");
  const race = await Promise.all(["@Shared.Profile", "https://www.instagram.com/shared.profile/"].map((instagram_handle, index) => saveFastEvent({ ...input, instagram_handle, organizer_name: `پروفایل مشترک ${index}` }, [])));
  assert.equal(race[0].organizer_id, race[1].organizer_id);
  assert.equal(race[0].organizer_name, race[1].organizer_name);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM organizers WHERE instagram_handle='shared.profile'").get().n, 1);
  await assert.rejects(saveFastEvent({ ...input, instagram_handle: "must_not_commit", coverAction: "replace" }, []), error => error.status === 400);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM organizers WHERE instagram_handle='must_not_commit'").get().n, 0, "Rejected media must not leave an orphan organizer");
  const legacyInput = { ...input, instagram_handle: "", organizer_name: "پروفایل بدون آیدی" };
  const legacyEvent = await saveFastEvent(legacyInput, []);
  db.prepare("INSERT INTO reservations(id,user_id,event_id,quantity,total,amount_rial,status,request_key,created_at,payment_state) VALUES('legacy-guard','reader',?,1,0,0,'confirmed','legacy-guard',?,'none')").run(legacyEvent.id, Date.now());
  await assert.rejects(saveFastEvent({ ...legacyInput, organizer_id: legacyEvent.organizer_id, revision: legacyEvent.revision, instagram_handle: "must_roll_back", venue: "مکان تغییرکرده" }, [], legacyEvent.id), error => error.status === 409);
  assert.equal(db.prepare("SELECT instagram_handle FROM organizers WHERE id=?").get(legacyEvent.organizer_id).instagram_handle, null, "A rejected event update must roll back its organizer edit");
  for (const instagram_handle of ["javascript:alert(1)", "https://instagram.com.evil.test/profile"]) await call(events.POST, "POST", "/api/fast/events", { ...input, instagram_handle }, undefined, 400);
  await call(events.POST, "POST", "/api/fast/events", { ...input, organizer_id: "host" }, undefined, 400);
  await call(events.POST, "POST", "/api/fast/events", input, undefined, 401, "");
  console.log("PASS concurrent event saves share one identity; failed media and booking guards leave no organizer mutations; invalid URLs, ownership and unauthenticated writes are rejected");

  const token = randomBytes(32).toString("hex");
  db.prepare("INSERT INTO sessions(hash,user_id,expires_at) VALUES(?,'reader',?)").run(await hash(token), Date.now() + 60000);
  const readerCookie = `hg_session=${token}`;
  await call(follow.PUT, "PUT", `/api/organizers/${first.organizer_id}/follow`, {}, first.organizer_id, 200, readerCookie);
  await call(follow.PUT, "PUT", `/api/organizers/${first.organizer_id}/follow`, {}, first.organizer_id, 200, readerCookie);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM organizer_follows WHERE organizer_id=?").get(first.organizer_id).n, 1);
  const followedProfile = (await call(publicProfile.GET, "GET", `/api/organizers/${first.organizer_id}`, undefined, first.organizer_id, 200, readerCookie)).result.organizer;
  assert.equal(followedProfile.followers, 1);
  assert.equal(!!followedProfile.following, true);
  const followedDirectory = (await call(publicDirectory.GET, "GET", "/api/organizers?following=true", undefined, undefined, 200, readerCookie)).result.organizers;
  assert.ok(followedDirectory.some(organizer => organizer.id === first.organizer_id && organizer.following));
  const guestFollowedDirectory = (await call(publicDirectory.GET, "GET", "/api/organizers?following=true", undefined, undefined, 200, "")).result.organizers;
  assert.deepEqual(guestFollowedDirectory, [], "Public discovery must not disclose another account's followed organizers");
  assert.equal(!!(await call(publicProfile.GET, "GET", `/api/organizers/${first.organizer_id}`, undefined, first.organizer_id, 200, "")).result.organizer.following, false);
  await call(follow.PUT, "PUT", `/api/organizers/${first.organizer_id}/follow`, {}, first.organizer_id, 401, "");
  await call(follow.PUT, "PUT", "/api/organizers/reader/follow", {}, "reader", 400, readerCookie);
  await call(follow.DELETE, "DELETE", `/api/organizers/${first.organizer_id}/follow`, undefined, first.organizer_id, 200, readerCookie);
  const unfollowedProfile = (await call(publicProfile.GET, "GET", `/api/organizers/${first.organizer_id}`, undefined, first.organizer_id, 200, readerCookie)).result.organizer;
  assert.equal(unfollowedProfile.followers, 0);
  assert.equal(!!unfollowedProfile.following, false);
  console.log("PASS real independent-organizer follows update profiles and followed discovery, remain idempotent, require login and reject self-follow");

  db.exec(`
    INSERT INTO organizers(id,name,created_at) VALUES('name:draft-only','فقط پیش‌نویس',1),('name:sample-only','فقط نمونه',1);
    INSERT INTO events(id,organizer_id,title,description,category,venue,address,city,price,published,sample)
      VALUES('hidden-draft','name:draft-only','پیش‌نویس','توضیح','books','محل','نشانی','تهران',0,0,0),
            ('hidden-sample','name:sample-only','نمونه','توضیح','books','محل','نشانی','تهران',0,1,1);
  `);
  for (const id of ["name:draft-only", "name:sample-only"]) {
    const profilePath = `/api/organizers/${encodeURIComponent(id)}`;
    const profileId = matcher.matchRequestRoute(profilePath).params.id;
    await call(publicProfile.GET, "GET", profilePath, undefined, profileId, 404, "");
    const followPath = profilePath + "/follow";
    await call(follow.PUT, "PUT", followPath, {}, matcher.matchRequestRoute(followPath).params.id, 404, readerCookie);
  }
  const visibleOrganizers = (await call(publicDirectory.GET, "GET", "/api/organizers", undefined, undefined, 200, "")).result.organizers;
  assert.ok(visibleOrganizers.every(organizer => !["name:draft-only", "name:sample-only"].includes(organizer.id)));
  console.log("PASS encoded organizer navigation and follow requests still hide draft-only and sample-only identities");

  db.exec(`
    INSERT INTO organizers(id,name,created_at) VALUES('old-host','میزبان',1),('assigned','برگزارکننده',1);
    INSERT INTO events(id,host_id,organizer_id,title,description,category,venue,address,city,price,starts_at,image)
      VALUES('legacy-cover','old-host',NULL,'قدیمی','','books','','','تهران',0,100,'legacy.webp'),
            ('same-owner','old-host','old-host','تازه','','books','','','کرج',0,200,NULL),
            ('assigned-event','old-host','assigned','مستقل','','books','','','شیراز',0,300,'assigned.webp');
  `);
  const mixedDirectory = (await call(publicDirectory.GET, "GET", "/api/organizers", undefined, undefined, 200, "")).result.organizers;
  const summary = id => {
    const { event_count, city, cover_image } = mixedDirectory.find(organizer => organizer.id === id);
    return [event_count, city, cover_image];
  };
  assert.deepEqual(summary("old-host"), [2, "کرج", "legacy.webp"]);
  assert.deepEqual(summary("assigned"), [1, "شیراز", "assigned.webp"]);
  const { organizerSelect } = await load("lib/organizers.ts");
  const plan = db.prepare("EXPLAIN QUERY PLAN " + organizerSelect + " ORDER BY followers DESC,name,o.id LIMIT 100")
    .all({ "?1": null }).map(row => row.detail).join("\n");
  assert.match(plan, /idx_events_organizer/);
  assert.match(plan, /idx_events_host/);
  assert.doesNotMatch(plan, /SCAN events\b/);
  console.log("PASS organizer directory uses indexed lookups for assigned organizers and legacy hosts");

  const reservationCount = db.prepare("SELECT COUNT(*) n FROM reservations").get().n;
  const { eventPurchasable } = await load("lib/product-mode.ts");
  assert.equal(eventPurchasable({ price: 0, starts_at: 1, ends_at: 2 }), false, "Unpriced events are informational");
  assert.equal(eventPurchasable({ price: 12000, starts_at: null, ends_at: null }), false, "Recurring schedules have no single session to sell");
  assert.equal(eventPurchasable({ price: 12000, starts_at: 1, ends_at: 2 }), true);
  assert.equal(first.price, 0);
  await call(reservations.POST, "POST", "/api/reservations", { eventId: first.id, quantity: 1, requestKey: "discovery-unpriced-reservation" }, undefined, 403, readerCookie);
  await call(reservations.POST, "POST", "/api/reservations", {}, undefined, 401, "");
  const priced = (await call(events.POST, "POST", "/api/fast/events", { ...input, title: "رویداد قیمت‌دار", price: "150000", published: true }, undefined, 201)).result.event;
  // Priced events pass the purchase gate; without a configured gateway checkout fails closed.
  await call(reservations.POST, "POST", "/api/reservations", { eventId: priced.id, quantity: 1, requestKey: "discovery-priced-reservation" }, undefined, 503, readerCookie);
  const { externalBookingAvailability, normalizeExternalBookingUrl } = await load("lib/external-booking.ts");
  for (const invalid of ["javascript:alert(1)", "//tickets.example.test", "http://tickets.example.test", "https://name:secret@tickets.example.test", "https://127.0.0.1", "https://tickets.local/"]) {
    assert.equal(normalizeExternalBookingUrl(invalid), undefined);
    await call(event.PUT, "PUT", `/api/fast/events/${priced.id}`, { ...input, revision: priced.revision, external_booking_url: invalid }, priced.id, 400);
  }
  const external = (await call(event.PUT, "PUT", `/api/fast/events/${priced.id}`, { ...input, revision: priced.revision, external_booking_url: ` ${externalBookingUrl} ` }, priced.id)).result.event;
  assert.equal(external.price, priced.price);
  assert.equal((await call(publicEvent.GET, "GET", `/api/events/${priced.id}`, undefined, priced.id, 200, "")).result.event.external_booking_url, externalBookingUrl);
  assert.equal(eventPurchasable(external), false);
  assert.equal(externalBookingAvailability(external, Date.now()), "open");
  assert.equal(externalBookingAvailability(external, external.registration_ends_at), "closed");
  assert.equal(externalBookingAvailability({ ...external, remaining: 0 }, Date.now()), "sold_out");
  await call(reservations.POST, "POST", "/api/reservations", { eventId: priced.id, quantity: 1, requestKey: "discovery-external-reservation" }, undefined, 403, readerCookie);
  const retained = (await call(event.PUT, "PUT", `/api/fast/events/${priced.id}`, { ...input, revision: external.revision }, priced.id)).result.event;
  assert.equal(retained.external_booking_url, externalBookingUrl);
  const restored = (await call(event.PUT, "PUT", `/api/fast/events/${priced.id}`, { ...input, revision: retained.revision, external_booking_url: "" }, priced.id)).result.event;
  assert.equal(restored.external_booking_url, null);
  assert.equal(eventPurchasable(restored), true);
  console.log("PASS external bookings keep the listed price, preserve and clear links, reject invalid destinations, respect availability and block on-site reservations");
  await call(reservation.POST, "POST", "/api/reservations/organizer-booking", { action: "retry" }, "organizer-booking", 404, readerCookie);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM reservations").get().n, reservationCount);
  assert.equal(db.prepare("SELECT status FROM reservations WHERE id='organizer-booking'").get().status, "confirmed");
  const soldOut = (await call(events.POST, "POST", "/api/fast/events", { ...input, title: "رویداد تکمیل", price: "150000", capacity: "0", published: true }, undefined, 201)).result.event;
  assert.equal(soldOut.capacity, 0, "Zero capacity is accepted");
  assert.equal((await call(publicEvent.GET, "GET", `/api/events/${soldOut.id}`, undefined, soldOut.id, 200, "")).result.event.remaining, 0, "Zero capacity is publicly sold out");
  await call(events.POST, "POST", "/api/fast/events", { ...input, capacity: "-1" }, undefined, 400);
  for (const id of [priced.id, soldOut.id]) db.prepare("DELETE FROM events WHERE id=?").run(id);
  console.log("PASS only priced events accept purchases; zero capacity is sold out; historical bookings remain intact");

  db.prepare("UPDATE events SET price=12000,original_price=24000 WHERE id=?").run(first.id);
  first = (await call(event.GET, "GET", `/api/fast/events/${first.id}`, undefined, first.id)).result.event;
  const updated = (await call(event.PUT, "PUT", `/api/fast/events/${first.id}`, { ...input, organizer_id: first.organizer_id, organizer_name: first.organizer_name, revision: first.revision, title: "عنوان ویرایش‌شده" }, first.id)).result.event;
  assert.equal(updated.price, 12000, "An omitted editor price must not overwrite historic prices");
  assert.equal(updated.original_price, 24000, "Discovery edits must also retain main's discount metadata");
  assert.equal(updated.teaser, teaser, "Omitting teaser must preserve the saved link");
  await call(event.PUT, "PUT", `/api/fast/events/${first.id}`, { ...input, organizer_id: first.organizer_id, revision: first.revision }, first.id, 409);
  let teaserEvent = updated;
  for (const invalid of ["javascript:alert(1)", "http://example.test/video.mp4", {}, "https://user:pass@example.test/video"]) {
    await call(event.PUT, "PUT", `/api/fast/events/${first.id}`, { ...input, revision: teaserEvent.revision, teaser: invalid }, first.id, 400);
    assert.equal(db.prepare("SELECT teaser_url AS teaser FROM events WHERE id=?").get(first.id).teaser, teaser);
  }
  for (const value of [videoTeaser, "", teaser, null]) {
    teaserEvent = (await call(event.PUT, "PUT", `/api/fast/events/${first.id}`, { ...input, revision: teaserEvent.revision, teaser: value }, first.id)).result.event;
    assert.equal(teaserEvent.teaser, value || null);
    assert.equal((await call(publicEvent.GET, "GET", `/api/events/${first.id}`, undefined, first.id, 200, "")).result.event.teaser, value || null);
  }
  const beforeTeaserRevision = teaserEvent.revision;
  db.prepare("UPDATE events SET teaser_url=? WHERE id=?").run(teaser, first.id);
  assert.equal(db.prepare("SELECT revision FROM events WHERE id=?").get(first.id).revision, beforeTeaserRevision + 1);
  await call(event.PUT, "PUT", `/api/fast/events/${first.id}`, { ...input, revision: beforeTeaserRevision, teaser: videoTeaser }, first.id, 409);
  console.log("PASS host and admin teaser persistence, public reads, omission, clearing, validation and stale-edit protection");
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
  console.log("PASS informational edits preserve historic prices and retain optimistic concurrency protection");

  const { seedSamples } = await load("lib/events.ts");
  const previewTime = Date.UTC(2026, 11, 22);
  const previewRows = () => db.prepare("SELECT * FROM events WHERE id GLOB 'temp-discovery-202612-*' ORDER BY starts_at").all();
  process.env.APP_ORIGIN = "https://stage.hmghadam.app";
  await seedSamples(previewTime);
  assert.equal(previewRows().length, 0, "Sample mode must be enabled");
  process.env.SEED_SAMPLE_EVENTS = "true";
  process.env.APP_ORIGIN = "https://web.hmghadam.app";
  await seedSamples(previewTime);
  assert.equal(previewRows().length, 0, "Production must not receive the discovery preview");
  process.env.APP_ORIGIN = "https://stage.hmghadam.app";
  await seedSamples(Date.UTC(2027, 0, 5));
  assert.equal(previewRows().length, 0, "Expired samples are never reissued");
  await seedSamples(previewTime);
  const preview = previewRows();
  assert.equal(preview.length, 10);
  for (const row of preview) {
    assert.ok(row.sample && row.published && !eventPurchasable(row));
    assert.ok(row.starts_at > previewTime && row.ends_at < Date.UTC(2027, 0, 5));
    assert.ok(row.lat && row.lng && fs.existsSync("blog/landing-site" + row.image));
  }
  await seedSamples(previewTime + 86400000);
  assert.deepEqual(previewRows(), preview);
  console.log("PASS temporary discovery events are stage-only, dated, mapped and idempotent");
} finally {
  adapter?.prepare("").connection.close();
  db.close();
  fs.rmSync(directory, { recursive: true, force: true });
}
