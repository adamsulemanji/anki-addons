"""Glasshouse Garden: is there a newer version? The only part of the add-on that goes online.

It is off until somebody switches it on, and then it asks only while the settings are open. It
reads one public file from GitHub and sends nothing about the person, the cards or the garden.
A copy from AnkiWeb never asks, because Anki updates that one itself.

Runs on a background thread.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Tuple

HOME = "https://github.com/adamsulemanji/anki-addons/tree/main/anki-flower-garden"
NEWEST = (
    "https://raw.githubusercontent.com/adamsulemanji/anki-addons/main/"
    "anki-flower-garden/src/anki_garden/manifest.json"
)
MAX_BYTES, TIMEOUT = 10_000, 10


def number(version: Any) -> Tuple[int, ...]:
    """"1.10.0" as (1, 10, 0). ValueError for anything that is not like that."""
    if not isinstance(version, str) or not re.fullmatch(r"[0-9]{1,4}(\.[0-9]{1,4}){2}", version):
        raise ValueError("not a version")
    return tuple(int(part) for part in version.split("."))


def version_in(manifest: bytes) -> str:
    version = json.loads(manifest.decode("utf-8"))["human_version"]
    number(version)
    return version


def mine() -> str:
    return version_in((Path(__file__).parent / "manifest.json").read_bytes())


def download() -> bytes:
    from anki.httpclient import HttpClient  # Anki's own, with its certificates

    with HttpClient() as client:
        client.timeout = TIMEOUT
        answer = client.get(NEWEST)
        answer.raise_for_status()
        data = b""
        for chunk in answer.iter_content(chunk_size=MAX_BYTES):
            data += chunk
            if len(data) > MAX_BYTES:
                raise ValueError("too long to be the manifest")
        return data


def newer() -> str:
    """The newest version, or "" when this is it. Raises when nobody answers."""
    newest = version_in(download())
    return newest if number(newest) > number(mine()) else ""
