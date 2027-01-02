"""Anki Flower Garden: the HTML of its pages, and the JavaScript that is sent to them.

The pages are the strip on the deck screen, the windowsill under the cards, and in
the settings the picture at the top and the flower shop. Their scripts are in ``web/``.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Optional, Tuple

from .options import Settings, flowers
from .state import THIRST_QUENCH
from .term import GARDEN_WEEKS

# Load order matters: garden.js runs the page and needs all the others.
SCRIPTS = (
    "catalog.js", "px.js",
    "gh-base.js", "gh-growth.js", "gh-light.js", "gh-pots.js", "gh-flowers.js", "gh-climbers.js",
    "gh-flora.js", "gh-life.js", "gh-items.js",
    "gh-house.js", "gh-planted.js", "gh-can.js", "gh-strip.js", "gh-moments.js", "gh-plants.js",
    "garden.js",
)
SILL_SCRIPTS = SCRIPTS[:-2] + ("gh-company.js", "gh-sill.js") + SCRIPTS[-2:]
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
# The line under the strip, and the row of pots that a bare garden has there.
NEXT_CSS = """<style>
#garden-next{font-size:14px;line-height:20px;text-align:center;opacity:.85}
#garden-next p{margin:4px 0 0}
</style>"""
SHOP_CSS = (Path(__file__).parent / "web" / "shop.css").read_text(encoding="utf-8")
# A card was answered. That is as good as a touch on the windowsill, or it would
# doze through the very work that waters it.
TOUCH_JS = "window.Garden&&window.Garden.touch()"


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


def point_js(x: Optional[int] = None, y: int = 0, down: bool = False) -> str:
    """The pointer is there on the windowsill, or gone."""
    return f"window.Garden&&Garden.point({to_js(x)},{y},{to_js(down)})"


def sill_head(state: dict, awake: bool = True) -> str:
    return "<style>html,body{margin:0;overflow:hidden}</style>" + state_head(state, awake)


def shop_html(package: str) -> str:
    return '<div id="shop"></div>' + _scripts(package, SHOP_SCRIPTS)


def shop_head(settings: Settings, season: str, playing: Optional[dict] = None) -> str:
    """``playing``: the random garden of this study session, which can be kept."""
    what = {**flowers(settings), "hour": settings.hour, "season": season,
            "saved": settings.saved, "playing": playing}
    return f"<style>\n{SHOP_CSS}</style><script>window.SHOP={to_js(what)};</script>"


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
