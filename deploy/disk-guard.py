#!/usr/bin/env python3
"""Keep the shared VPS disk from filling with old Hamghadam releases. Python 3.10+.

Every deploy leaves a ~750 MB image, two rollback tags, a source tree and a
transaction snapshot behind. This root-run timer keeps the newest few of each,
never touches an image that any container uses, and skips its run while a
deployment holds its lock.
"""
import argparse
import contextlib
import fcntl
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time

CONFIG = Path("/etc/hamghadam-disk-guard.json")
COMMIT = re.compile(r"[0-9a-f]{40}\Z")
GIB = 1024 ** 3


def log(message):
    print(message, flush=True)


def run(args, capture=False):
    result = subprocess.run(args, check=True, text=True,
                            stdout=subprocess.PIPE if capture else subprocess.DEVNULL)
    return result.stdout.strip() if capture else ""


class Guard:
    def __init__(self, config, dry_run=False):
        self.config = config
        self.keep = config.get("keep", 3)
        if type(self.keep) is not int or self.keep < 2:
            raise ValueError("keep must be an integer of at least 2 so a rollback image always remains")
        self.dry_run = dry_run
        self.removed = []

    def remove_tag(self, reference):
        if self.dry_run:
            self.removed.append(reference)
            return
        try:
            run(["docker", "image", "rm", reference])
            self.removed.append(reference)
        except subprocess.CalledProcessError:
            # Docker refuses to drop the last tag of an image a container still uses.
            log(f"Kept {reference}: Docker refused to remove it")

    def remove_tree(self, path):
        if not self.dry_run:
            shutil.rmtree(path)
        self.removed.append(str(path))

    def images(self):
        """{image id: (created, [repository:tag, ...])} for tagged images."""
        catalog = {}
        for line in run(["docker", "image", "ls", "--no-trunc", "--format", "{{json .}}"], capture=True).splitlines():
            row = json.loads(line)
            if "<none>" in (row["Repository"], row["Tag"]):
                continue
            created, references = catalog.setdefault(row["ID"], (row["CreatedAt"][:19], []))
            references.append(f'{row["Repository"]}:{row["Tag"]}')
        return catalog

    def images_in_use(self):
        containers = run(["docker", "ps", "--all", "--quiet", "--no-trunc"], capture=True).split()
        if not containers:
            return set()
        return set(run(["docker", "inspect", "--format", "{{.Image}}", *containers], capture=True).split())

    def prune_images(self):
        catalog, used = self.images(), self.images_in_use()
        for repository in self.config.get("repositories", []):
            owned = sorted(((created, image) for image, (created, references) in catalog.items()
                            if any(ref.rsplit(":", 1)[0] == repository for ref in references)), reverse=True)
            retained = {image for _, image in owned[:self.keep]} | used
            for _, image in owned:
                if image not in retained:
                    for reference in catalog[image][1]:
                        if reference.rsplit(":", 1)[0] == repository:
                            self.remove_tag(reference)
        # Tags Docker refused to remove are not in self.removed, so they stay protected.
        return {ref for _, references in catalog.values() for ref in references} - set(self.removed)

    def prune_deployment(self, deployment, remaining):
        state = Path(deployment["state_dir"])
        current_file = state / "current.json"
        current = json.loads(current_file.read_text()).get("commit") if current_file.exists() else None
        releases = state / "releases"
        if releases.is_dir():
            for release in releases.iterdir():
                if not release.is_dir() or release.name == current:
                    continue
                if COMMIT.fullmatch(release.name):
                    if f'{deployment["release_repository"]}:{release.name}' not in remaining:
                        self.remove_tree(release)
                elif time.time() - release.stat().st_mtime > 86400:
                    self.remove_tree(release)  # A build interrupted before its rename.
        transactions = state / "transactions"
        if transactions.is_dir():
            for transaction in transactions.iterdir():
                if transaction.is_dir() and not any(f"{repository}:{transaction.name}" in remaining
                                                    for repository in deployment["rollback_repositories"]):
                    self.remove_tree(transaction)

    def prune_symlinked_releases(self, entry):
        current = Path(entry["current"])
        releases = Path(entry["releases"])
        if not current.is_symlink() or not releases.is_dir():
            return
        live = current.resolve()
        others = sorted((path for path in releases.iterdir() if path.is_dir() and path.resolve() != live),
                        key=lambda path: path.stat().st_mtime, reverse=True)
        for old in others[entry.get("keep", self.keep) - 1:]:
            self.remove_tree(old)

    def compact_git(self, directory):
        directory = Path(directory)
        stamp = directory / "hamghadam-gc.stamp"
        if not directory.is_dir() or (stamp.exists() and time.time() - stamp.stat().st_mtime < 20 * 3600):
            return
        if not self.dry_run:
            run(["git", "--git-dir", str(directory), "gc", "--prune=now", "--quiet"])
            stamp.touch()

    def sweep(self):
        before = shutil.disk_usage("/").free
        remaining = self.prune_images()
        for deployment in self.config.get("deployments", []):
            self.prune_deployment(deployment, remaining)
        for entry in self.config.get("symlinked_releases", []):
            self.prune_symlinked_releases(entry)
        for directory in self.config.get("git_dirs", []):
            self.compact_git(directory)
        if not self.dry_run:
            run(["docker", "image", "prune", "--force"])
            run(["docker", "builder", "prune", "--force", "--filter",
                 f'until={self.config.get("build_cache_hours", 72)}h'])
        after = shutil.disk_usage("/").free
        verb = "Would remove" if self.dry_run else "Removed"
        log(f"{verb} {len(self.removed)} items; free space {before / GIB:.1f} GiB -> {after / GIB:.1f} GiB")
        for item in self.removed:
            log(f"  {item}")
        warn = self.config.get("warn_free_gb", 8)
        if after < warn * GIB:
            log(f"WARNING: only {after / GIB:.1f} GiB free (below {warn} GiB); check `docker system df` and /var/log")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--config", type=Path, default=CONFIG)
    parser.add_argument("--dry-run", action="store_true", help="List what would be removed without changing anything")
    args = parser.parse_args(argv)
    if os.geteuid() != 0:
        raise PermissionError("The disk guard must run as root")
    config = json.loads(args.config.read_text())
    with contextlib.ExitStack() as locks:
        for path in config.get("locks", []):
            path = Path(path)
            if not path.parent.is_dir():
                continue
            lock = locks.enter_context(path.open("a"))
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                log(f"A deployment holds {path}; skipping this run")
                return
        Guard(config, args.dry_run).sweep()


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        sys.exit(f"Disk guard failed: {error}")
