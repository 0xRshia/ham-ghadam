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
  console.log("PASS photo editor saves card covers, poster replacements and framing without stretching");
} finally {
  db.close();
  fs.rmSync(directory, { recursive: true, force: true });
}
