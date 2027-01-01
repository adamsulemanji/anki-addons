"""Anki Flower Garden: the parts of the add-on shell that do not need Anki.

What the pages are made of, what they may say back, the settings, when a refresh
may run, and the error log. ``ui.py`` connects these to Anki's hooks. Nothing
here imports aqt, so all of it is tested without Anki.
"""

from __future__ import annotations

import contextlib
import json
import random
import math
import os
import signal
import threading
import time
import traceback
from datetime import date as _date, timedelta
from pathlib import Path
from typing import Any, Callable, List, NamedTuple, Optional, Tuple, Union

from .state import THIRST_QUENCH
from .store import iso_date
from .term import (
    GARDEN_WEEKS, MAX_DAYS_APART, MIN_DAYS_APART, Term, months_on, resolve_end, standard,
    usable_end,
)

# Load order matters: garden.js runs the page and needs all the others.
SCRIPTS = ("px.js", "gh-art.js", "gh-flora.js", "gh-life.js", "gh-items.js", "gh-strip.js", "gh-moments.js", "gh-plants.js", "garden.js")
SILL_SCRIPTS = SCRIPTS[:-2] + ("gh-sill.js",) + SCRIPTS[-2:]
STRIP_SCRIPTS = SCRIPTS + ("next.js",)
SHOP_SCRIPTS = SCRIPTS[:-1] + ("shop.js",)
WEB_EXPORTS = r"web/[a-z-]+\.js"  # what Anki's web server may hand out

STRIP_W, STRIP_H = 264, 88  # art pixels, shown at 2 CSS pixels each
SILL_W, SILL_H = 336, 50  # the windowsill under the cards, at 1 CSS pixel each
ROOM_FOR_SILL = 480  # with less of the window than this, the card needs it all
STRIP_ID = "anki-garden-strip"
# How large garden.js will show one art pixel of the strip: the whole number of
# screen pixels nearest to 2 CSS pixels. That is 2 at the usual screen scales,
# and a little more or less at others (2.4 at Windows' 125%). Set before the
# strip is laid out, so that the deck list below it never has to move.
STRIP_PX = (
    "<script>(function(d){document.documentElement.style.setProperty("
    "'--garden-px',Math.max(1,Math.round(2*d))/d+'px')})"
    "(window.devicePixelRatio||1)</script>"
)

TICKS_PER_DAY = 86400 * 12
WEEKS = 16
LIGHT_NAMES = ("early morning", "day", "late afternoon", "evening", "night")
# When each of them begins: GH.SUN in gh-art.js. The night goes over midnight.
SUN = {
    "spring": (5, 8, 17, 19, 21), "summer": (4, 6.5, 18.5, 20.5, 22),
    "autumn": (5, 8, 17, 19, 21), "winter": (6.5, 9, 15.5, 17, 18.5),
}
SEASONS = tuple(SUN)
# The setting, and what the dialog calls it. South of the equator it is the other half.
SEASON_CHOICES = (
    ("auto", "Follow the calendar"), ("auto-south", "Follow the calendar (southern half)"),
    ("spring", "Spring"), ("summer", "Summer"), ("autumn", "Autumn"), ("winter", "Winter"),
)
# What the flower shop has: GH.PLANTS with GH.FLORA (gh-flora.js), GH.GLAZES and GH.PLACES in gh-plants.js.
PLANTS = (
    "peony", "white-peony", "red-peony", "poppy", "pink-poppy", "yellow-poppy", "daisy",
    "pink-daisy", "black-eyed-susan", "lavender", "pink-lavender", "viola", "pink-viola",
    "fuchsia", "white-fuchsia", "morning-glory", "pink-glory", "climbing-glory",
    "pink-climbing-glory", "viola-box", "pink-viola-box",
    "tulip", "yellow-tulip", "purple-tulip", "sunflower", "rose", "pink-rose", "white-rose",
    "hydrangea", "pink-hydrangea", "orchid", "white-orchid", "cactus", "barrel-cactus", "prickly-pear", "moon-cactus",
    "golden-moon-cactus", "echeveria", "pink-echeveria", "aloe", "jade", "zebra-plant", "snake-plant",
    "fern", "strawberry", "bonsai", "string-of-pearls", "golden-glory", "golden-climbing-glory", "golden-viola-box", "empty-pot",
    "empty-basket", "empty-box",
)
# Decorations, trees and special pots, and the places for them: GH.ITEMS and GH.YARD in gh-items.js.
ITEMS = (
    ("gnome", "yard"), ("striped", "pot"), ("apple", "tree"), ("birdbath", "yard"),
    ("dotted", "pot"), ("cherry", "tree"), ("lantern", "yard"), ("beehive", "yard"),
    ("teacup", "pot"), ("maple", "tree"), ("bench", "yard"), ("pond", "yard"),
    ("pine", "tree"), ("gilded", "pot"), ("cat", "yard"), ("windmill", "yard"),
    ("mailbox", "yard"), ("barrow", "yard"), ("scarecrow", "yard"), ("fairyhouse", "yard"),
    ("lemon", "tree"), ("ginkgo", "tree"), ("willow", "tree"), ("palm", "tree"),
    ("seasonal", "yard"), ("fourseasons", "tree"),
    ("checked", "pot"), ("starry", "pot"), ("mossy", "pot"),
)
YARD = ("yard",) * 3 + ("tree",) * 2 + ("yard",) * 4 + ("tree",) * 2
GLAZES = ("clay", "teal", "lilac", "cream", *(name for name, kind in ITEMS if kind == "pot"))
DECOR = tuple(name for name, kind in ITEMS if kind != "pot")
PAINTS = ("green", "white", "wood", "rose", "lilac", "plum")  # of the house: GH.PAINTS
GROW_STYLES = ("weeks", "session")
# What can grow in each place, as GH.PLACES has it.
KINDS = ("pot",) * 4 + ("hang", "box") + ("pot",) * 3 + ("hang",) + ("pot",) * 5 + ("climb",)
OF_KIND = {
    "hang": ("fuchsia", "white-fuchsia", "morning-glory", "pink-glory", "golden-glory",
             "string-of-pearls"),
    "climb": ("climbing-glory", "pink-climbing-glory", "golden-climbing-glory"),
    "box": ("viola-box", "pink-viola-box", "golden-viola-box"),
}
OF_KIND["pot"] = tuple(p for p in PLANTS if not any(p in some for some in OF_KIND.values())
                       and not p.startswith("empty-"))
