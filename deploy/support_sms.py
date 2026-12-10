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


def parse_recipients(value):
    """Comma-separated international numbers; the first one is the original recipient."""
    numbers = [part.strip().removeprefix("+") for part in value.split(",") if part.strip()]
    if not numbers or len(set(numbers)) != len(numbers) or not all(re.fullmatch(r"989\d{9}", n) for n in numbers):
        raise ValueError("Invalid support SMS destination")
    return numbers


def open_queue(state_path, inbox_path, now, numbers):
    db = sqlite3.connect(state_path, uri=True)
    try:
        db.execute("ATTACH DATABASE ? AS inbox", (Path(inbox_path).resolve(strict=True).as_uri() + "?mode=ro",))
        with db:
            db.execute("CREATE TABLE IF NOT EXISTS recipients (number TEXT PRIMARY KEY, since_ms INTEGER NOT NULL)")
            db.execute("""CREATE TABLE IF NOT EXISTS alerts (
                ticket_id TEXT NOT NULL, number TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
                next_ms INTEGER NOT NULL DEFAULT 0, provider_id TEXT, accepted_ms INTEGER,
                PRIMARY KEY (ticket_id, number)
            )""")
            tables = {name for (name,) in db.execute("SELECT name FROM main.sqlite_master WHERE type='table'")}
            if "deliveries" in tables:
                # The single-recipient queue belonged to the first configured number.
                db.execute("""INSERT OR IGNORE INTO recipients
                    SELECT ?, since_ms FROM activation WHERE id=1""", (numbers[0],))
                db.execute("""INSERT OR IGNORE INTO alerts
                    SELECT ticket_id, ?, attempts, next_ms, provider_id, accepted_ms FROM deliveries""", (numbers[0],))
                db.execute("DROP TABLE deliveries")
                db.execute("DROP TABLE IF EXISTS activation")
            # A newly added number only hears about requests received after it was added.
            db.executemany("INSERT OR IGNORE INTO recipients VALUES (?, ?)", [(n, now) for n in numbers])
            marks = ",".join("?" * len(numbers))
            db.execute(f"""INSERT OR IGNORE INTO alerts (ticket_id, number)
                SELECT m.id, r.number FROM inbox.contact_messages m
                JOIN recipients r ON m.created_at >= r.since_ms WHERE r.number IN ({marks})""", numbers)
        return db
    except BaseException:
        db.close()
        raise


def deliver(db, send, clock, numbers):
    marks = ",".join("?" * len(numbers))
    for _ in range(10 * len(numbers)):
        now = clock()
        with db:
            # Claim one row before sending. Concurrent runs skip this claim and a crash expires it.
            row = db.execute(f"""UPDATE alerts SET attempts=attempts+1, next_ms=?
                WHERE rowid=(SELECT rowid FROM alerts WHERE provider_id IS NULL AND next_ms<=?
                    AND number IN ({marks}) ORDER BY next_ms, rowid LIMIT 1)
                RETURNING rowid, ticket_id, number, attempts""", (now + 180_000, now, *numbers)).fetchone()
        if not row:
            break
        rowid, ticket_id, number, attempt = row
        try:
            provider_id = send(ticket_id, number)
        except (HTTPException, OSError, ValueError) as exc:
            retry_ms = min(3_600_000, 60_000 * 2 ** min(attempt - 1, 6))
            with db:
                db.execute("UPDATE alerts SET next_ms=? WHERE rowid=? AND attempts=?",
                           (clock() + retry_ms, rowid, attempt))
            print(f"Support SMS deferred after attempt {attempt} ({type(exc).__name__})", flush=True)
        else:
            with db:
                db.execute("UPDATE alerts SET provider_id=?, accepted_ms=? WHERE rowid=? AND attempts=?",
                           (provider_id, clock(), rowid, attempt))
            print("Support SMS accepted by provider", flush=True)


def main():
    numbers = parse_recipients(os.environ["SUPPORT_SMS_TO"])
    key, sender = os.environ["IDEKAVAN_API_KEY"], os.environ["IDEKAVAN_SENDER"]
    if not key or not sender:
        raise ValueError("Missing SMS provider configuration")

    def clock():
        return time.time_ns() // 1_000_000

    with closing(open_queue(Path(os.environ["STATE_DIRECTORY"]) / "queue.sqlite",
                            os.environ["SUPPORT_DB"], clock(), numbers)) as db:
        deliver(db, lambda ticket, number: send_sms(ticket, number, key, sender), clock, numbers)


if __name__ == "__main__":
    main()
