#!/usr/bin/env python3
"""Install a Hamghadam Studio release zip with the live event picker. Python 3.10+.

The designer ships a self-contained zip (index.html, health.json, NOTICES.txt).
This script verifies it, adds the event picker from this directory, and switches
/studio/ to the new release in one atomic symlink change.
"""
import argparse
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import sys
import zipfile

HERE = Path(__file__).resolve().parent
MEMBERS = {"index.html", "health.json", "NOTICES.txt"}
VERSION = re.compile(r"\d+\.\d+\.\d+\Z")
MAX_INDEX_BYTES = 64 * 1024 * 1024
# Each anchor must occur exactly once so the picker can never land in the wrong place.
ANCHORS = {
    "css": "</style></head>",
    "html": '<aside id="edit">\n',
    "js": "</body>",
}


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def read_release(archive):
    with zipfile.ZipFile(archive) as release:
        names = set(release.namelist())
        if names != MEMBERS:
            raise ValueError(f"Expected exactly {sorted(MEMBERS)} in the zip, found {sorted(names)}")
        if release.getinfo("index.html").file_size > MAX_INDEX_BYTES:
            raise ValueError("index.html is unexpectedly large")
        return {name: release.read(name) for name in MEMBERS}


def build(files, picker_dir=HERE):
    """Return the files to publish, or raise before anything is written."""
    health = json.loads(files["health.json"])
    if health.get("application") != "Hamghadam Studio" or not VERSION.fullmatch(str(health.get("version", ""))):
        raise ValueError("health.json does not describe a Hamghadam Studio release")
    if sha256(files["index.html"]) != health.get("indexSha256"):
        raise ValueError("index.html does not match the checksum in health.json")
    page = files["index.html"].decode("utf-8")
    if 'id="hgEventPicker"' in page:
        raise ValueError("This index.html already contains the event picker")
    if f'"version":"{health["version"]}"' not in page:
        raise ValueError("index.html and health.json report different versions")
    for name, anchor in ANCHORS.items():
        if page.count(anchor) != 1:
            raise ValueError(f"Cannot place the picker {name}: expected one {anchor!r}")
    css = (picker_dir / "event-picker.css").read_text(encoding="utf-8")
    html = (picker_dir / "event-picker.html").read_text(encoding="utf-8")
    js = (picker_dir / "event-picker.js").read_text(encoding="utf-8")
    page = page.replace(ANCHORS["css"], css + ANCHORS["css"])
    page = page.replace(ANCHORS["html"], ANCHORS["html"] + html)
    page = page.replace(ANCHORS["js"], "<script>\n" + js + "</script>\n" + ANCHORS["js"])
    index = page.encode("utf-8")
    published_health = {
        "application": health["application"],
        "version": health["version"],
        "indexSha256": sha256(index),
        "upstreamIndexSha256": health["indexSha256"],
    }
    return {
        "index.html": index,
        # Nginx serves this with gzip_static; mtime=0 keeps rebuilds byte-identical.
        "index.html.gz": gzip.compress(index, compresslevel=9, mtime=0),
        "health.json": (json.dumps(published_health, indent=2, ensure_ascii=False) + "\n").encode(),
        "NOTICES.txt": files["NOTICES.txt"],
    }


def install(published, version, current, releases):
    """Write a new release directory and atomically point `current` at it."""
    if current.exists() and not current.is_symlink():
        raise RuntimeError(f"{current} must be a symlink to a release directory")
    releases.mkdir(mode=0o755, parents=True, exist_ok=True)
    target = releases / f"{version}.{secrets.token_hex(3)}"
    target.mkdir(mode=0o755)
    for name, data in published.items():
        path = target / name
        path.write_bytes(data)
        path.chmod(0o644)
    target.chmod(0o755)
    pending = current.with_name(f".{current.name}.{os.getpid()}")
    pending.unlink(missing_ok=True)
    pending.symlink_to(target)
    pending.replace(current)
    return target


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("zip", type=Path, help="Studio release zip from the designer")
    parser.add_argument("--current", type=Path, default=Path("/var/www/hamghadam-studio"))
    parser.add_argument("--releases", type=Path, default=Path("/var/www/hamghadam-studio-releases"))
    parser.add_argument("--output", type=Path, help="Only build into this directory; do not switch /studio/")
    args = parser.parse_args(argv)
    os.umask(0o022)
    published = build(read_release(args.zip))
    version = json.loads(published["health.json"])["version"]
    if args.output:
        args.output.mkdir(parents=True, exist_ok=True)
        for name, data in published.items():
            (args.output / name).write_bytes(data)
        print(f"Built Studio {version} in {args.output}")
        return
    target = install(published, version, args.current, args.releases)
    print(f"Studio {version} is live from {target}")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, RuntimeError, zipfile.BadZipFile) as error:
        sys.exit(f"Studio install failed: {error}")
