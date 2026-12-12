import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout } from "node:timers/promises";
import { DatabaseSync } from "node:sqlite";
import { nodeSourceModules } from "./node-source-module.mjs";

const directory = fs.mkdtempSync(path.join(os.tmpdir(), "hamghadam-event-photos-"));
process.env.DATABASE_PATH = path.join(directory, "events.sqlite");
process.env.MEDIA_PATH = path.join(directory, "media");
process.env.SEED_SAMPLE_EVENTS = "false";
process.env.TEMP_LOGIN_ENABLED = "false";
const poster = new Blob([fs.readFileSync("tests/fixtures/event-sheet-poster.webp")], { type: "image/webp" });
const db = new DatabaseSync(process.env.DATABASE_PATH);
db.exec("PRAGMA foreign_keys=ON");
try {
  const { entries } = JSON.parse(fs.readFileSync("drizzle/meta/_journal.json", "utf8"));
  for (const entry of entries) db.exec(fs.readFileSync(`drizzle/${entry.tag}.sql`, "utf8"));
  const load = nodeSourceModules(path.join(directory, "modules"));
  const framing = await load("lib/event-framing.ts");

  // Framing: valid values round-trip, anything else falls back to the centred default.
  assert.deepEqual(framing.parseFraming('{"x":12.34,"y":0,"zoom":2}'), { x: 12.3, y: 0, zoom: 2 });
  for (const bad of [null, "", "{}", '{"x":101,"y":0,"zoom":1}', { x: 1, y: 1, zoom: 0.5 }, { x: 1, y: 1, zoom: 5 }, [1, 2, 3]]) {
    assert.equal(framing.parseFraming(bad), null, JSON.stringify(bad));
  }
  assert.deepEqual(framing.framingStyle(null), { objectFit: "cover", objectPosition: "50% 50%" });
  assert.deepEqual(framing.framingStyle({ x: 20, y: 80, zoom: 1.5 }),
    { objectFit: "cover", objectPosition: "20% 80%", transform: "scale(1.5)", transformOrigin: "20% 80%" });
  assert.equal(framing.framingCss({ x: 20, y: 80, zoom: 1 }), "object-fit:cover;object-position:20% 80%");

  const { hashPassword } = await load("lib/passwords.ts");
  process.env.FAST_ADMIN_USERNAME = "photo-tests";
  process.env.FAST_ADMIN_PASSWORD_HASH = await hashPassword("photo-tests-password");
  const sessionRoute = await load("app/api/fast/session/route.ts");
  const eventsRoute = await load("app/api/fast/events/route.ts");
  const eventRoute = await load("app/api/fast/events/[id]/route.ts");
  const photosRoute = await load("app/api/fast/events/[id]/photos/route.ts");
  const publicRoute = await load("app/api/events/[id]/route.ts");
  const origin = "https://photo-tests.example.test";
  let cookie = "";
  async function send(handler, method, route, body, id, expected = 200, requestCookie = cookie) {
    if (method !== "GET") await setTimeout(110); // The real admin write cooldown.
    const json = body && !(body instanceof FormData);
    const response = await handler(new Request(origin + route, { method, body: json ? JSON.stringify(body) : body,
      headers: { Origin: origin, Cookie: requestCookie, ...(json ? { "Content-Type": "application/json" } : {}) } }), { params: Promise.resolve({ id }) });
    const result = await response.json();
    assert.equal(response.status, expected, `${method} ${route}: ${JSON.stringify(result)}`);
    return { result, response };
  }
  const photos = (id, data, files = {}, expected = 200, requestCookie) => {
    const form = new FormData();
    form.set("data", JSON.stringify(data));
    for (const [field, file] of Object.entries(files)) form.set(field, file, `${field}.webp`);
    return send(photosRoute.POST, "POST", `/api/fast/events/${id}/photos`, form, id, expected, requestCookie);
  };
  const login = await send(sessionRoute.POST, "POST", "/api/fast/session", { username: "photo-tests", password: "photo-tests-password" });
  cookie = login.response.headers.get("set-cookie").split(";")[0];
  const { persianInput } = await load("lib/persian-date.ts");
  const day = persianInput(Date.now() + 3 * 86400000);
  const input = { title: "نمایشگاه قاب", description: "آزمون عکس‌ها", category: "art", host_id: null, organizer_name: "گالری", venue: "گالری", address: "نشانی",
    city: "تهران", maps_url: "https://maps.app.goo.gl/PhotoPlace", date: day, time: "18:00", endDate: day, endTime: "20:00", registrationDate: day,
    registrationTime: "17:00", price: "0", capacity: "10" };
  let event = (await send(eventsRoute.POST, "POST", "/api/fast/events", input, undefined, 201)).result.event;
  event = (await send(eventRoute.PATCH, "PATCH", `/api/fast/events/${event.id}`, { published: true, revision: event.revision }, event.id)).result.event;
  const published = event.revision;
  const mediaRows = () => db.prepare("SELECT role FROM event_media WHERE event_id=? ORDER BY role").all(event.id).map(row => row.role);

  await photos(event.id, { card: "keep" }, {}, 401, "");
  await photos(event.id, { card_framing: { x: 140, y: 0, zoom: 1 } }, {}, 400);
  await photos(event.id, { card: "replace" }, {}, 400, undefined);

  // A card cover and framing; neither changes the event revision.
  event = (await photos(event.id, { card: "replace", card_framing: { x: 30, y: 10, zoom: 1.5 }, poster_framing: { x: 50, y: 0, zoom: 1 } }, { card: poster })).result.event;
  assert.match(event.card_image, /^\/api\/media\/[0-9a-f-]+$/);
  assert.deepEqual(event.card_framing, { x: 30, y: 10, zoom: 1.5 });
  assert.deepEqual(event.poster_framing, { x: 50, y: 0, zoom: 1 });
  assert.equal(event.revision, published);
  assert.deepEqual(mediaRows(), ["card"]);
  const publicEvent = (await send(publicRoute.GET, "GET", `/api/events/${event.id}`, undefined, event.id)).result.event;
  assert.equal(publicEvent.card_image, event.card_image);
  assert.deepEqual(publicEvent.card_framing, { x: 30, y: 10, zoom: 1.5 });

  // A regular event save keeps the card cover.
  event = (await send(eventRoute.PUT, "PUT", `/api/fast/events/${event.id}`, { ...input, revision: event.revision, title: "نمایشگاه قاب ۲" }, event.id)).result.event;
  assert.equal(event.title, "نمایشگاه قاب ۲");
  assert.deepEqual(mediaRows(), ["card"]);
  assert.ok(event.card_image);

  // Replacing the original poster needs the current revision and changes nothing when stale.
  await photos(event.id, { poster: "replace", revision: event.revision - 1 }, { cover: poster }, 409);
  assert.equal(db.prepare("SELECT image FROM events WHERE id=?").get(event.id).image, null);
  assert.deepEqual(mediaRows(), ["card"]);
  const before = event.revision;
  event = (await photos(event.id, { poster: "replace", revision: event.revision }, { cover: poster })).result.event;
  assert.match(event.image, /^\/api\/media\//);
  assert.equal(event.revision, before + 1, "A new poster counts as an admin edit");
  assert.deepEqual(mediaRows(), ["card", "cover"]);

  // Removing the card cover falls back to the poster; null framing returns to the default.
  event = (await photos(event.id, { card: "remove", card_framing: null })).result.event;
  assert.equal(event.card_image, null);
  assert.equal(event.card_framing, null);
  assert.deepEqual(mediaRows(), ["cover"]);
  console.log("PASS card covers, poster replacements and fallback");

  const snapshot = item => ({
    card_image: item.card_image, card_framing: item.card_framing,
    poster_image: item.image ?? item.thumbnail, poster_framing: item.poster_framing,
  });
  const expected = snapshot(event);
  const cardCrop = { x: 15, y: 32, zoom: 1.05 };
  const posterCrop = { x: 80, y: 20, zoom: 1.55 };
  await photos(event.id, { expected: {}, card_framing: cardCrop }, {}, 400);
  await photos(event.id, { expected, card_framing: cardCrop });
  event = (await photos(event.id, { expected, poster_framing: posterCrop })).result.event;
  assert.deepEqual(event.card_framing, cardCrop, "Saving the other side preserves 0.05× steps");
  assert.deepEqual(event.poster_framing, posterCrop);
  await photos(event.id, { expected, card_framing: null }, {}, 409);
  await photos(event.id, { expected, poster_framing: null }, {}, 409);

  // A crop made against a previous fallback cannot apply to a newly replaced poster.
  const previousFallback = snapshot(event);
  event = (await photos(event.id, { poster: "replace", revision: event.revision }, { cover: poster })).result.event;
  await photos(event.id, { expected: previousFallback, card_framing: null }, {}, 409);
  // A new separate card doesn't depend on the old fallback.
  event = (await photos(event.id, { expected: previousFallback, card: "replace" }, { card: poster })).result.event;
  const separate = snapshot(event);
  event = (await photos(event.id, { poster: "replace", revision: event.revision }, { cover: poster })).result.event;
  event = (await photos(event.id, { expected: separate, card_framing: null })).result.event;
  assert.equal(event.card_framing, null);
  await photos(event.id, { expected: separate, poster_framing: null }, {}, 409);
  console.log("PASS stale photo edits conflict, independent crops merge and exact zoom survives");

  // Interleave real writes just before SQLite starts its atomic batch. Neither
  // a timer nor a mock database can reliably reproduce these races.
  const store = (await load("db/node.ts")).database();
  const { saveEventPhotos } = await load("lib/event-photos.ts");
  const { saveFastEvent, fastEvent } = await load("lib/fast-events.ts");
  const upload = { role: "card", position: 0, contentType: poster.type, bytes: new Uint8Array(await poster.arrayBuffer()) };
  const files = () => fs.readdirSync(process.env.MEDIA_PATH).sort();
  function interceptNextBatch(intercept) {
    const batch = store.batch;
    store.batch = async statements => {
      store.batch = batch;
      return intercept(() => batch.call(store, statements));
    };
  }
  const previousCard = snapshot(event);
  interceptNextBatch(async commit => {
    await saveEventPhotos(event.id, { card: "replace" }, [upload]);
    return commit();
  });
  event = await saveFastEvent({ ...input, revision: event.revision }, [], event.id);
  assert.notEqual(event.card_image, previousCard.card_image);
  const currentCard = () => db.prepare("SELECT id,storage_key FROM event_media WHERE event_id=? AND role='card'").get(event.id);
  assert.equal(event.card_image, "/api/media/" + currentCard().id);
  await photos(event.id, { expected: previousCard, card: "remove" }, {}, 409);
  event = (await photos(event.id, { expected: previousCard, poster_framing: null })).result.event;
  assert.equal(event.poster_framing, null);

  // Even clients without an explicit snapshot can't overwrite changes in flight.
  const beforeConflict = files();
  interceptNextBatch(async commit => {
    await saveEventPhotos(event.id, { card_framing: cardCrop }, []);
    return commit();
  });
  await assert.rejects(saveEventPhotos(event.id, { card: "replace" }, [upload]), { status: 409 });
  assert.deepEqual(files(), beforeConflict, "A proven conflict discards the uncommitted upload");
  assert.deepEqual((await fastEvent(event.id)).card_framing, cardCrop);

  db.exec("CREATE TRIGGER fail_photo BEFORE INSERT ON event_media BEGIN SELECT RAISE(ABORT, 'rollback photo test'); END");
  try {
    await assert.rejects(saveEventPhotos(event.id, { card: "replace" }, [upload]), /rollback photo test/);
    assert.deepEqual(files(), beforeConflict);
    assert.equal(event.card_image, "/api/media/" + currentCard().id);
  } finally { db.exec("DROP TRIGGER fail_photo"); }

  interceptNextBatch(async commit => {
    await commit();
    throw new Error("simulated lost database response");
  });
  const beforeLostResponse = event.card_image;
  event = await saveEventPhotos(event.id, { card: "replace" }, [upload]);
  assert.notEqual(event.card_image, beforeLostResponse);
  assert.equal(event.card_image, "/api/media/" + currentCard().id);
  const committedFile = path.join(process.env.MEDIA_PATH, currentCard().storage_key);
  assert.deepEqual(fs.readFileSync(committedFile), Buffer.from(upload.bytes));
  console.log("PASS concurrent event saves preserve card rows, known failures roll back and lost responses preserve committed files");

  // Set the recorded gallery sizes right at the combined limit with the two
  // existing images. No large binary fixtures are needed for metadata checks.
  const { MAX_EVENT_IMAGE_BYTES, MAX_IMAGE_BYTES } = await load("lib/media-policy.ts");
  const insertGallery = db.prepare("INSERT INTO event_media(id,event_id,role,position,storage_key,content_type,byte_size,created_at) VALUES(?,?,'gallery',?,?,'image/webp',?,?)");
  let remaining = MAX_EVENT_IMAGE_BYTES - 2 * poster.size;
  for (let index = 0; remaining > 0; index++) {
    const size = Math.min(MAX_IMAGE_BYTES, remaining);
    insertGallery.run(crypto.randomUUID(), event.id, index, crypto.randomUUID() + ".webp", size, Date.now());
    remaining -= size;
  }
  event = (await photos(event.id, { card: "replace" }, { card: poster })).result.event;
  const beforeOversize = files();
  const larger = new Blob([fs.readFileSync("public/illustrations/events-light.png")], { type: "image/png" });
  assert.ok(larger.size > poster.size && larger.size <= MAX_IMAGE_BYTES);
  await photos(event.id, { card: "replace" }, { card: larger }, 413);
  await photos(event.id, { poster: "replace", revision: event.revision }, { cover: larger }, 413);
  await assert.rejects(saveFastEvent({ ...input, revision: event.revision }, [{ ...upload, role: "gallery" }], event.id), { status: 413 });
  interceptNextBatch(async commit => {
    db.prepare("UPDATE event_media SET byte_size=byte_size+1 WHERE event_id=? AND role='gallery' AND position=3").run(event.id);
    return commit();
  });
  await assert.rejects(saveEventPhotos(event.id, { card: "replace" }, [upload]), { status: 409 });
  assert.deepEqual(files(), beforeOversize);
  assert.equal(event.card_image, "/api/media/" + currentCard().id);
  event = await saveFastEvent({ ...input, revision: event.revision, title: "تغییر عنوان" }, [], event.id);
  assert.equal(event.title, "تغییر عنوان");
  await photos(event.id, { card: "remove" });
  console.log("PASS combined event image limits, concurrent budget checks and metadata-only edits on legacy oversized events");

  db.prepare("INSERT INTO event_sheet_links VALUES('sheet-photo',?,'hash','source','test')").run(event.id);
  await photos(event.id, { poster: "replace", revision: event.revision }, { cover: poster }, 409);
  const sheet = (await photos(event.id, { poster_framing: posterCrop })).result.event;
  assert.deepEqual(sheet.poster_framing, posterCrop);
  assert.equal(sheet.revision, event.revision);
  console.log("PASS sheet posters can be framed but not replaced");
} finally {
  db.close();
  fs.rmSync(directory, { recursive: true, force: true });
}
