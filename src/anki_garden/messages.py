"""Anki Flower Garden: what its pages may say back. Anything else is ignored."""

from __future__ import annotations

import json
from typing import Any, NamedTuple, Optional, Tuple

from .options import MAX_SAVED, number_between, usable_garden, usable_gardens

TICKS_PER_DAY = 86400 * 12
MAX_MESSAGE = 300  # a real message is under 100 characters
MAX_FLOWERS = 3000  # every place with the longest name is under 1,600


class Message(NamedTuple):
    kind: str  # "open" or "beat"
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
        start = number_between(data.get("from"), 0, 1)
        to = number_between(data.get("to"), 0, 1)
        since = number_between(data.get("since"), 0, TICKS_PER_DAY)
        if start is None or to is None or since is None or start > to:
            return None
        return Message("beat", (start, to, since))
    return None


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


def _json_object(text: str) -> dict:
    try:
        data = json.loads(text)
    except (ValueError, RecursionError):
        return {}
    return data if isinstance(data, dict) else {}
