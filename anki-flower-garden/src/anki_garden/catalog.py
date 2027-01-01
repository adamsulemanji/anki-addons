"""Anki Flower Garden: everything there is to choose, and random gardens made of it.

The lists are in ``web/catalog.js``, which the pages load too, so a new plant or
decoration is written down once. What grows in a place is saved by the place's
number and the plant's id: neither may change.
"""

from __future__ import annotations

import json
import random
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
THEMES = tuple(_ALL["themes"])  # what goes together
EMPTY = "none"  # a place where nothing grows


def surprise(seed: int) -> dict:
    """A garden for one study session, as ``flowers`` has it: the same for the same
    seed. It has a theme, or now and then a bit of everything. A few kinds of plants
    and pots that come back look planted, and one of each looks like a jumble."""
    pick = random.Random(seed)
    theme = pick.choice((*THEMES, None, None)) or {
        **OF_KIND, "glazes": GLAZES, "paints": PAINTS,
        **{kind: tuple(name for name, k in ITEMS if k == kind) for kind in ("yard", "tree")}}
    some = pick.sample(theme["pot"], min(6, len(theme["pot"])))
    glazes = pick.sample(theme["glazes"], 3)
    pots = [n for n, kind in enumerate(KINDS) if kind == "pot"]
    order = [some[i % len(some)] for i in range(len(pots))]
    pick.shuffle(order)
    spots = {n: pick.choice(theme[kind]) for n, kind in enumerate(KINDS) if kind != "pot"}
    spots.update(zip(pots, order))
    decor = {}
    for kind in ("yard", "tree"):
        places = [n for n, k in enumerate(YARD) if k == kind and (n < 5 or pick.random() < 0.35)]
        decor.update(zip(places, pick.sample(theme[kind], len(theme[kind]))))
    paint = pick.choice(theme["paints"])
    return {
        "spots": {str(n): spots[n] for n in sorted(spots)},
        "pots": {str(n): pick.choice(glazes) for n in pots},
        "decor": {str(n): decor[n] for n in sorted(decor)},
        **({} if paint == PAINTS[0] else {"paint": paint}),
    }
