"""Notify the support team about newly received contact messages on the VPS."""

import json
import os
import re
import sqlite3
import time
from contextlib import closing
from http.client import HTTPException, HTTPSConnection
from pathlib import Path


INBOX_LINK = "https://web.hmghadam.app/fast/ops#tickets"
NOTICE = "هم‌قدم\nیک درخواست پشتیبانی جدید ثبت شد."


def send_sms(ticket_id, recipient, api_key, sender):
    for text in (NOTICE + "\n" + INBOX_LINK, NOTICE + "\nپنل عملیات، بخش پشتیبانی"):
        payload = [{"SourceAddress": sender, "DestinationAddress": recipient, "MessageText": text,
                    "DataCoding": 8, "udh": ticket_id}]
        with closing(HTTPSConnection("api.m.idekavan.com", timeout=12)) as conn:
            conn.request("POST", "/api/message/send", json.dumps(payload).encode(),
                         {"X-API-Key": api_key, "Content-Type": "application/json"})
            with conn.getresponse() as response:
                if not 200 <= response.status < 300:
                    raise ValueError(f"SMS provider HTTP {response.status}")
                result = json.load(response)
        if not isinstance(result, dict):
            raise ValueError("Invalid SMS provider response")
        entries = result.get("data")
        uid = entries[0] if isinstance(entries, list) and entries else None
        if (result.get("succeeded") is True and result.get("resultCode") == 100
                and isinstance(uid, str) and uid.strip() and not re.fullmatch(r"-?\d{1,3}", uid)):
            return uid
        if str(uid) not in {"-21", "-32"}:
            break
    raise ValueError("SMS provider rejected message")


def open_queue(state_path, inbox_path, now):
    db = sqlite3.connect(state_path, uri=True)
    try:
        db.execute("ATTACH DATABASE ? AS inbox", (Path(inbox_path).resolve(strict=True).as_uri() + "?mode=ro",))
        with db:
            db.execute("CREATE TABLE IF NOT EXISTS activation (id INTEGER PRIMARY KEY, since_ms INTEGER NOT NULL)")
            db.execute("INSERT OR IGNORE INTO activation VALUES (1, ?)", (now,))
            db.execute("""CREATE TABLE IF NOT EXISTS deliveries (
                ticket_id TEXT PRIMARY KEY, attempts INTEGER NOT NULL DEFAULT 0,
                next_ms INTEGER NOT NULL DEFAULT 0, provider_id TEXT, accepted_ms INTEGER
            )""")
            db.execute("""INSERT OR IGNORE INTO deliveries (ticket_id)
                SELECT id FROM inbox.contact_messages WHERE created_at >= (SELECT since_ms FROM activation WHERE id=1)""")
        return db
    except BaseException:
        db.close()
        raise


def deliver(db, send, clock):
    for _ in range(10):
        now = clock()
        with db:
            # Claim one row before sending. Concurrent runs skip this claim and a crash expires it.
            row = db.execute("""UPDATE deliveries SET attempts=attempts+1, next_ms=?
                WHERE ticket_id=(SELECT ticket_id FROM deliveries
                    WHERE provider_id IS NULL AND next_ms<=? ORDER BY next_ms, rowid LIMIT 1)
                RETURNING ticket_id, attempts""", (now + 180_000, now)).fetchone()
        if not row:
            break
        ticket_id, attempt = row
        try:
            provider_id = send(ticket_id)
        except (HTTPException, OSError, ValueError) as exc:
            retry_ms = min(3_600_000, 60_000 * 2 ** min(attempt - 1, 6))
            with db:
                db.execute("UPDATE deliveries SET next_ms=? WHERE ticket_id=? AND attempts=?",
                           (clock() + retry_ms, ticket_id, attempt))
            print(f"Support SMS deferred after attempt {attempt} ({type(exc).__name__})", flush=True)
        else:
            with db:
                db.execute("UPDATE deliveries SET provider_id=?, accepted_ms=? WHERE ticket_id=? AND attempts=?",
                           (provider_id, clock(), ticket_id, attempt))
            print("Support SMS accepted by provider", flush=True)


def main():
    recipient = os.environ["SUPPORT_SMS_TO"].removeprefix("+")
    if not re.fullmatch(r"989\d{9}", recipient):
        raise ValueError("Invalid support SMS destination")
    key, sender = os.environ["IDEKAVAN_API_KEY"], os.environ["IDEKAVAN_SENDER"]
    if not key or not sender:
        raise ValueError("Missing SMS provider configuration")

    def clock():
        return time.time_ns() // 1_000_000

    with closing(open_queue(Path(os.environ["STATE_DIRECTORY"]) / "queue.sqlite",
                            os.environ["SUPPORT_DB"], clock())) as db:
        deliver(db, lambda ticket: send_sms(ticket, recipient, key, sender), clock)


if __name__ == "__main__":
    main()
