"""Publish a GitHub release of one add-on, if its version has none yet.

    python3 tools/release.py my-addon --check    only say what would happen
    python3 tools/release.py my-addon            publish it (GitHub does this, see .github/workflows/release.yml)

Every add-on has releases of its own: the tag is <folder>-v<version>, from "human_version" in its
manifest.json, and the notes are that version's part of its CHANGELOG.md. releases.json then says
which version of each add-on is out. GitHub's own "latest release" is one for the whole
repository, so nothing here relies on it. Standard library and the gh command only.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path
from typing import Tuple

import build_addons

ROOT = build_addons.ROOT
LIST = ROOT / "releases.json"


def about(folder: Path) -> Tuple[str, str, str]:
    """The add-on's name, its version and what is new in it."""
    manifest = json.loads(build_addons.manifest_of(build_addons.tracked(folder)).read_text(encoding="utf-8"))
    version = manifest.get("human_version")
    if not isinstance(version, str) or not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError('manifest.json needs a "human_version" like "1.2.3"')
    return manifest["name"], version, notes((folder / "CHANGELOG.md").read_text(encoding="utf-8"), version)


def notes(changelog: str, version: str) -> str:
    found = re.search(rf"^## {re.escape(version)}(?=\s).*?\n(.*?)(?=^## |\Z)", changelog, re.M | re.S)
    if not found or not found.group(1).strip():
        raise ValueError(f"CHANGELOG.md says nothing about {version}")
    return found.group(1).strip()


def gh(*words: str) -> subprocess.CompletedProcess:
    return subprocess.run(["gh", *words], cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)


def is_out(tag: str) -> bool:
    answer = gh("release", "view", tag)
    if answer.returncode and "release not found" not in answer.stderr:
        raise RuntimeError(answer.stderr.strip())  # no answer is not a no
    return answer.returncode == 0


def main(name: str, check: bool) -> None:
    folder = ROOT / name
    title, version, new = about(folder)
    tag, file = f"{name}-v{version}", folder / f"{name}.ankiaddon"
    home = json.loads(subprocess.run(["gh", "repo", "view", "--json", "url"], cwd=ROOT, check=True, stdout=subprocess.PIPE).stdout)["url"]
    text = (
        f"{new}\n\n**Install:** download `{file.name}` below. In Anki, choose Tools → Add-ons → Install from file…, "
        f"pick it and restart Anki.\n\n[About {title}]({home}/tree/main/{name}) · [All changes]({home}/blob/main/{name}/CHANGELOG.md)\n"
    )
    out = is_out(tag)
    print(f"{tag}: {'is out already' if out else 'not out yet'}")
    if check:
        print(text)
        return
    if not out:
        subprocess.run([sys.executable, str(ROOT / "tools" / "build_addons.py"), name], check=True)
        commit = os.environ.get("GITHUB_SHA") or subprocess.run(
            ["git", "rev-parse", "HEAD"], cwd=ROOT, check=True, stdout=subprocess.PIPE, text=True).stdout.strip()
        made = gh("release", "create", tag, str(file), "--title", f"{title} {version}", "--notes", text, "--target", commit)
        if made.returncode:
            raise RuntimeError(made.stderr.strip())
        print(made.stdout.strip())
    # Also when it was out: an earlier run may have stopped between the two.
    listed = json.loads(LIST.read_text(encoding="utf-8")) if LIST.exists() else {}
    listed[name] = version
    LIST.write_text(json.dumps(listed, indent=2, sort_keys=True) + "\n", encoding="utf-8")


if __name__ == "__main__":
    wanted = [word for word in sys.argv[1:] if word != "--check"]
    if len(wanted) != 1:
        raise SystemExit(__doc__)
    main(wanted[0].strip("/"), "--check" in sys.argv)
