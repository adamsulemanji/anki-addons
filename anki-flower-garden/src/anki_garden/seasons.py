"""Anki Flower Garden: the seasons, and the light at each hour of them."""

from __future__ import annotations

from datetime import date as _date
from typing import Tuple

from .catalog import SUN

SEASONS = tuple(SUN)
# The setting, and what the dialog calls it. South of the equator it is the other half.
SEASON_CHOICES = (
    ("auto", "Follow the calendar"), ("auto-south", "Follow the calendar (southern half)"),
    ("spring", "Spring"), ("summer", "Summer"), ("autumn", "Autumn"), ("winter", "Winter"),
)
LIGHT_NAMES = ("early morning", "day", "late afternoon", "evening", "night")


def season_on(day: _date, choice: str = "auto") -> str:
    """The season to show: the one that was chosen, or the calendar's. Whole
    months, as the weather has it: winter is December to February."""
    if choice in SEASONS:
        return choice
    return SEASONS[(day.month // 3 + (1 if choice == "auto-south" else 3)) % 4]


def lights(season: str) -> Tuple[Tuple[float, float, str], ...]:
    """When each light begins and ends."""
    sun = SUN[season]
    return tuple(zip(sun, (*sun[1:], sun[0] + 24), LIGHT_NAMES))


def light_name(hour: float, season: str = "spring") -> str:
    hour = hour if hour >= SUN[season][0] else hour + 24
    return next(name for first, last, name in lights(season) if first <= hour < last)
