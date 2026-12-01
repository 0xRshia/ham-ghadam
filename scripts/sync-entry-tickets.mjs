import { createHash, createHmac, randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { parse } from "csv-parse/sync";

const QR_PREFIX = "hg-checkin:v1:";

export function normalizeIranMobile(raw) {
  const digits = String(raw ?? "")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[\s\-()]/g, "");
  if (/^09\d{9}$/.test(digits)) return digits;
  if (/^\+989\d{9}$/.test(digits)) return "0" + digits.slice(3);
  if (/^00989\d{9}$/.test(digits)) return "0" + digits.slice(4);
  if (/^989\d{9}$/.test(digits)) return "0" + digits.slice(2);
  return null;
}

export function deterministicUuid(seed) {
  const bytes = Buffer.from(createHash("sha256").update(seed).digest().subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function signCheckinTicket(id, signingKeyHex) {
  const key = Buffer.from(signingKeyHex, "hex");
  if (key.length !== 32) throw new Error("TICKET_SIGNING_KEY must be 64 hex characters");
  const message = QR_PREFIX + id;
  const signature = createHmac("sha256", key).update(message).digest("base64url");
  return `${message}.${signature}`;
}

export function parseAttendeeCsv(csvText, { blankNameFallback = "" } = {}) {
  const clean = csvText.replace(/^\uFEFF/, "");
  const rows = parse(clean, { columns: false, skip_empty_lines: true, trim: true });
  const attendees = [];
  const skipped = [];
  const seenExact = new Set();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (i === 0 && /نام|name/i.test(row[0] ?? "") && /شماره|phone/i.test(row[1] ?? "")) continue;
    const rawName = (row[0] ?? "").normalize("NFC").replace(/\s+/gu, " ").trim();
    const phone = normalizeIranMobile(row[1]);
    if (!phone) {
      skipped.push({ row: i + 1, reason: "invalid_phone", raw: row });
      continue;
    }
    const name = rawName || blankNameFallback;
    if (!name) {
      skipped.push({ row: i + 1, reason: "blank_name", phone });
      continue;
    }
    const exactKey = `${phone}|${name}`;
    if (seenExact.has(exactKey)) {
      skipped.push({ row: i + 1, reason: "exact_duplicate", name, phone });
      continue;
    }
    seenExact.add(exactKey);
    attendees.push({ name, phone });
  }
  return { attendees, skipped };
}

async function sendIdekavanSms({ apiKey, sender, phone, text, udh }) {
  const response = await fetch("https://api.m.idekavan.com/api/message/send", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": apiKey,
    },
    body: JSON.stringify([
      {
        SourceAddress: sender,
        DestinationAddress: "98" + phone.slice(1),
        MessageText: text,
        DataCoding: 8,
        udh,
      },
    ]),
    signal: AbortSignal.timeout(15000),
  });
  const envelope = await response.json().catch(() => ({}));
  const messageId = Array.isArray(envelope.data) ? envelope.data[0] : undefined;
  const accepted =
    response.ok &&
    envelope.succeeded === true &&
    envelope.resultCode === 100 &&
    typeof messageId === "string" &&
    messageId !== "" &&
    !/^-?\d{1,3}$/.test(messageId);
  return { accepted, status: response.status, envelope, messageId };
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) args[key] = true;
    else {
      args[key] = next;
      i++;
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const csvPath = args["csv"];
  const sheetUrl = args["sheet-url"];
  const batch = args["batch"] || "hamghadam-entry-2026-12";
  const checkinDbPath = args["checkin-db"] || process.env.CHECKIN_DB_PATH;
  const appDbPath = args["app-db"] || process.env.DATABASE_PATH;
  const signingKey = process.env.TICKET_SIGNING_KEY;
  const onlyPhone = args["only-phone"] ? normalizeIranMobile(args["only-phone"]) : null;
  const blankFallback = typeof args["blank-name-fallback"] === "string" ? args["blank-name-fallback"] : "";
  const dryRun = Boolean(args["dry-run"]);
  const sendSms = Boolean(args["send-sms"]);
  const smsLogPath = args["sms-log"] || "./entry-tickets-sms-log.json";
  const ticketUrl = args["ticket-url"] || "https://web.hmghadam.app/account/ticket";

  if (!csvPath && !sheetUrl) {
    console.error("Provide --csv <path> or --sheet-url <url>");
    process.exit(1);
  }
  if (!checkinDbPath || !appDbPath || !signingKey) {
    console.error("Require --checkin-db, --app-db (or DATABASE_PATH), and TICKET_SIGNING_KEY");
    process.exit(1);
  }

  let csvText;
  if (csvPath) {
    csvText = readFileSync(csvPath, "utf8");
  } else {
    const response = await fetch(sheetUrl, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`Failed to fetch sheet: ${response.status}`);
    csvText = await response.text();
  }

  const { attendees: allAttendees, skipped } = parseAttendeeCsv(csvText, { blankNameFallback: blankFallback });
  const attendees = onlyPhone ? allAttendees.filter((a) => a.phone === onlyPhone) : allAttendees;
  console.log(JSON.stringify({ totalParsed: allAttendees.length, selected: attendees.length, skippedCount: skipped.length, skipped }));

  if (dryRun) return;

  const checkinDb = new DatabaseSync(checkinDbPath);
  const appDb = new DatabaseSync(appDbPath);
  checkinDb.exec("PRAGMA busy_timeout=10000; PRAGMA journal_mode=WAL;");
  appDb.exec("PRAGMA busy_timeout=10000; PRAGMA journal_mode=WAL;");

  const insertCheckin = checkinDb.prepare(
    "INSERT INTO tickets (id, request_id, name, phone, issued_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (request_id) DO NOTHING RETURNING id, name, phone, issued_at",
  );
  const selectCheckin = checkinDb.prepare("SELECT id, name, phone, issued_at FROM tickets WHERE request_id = ?");
  const upsertApp = appDb.prepare(
    `INSERT INTO entry_tickets (id, phone, attendee_name, qr_code, issued_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET attendee_name = excluded.attendee_name, phone = excluded.phone, qr_code = excluded.qr_code`,
  );

  const issued = [];
  try {
    for (const attendee of attendees) {
      const requestId = deterministicUuid(`${batch}:${attendee.phone}:${attendee.name}`);
      const nowIso = new Date().toISOString();
      const created = insertCheckin.get(randomUUID(), requestId, attendee.name, attendee.phone, nowIso);
      const record = created ?? selectCheckin.get(requestId);
      const qr = signCheckinTicket(record.id, signingKey);
      const issuedAtMs = Date.parse(record.issued_at) || Date.now();
      upsertApp.run(record.id, attendee.phone, record.name, qr, issuedAtMs, Date.now());
      issued.push({ id: record.id, name: record.name, phone: attendee.phone, qr, issuedAtMs, newlyCreated: Boolean(created) });
    }
  } finally {
    checkinDb.close();
    appDb.close();
  }

  console.log(`Synced ${issued.length} tickets (${issued.filter((x) => x.newlyCreated).length} newly issued).`);

  if (!sendSms) return;

  const apiKey = process.env.IDEKAVAN_API_KEY;
  const sender = process.env.IDEKAVAN_SENDER;
  if (!apiKey || !sender) throw new Error("IDEKAVAN_API_KEY and IDEKAVAN_SENDER are required for --send-sms");

  const smsLog = existsSync(smsLogPath) ? JSON.parse(readFileSync(smsLogPath, "utf8")) : {};
  const byPhone = new Map();
  for (const item of issued) {
    const list = byPhone.get(item.phone) ?? [];
    list.push(item);
    byPhone.set(item.phone, list);
  }

  let sentCount = 0;
  let failedCount = 0;
  for (const [phone, tickets] of byPhone.entries()) {
    if (smsLog[phone]?.accepted) continue;
    const names = tickets.map((t) => t.name).join(" و ");
    const text =
      typeof args["sms-template"] === "string"
        ? args["sms-template"].replaceAll("{name}", names).replaceAll("{url}", ticketUrl)
        : `سلام ${names} عزیز\n\nبلیط ایونت اجرای زنده کومر به همراه کارائوکه برای شما صادر شد\n\nبرای مشاهده بلیط در پروفایل خود با همین شماره وارد وبسایت همقدم شوید یا ثبت نام کنید\n\n${ticketUrl}\n\nبا تشکر از حضورتون\nتیم همقدم\nلطفا نیم ساعت قبل اجرا در مکان حضور داشته باشید\n\nآدرس:تهران، پاسداران، نبش بوستان پنجم، ساختمان سام (سام فود هال)، طبقه B، گیم سنتر جست`;
    const result = await sendIdekavanSms({
      apiKey,
      sender,
      phone,
      text,
      udh: `hg-ticket-${phone}`,
    });
    smsLog[phone] = { ...result, names, at: new Date().toISOString() };
    writeFileSync(smsLogPath, JSON.stringify(smsLog, null, 2));
    if (result.accepted) sentCount++;
    else {
      failedCount++;
      console.error("SMS rejected", { phone, status: result.status, resultCode: result.envelope?.resultCode, messageId: result.messageId });
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  console.log(`SMS complete: ${sentCount} accepted, ${failedCount} failed.`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
