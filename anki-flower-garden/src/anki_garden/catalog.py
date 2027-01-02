"""Anki Flower Garden: everything there is to choose, and random gardens made of it.

The lists are in ``web/catalog.js``, which the pages load too, so a new plant or
decoration is written down once. What grows in a place is saved by the place's
number and the plant's id: neither may change.
"""

from __future__ import annotations

import json
from pathlib import Path


def _load(path: Path) -> dict:
    """The file is one assignment, and what it assigns is plain JSON."""
    text = path.read_text(encoding="utf-8")
    return json.loads(text[text.index("window.CATALOG = ") + 17 : text.rindex(";")])


_ALL = _load(Path(__file__).parent / "web" / "catalog.js")

SUN = {season: tuple(hours) for season, hours in _ALL["sun"].items()}  # see seasons.py
PLANTS = tuple(plant["id"] for plant in _ALL["plants"])
ITEMS = tuple((item["id"], item["kind"]) for item in _ALL["items"])  # decorations, trees and special pots
YARD = tuple(place["kind"] for place in _ALL["yard"])  # the places for them
GLAZES = (*_ALL["glazes"], *(name for name, kind in ITEMS if kind == "pot"))
DECOR = tuple(name for name, kind in ITEMS if kind != "pot")
PAINTS = tuple(_ALL["paints"])  # of the house
KINDS = tuple(_ALL["places"])  # what can grow in each place
PLACES = len(KINDS)
OF_KIND = {
    kind: tuple(
        plant["id"] for plant in _ALL["plants"]
        if plant["kind"] == kind and not plant["id"].startswith("empty-")
    )
    for kind in ("hang", "climb", "box", "pot")
}
EMPTY = "none"  # a place where nothing grows
