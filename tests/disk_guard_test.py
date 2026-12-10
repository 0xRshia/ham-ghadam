"""Exercise the disk guard against a fake Docker host; no real images are touched."""
import fcntl
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest import mock

SOURCE = Path(__file__).resolve().parents[1] / "deploy" / "disk-guard.py"
SPEC = importlib.util.spec_from_file_location("disk_guard", SOURCE)
guard = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(guard)


def sha(n):
    return f"{n:040x}"


class FakeDocker:
    def __init__(self):
        self.tags = {}  # reference -> (image id, created)
        self.containers = []
        self.calls = []
        self.refuse = set()

    def add(self, reference, image, day):
        self.tags[reference] = (image, f"2026-12-{day:02d} 10:00:00 +0330 +0330")

    def run(self, args, capture=False):
        self.calls.append(args)
        if args[:3] == ["docker", "image", "ls"]:
            return "\n".join(json.dumps({"Repository": ref.rsplit(":", 1)[0], "Tag": ref.rsplit(":", 1)[1],
                                         "ID": image, "CreatedAt": created})
                             for ref, (image, created) in self.tags.items())
        if args[:2] == ["docker", "ps"]:
            return "\n".join(f"c{i}" for i in range(len(self.containers)))
        if args[:2] == ["docker", "inspect"]:
            return "\n".join(self.containers)
        if args[:3] == ["docker", "image", "rm"]:
            if args[3] in self.refuse:
                raise subprocess.CalledProcessError(1, args)
            del self.tags[args[3]]
            return ""
        if args[:3] in (["docker", "image", "prune"], ["docker", "builder", "prune"]) or args[0] == "git":
            return ""
        raise AssertionError(f"Unexpected command {args}")


class DiskGuardTest(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)
        self.docker = FakeDocker()
        patcher = mock.patch.object(guard, "run", side_effect=self.docker.run)
        patcher.start()
        self.addCleanup(patcher.stop)
        mock.patch.object(guard, "log").start()
        self.addCleanup(mock.patch.stopall)
        self.state = self.root / "state"
        (self.state / "releases").mkdir(parents=True)
        (self.state / "transactions").mkdir()
        # Ten deploys: release N runs, and its rollback tags pin release N-1.
        for n in range(1, 11):
            self.docker.add(f"app-release:{sha(n)}", f"sha256:{n}", n)
            (self.state / "releases" / sha(n)).mkdir()
            if n > 1:
                txn = f"{sha(n)[:12]}-{n}"
                self.docker.add(f"app-rollback-app:{txn}", f"sha256:{n - 1}", n - 1)
                (self.state / "transactions" / txn).mkdir()
        (self.state / "current.json").write_text(json.dumps({"commit": sha(10)}))
        self.docker.add("unrelated:latest", "sha256:other", 1)
        self.docker.containers = ["sha256:10"]
        self.config = {
            "keep": 3,
            "repositories": ["app-release", "app-rollback-app"],
            "deployments": [{"state_dir": str(self.state), "release_repository": "app-release",
                             "rollback_repositories": ["app-rollback-app"]}],
        }

    def sweep(self, dry_run=False):
        guard.Guard(self.config, dry_run).sweep()

    def test_keeps_newest_releases_rollbacks_and_matching_state(self):
        self.sweep()
        releases = sorted(ref for ref in self.docker.tags if ref.startswith("app-release:"))
        self.assertEqual(releases, [f"app-release:{sha(n)}" for n in (8, 9, 10)])
        rollbacks = sorted(self.docker.tags[ref][0] for ref in self.docker.tags if ref.startswith("app-rollback-app:"))
        self.assertEqual(rollbacks, ["sha256:7", "sha256:8", "sha256:9"])
        self.assertIn("unrelated:latest", self.docker.tags)
        self.assertEqual(sorted(p.name for p in (self.state / "releases").iterdir()), [sha(n) for n in (8, 9, 10)])
        self.assertEqual(sorted(p.name for p in (self.state / "transactions").iterdir()),
                         sorted(f"{sha(n)[:12]}-{n}" for n in (8, 9, 10)))

    def test_images_used_by_any_container_and_the_current_release_survive(self):
        self.docker.containers = ["sha256:2", "sha256:10"]
        (self.state / "current.json").write_text(json.dumps({"commit": sha(1)}))
        self.sweep()
        self.assertIn(f"app-release:{sha(2)}", self.docker.tags)
        self.assertTrue((self.state / "releases" / sha(1)).is_dir())

    def test_docker_refusal_keeps_the_tag_and_its_state(self):
        self.docker.refuse.add(f"app-release:{sha(1)}")
        self.sweep()
        self.assertIn(f"app-release:{sha(1)}", self.docker.tags)
        self.assertTrue((self.state / "releases" / sha(1)).is_dir())

    def test_dry_run_changes_nothing(self):
        before = dict(self.docker.tags)
        self.sweep(dry_run=True)
        self.assertEqual(self.docker.tags, before)
        self.assertEqual(len(list((self.state / "releases").iterdir())), 10)
        self.assertFalse(any(call[:3] == ["docker", "image", "rm"] or call[1:3] == ["builder", "prune"]
                             for call in self.docker.calls))

    def test_symlinked_releases_keep_the_live_one_and_recent_previous(self):
        releases = self.root / "studio-releases"
        releases.mkdir()
        for n in range(5):
            path = releases / f"1.{n}.0"
            path.mkdir()
            os.utime(path, (n, n))
        current = self.root / "studio"
        current.symlink_to(releases / "1.1.0")
        self.config["symlinked_releases"] = [{"current": str(current), "releases": str(releases), "keep": 2}]
        self.sweep()
        self.assertEqual(sorted(p.name for p in releases.iterdir()), ["1.1.0", "1.4.0"])

    def test_keep_below_two_is_rejected(self):
        with self.assertRaises(ValueError):
            guard.Guard({"keep": 1})

    def test_a_held_deployment_lock_skips_the_run(self):
        lock_path = self.state / "deployment.lock"
        config = self.root / "guard.json"
        config.write_text(json.dumps({**self.config, "locks": [str(lock_path)]}))
        with lock_path.open("w") as held, mock.patch.object(guard.os, "geteuid", return_value=0):
            fcntl.flock(held, fcntl.LOCK_EX)
            guard.main(["--config", str(config)])
        self.assertEqual(self.docker.calls, [])


if __name__ == "__main__":
    unittest.main()
