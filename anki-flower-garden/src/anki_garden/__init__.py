# Glasshouse Garden, a modified version (December 2026, January 2027) of Anki Flower Garden by Skyfox-io.
# Copyright (C) 2026 Skyfox-io, and adamsulemanji for the changes
# Source: https://github.com/adamsulemanji/anki-addons
# SPDX-License-Identifier: AGPL-3.0-or-later
# The licence is in the LICENSE file. It covers every file of the add-on, art included.
"""Anki Flower Garden: add-on entry point.

Inside Anki this starts the interface. Anywhere else (the tests, the tools) it
does nothing, so the engine imports without Anki installed.
"""

from __future__ import annotations

try:
    from aqt import mw
except ImportError:
    mw = None

# On Anki's main window: the folder of the copy of this add-on that is running.
# The add-on's file installs to one folder and AnkiWeb to another, so somebody
# can have both, and two at once would draw two gardens and write to one.
RUNNING = "_anki_garden_running"

garden = globals().get("garden")  # still there if this module is reloaded


def _start(window):
    """The first copy to load runs. Another one only says so. Anki loads its
    add-ons once, so opening another profile does not come through here."""
    running = getattr(window, RUNNING, None)
    if running is None:
        setattr(window, RUNNING, __name__)
        from .ui import setup

        return setup(window)
    if running != __name__:
        from .ui import tell_of_two_copies

        tell_of_two_copies(running, __name__)
    return garden


if mw is not None:
    try:
        garden = _start(mw)
    except Exception as exc:
        # No garden, but Anki starts as usual. There is no profile to log to
        # yet, and anything on stderr becomes a dialog in Anki.
        try:
            # ASCII, because a console on Windows may not know every letter of
            # a path, and print() would raise.
            print(f"Glasshouse Garden could not start: {ascii(exc)}")
        except Exception:
            pass
