import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { normalizeIranMobile, parseAttendeeCsv, signCheckinTicket, deterministicUuid } from "../scripts/sync-entry-tickets.mjs";

assert.equal(normalizeIranMobile("989124665790"), "09124665790");
assert.equal(normalizeIranMobile("+989124665790"), "09124665790");
assert.equal(normalizeIranMobile("00989124665790"), "09124665790");
assert.equal(normalizeIranMobile("0912 466-5790"), "09124665790");
assert.equal(normalizeIranMobile("۰۹۱۲۴۶۶۵۷۹۰"), "09124665790");
assert.equal(normalizeIranMobile("12345"), null);

const csv = [
  "نام,شماره تلفن",
  "علی رفیع,989124665790",
  "سعید علیزاده,989197608626",
  "سعید علیزاده,989197608626",
  "رها,989908852316",
  "مهشید,989908852316",
  ",989367365553",
].join("\n");

const parsedDefault = parseAttendeeCsv(csv);
assert.equal(parsedDefault.attendees.length, 4);
assert.equal(parsedDefault.skipped.length, 2);
assert.deepEqual(
  parsedDefault.attendees.map((a) => a.name),
  ["علی رفیع", "سعید علیزاده", "رها", "مهشید"],
);

const parsedFallback = parseAttendeeCsv(csv, { blankNameFallback: "مهمان هم‌قدم" });
assert.equal(parsedFallback.attendees.length, 5);
assert.equal(parsedFallback.attendees[4].name, "مهمان هم‌قدم");
assert.equal(parsedFallback.attendees[4].phone, "09367365553");

const keyHex = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const id = deterministicUuid("batch:09124665790:علی رفیع");
assert.match(id, /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
const qr = signCheckinTicket(id, keyHex);
const expectedSig = createHmac("sha256", Buffer.from(keyHex, "hex")).update(`hg-checkin:v1:${id}`).digest("base64url");
assert.equal(qr, `hg-checkin:v1:${id}.${expectedSig}`);
assert.match(qr, /^hg-checkin:v1:[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.[A-Za-z0-9_-]{43}$/);

console.log("PASS entry ticket CSV parsing, phone normalization, and check-in QR signing");