# What goes together, for a random garden: GH.THEMES in gh-items.js.
THEMES = (
    {"name": "A pink garden",
     "pot": ("peony", "pink-poppy", "pink-daisy", "pink-lavender", "pink-viola", "pink-rose",
              "pink-hydrangea", "tulip", "orchid"),
     "hang": ("fuchsia", "pink-glory"),
     "climb": ("pink-climbing-glory",),
     "box": ("pink-viola-box",),
     "glazes": ("cream", "lilac", "striped", "teacup"),
     "yard": ("bench", "birdbath", "mailbox", "cat", "seasonal"),
     "tree": ("cherry", "apple"),
     "paints": ("rose", "white")},
    {"name": "A cottage garden",
     "pot": ("daisy", "poppy", "lavender", "rose", "viola", "hydrangea", "peony"),
     "hang": ("fuchsia", "morning-glory"),
     "climb": ("climbing-glory",),
     "box": ("viola-box",),
     "glazes": ("clay", "cream", "dotted"),
     "yard": ("bench", "birdbath", "mailbox", "barrow", "gnome", "seasonal"),
     "tree": ("apple", "fourseasons", "cherry"),
     "paints": ("green", "white")},
    {"name": "A desert garden",
     "pot": ("cactus", "barrel-cactus", "prickly-pear", "moon-cactus", "golden-moon-cactus",
             "echeveria", "aloe", "zebra-plant", "snake-plant", "jade"),
     "hang": ("string-of-pearls", "golden-glory"),
     "climb": ("golden-climbing-glory",),
     "box": ("golden-viola-box",),
     "glazes": ("clay", "cream", "gilded"),
     "yard": ("windmill", "lantern", "cat", "barrow"),
     "tree": ("palm", "lemon"),
     "paints": ("wood", "white")},
    {"name": "A Japanese garden",
     "pot": ("bonsai", "orchid", "white-orchid", "fern", "peony", "white-peony"),
     "hang": ("morning-glory", "white-fuchsia"),
     "climb": ("climbing-glory",),
     "box": ("viola-box",),
     "glazes": ("teal", "starry", "clay"),
     "yard": ("pond", "lantern", "bench", "birdbath"),
     "tree": ("cherry", "maple", "ginkgo"),
     "paints": ("wood", "plum")},
    {"name": "A fairy garden",
     "pot": ("fern", "viola", "purple-tulip", "hydrangea", "strawberry", "lavender"),
     "hang": ("morning-glory", "fuchsia"),
     "climb": ("climbing-glory",),
     "box": ("viola-box",),
     "glazes": ("mossy", "starry", "teal"),
     "yard": ("fairyhouse", "gnome", "lantern", "cat", "pond"),
     "tree": ("pine", "willow", "maple"),
     "paints": ("plum", "green", "lilac")},
    {"name": "A sunny garden",
     "pot": ("sunflower", "yellow-tulip", "yellow-poppy", "black-eyed-susan", "daisy"),
     "hang": ("golden-glory",),
     "climb": ("golden-climbing-glory",),
     "box": ("golden-viola-box",),
     "glazes": ("cream", "gilded", "clay"),
     "yard": ("beehive", "windmill", "scarecrow", "cat", "seasonal"),
     "tree": ("lemon", "ginkgo", "fourseasons"),
     "paints": ("white", "green")},
    {"name": "A moonlight garden",
     "pot": ("white-peony", "white-rose", "white-orchid", "daisy", "lavender", "purple-tulip"),
     "hang": ("white-fuchsia",),
     "climb": ("climbing-glory",),
     "box": ("viola-box",),
     "glazes": ("lilac", "starry", "teacup", "cream"),
     "yard": ("lantern", "birdbath", "pond", "cat"),
     "tree": ("willow", "pine"),
     "paints": ("lilac", "white", "plum")},
    {"name": "A kitchen garden",
     "pot": ("strawberry", "sunflower", "lavender", "daisy", "poppy"),
     "hang": ("fuchsia", "golden-glory"),
     "climb": ("golden-climbing-glory",),
     "box": ("golden-viola-box",),
     "glazes": ("clay", "checked", "dotted"),
     "yard": ("scarecrow", "barrow", "beehive", "windmill", "mailbox"),
     "tree": ("apple", "lemon"),
     "paints": ("wood", "green")},
)
EMPTY = "none"  # a place where nothing grows
PLACES = 16
# Early morning, for the picture in the settings.
PREVIEW_HOURS = {"spring": 6, "summer": 5, "autumn": 6, "winter": 8}
PERKY = 0.99  # every pot but the last is watered
MAX_MESSAGE = 300  # a real message is under 100 characters
MAX_FLOWERS = 3000  # every place with the longest name is under 1,600
MAX_SAVED = 8  # gardens to come back to


