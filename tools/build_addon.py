"""Build dist/anki-flower-garden.ankiaddon, the file a person installs.

    python3 tools/build_addon.py                      from the files on disk
    python3 tools/build_addon.py --web-from-git HEAD  the page scripts from a commit
    python3 tools/build_addon.py --out some/path.ankiaddon

The layout is the one Anki's add-on manager expects: a zip with the package's
files at its root. The same files always give the same bytes. Python 3.9 or
later; standard library only.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
import zipfile
from pathlib import Path
from typing import Dict, Optional

ROOT = Path(__file__).resolve().parent.parent
PACKAGE = ROOT / "src" / "anki_garden"
DEFAULT_OUT = ROOT / "dist" / "anki-flower-garden.ankiaddon"

WEB = ("px.js", "gh-art.js", "gh-flora.js", "gh-life.js", "gh-items.js", "gh-strip.js", "gh-moments.js", "gh-sill.js", "gh-plants.js",
       "shop.js", "garden.js", "next.js")
DATA = ("config.json", "config.md", "manifest.json")


def _from_git(rev: str, path: Path) -> bytes:
    name = path.relative_to(ROOT).as_posix()
    return subprocess.run(
        ["git", "-C", str(ROOT), "show", f"{rev}:{name}"],
        check=True,
        stdout=subprocess.PIPE,
    ).stdout


def collect(web_from_git: Optional[str] = None) -> Dict[str, bytes]:
    """{path inside the add-on: contents}. Every file that ships is named here
    or is a Python module at the top of the package; nothing else gets in."""
    files = {p.name: p.read_bytes() for p in PACKAGE.glob("*.py")}
    files.update({name: (PACKAGE / name).read_bytes() for name in DATA})
    for name in WEB:
        path = PACKAGE / "web" / name
        files[f"web/{name}"] = (
            _from_git(web_from_git, path) if web_from_git else path.read_bytes()
        )
    files["LICENSE"] = (ROOT / "LICENSE").read_bytes()
    for name in ("config.json", "manifest.json"):
        json.loads(files[name].decode("utf-8"))  # a typo here breaks the install
    return files


def build(out: Path = DEFAULT_OUT, web_from_git: Optional[str] = None) -> Path:
    files = collect(web_from_git)
    out.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for name in sorted(files):
            info = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.create_system = 3  # the same bytes from Windows
            info.external_attr = 0o644 << 16
            z.writestr(info, files[name])
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="Build the .ankiaddon file.")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument(
        "--web-from-git",
        metavar="REV",
        help="take the five page scripts from this commit instead of from disk",
    )
    args = parser.parse_args()
    out = build(args.out, args.web_from_git).resolve()
    data = out.read_bytes()
    print(f"{out}  {len(data):,} bytes  sha256 {hashlib.sha256(data).hexdigest()[:16]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
