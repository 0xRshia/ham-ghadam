#!/usr/bin/env python3
"""Publish aggregate visit history and anonymous admissions for Operations."""

import argparse
from collections import defaultdict
from contextlib import closing
from datetime import datetime, timezone
import gzip
import json
import os
from pathlib import Path
import re
import sqlite3
import tempfile
from urllib.parse import parse_qs, unquote
from zoneinfo import ZoneInfo


TEHRAN = ZoneInfo('Asia/Tehran')
REQUEST = re.compile(r'^\S+ \S+ \S+ \[([^\]]+)\] "GET (\S+) HTTP/[^" ]+" (200|304) \S+ "[^"]*" "([^"]*)"')
AUTOMATED = re.compile(r'bot\b|crawler|spider|preview|headless|^-$|curl/|wget/|python-|^$', re.I)


def database(path):
    return closing(sqlite3.connect(path.resolve(strict=True).as_uri() + '?mode=ro', uri=True))


def historical_requests(directory, app, blog):
    with database(app) as db:
        event_ids = {row[0] for row in db.execute('SELECT id FROM events WHERE sample = 0')}
    with database(blog) as db:
        slugs = {row[0] for row in db.execute("SELECT slug FROM posts WHERE kind = 'article' AND status = 'published'")}
    daily = defaultdict(lambda: {'event': 0, 'journal': 0})
    for path in directory.glob('access.log*'):
        if not re.fullmatch(r'access\.log(?:\.\d+(?:\.gz)?)?', path.name):
            continue
        open_log = gzip.open if path.suffix == '.gz' else open
        with open_log(path, 'rt', encoding='utf-8', errors='replace') as log:
            for line in log:
                match = REQUEST.match(line)
                if not match or AUTOMATED.search(match[4]):
                    continue
                path_string, _, query = match[2].partition('?')
                if '_rsc' in parse_qs(query, keep_blank_values=True):
                    continue
                parts = unquote(path_string).strip('/').split('/')
                if len(parts) != 2:
                    continue
                section, key = parts
                if section == 'events' and key in event_ids:
                    kind = 'event'
                elif section == 'blog' and key in slugs:
                    kind = 'journal'
                else:
                    continue
                try:
                    date = datetime.strptime(match[1], '%d/%b/%Y:%H:%M:%S %z').astimezone(TEHRAN).date().isoformat()
                except ValueError:
                    continue
                daily[date][kind] += 1
    return dict(daily)


def scanner_admissions(path):
    with database(path) as db:
        rows = db.execute('SELECT checked_in_at FROM tickets WHERE checked_in_at IS NOT NULL ORDER BY checked_in_at')
        return [round(datetime.fromisoformat(value.replace('Z', '+00:00')).timestamp() * 1000) for value, in rows]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--scanner', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--logs', type=Path)
    parser.add_argument('--app', type=Path)
    parser.add_argument('--blog', type=Path)
    args = parser.parse_args()
    if args.logs and not (args.app and args.blog):
        parser.error('--logs requires --app and --blog')

    previous = json.loads(args.output.read_text()) if args.output.exists() else {}
    visits = previous.get('visits', {})
    if args.logs:
        visits.update(historical_requests(args.logs, args.app, args.blog))
    scans = scanner_admissions(args.scanner)
    snapshot = {'scans': scans, 'visits': visits, 'updated': datetime.now(timezone.utc).isoformat()}
    with tempfile.NamedTemporaryFile(mode='w', dir=args.output.parent, delete=False, encoding='utf-8') as handle:
        temporary = Path(handle.name)
        try:
            json.dump(snapshot, handle, separators=(',', ':'))
            handle.flush()
            # The parent directory is the environment's private app-data volume.
            os.chmod(temporary, 0o644)
            os.replace(temporary, args.output)
        finally:
            temporary.unlink(missing_ok=True)
    print(f'{len(scans)} scanner admissions, {sum(sum(day.values()) for day in visits.values())} matched historical page requests')


if __name__ == '__main__':
    main()
