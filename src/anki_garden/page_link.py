"""Anki Flower Garden: how the open pages are told things.

A page gets a newer state, and whether somebody can be looking: it moves only then.
"""

from __future__ import annotations

from typing import Any, Callable

from aqt.qt import QEvent, QObject, Qt

from . import web_pages
from .upkeep import guarded

PUSH_TRIES = 8
PUSH_RETRY_MS = 300
AWAKE_MS = 100  # a burst of focus changes within this is one change


class PageLink:
    """What is sent to the pages that ``ui.pages()`` names."""

    def __init__(self, ui: Any) -> None:
        self.ui, self.mw, self.log = ui, ui.mw, ui.log
        self._sends: dict = {}  # how often each page was sent each thing
        self._told: dict = {}  # whether each page was last told to be awake
        self._awake_due = False

    def awake(self, name: str) -> bool:
        """For a page that is being made now: is it awake?"""
        told = self._told[name] = self._is_awake()
        return told

    def push(self, state: dict) -> None:
        """Show a state on whatever is open."""
        for name in self.ui.pages():
            self._send_state(name, state, PUSH_TRIES)

    def _send_state(self, name: str, state: dict, tries: int) -> None:
        if name == "strip":
            state = self.ui.strip_state(state)
        self._send(name, "state", web_pages.push_js(state), tries)

    def _send(self, name: str, what: str, js: str, tries: int) -> None:
        """Hand a state, or "awake", to one page, and see that it arrives.

        Anki holds JavaScript back until a page has loaded, but the "loaded" of
        the page before can come late and let it go too early, into a page that
        is about to disappear. So the page answers, and without an answer it is
        sent the newest one again.
        """
        web = self.ui.pages().get(name)
        if web is None:
            return
        key = (name, what)
        number = self._sends[key] = self._sends.get(key, 0) + 1
        arrived = []

        def answered(got: Any) -> None:
            if got is True:
                arrived.append(got)

        web.evalWithCallback(js, answered)
        if tries > 1:
            # A later send of the same thing has its own check.
            self.mw.progress.single_shot(
                PUSH_RETRY_MS,
                lambda: arrived
                or number != self._sends[key]
                or self._send_again(name, what, tries - 1),
            )

    @guarded
    def _send_again(self, name: str, what: str, tries: int) -> None:
        if name not in self.ui.pages():
            return  # it closed meanwhile
        if what == "awake":
            self._send(name, what, web_pages.awake_js(self._is_awake()), tries)
            return
        state = self.ui.known_state()
        if state is not None:
            self._send_state(name, state, tries)

    def _app_active(self) -> bool:
        """Is Anki the program in front?"""
        return self.mw.app.applicationState() == Qt.ApplicationState.ApplicationActive

    def _is_awake(self) -> bool:
        """The garden moves only while someone can be looking: Anki is in front
        and its window is not minimised. If Qt cannot say, it moves."""
        try:
            return bool(self._app_active() and not self.mw.isMinimized())
        except Exception as exc:
            self.log("asking whether Anki is in front", exc)
            return True

    @guarded
    def on_awake_change(self, *_: Any) -> None:
        """Anki came to the front or went behind, or a window was minimised or
        brought back. These come in bursts, so wait a moment and look once."""
        if self._awake_due:
            return
        self._awake_due = True
        try:
            # False: also without a profile, or it would stay due for ever.
            self.mw.progress.single_shot(AWAKE_MS, self._tell_awake, False)
        except Exception:
            self._awake_due = False
            raise

    @guarded
    def _tell_awake(self) -> None:
        self._awake_due = False
        woke = False
        for name in self.ui.pages():
            awake = self._is_awake()
            if awake != self._told.get(name):
                self._told[name] = awake
                self._send(name, "awake", web_pages.awake_js(awake), PUSH_TRIES)
                woke = woke or awake
        if woke:
            self.ui.on_day_check()  # the day may have ended meanwhile


class WindowWatch(QObject):
    """Says when Anki's main window is minimised or brought back, and when it has
    another size or went to another screen."""

    def __init__(
        self, window: Any, changed: Callable[[], None], resized: Callable[[], None]
    ) -> None:
        super().__init__(window)
        self._changed, self._resized = changed, resized
        # The last one is from Qt 6.6 on; before it, the one for the screen tells enough.
        names = ("Resize", "ScreenChangeInternal", "DevicePixelRatioChange")
        self._sizes = [getattr(QEvent.Type, n) for n in names if hasattr(QEvent.Type, n)]

    def eventFilter(self, _window: Any, event: Any) -> bool:
        if event.type() == QEvent.Type.WindowStateChange:
            self._changed()
        elif event.type() in self._sizes:
            self._resized()
        return False  # Anki handles every event as before
