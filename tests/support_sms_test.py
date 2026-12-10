import io
import json
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import Mock, patch

from deploy import support_sms as sms


class SupportSmsTest(unittest.TestCase):
    def inbox(self, tmp):
        inbox = Path(tmp) / "app.sqlite"
        with closing(sqlite3.connect(inbox)) as app:
            app.execute("CREATE TABLE contact_messages (id TEXT PRIMARY KEY, created_at INTEGER, status TEXT)")
            app.commit()
        return inbox

    def add(self, inbox, *rows):
        with closing(sqlite3.connect(inbox)) as app:
            app.executemany("INSERT INTO contact_messages VALUES (?, ?, 'new')", rows)
            app.commit()

    def test_only_new_requests_and_retry_after_restart(self):
        with tempfile.TemporaryDirectory() as tmp:
            inbox, queue = self.inbox(tmp), Path(tmp) / "queue.sqlite"
            self.add(inbox, ('old', 10))
            with closing(sms.open_queue(queue, inbox, 20, ['989000000001'])) as db:
                self.assertEqual(db.execute("SELECT count(*) FROM alerts").fetchone()[0], 0)
            self.add(inbox, ('a', 21), ('b', 21))
            send = Mock(side_effect=[OSError(), "accepted-b", "accepted-a"])
            for now in (30, 31, 60_030, 90_000):
                with closing(sms.open_queue(queue, inbox, now, ['989000000001'])) as db:
                    sms.deliver(db, send, lambda: now, ['989000000001'])
            self.assertEqual([call.args[0] for call in send.call_args_list], ['a', 'b', 'a'])

    def test_each_number_is_tracked_separately_and_new_numbers_skip_history(self):
        first, second = '989000000001', '989000000002'
        with tempfile.TemporaryDirectory() as tmp:
            inbox, queue = self.inbox(tmp), Path(tmp) / "queue.sqlite"
            with closing(sms.open_queue(queue, inbox, 10, [first])) as db:
                pass
            self.add(inbox, ('before-second', 15))
            self.add(inbox, ('after-second', 25))
            # The second number fails once; the first must not be messaged again.
            failures = [('after-second', second)]

            def provider(ticket, number):
                if (ticket, number) in failures:
                    failures.remove((ticket, number))
                    raise OSError()
                return f"{ticket}/{number}"
            send = Mock(side_effect=provider)
            for now in (20, 120_000):
                with closing(sms.open_queue(queue, inbox, now, [first, second])) as db:
                    sms.deliver(db, send, lambda: now, [first, second])
            calls = [call.args for call in send.call_args_list]
            self.assertEqual(sorted(calls[:3]), [('after-second', first), ('after-second', second), ('before-second', first)])
            self.assertEqual(calls[3:], [('after-second', second)])
            with closing(sqlite3.connect(queue)) as db:
                self.assertEqual(db.execute("SELECT count(*) FROM alerts WHERE provider_id IS NULL").fetchone()[0], 0)
            # Removing a number stops its pending retries.
            self.add(inbox, ('later', 200_000))
            send.reset_mock(side_effect=True)
            send.return_value = "ok"
            with closing(sms.open_queue(queue, inbox, 300_000, [second])) as db:
                sms.deliver(db, send, lambda: 300_000, [second])
            self.assertEqual([call.args for call in send.call_args_list], [('later', second)])

    def test_single_recipient_queue_is_migrated_to_the_first_number(self):
        with tempfile.TemporaryDirectory() as tmp:
            inbox, queue = self.inbox(tmp), Path(tmp) / "queue.sqlite"
            with closing(sqlite3.connect(queue)) as old:
                old.execute("CREATE TABLE activation (id INTEGER PRIMARY KEY, since_ms INTEGER NOT NULL)")
                old.execute("INSERT INTO activation VALUES (1, 50)")
                old.execute("""CREATE TABLE deliveries (ticket_id TEXT PRIMARY KEY, attempts INTEGER NOT NULL DEFAULT 0,
                    next_ms INTEGER NOT NULL DEFAULT 0, provider_id TEXT, accepted_ms INTEGER)""")
                old.execute("INSERT INTO deliveries VALUES ('sent', 1, 0, 'uid', 60)")
                old.commit()
            self.add(inbox, ('sent', 55), ('pending', 70), ('ancient', 40))
            send = Mock(return_value="uid-2")
            with closing(sms.open_queue(queue, inbox, 1000, ['989000000001', '989000000002'])) as db:
                sms.deliver(db, send, lambda: 1000, ['989000000001', '989000000002'])
                tables = {name for (name,) in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            self.assertNotIn("deliveries", tables)
            self.assertEqual([call.args for call in send.call_args_list], [('pending', '989000000001')])

    def test_recipient_list_validation(self):
        self.assertEqual(sms.parse_recipients("+989303853647, +989202416906"), ['989303853647', '989202416906'])
        for value in ("", "+98912", "+989303853647,+989303853647", "+989303853647;+989202416906", "+14155550100"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                sms.parse_recipients(value)

    @patch.object(sms, 'HTTPSConnection')
    def test_alert_payload_and_provider_rejection(self, connect):
        def response(entry):
            stream = io.BytesIO(json.dumps({"succeeded": True, "resultCode": 100, "data": [entry]}).encode())
            stream.status = 200
            return stream

        connection = connect.return_value
        connection.getresponse.side_effect = [response('-32'), response('message-uid'), response('0')]
        self.assertEqual(sms.send_sms('ticket-id', 'recipient', 'key', 'sender'), 'message-uid')
        first, plain = [json.loads(c.args[2])[0] for c in connection.request.call_args_list]
        self.assertEqual(first['DestinationAddress'], 'recipient')
        self.assertEqual(first['udh'], 'ticket-id')
        self.assertIn(sms.INBOX_LINK, first['MessageText'])
        self.assertNotIn(sms.INBOX_LINK, plain['MessageText'])
        with self.assertRaises(ValueError):
            sms.send_sms('other-ticket', 'recipient', 'key', 'sender')
