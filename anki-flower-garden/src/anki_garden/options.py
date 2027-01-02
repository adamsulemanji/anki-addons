"""Anki Flower Garden: the settings. What they are, which values are of use, and
what grows where. Anki keeps them as the add-on's config; the dialog is in
``settings.py``. Nothing here needs Anki."""

from __future__ import annotations

from datetime import date as _date
from typing import Any, List, NamedTuple, Optional, Tuple

from .catalog import DECOR, EMPTY, GLAZES, OF_KIND, PAINTS, PLACES, PLANTS, YARD
from .seasons import SEASON_CHOICES
from .store import iso_date

GROW_STYLES = ("weeks", "session")
RETIRED = ("bloom", "surprise", "updates")  # settings there once were
MAX_SAVED = 8  # gardens to come back to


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
    # From the flower shop: (place, plant) and (place, pot). What is not named is as usual.
    spots: Tuple[Tuple[int, str], ...] = ()
    pots: Tuple[Tuple[int, str], ...] = ()
    grow: str = "session"  # seedlings that grow while you study, then start again; or "weeks"
    decor: Tuple[Tuple[int, str], ...] = ()  # (place in the yard, decoration or tree)
    paint: str = PAINTS[0]  # of the glasshouse
    garland: bool = False  # under the glass; what it is made of goes by the season
    saved: Tuple[dict, ...] = ()  # gardens to come back to, each as ``flowers`` has it
    house_in_bloom: bool = True  # only the pots under the cards grow with the session


# What can be put where: the names, and how many places there are.
PLACED = {
    "spots": ((*PLANTS, EMPTY), PLACES),
    "pots": (GLAZES, PLACES + len(YARD)),  # a plant can stand in the yard too
    "decor": ((*DECOR, *OF_KIND["pot"], "empty-pot"), len(YARD)),
}


def read_settings(config: Any) -> Tuple[Settings, List[str]]:
    """The add-on's config, whatever someone typed into it, and the keys whose
    value was of no use. Those get their default. Never raises."""
    if not isinstance(config, dict):
        return Settings(), ["everything"]
    if config.get("bloom") is True:  # until 1.3.1 "Always in bloom" was a way to grow of its own
        config = {**config, "grow": "session", "house_in_bloom": True}
    if config.get("season") == "auto-south":  # the same
        config = {**config, "season": "auto"}
    good, bad = {}, []
    for key, default in Settings()._asdict().items():
        value = config.get(key, default)
        if value is default:
            continue
        if key == "hour":
            value = number_between(value, 0, 24)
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


def number_between(value: Any, low: float, high: float) -> Optional[float]:
    """``value`` if it is a number from low to high, else None. Comparing is
    enough: it is false for NaN, and right for whole numbers of any length,
    which math.isfinite() cannot take."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return value if low <= value <= high else None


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
    return {
        **placed,
        **({} if settings.paint == PAINTS[0] else {"paint": settings.paint}),
        **({"garland": True} if settings.garland else {}),
    }


def usable_garden(data: Any) -> Optional[dict]:
    """A garden as ``flowers`` has it, as fields of ``Settings``, or None."""
    if not isinstance(data, dict):
        return None
    placed = {key: usable_places(data.get(key), *rules) for key, rules in PLACED.items()}
    paint, garland = data.get("paint", PAINTS[0]), data.get("garland", False)
    if None in placed.values() or not isinstance(paint, str) or paint not in PAINTS:
        return None
    if not isinstance(garland, bool):
        return None
    return {**placed, "paint": paint, "garland": garland}


def usable_gardens(value: Any) -> Optional[Tuple[dict, ...]]:
    """The saved gardens, or None if not all of them are known."""
    if not isinstance(value, (list, tuple)) or len(value) > MAX_SAVED:
        return None
    gardens = [usable_garden(one) for one in value]
    if None in gardens:
        return None
    return tuple(flowers(Settings(**one)) for one in gardens)


def new_config(old: Any, settings: Settings) -> dict:
    """The add-on's config with these settings in it. Anything else that is in
    there stays, but for settings that are no more."""
    old = {k: v for k, v in old.items() if k not in RETIRED} if isinstance(old, dict) else {}
    dates = {k: v and v.isoformat() for k, v in (("start", settings.start), ("end", settings.end))}
    return {**old, **settings._asdict(), **dates,
            **flowers(settings), "saved": list(settings.saved)}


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