# ---------------------------------------------------------------------------
# Settings
# ---------------------------------------------------------------------------


class Settings(NamedTuple):
    animate: bool = True
    show_strip: bool = True
    hour: Optional[float] = None
    start: Optional[_date] = None  # None: choose for me
    end: Optional[_date] = None
    show_sill: bool = True
    wilt: bool = True
    season: str = "auto"
    earn: bool = True
    bloom: bool = False
    # From the flower shop: (place, plant) and (place, pot). What is not named is as usual.
    spots: Tuple[Tuple[int, str], ...] = ()
    pots: Tuple[Tuple[int, str], ...] = ()
    grow: str = "session"  # seedlings that grow while you study, then start again; or "weeks"
    surprise: bool = False  # a random garden for each study session, and not your own
    decor: Tuple[Tuple[int, str], ...] = ()  # (place in the yard, decoration or tree)
    paint: str = PAINTS[0]  # of the glasshouse
    saved: Tuple[dict, ...] = ()  # gardens to come back to, each as ``flowers`` has it
    updates: bool = False  # ask GitHub for a newer version while the settings are open


def read_settings(config: Any) -> Tuple[Settings, List[str]]:
    """The add-on's config, whatever someone typed into it, and the keys whose
    value was of no use. Those get their default. Never raises."""
    if not isinstance(config, dict):
        return Settings(), ["everything"]
    good, bad = {}, []
    for key, default in Settings()._asdict().items():
        value = config.get(key, default)
        if value is default:
            continue
        if key == "hour":
            value = _between(value, 0, 24)
            usable = value is not None
        elif key in ("start", "end"):
            value = iso_date(value)
            usable = value is not None
        elif key == "grow":
            usable = value in GROW_STYLES
        elif key == "paint":
            usable = isinstance(value, str) and value in PAINTS
        elif key == "saved":
            value = usable_gardens(value)
            usable = value is not None
        elif key == "season":
            usable = value in [name for name, _label in SEASON_CHOICES]
        elif key in PLACED:
            value = usable_places(value, *PLACED[key])
            usable = value is not None
        else:
            usable = isinstance(value, bool)
        if usable:
            good[key] = value
        else:
            bad.append(key)
    return Settings(**good), bad


# What can be put where: the names, and how many places there are.
PLACED = {
    "spots": ((*PLANTS, EMPTY), PLACES),
    "pots": (GLAZES, PLACES + len(YARD)),  # a plant can stand in the yard too
    "decor": ((*DECOR, *OF_KIND["pot"], "empty-pot"), len(YARD)),
}


def usable_places(
    value: Any, names: Tuple[str, ...], places: int = PLACES
) -> Optional[Tuple[Tuple[int, str], ...]]:
    """{"12": "poppy"} as pairs in order, or None if not all of it is known."""
    if not isinstance(value, dict) or len(value) > places:
        return None
    numbers = {str(n): n for n in range(places)}
    if not all(k in numbers and isinstance(v, str) and v in names for k, v in value.items()):
        return None
    return tuple(sorted((numbers[k], v) for k, v in value.items()))


def flowers(settings: Settings) -> dict:
    """What grows where, as the config and the pages have it."""
    placed = {key: {str(n): v for n, v in getattr(settings, key)} for key in PLACED}
    return placed if settings.paint == PAINTS[0] else {**placed, "paint": settings.paint}


def usable_garden(data: Any) -> Optional[dict]:
    """A garden as ``flowers`` has it, as fields of ``Settings``, or None."""
    if not isinstance(data, dict):
        return None
    placed = {key: usable_places(data.get(key), *rules) for key, rules in PLACED.items()}
    paint = data.get("paint", PAINTS[0])
    if None in placed.values() or not isinstance(paint, str) or paint not in PAINTS:
        return None
    return {**placed, "paint": paint}


def usable_gardens(value: Any) -> Optional[Tuple[dict, ...]]:
    """The saved gardens, or None if not all of them are known."""
    if not isinstance(value, (list, tuple)) or len(value) > MAX_SAVED:
        return None
    gardens = [usable_garden(one) for one in value]
    if None in gardens:
        return None
    return tuple(flowers(Settings(**one)) for one in gardens)


# The lengths that the settings dialog offers at one click.
SPANS: Tuple[Tuple[str, Callable[[_date], _date]], ...] = (
    ("16 weeks", lambda start: standard(start).end),
    ("6 months", lambda start: months_on(start, 6)),
    ("1 year", lambda start: months_on(start, 12)),
)


