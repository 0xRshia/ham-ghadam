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
    def test_only_new_requests_and_retry_after_restart(self):
        with tempfile.TemporaryDirectory() as tmp:
            inbox, queue = Path(tmp) / "app.sqlite", Path(tmp) / "queue.sqlite"
            with closing(sqlite3.connect(inbox)) as app:
                app.execute("CREATE TABLE contact_messages (id TEXT PRIMARY KEY, created_at INTEGER, status TEXT)")
                app.execute("INSERT INTO contact_messages VALUES ('old', 10, 'new')")
                app.commit()
                with closing(sms.open_queue(queue, inbox, 20)) as db:
                    self.assertEqual(db.execute("SELECT count(*) FROM deliveries").fetchone()[0], 0)
                app.execute("UPDATE contact_messages SET status='closed' WHERE id='old'")
                app.executemany("INSERT INTO contact_messages VALUES (?, 21, 'new')", [('a',), ('b',)])
                app.commit()
            send = Mock(side_effect=[OSError(), "accepted-b", "accepted-a"])
            for now in (30, 31, 60_030, 90_000):
                with closing(sms.open_queue(queue, inbox, now)) as db:
                    sms.deliver(db, send, lambda: now)
            self.assertEqual([call.args[0] for call in send.call_args_list], ['a', 'b', 'a'])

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
