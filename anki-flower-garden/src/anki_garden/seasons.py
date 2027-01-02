"""Anki Flower Garden: the seasons, and the light at each hour of them."""

from __future__ import annotations

import math
from datetime import date as _date, datetime
from typing import Optional, Tuple

from .catalog import SUN
from .places import PLACES

Place = Optional[Tuple[int, int]]  # degrees north and east, or not known
Sun = Tuple[float, ...]  # when early morning, day, late afternoon, evening and night begin

SEASONS = tuple(SUN)
# The setting, and what the dialog calls it.
SEASON_CHOICES = (
    ("auto", "Follow the calendar"),
    ("spring", "Spring"), ("summer", "Summer"), ("autumn", "Autumn"), ("winter", "Winter"),
)
LIGHT_NAMES = ("early morning", "day", "late afternoon", "evening", "night")


def place_of(zone: str) -> Place:
    """About where somebody is, from the name of the computer's time zone."""
    return PLACES.get(zone)


def season_on(day: _date, choice: str = "auto", place: Place = None) -> str:
    """The season to show: the one that was chosen, or the calendar's. Whole
    months, as the weather has it: winter is December to February, and June to
    August south of the equator."""
    if choice in SEASONS:
        return choice
    return SEASONS[(day.month // 3 + (1 if _south(place) else 3)) % 4]


def _south(place: Place) -> bool:
    return place is not None and place[0] < 0


def sun_on(day: _date, choice: str = "auto", place: Place = None) -> Sun:
    """When each light begins: by the sun where somebody is, or by the season alone if
    that is not known. In a season that was chosen, as in the middle of it."""
    if place is None:
        return SUN[season_on(day, choice)]
    if choice in SEASONS:
        month = (4 + 3 * SEASONS.index(choice) + (6 if _south(place) else 0) - 1) % 12 + 1
        day = _date(day.year, month, 15)
    rise, down = _rise_and_set(day, place)
    light, dark = down - rise, 24 - (down - rise)
    # The edges of a day are shorter where the day is, or the night.
    return (
        max(0.0, rise - min(0.75, dark / 4)), rise + min(1.5, light / 4),
        down - min(2.0, light / 4), down, down + min(1.25, dark / 4),
    )


def _rise_and_set(day: _date, place: Tuple[int, int]) -> Tuple[float, float]:
    """Sunrise and sunset by the computer's clock, to some minutes. Where the sun does not
    rise or set on that day, there are two hours of day or of night."""
    north, east = place
    number = day.timetuple().tm_yday
    turn = 2 * math.pi * (number - 81) / 364
    tilt = math.radians(23.44) * math.sin(2 * math.pi * (284 + number) / 365)
    late = 9.87 * math.sin(2 * turn) - 7.53 * math.cos(turn) - 1.5 * math.sin(turn)  # minutes, of the sundial
    lat = math.radians(max(-89, min(89, north)))
    half = (math.sin(math.radians(-0.833)) - math.sin(lat) * math.sin(tilt)) / (math.cos(lat) * math.cos(tilt))
    light = min(22.0, max(2.0, 2 * math.degrees(math.acos(max(-1.0, min(1.0, half)))) / 15))
    zone = datetime(day.year, day.month, day.day, 12).astimezone().utcoffset()
    noon = 12 - east / 15 - late / 60 + (zone.total_seconds() / 3600 if zone else 0)
    return noon - light / 2, noon + light / 2


def lights(sun: Sun) -> Tuple[Tuple[float, float, str], ...]:
    """When each light begins and ends."""
    return tuple(zip(sun, (*sun[1:], sun[0] + 24), LIGHT_NAMES))


def light_name(hour: float, sun: Sun = SUN["spring"]) -> str:
    hour = hour if hour >= sun[0] else hour + 24
    return next(name for first, last, name in lights(sun) if first <= hour < last)