class TermForm:
    """The two dates in the settings dialog: what the fields show, and what the
    settings will hold.

    A date that was never chosen shows the garden's own, and stays "choose for
    me" in the settings unless somebody changes it.
    """

    def __init__(
        self,
        garden: Term,  # what the garden has now
        today: _date,
        start: Optional[_date] = None,  # what the settings hold
        end: Optional[_date] = None,
        grown: Optional[float] = None,
    ) -> None:
        self.grown = grown  # the step that study has earned; None: the calendar decides
        self.garden, self.today = garden, today
        self.start, self.end = garden
        # JUDGMENT: a setting the garden could not follow (an end too soon)
        # counts as not chosen, and is gone after OK.
        self.chosen_start = start if start == garden.start else None
        self.chosen_end = end if end == garden.end else None

    @property
    def term(self) -> Term:
        return Term(self.start, self.end)

    @property
    def earliest_end(self) -> _date:
        return self.start + timedelta(days=MIN_DAYS_APART)

    @property
    def latest_end(self) -> _date:
        """A year, or the garden's own end if it already was later."""
        return max(self.start + timedelta(days=MAX_DAYS_APART), self.end)

    @property
    def span(self) -> Optional[str]:
        """Which of ``SPANS`` the dates are, if any."""
        return next((name for name, end in SPANS if end(self.start) == self.end), None)

    def pick_span(self, name: str) -> None:
        self.end = self.chosen_end = dict(SPANS)[name](self.start)

    def pick_start(self, day: _date) -> None:
        """The end stays, unless the start has overtaken it or left it more than
        a year behind."""
        self.start = self.chosen_start = day
        if not usable_end(self.end, day):
            self.chosen_end = None
            self.end = resolve_end(day)
        elif (self.end - day).days > MAX_DAYS_APART:
            self.end = self.chosen_end = day + timedelta(days=MAX_DAYS_APART)

    def pick_end(self, day: _date) -> None:
        self.end = self.chosen_end = min(max(day, self.earliest_end), self.latest_end)

    @property
    def week(self) -> float:
        return self.term.week(self.today) if self.grown is None else self.grown

    def status(self) -> str:
        """How far the garden is, in words."""
        wait = (self.start - self.today).days
        if wait > 0:
            return "Starts tomorrow" if wait == 1 else f"Starts in {wait} days"
        if self.week >= GARDEN_WEEKS:
            return "Your garden is in full bloom"
        if self.week < 0:
            return "Bare for now. Study to earn your first plants"
        # Down, not to the nearest: the last step is a full glasshouse.
        return f"{math.floor(self.week + 1e-6)} of {GARDEN_WEEKS} steps grown"

    def pace(self) -> str:
        """When the garden is full."""
        full = f"{self.end.day} {self.end:%b %Y}"
        if self.grown is None:
            return f"Full on {full}, by the calendar"
        return f"Full by {full} if you study six days a week"


def changed_dates(
    chosen: Tuple[Optional[_date], Optional[_date]], old: Settings, new: Settings
) -> Tuple[Optional[_date], Optional[_date]]:
    """What is chosen after somebody edited the shared settings by hand: a date
    they changed there counts, and one they left alone stays as it was."""
    start, end = chosen
    return (
        new.start if new.start != old.start else start,
        new.end if new.end != old.end else end,
    )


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


def new_config(old: Any, settings: Settings) -> dict:
    """The add-on's config with these settings in it. Anything else that is in
    there stays."""
    dates = {k: v and v.isoformat() for k, v in (("start", settings.start), ("end", settings.end))}
    return {**(old if isinstance(old, dict) else {}), **settings._asdict(), **dates,
            **flowers(settings), "saved": list(settings.saved)}


# ---------------------------------------------------------------------------
# Two copies of the add-on
# ---------------------------------------------------------------------------


def two_copies(running: str, other: str) -> str:
    """What to tell somebody who has this add-on in two folders.

    AnkiWeb's folder is a number. That copy is the one to keep, because Anki
    updates it. Which one is running now does not matter: both use the same
    garden, which is in the profile folder.
    """
    extra = running if other.isdigit() and not running.isdigit() else other
    return (
        "Two copies of this garden are installed, so only one of them is running. Glasshouse Garden is "
        "based on Anki Flower Garden, and the two cannot run together. "
        "Your garden is safe: both use the same one.\n\n"
        f"Please remove the copy in the folder \u201c{extra}\u201d. In Tools > Add-ons, "
        "select a garden and click View Files to see which folder it is in. "
        "Delete that one and restart Anki."
    )


