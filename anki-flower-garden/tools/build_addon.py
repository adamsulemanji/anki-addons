"""Build dist/anki-flower-garden.ankiaddon, the file a person installs.

    python3 tools/build_addon.py
    python3 tools/build_addon.py --out some/path.ankiaddon

The layout is the one Anki's add-on manager expects: a zip with the package's
files at its root. The same files always give the same bytes. Python 3.9 or
later; standard library only.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
import zipfile
from pathlib import Path
from typing import Dict

ROOT = Path(__file__).resolve().parent.parent
PACKAGE = ROOT / "src" / "anki_garden"
DEFAULT_OUT = ROOT / "dist" / "anki-flower-garden.ankiaddon"

WEB = ("*.js", "*.css")
DATA = ("config.json", "config.md", "manifest.json")


def collect() -> Dict[str, bytes]:
    """{path inside the add-on: contents}: the Python modules, the files of the pages
    and the data named above. tests/test_package.py has the whole list."""
    files = {p.name: p.read_bytes() for p in PACKAGE.glob("*.py")}
    files.update({name: (PACKAGE / name).read_bytes() for name in DATA})
    files.update({f"web/{p.name}": p.read_bytes() for kind in WEB for p in (PACKAGE / "web").glob(kind)})
    files["LICENSE"] = (ROOT / "LICENSE").read_bytes()
    for name in ("config.json", "manifest.json"):
        json.loads(files[name].decode("utf-8"))  # a typo here breaks the install
    return files


def build(out: Path = DEFAULT_OUT) -> Path:
    files = collect()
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
    args = parser.parse_args()
    out = build(args.out).resolve()
    data = out.read_bytes()
    print(f"{out}  {len(data):,} bytes  sha256 {hashlib.sha256(data).hexdigest()[:16]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
