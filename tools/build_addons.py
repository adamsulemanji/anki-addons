"""Build every add-on in this repository: <folder>/<folder>.ankiaddon.

    python3 tools/build_addons.py             all of them
    python3 tools/build_addons.py my-addon    only these

An add-on is a top-level folder with one manifest.json somewhere in it. What is
next to the manifest and known to git goes into the file. An add-on that needs
more has a tools/build_addon.py of its own, which is called with --out.

A file whose contents are the same is left alone, so nothing is committed for a
new time stamp. GitHub runs this after every push: .github/workflows/build-addons.yml.
Standard library only.
"""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
from typing import Dict, List

ROOT = Path(__file__).resolve().parent.parent
NOT_ADDONS = {"tools", "docs"}
# Made by Anki on somebody's computer, or by this script.
LEFT_OUT = {"meta.json", ".DS_Store"}


def tracked(folder: Path) -> List[Path]:
    """The folder's files that git knows, so that nothing private slips in."""
    out = subprocess.run(
        ["git", "-C", str(ROOT), "ls-files", "-z", "--", str(folder)],
        check=True, stdout=subprocess.PIPE,
    ).stdout.decode("utf-8")
    return [ROOT / name for name in out.split("\0") if name and (ROOT / name).is_file()]


def manifest_of(files: List[Path]) -> Path:
    found = [p for p in files if p.name == "manifest.json"]
    if len(found) != 1:
        names = ", ".join(str(p.relative_to(ROOT)) for p in found)
        raise ValueError(f"needs exactly one manifest.json, but has {names}")
    data = json.loads(found[0].read_text(encoding="utf-8"))
    for key in ("package", "name"):
        if not isinstance(data.get(key), str) or not data[key]:
            raise ValueError(f'manifest.json needs a "{key}"')
    if not (found[0].parent / "__init__.py").is_file():
        raise ValueError("there is no __init__.py next to manifest.json")
    return found[0]


def pack(files: List[Path], package: Path, out: Path) -> None:
    """A zip with the package's files at its root, as Anki expects."""
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for path in sorted(files):
            if package not in path.parents or path.name in LEFT_OUT:
                continue
            inside = path.relative_to(package)
            if path.suffix in (".pyc", ".ankiaddon") or any(p.startswith(".") for p in inside.parts):
                continue
            info = zipfile.ZipInfo(inside.as_posix(), date_time=(1980, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.create_system = 3
            info.external_attr = 0o644 << 16
            z.writestr(info, path.read_bytes())


def contents(path: Path) -> Dict[str, bytes]:
    try:
        with zipfile.ZipFile(path) as z:
            return {name: z.read(name) for name in z.namelist()}
    except (OSError, zipfile.BadZipFile):
        return {}


def build(folder: Path, files: List[Path]) -> str:
    package = manifest_of(files).parent
    target = folder / f"{folder.name}.ankiaddon"
    with tempfile.TemporaryDirectory() as temp:
        new, own = Path(temp) / target.name, folder / "tools" / "build_addon.py"
        if own.is_file():
            subprocess.run([sys.executable, str(own), "--out", str(new)], check=True, cwd=folder,
                           stdout=subprocess.DEVNULL)
        else:
            pack(files, package, new)
        inside = contents(new)
        if not {"manifest.json", "__init__.py"} <= set(inside):
            raise ValueError("the file that was built has no manifest.json and __init__.py at its root")
        if inside == contents(target):
            return "up to date"
        target.write_bytes(new.read_bytes())
    return f"built, {target.stat().st_size:,} bytes"


def main(names: List[str]) -> int:
    folders = [ROOT / n.strip("/") for n in names] or sorted(
        p for p in ROOT.iterdir()
        if p.is_dir() and not p.name.startswith(".") and p.name not in NOT_ADDONS
    )
    failed = False
    for folder in folders:
        files = tracked(folder)
        if not files:
            continue  # nothing of it is in git
        if not any(p.name == "manifest.json" for p in files):
            print(f"{folder.name}: skipped, it has no manifest.json")
            continue
        try:
            print(f"{folder.name}: {build(folder, files)}")
        except (ValueError, OSError, subprocess.CalledProcessError) as exc:
            failed = True  # the others are built all the same
            print(f"{folder.name}: FAILED, {exc}")
            print(f"::error title={folder.name}::{exc}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
