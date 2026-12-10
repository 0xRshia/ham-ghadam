import gzip
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

SOURCE = Path(__file__).resolve().parents[1] / "deploy" / "studio" / "install.py"
SPEC = importlib.util.spec_from_file_location("studio_install", SOURCE)
studio = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(studio)

PAGE = ('<!doctype html><html><head><style>body{}\n</style></head>\n<body>\n<main>\n<aside id="edit">\n'
        '<section>edit</section></aside></main>\n<script>const STUDIO_CONFIG={"version":"1.4.0"};</script>\n'
        '</body>\n</html>\n')


def release(page=PAGE, version="1.4.0", checksum=None, extra=None):
    index = page.encode()
    health = {"application": "Hamghadam Studio", "version": version,
              "indexSha256": checksum or hashlib.sha256(index).hexdigest()}
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("index.html", index)
        archive.writestr("health.json", json.dumps(health))
        archive.writestr("NOTICES.txt", "notices")
        if extra:
            archive.writestr(extra, "x")
    buffer.seek(0)
    return buffer


class StudioInstallTest(unittest.TestCase):
    def test_picker_is_injected_once_and_health_tracks_both_checksums(self):
        published = studio.build(studio.read_release(release()))
        page = published["index.html"].decode()
        self.assertEqual(page.count('id="hgEventPicker"'), 1)
        self.assertLess(page.index(".hg-picker{"), page.index("</style></head>"))
        self.assertLess(page.index('<aside id="edit">'), page.index('id="hgEventPicker"'))
        self.assertLess(page.index("STUDIO_CONFIG"), page.index("loadEventCatalog"))
        self.assertLess(page.index("loadEventCatalog"), page.index("</body>"))
        self.assertEqual(gzip.decompress(published["index.html.gz"]), published["index.html"])
        health = json.loads(published["health.json"])
        self.assertEqual(health["indexSha256"], hashlib.sha256(published["index.html"]).hexdigest())
        self.assertEqual(health["upstreamIndexSha256"], hashlib.sha256(PAGE.encode()).hexdigest())
        self.assertEqual(health["version"], "1.4.0")
        # Rebuilding is byte-identical, so a redeploy never changes a verified release.
        self.assertEqual(studio.build(studio.read_release(release())), published)

    def test_unsafe_or_unexpected_releases_are_rejected_before_writing(self):
        cases = {
            "checksum": release(checksum="0" * 64),
            "extra file": release(extra="../evil.html"),
            "missing anchor": release(PAGE.replace('<aside id="edit">\n', "<aside>\n")),
            "duplicate anchor": release(PAGE.replace("</body>", "</body></body>")),
            "already patched": release(PAGE.replace("<main>", '<main><i id="hgEventPicker"></i>')),
            "version mismatch": release(version="1.5.0"),
        }
        for name, archive in cases.items():
            with self.subTest(name), self.assertRaises(ValueError):
                studio.build(studio.read_release(archive))

    def test_install_switches_the_symlink_and_keeps_the_previous_release(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            current, releases = root / "studio", root / "releases"
            published = studio.build(studio.read_release(release()))
            first = studio.install(published, "1.4.0", current, releases)
            second = studio.install(published, "1.4.0", current, releases)
            self.assertEqual(current.resolve(), second.resolve())
            self.assertTrue((first / "index.html").is_file())
            self.assertEqual((current / "index.html").read_bytes(), published["index.html"])
            self.assertEqual(oct((second / "index.html").stat().st_mode & 0o777), "0o644")
            self.assertEqual([p.name for p in root.iterdir() if p.name.startswith(".")], [])

    def test_a_real_directory_is_never_replaced(self):
        with tempfile.TemporaryDirectory() as directory:
            current = Path(directory) / "studio"
            current.mkdir()
            with self.assertRaises(RuntimeError):
                studio.install({"index.html": b""}, "1.4.0", current, Path(directory) / "releases")


if __name__ == "__main__":
    unittest.main()
