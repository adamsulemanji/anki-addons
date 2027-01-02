"""Anki Flower Garden: from the garden's state to what is shown.

``service.py`` says how the garden is. The settings can ask for another look: a
garden of this study session, a random one, always in full bloom.
"""

from __future__ import annotations

import time
from datetime import date as _date
from typing import Optional

from .catalog import surprise
from .options import Settings, flowers
from .seasons import season_on
from .store import iso_date
from .term import GARDEN_WEEKS

PERKY = 0.99  # every pot but the last is watered


def dressed(state: dict, settings: Settings) -> dict:
    """A state as the settings want it shown."""
    day = iso_date(state.get("day")) or _date.today()
    if settings.bloom:  # only what is shown: the garden's own progress goes on
        full = float(GARDEN_WEEKS)
        state = {**state, "week": full, "thirst": 0.0, "ahead": []}
    elif settings.grow == "session" and state.get("session"):
        state = in_session(state)
    if settings.bloom or settings.grow != "session":
        state = {k: v for k, v in state.items() if k != "session"}
    placed = flowers(settings)
    if settings.surprise and state.get("session"):
        placed = random_garden(state, settings)
    state = {**state, **{k: v for k, v in placed.items() if v}}
    return {
        **state, "season": season_on(day, settings.season),
        "thirst": state.get("thirst", 0.0) if settings.wilt else 0.0,
    }


def playing(state: Optional[dict], settings: Settings) -> Optional[dict]:
    """The random garden that is on the screen, as ``flowers`` has it."""
    if not settings.surprise or not state or not state.get("session"):
        return None
    return random_garden(state, settings)


def random_garden(state: dict, settings: Settings) -> dict:
    """The one of this study session. The garland hangs if somebody has hung it."""
    garden = surprise(state["session"].get("seed", 0))
    return {**garden, "garland": True} if settings.garland else garden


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
    }


def house_in_bloom(state: dict, settings: Settings) -> dict:
    """What the glasshouse shows of a dressed state. Which deck was opened last is seen in
    the pots under the cards; the house need not start again with each of them."""
    if not settings.house_in_bloom or not state.get("session"):
        return state
    return {**{k: v for k, v in state.items() if k != "session"}, "week": float(GARDEN_WEEKS)}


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


# Early morning, for the picture in the settings.
PREVIEW_HOURS = {"spring": 6, "summer": 5, "autumn": 6, "winter": 8}


def preview_state(
    animate: bool, hour: Optional[float] = None, season: str = "spring"
) -> dict:
    """The full glasshouse in the early morning, or at an hour somebody tries.
    Just short of all watered: that would turn it gold at any hour."""
    return {
        "week": GARDEN_WEEKS, "watered": 0.99, "animate": animate,
        "hour": PREVIEW_HOURS[season] if hour is None else hour, "season": season,
    }