def _between(value: Any, low: float, high: float) -> Optional[float]:
    """``value`` if it is a number from low to high, else None. Comparing is
    enough: it is false for NaN, and right for whole numbers of any length,
    which math.isfinite() cannot take."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return value if low <= value <= high else None


# ---------------------------------------------------------------------------
# Python to page
# ---------------------------------------------------------------------------


def to_js(state: dict) -> str:
    """JSON that is safe inside a <script> element and inside eval()."""
    text = json.dumps(state, allow_nan=False)  # ASCII only, so no U+2028 either
    return text.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")


def state_head(state: dict, awake: bool = True) -> str:
    return (
        f"<script>window.GARDEN_STATE={to_js(state)};"
        f"window.GARDEN_AWAKE={to_js(bool(awake))};</script>"
    )


def push_js(state: dict) -> str:
    """Hand a newer state to a page. True if the page has a garden to take it."""
    return f"window.Garden?(window.Garden.setState({to_js(state)}),true):false"


def awake_js(awake: bool) -> str:
    """Let a page move, or have it stand still because nobody is looking. True
    if the page has a garden to tell."""
    return f"window.Garden?(window.Garden.setAwake({to_js(bool(awake))}),true):false"


# Somebody is studying next to the garden window. That is as good as a touch on
# it, or the garden would doze through the very work that waters it.
TOUCH_JS = "window.Garden&&window.Garden.touch()"


def _scripts(package: str, names: Tuple[str, ...] = SCRIPTS) -> str:
    return "".join(
        f'<script src="/_addons/{package}/web/{name}"></script>' for name in names
    )


def strip_head(package: str, state: dict, awake: bool = True) -> str:
    """The strip's scripts, for the deck screen's head.

    Loaded there, they are done before any of the body is laid out, so the strip
    and the deck list appear together. In the body, above the list, the strip
    was painted first and then moved when the list brought a scrollbar.
    """
    return STRIP_PX + NEXT_CSS + state_head(state, awake) + _scripts(package, STRIP_SCRIPTS)


# The line under the strip, and the row of pots that a bare garden has there.
NEXT_CSS = """<style>
#garden-next{font-size:14px;line-height:20px;text-align:center;opacity:.85}
#garden-next p{margin:4px 0 0}
</style>"""


def room_for_next(state: dict) -> int:
    """How high the line under the strip is, kept from the start."""
    if state.get("session") or state.get("week", 0) < 0:
        return 24
    # As next.js has it: thirsty plants ask for study, however grown they are.
    if state.get("thirst", 0) - THIRST_QUENCH * state.get("watered", 0) >= 2:
        return 24
    return 24 if state.get("ahead") and state["week"] < GARDEN_WEEKS else 0


def with_strip(body: str, below: int = 0) -> str:
    """The deck screen's body with the strip on top.

    The body's margin there is 2em 1em 1em; the negative margins take the strip
    up to the toolbar and give it the full width, so it is cropped only when the
    window is narrower than the picture. The canvas has its size and place from
    the start, so nothing moves when it is drawn. The script comes last, so that
    nothing holds up the deck list: if the garden did not load, the space goes.

    The browser may paint the strip a moment before it has read the deck list.
    With the list the page can become taller than the window, and a scrollbar
    then took 15 pixels and moved everything half as far to the left. So its
    room is kept from the start. The rule is inside the strip's own element and
    goes with it. Scrollbars that lie over the page take no room, and there it
    does nothing.
    """
    return (
        f'<div id="{STRIP_ID}" style="display:flex;flex-direction:column;'
        'align-items:center;overflow:hidden;margin:-2em -1em 1em">'
        "<style>html{scrollbar-gutter:stable}</style>"
        f'<canvas data-garden="strip" width="{STRIP_W}" height="{STRIP_H}"'
        f' style="flex:none;width:calc({STRIP_W}*var(--garden-px,2px));'
        f'height:calc({STRIP_H}*var(--garden-px,2px))"></canvas>'
        f'<div id="garden-next" style="min-height:{below}px"></div></div>'
        f"{body}<script>window.Garden||document.getElementById("
        f'"{STRIP_ID}").remove();</script>'
    )


def sill_html(package: str) -> str:
    return (
        '<div style="display:flex;justify-content:center;overflow:hidden">'
        f'<canvas data-garden="sill" width="{SILL_W}" height="{SILL_H}"></canvas></div>'
        + _scripts(package, SILL_SCRIPTS)
    )


def sill_head(state: dict, awake: bool = True) -> str:
    return "<style>html,body{margin:0;overflow:hidden}</style>" + state_head(state, awake)


def shop_html(package: str) -> str:
    return '<div id="shop"></div>' + _scripts(package, SHOP_SCRIPTS)


SHOP_CSS = """
:root{--back:#edf2ee;--card:#fff;--ink:#1f2a26;--muted:#5d6f69;--line:#d3dedb;--accent:#5b2c62;--leaf:#3f7d4c;--glass:#cfe6db}
.night-mode,.nightMode{--back:#141c19;--card:#1f2a26;--ink:#f2f5f3;--muted:#a3b3ad;--line:#35443e;--accent:#b9a7ee;--leaf:#7cc07f;--glass:#2c4f4f}
*{box-sizing:border-box}html,body{margin:0;height:100%;overflow:hidden;background:var(--back);color:var(--ink)}
body{font:13px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif}
#shop{display:flex;gap:16px;height:100vh}
canvas{image-rendering:pixelated;display:block}
.side{flex:0 0 532px;min-width:0;overflow-y:auto;padding:0 2px}
.frame{position:relative;width:528px}.view{height:auto;max-width:100%}
.line{display:flex;align-items:center;gap:8px;min-height:32px;margin:8px 0}.said{flex:1;margin:0;font-size:14px;font-weight:600}.line .tool{min-height:28px;padding:2px 10px}
.tools .tool:first-child:not(.rest *){color:#fff;background:#5b2c62;border-color:#5b2c62}
[hidden]{display:none!important}
.stall{flex:1 1 300px;min-width:180px;display:flex;flex-direction:column}.goods{flex:1;min-height:0;overflow-y:auto;padding:2px 8px 0 2px}
.bar{display:flex;gap:14px;margin:0 2px 10px;border-bottom:1px solid var(--line)}
.bar .tab{background:none;border:0;border-bottom:3px solid transparent;border-radius:0;box-shadow:none;padding:4px 0 6px;color:var(--muted);font-weight:600}
.bar .tab[aria-pressed=true]{color:var(--accent);border-bottom-color:var(--accent)}
h2{font-size:13px;margin:0 0 6px;color:var(--muted);font-weight:600}
.shelf{margin-bottom:14px}.row{display:grid;grid-template-columns:repeat(auto-fill,minmax(74px,1fr));gap:6px}
button{font:inherit;color:inherit;cursor:pointer;background:var(--card);border:2px solid var(--line);border-radius:4px;box-shadow:none;margin:0;min-width:0;height:auto}
button:hover{border-color:var(--muted)}button:focus-visible{outline:3px solid var(--accent);outline-offset:1px}
button:disabled{opacity:.45;cursor:default}button[aria-pressed=true]{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent)}
.tools{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 0 8px}.tool{padding:5px 11px;min-height:36px}.theme{padding:2px 9px;min-height:28px}.label{color:var(--muted)}
.frame .spot.locked::before{content:"";position:absolute;right:1px;top:1px;width:10px;height:10px;border-radius:50%;background:#5b2c62;border:2px solid #fffaf0}
.desk{position:fixed;inset:0;z-index:900;display:grid;place-items:center;background:#1f2a26b0}
.book{position:relative;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr auto;width:min(924px,98vw);height:min(484px,97vh);padding:10px 12px 6px;color:#4c2b3b;background:#5b2c62;border:4px solid #4c2b3b;box-shadow:inset 0 0 0 2px #d98a3a,8px 8px 0 #1f2a2680}
.page{min-width:0;min-height:0;overflow-y:auto;padding:12px 18px 6px;display:flex;flex-direction:column;gap:8px;background:#fffaf0}
.left{border-right:2px solid #d3a678;box-shadow:-4px 4px 0 #fbe9a9,inset -14px 0 0 #fbe9a966,inset -6px 0 0 #fbe9a9}
.right{border-left:2px solid #d3a678;box-shadow:4px 4px 0 #fbe9a9,inset 14px 0 0 #fbe9a966,inset 6px 0 0 #fbe9a9;padding-top:36px}
.page h2{margin:0;font-size:15px;line-height:16px;color:#5b2c62}
.keep{position:relative}.keep button,.blank{color:#4c2b3b;background:#fff;border-color:#d3a678}
.keep .use{display:block;width:100%;padding:4px 4px 0}.keep canvas{width:100%;height:auto;background:#cfe6db}
.keep small{display:block;font-size:12px;font-weight:600;line-height:22px}.keep .use:hover{border-color:#5b2c62}
.keep .use[aria-pressed=true]{border-color:#5b2c62;box-shadow:0 0 0 1px #5b2c62}
.keep .drop{position:absolute;right:8px;top:8px;width:24px;height:24px;padding:0;line-height:1;font-size:15px}
.blank{margin:auto 24px;text-align:center;font-weight:600;background:none}.page .head{margin:0;justify-content:space-between}.page .tool{color:#fffaf0;background:#5b2c62;border-color:#4c2b3b}
.foot{grid-column:1/3;display:flex;align-items:center;gap:12px;min-height:38px;padding-top:6px;color:#fffaf0;font-weight:600}.foot p{margin:0}
.foot button,.close{color:#fffaf0;background:#4c2b3b;border-color:#d98a3a}.foot button:hover,.close:hover{border-color:#fbe9a9}
.foot{justify-content:flex-start;padding-left:calc(50% - 74px)}.drawn{margin:auto;opacity:.55}
.turn{width:40px;height:28px;padding:0;font-size:20px;line-height:1}.again{padding:2px 10px;min-height:28px}
.close{position:absolute;right:-4px;top:-4px;width:32px;height:32px;padding:0;font-size:20px;line-height:1;z-index:1}
.desk button:focus-visible{outline-color:#d98a3a}
.right.turning{transform-origin:left;animation:turn .22s ease-out}.left.turning{transform-origin:right;animation:turn .22s ease-out}
@keyframes turn{from{transform:perspective(1400px) scaleX(.2)}}@media (prefers-reduced-motion:reduce){.turning{animation:none!important}}
.head{display:flex;align-items:center;gap:10px;margin:14px 0 8px}.head h2{margin:0}.head .tool{min-height:28px;padding:2px 9px}
.sort{position:relative;display:flex;flex-direction:column}.sort .tile{width:100%}.dots{display:flex;justify-content:center;gap:5px;padding:5px 0 3px}
.dot{width:16px;height:16px;padding:0;border-radius:50%;border:2px solid var(--muted)}.dot[aria-pressed=true]{border-color:var(--ink);box-shadow:0 0 0 2px var(--back),0 0 0 3px var(--ink)}
.tile{display:flex;flex-direction:column;align-items:center;padding:3px 2px}.tile canvas{background:var(--glass);border-radius:3px}
.tile{position:relative}.tile b{font-size:12px;font-weight:500;line-height:1.2;min-height:2.4em;display:flex;align-items:center;text-align:center}
.tile .state{position:absolute;right:5px;top:5px;min-width:17px;padding:0 4px;border-radius:9px;background:var(--leaf);color:var(--card);font-size:11px;line-height:17px;font-weight:700}
.tile .state:empty{display:none}
.spot{position:absolute;background:none;border:2px solid transparent;padding:0;border-radius:5px;opacity:1}
.spot:disabled{visibility:hidden}
.spot:hover,.spot.picked{border-color:#fffaf0;box-shadow:0 0 0 2px #5b2c62}
.spot.ready{border-color:#fffaf0cc;box-shadow:0 0 0 1px #5b2c6299}.spot.ready:hover{box-shadow:0 0 0 2px #5b2c62}
.spot.same{border-color:#7cc07f;box-shadow:0 0 0 2px #1f434d}
.spot.empty:not(.ready){z-index:200!important;pointer-events:none}
.spot.empty::after{content:"+";pointer-events:auto;cursor:pointer;position:absolute;left:calc(50% - 8px);bottom:4px;width:16px;height:16px;border-radius:50%;background:#5b2c62b0;color:#fffaf0;font:700 14px/15px system-ui,sans-serif;text-align:center}
"""


def shop_head(settings: Settings, season: str, playing: Optional[dict] = None) -> str:
    """``playing``: the random garden of this study session, which can be kept."""
    what = {**flowers(settings), "hour": settings.hour, "season": season,
            "saved": settings.saved, "playing": playing}
    return f"<style>{SHOP_CSS}</style><script>window.SHOP={to_js(what)};</script>"


def parse_flowers(text: Any) -> Optional[dict]:
    """What the shop's page said grows where, as fields of ``Settings``, or None
    if it makes no sense."""
    start = "garden:flowers:"
    if not isinstance(text, str) or len(text) > MAX_FLOWERS or not text.startswith(start):
        return None
    return usable_garden(_json_object(text[len(start):]))


def parse_saved(text: Any) -> Optional[Tuple[dict, ...]]:
    """The saved gardens as the shop's page has them now, or None."""
    start = "garden:saved:"
    if not isinstance(text, str) or len(text) > MAX_FLOWERS * MAX_SAVED or not text.startswith(start):
        return None
    return usable_gardens(_json_object(text[len(start):]).get("gardens"))


def season_on(day: _date, choice: str = "auto") -> str:
    """The season to show: the one that was chosen, or the calendar's. Whole
    months, as the weather has it: winter is December to February."""
    if choice in SEASONS:
        return choice
    return SEASONS[(day.month // 3 + (1 if choice == "auto-south" else 3)) % 4]


def dressed(state: dict, settings: Settings) -> dict:
    """A state as the settings want it shown."""
    day = iso_date(state.get("day")) or _date.today()
    if settings.bloom:  # only what is shown: the garden's own progress goes on
        full = float(GARDEN_WEEKS)
        seen = {**(state.get("seen") or {"watered": 0.0}), "week": full}
        state = {**state, "week": full, "thirst": 0.0, "seen": seen, "ahead": []}
    elif settings.grow == "session" and state.get("session"):
        state = in_session(state)
    if settings.bloom or settings.grow != "session":
        state = {k: v for k, v in state.items() if k != "session"}
    placed = flowers(settings)
    if settings.surprise and state.get("session"):
        placed = surprise(state["session"].get("seed", 0))
    state = {**state, **{k: v for k, v in placed.items() if v}}
    return {
        **state, "season": season_on(day, settings.season),
        "thirst": state.get("thirst", 0.0) if settings.wilt else 0.0,
    }


def playing(state: Optional[dict], settings: Settings) -> Optional[dict]:
    """The random garden that is on the screen, as ``flowers`` has it."""
    if not settings.surprise or not state or not state.get("session"):
        return None
    return surprise(state["session"].get("seed", 0))


def in_session(state: dict) -> dict:
    """The garden of this study session: every plant is a seedling at its start and
    at its best when the deck's cards for today are done. Nothing is ever thirsty and
    it does not rain, whatever is left to do. Only a finished day turns it to gold, and
    here the deck's new cards belong to that: seedlings in a golden house look wrong."""
    week = GARDEN_WEEKS * min(1.0, max(0.0, state["session"]["progress"]))
    event = state.get("event")
    done = state["watered"] >= 1 and not state["session"].get("left")
    return {
        **state, "week": week, "thirst": 0.0, "ahead": [], "rain": False, "overcast": False,
        "watered": 1.0 if done else PERKY,
        # Only finishing the day is worth the watering can.
        "event": {**event, "from": PERKY} if event and done else None,
        "seen": {"watered": PERKY, "week": week},
    }


PETALS_AFTER = 12  # ticks; first the flowers open


def tick_now() -> int:
    """The tick of the pages (garden.js): twelfths of a second since midnight UTC."""
    return int(time.time() * 12) % (86400 * 12)


def deck_done(state: dict) -> tuple:
    """Which deck this study session has finished, or nothing. The gold light waits for
    the whole day, but hardly anybody finishes every deck every day."""
    session = state.get("session")
    if not session or not session.get("cards") or session.get("progress", 0) < 1:
        return ()
    return (session.get("seed"), session.get("deck"))


def lights(season: str) -> Tuple[Tuple[float, float, str], ...]:
    """When each light begins and ends."""
    sun = SUN[season]
    return tuple(zip(sun, (*sun[1:], sun[0] + 24), LIGHT_NAMES))


def light_name(hour: float, season: str = "spring") -> str:
    hour = hour if hour >= SUN[season][0] else hour + 24
    return next(name for first, last, name in lights(season) if first <= hour < last)


def preview_html(package: str) -> str:
    """The strip as a picture in the settings. Nothing in it can be clicked."""
    return (
        f'<canvas data-garden="strip" width="{STRIP_W}" height="{STRIP_H}"></canvas>'
        + _scripts(package)
    )


def preview_head(state: dict, day: str, night: str) -> str:
    """``day``, ``night``: the colour of the dialog around it."""
    return (
        f"<style>html,body{{margin:0;overflow:hidden;background:{day}}}"
        f"html.night-mode,.night-mode body,body.nightMode{{background:{night}}}"
        "canvas{pointer-events:none}</style>" + state_head(state)
    )


def preview_state(
    animate: bool, hour: Optional[float] = None, season: str = "spring"
) -> dict:
    """The full glasshouse in the early morning, or at an hour somebody tries.
    Just short of all watered: that would turn it gold at any hour."""
    return {
        "week": GARDEN_WEEKS, "watered": 0.99, "animate": animate,
        "hour": PREVIEW_HOURS[season] if hour is None else hour, "season": season,
    }


# ---------------------------------------------------------------------------
# Page to Python
# ---------------------------------------------------------------------------


class Message(NamedTuple):
    kind: str  # "open", "beat" or "seen"
    values: Tuple[float, ...] = ()


def parse_message(text: Any) -> Optional[Message]:
    """What a garden page said, or None if it makes no sense.

    The page is ours, but other add-ons can run scripts in it, so only finite
    numbers in their real ranges get through.
    """
    if not isinstance(text, str) or len(text) > MAX_MESSAGE:
        return None
    if text == "garden:open":
        return Message("open")
    if text.startswith("garden:beat:"):
        data = _json_object(text[len("garden:beat:") :])
        start = _between(data.get("from"), 0, 1)
        to = _between(data.get("to"), 0, 1)
        since = _between(data.get("since"), 0, TICKS_PER_DAY)
        if start is None or to is None or since is None or start > to:
            return None
        return Message("beat", (start, to, since))
    if text.startswith("garden:seen:"):
        data = _json_object(text[len("garden:seen:") :])
        watered = _between(data.get("watered"), 0, 1)
        week = _between(data.get("week"), -1, WEEKS)  # -1: still bare
        if watered is None or week is None:
            return None
        return Message("seen", (watered, week))
    return None


def _json_object(text: str) -> dict:
    try:
        data = json.loads(text)
    except (ValueError, RecursionError):
        return {}
    return data if isinstance(data, dict) else {}


# ---------------------------------------------------------------------------
# One refresh at a time
# ---------------------------------------------------------------------------


class Coalescer:
    """Runs a background job one at a time. However many requests arrive during
    a run, exactly one more follows it.

    ``start`` begins the job and returns True, or returns False if it cannot run
    now; that request is then dropped. Whoever runs the job calls ``finished``
    once it is over, however it ended. Main thread only.
    """

    def __init__(self, start: Callable[[], bool]) -> None:
        self._start = start
        self.running = False
        self._again = False

    def request(self) -> None:
        if self.running:
            self._again = True
            return
        self.running = True
        started = False
        try:
            started = bool(self._start())
        finally:
            if not started:
                self.running = self._again = False

    def finished(self) -> None:
        again = self._again
        self.running = self._again = False
        if again:
            self.request()


DAY_CHECK_MS = 60_000


def day_check_ms(now: float, day_ends: Optional[float]) -> int:
    """How long to wait before looking at the clock again: until two seconds
    after the Anki day ends, but never more than a minute. A timer does not
    count the time a computer sleeps; the clock does."""
    if day_ends is None or now >= day_ends:
        return DAY_CHECK_MS
    return int(min(DAY_CHECK_MS, (day_ends - now + 2) * 1000))


# ---------------------------------------------------------------------------
# Keeping Anki alive
# ---------------------------------------------------------------------------


def ignore_broken_pipes() -> None:
    """Stop a cancelled page load from killing Anki.

    When a page goes away while Anki's local web server is still sending it a
    file, the system signals SIGPIPE, which ends the process on the spot.
    Python normally ignores that signal and gets an ordinary error instead, but
    the Mac app of Anki 26.08.1 starts Python in a mode that does not. Changing
    screens quickly could then end Anki, and the garden's scripts are more files
    to send. (Reproduced both ways: tools/anki_run/run.sh hurry.)

    This sets what Python sets everywhere else, and only where nobody has
    chosen otherwise. Main thread only.
    """
    pipe = getattr(signal, "SIGPIPE", None)  # Windows has none
    if pipe is not None and signal.getsignal(pipe) == signal.SIG_DFL:
        signal.signal(pipe, signal.SIG_IGN)


# ---------------------------------------------------------------------------
# The error log
# ---------------------------------------------------------------------------


class ErrorLog:
    """``garden/garden.log`` in the profile folder, and one older file.

    JUDGMENT: not the ``logging`` module. When that cannot write it prints to
    stderr, and Anki shows whatever lands on stderr to the user in a dialog.
    """

    MAX_BYTES = 100_000

    def __init__(self, folder: Union[str, Path]) -> None:
        self.path = Path(folder) / "garden" / "garden.log"
        self._lock = threading.Lock()

    def error(self, where: str, exc: BaseException) -> None:
        """Never raises: there is nowhere left to report to."""
        try:
            trace = "".join(
                traceback.format_exception(type(exc), exc, exc.__traceback__)
            )
            stamp = time.strftime("%Y-%m-%d %H:%M:%S")
            with self._lock:
                self.path.parent.mkdir(parents=True, exist_ok=True)
                if self.path.exists() and self.path.stat().st_size > self.MAX_BYTES:
                    # Windows refuses while another program has it open. Then
                    # it grows until next time; the error is what matters.
                    with contextlib.suppress(OSError):
                        os.replace(self.path, self.path.with_name("garden.log.1"))
                with open(self.path, "a", encoding="utf-8", errors="replace") as f:
                    f.write(f"{stamp} {where}\n{trace}\n")
        except Exception:
            pass
