"""Anki Flower Garden: where the add-on meets Anki's interface.

Anki's hooks, the open profile, the background refresh, and what the strip shows.
``page_link.py`` talks to the open pages, ``windowsill.py`` is the line of pots
under the cards, and ``settings_control.py`` opens and saves the settings. What needs
no Anki is in the other modules; the garden itself is ``service.py``.

RULES
- Nothing here may break Anki. Anki removes a hook that raises and shows the
  traceback to the user, so every entry point is ``guarded``: the error goes to
  ``garden/garden.log`` in the profile folder and the garden shows less, or
  nothing.
- Pages are drawn from the last known state. The collection is read only on
  Anki's background thread, by ``refresh``.
- The collection is never written to. Nothing goes online.

Anki hooks and calls were checked against aqt 23.10 and 26.08.1.
"""

from __future__ import annotations

import html
import time
from typing import Any, Callable, Optional, Tuple

import aqt
from aqt import gui_hooks
from aqt.deckbrowser import DeckBrowser
from aqt.operations import QueryOp
from aqt.qt import QAction, QTimeZone, qconnect
from aqt.utils import show_info, tooltip

from . import display, messages, options, seasons, upkeep, web_pages
from .page_link import PageLink, WindowWatch
from .service import GardenService
from .settings_control import SettingsControl
from .upkeep import guarded
from .windowsill import Windowsill

ANSWER_MS = 1500  # answers water the windowsill this often at most
NOT_SAVED = (
    "Your garden cannot save its progress.<br>"
    "Glasshouse Garden is not able to use this folder:<br>{folder}"
)
NOT_SAVED_MS = 10_000  # there is a path to read


class Session:
    """One open profile: its garden, its error log and its refreshes."""

    def __init__(self, ui: "GardenUI", folder: str) -> None:
        self.folder = folder
        self.service = GardenService(folder)
        self.service.configure(ui.settings.start, ui.settings.end)
        self.service.grow_by(
            ui.settings.earn, ui.settings.wilt, ui.settings.grow == "session"
        )
        self.errors = upkeep.ErrorLog(folder)
        self.answers = self.counted = 0  # cards answered, and how many a refresh has seen
        self.refresher = upkeep.Coalescer(lambda: ui._start_refresh(self))
        self.day_ends: Optional[float] = None  # known once a refresh has run


class GardenUI:
    def __init__(self, mw: aqt.AnkiQt) -> None:
        self.mw = mw
        self.package = mw.addonManager.addonFromModule(__name__)
        self.settings = options.Settings()
        self.session: Optional[Session] = None
        self._answers_due = False
        self._deck_done: tuple = ((), 0)  # the deck that was finished last, and the tick its petals begin
        self._rest_due = False  # somebody looks whether the study session is over
        self._unlogged: list = []  # errors from before a profile was open
        self._not_saved: set = set()  # the folders this was said about
        self.link = PageLink(self)
        self.sill = Windowsill(self)
        self.control = SettingsControl(self)

    def install(self) -> None:
        """Connect to Anki. Called once, while Anki loads its add-ons."""
        manager = self.mw.addonManager
        manager.setWebExports(__name__, web_pages.WEB_EXPORTS)
        manager.setConfigAction(__name__, self.control.open_settings)
        manager.setConfigUpdatedAction(__name__, self.control.on_config_updated)
        self.read_settings()

        gui_hooks.profile_will_close.append(self.on_profile_will_close)
        gui_hooks.webview_will_set_content.append(self.on_page_content)
        gui_hooks.webview_did_receive_js_message.append(self.on_js_message)
        gui_hooks.deck_browser_did_render.append(self.on_deck_screen)
        gui_hooks.sync_did_finish.append(self.refresh)
        gui_hooks.state_did_change.append(self.on_screen_change)
        gui_hooks.reviewer_did_answer_card.append(self.on_answer)
        gui_hooks.theme_did_change.append(self.show_known)

        self.control.load()

        qconnect(self.mw.app.applicationStateChanged, self.link.on_awake_change)
        self._watch = WindowWatch(self.mw, self.link.on_awake_change, self.sill.on_resize)
        self.mw.installEventFilter(self._watch)
        self._add_menu_item("Garden settings\u2026", self.control.open_from_menu)

        # JUDGMENT: our own check. Anki has no day hook before 26.x, and there
        # it stays silent when the day changes during a review.
        self._day_timer = self.mw.progress.timer(
            upkeep.DAY_CHECK_MS, self.on_day_check, True, False, parent=self.mw
        )

    def read_settings(self) -> None:
        """Never raises: a bad setting must not keep the garden from starting."""
        try:
            config = self.mw.addonManager.getConfig(__name__)
        except Exception as exc:  # Anki could not make sense of its own file
            self.log("reading the settings", exc)
            config = {}
        self.settings, bad = options.read_settings(config)
        if bad:
            why = f"not usable, so the default is used: {', '.join(bad)}"
            self.log("reading the settings", ValueError(why))
        if self.session is not None:
            self.session.service.configure(self.settings.start, self.settings.end)
            self.session.service.grow_by(
                self.settings.earn, self.settings.wilt, self.settings.grow == "session"
            )

    def _add_menu_item(self, label: str, action: Callable[[], Any]) -> None:
        item = QAction(label, self.mw)
        qconnect(item.triggered, lambda *_: action())  # drops Qt's "checked"
        self.mw.form.menuTools.addAction(item)

    # -- the open profile ---------------------------------------------------

    def current(self) -> Optional[Session]:
        """The open profile's session, made when first needed: Anki draws the
        deck screen before it says that a profile is open."""
        if self.mw.col is None:
            return None
        folder = self.mw.pm.profileFolder()
        if self.session is None or self.session.folder != folder:
            self.session = Session(self, folder)
            unlogged, self._unlogged = self._unlogged, []
            for where, exc in unlogged:
                self.session.errors.error(where, exc)
        return self.session

    @guarded
    def on_profile_will_close(self) -> None:
        # If closing is cancelled (an unsaved note), the next draw makes a new session.
        self.session = None
        self.sill.remove()
        self.control.close()

    def log(self, where: str, exc: BaseException) -> None:
        if self.session is not None:
            self.session.errors.error(where, exc)
        elif len(self._unlogged) < 20:
            self._unlogged.append((where, exc))

    # -- drawing from the last known state ----------------------------------

    def known_state(self) -> Optional[dict]:
        session = self.current()
        if session is None:
            return None
        state = session.service.cached_state(self.settings.animate, self.settings.hour)
        return display.dressed(state, self.settings, self.place())

    def place(self) -> seasons.Place:
        """About where this computer is."""
        return seasons.place_of(self.zone())

    def zone(self) -> str:
        """The computer's time zone. Asked each time, for a laptop travels."""
        try:
            return bytes(QTimeZone.systemTimeZoneId()).decode("ascii", "ignore")
        except Exception as exc:
            self.log("asking for the time zone", exc)
            return ""

    def strip_state(self, state: dict) -> dict:
        """What the strip may show. Answers that no refresh has counted yet would
        give it a second moment right after its first, so until they are counted
        it keeps the level from before."""
        session, owed = self.session, state["event"]
        key = display.deck_done(state)
        if key:  # petals, once for each deck that is finished in a study session
            if key != self._deck_done[0]:
                self._deck_done = (key, display.tick_now() + display.PETALS_AFTER)
            state = {**state, "finish": {"since": self._deck_done[1]}}
        state = display.house_in_bloom(state, self.settings)
        if session is None or session.counted == session.answers:
            return state
        if not owed or owed["since"] is not None:
            return state
        return {**state, "watered": owed["from"], "event": None}

    @guarded
    def on_page_content(self, content: Any, context: Any) -> None:
        if not isinstance(context, DeckBrowser) or not self.settings.show_strip:
            return
        state = self.known_state()
        if state is not None:
            awake = self.link.awake("strip")
            state = self.strip_state(state)
            head = web_pages.strip_head(self.package, state, awake)
            body = web_pages.with_strip(content.body, web_pages.room_for_next(state))
            content.head, content.body = content.head + head, body

    def pages(self) -> dict:
        """The pages that show the garden now, by name."""
        pages = {}
        if self.mw.state == "deckBrowser" and self.settings.show_strip:
            pages["strip"] = self.mw.web
        if self.mw.state in ("review", "overview") and self.sill.web is not None:
            pages["sill"] = self.sill.web
        return pages

    @guarded
    def show_known(self) -> None:
        """Draw again: a refresh is done, or the theme or a setting changed.

        Always from the garden file, never from what a refresh returned: a new
        garden or a beat's start may have been written since.
        """
        state = self.known_state()
        if state is not None:
            self.link.push(state)
        self._await_rest()

    def _await_rest(self) -> None:
        """In a garden that grows with each study session: start again once it is over."""
        if self._rest_due or self.session is None or self.settings.grow != "session":
            return
        left = self.session.service.session_left()
        if left > 0:
            self._rest_due = True
            self.mw.progress.single_shot(int(left * 1000) + 500, self._rested, False)

    @guarded
    def _rested(self) -> None:
        self._rest_due = False
        if self.session is None:
            return
        if self.session.service.session_left() > 0:
            self._await_rest()  # there were more answers
        else:
            self.show_known()

    # -- refreshing ---------------------------------------------------------

    @guarded
    def on_deck_screen(self, _deck_browser: Any) -> None:
        """The deck list has just been drawn: at start, back from study, after
        an undo or a new limit, and every ten minutes. Anki has asked its
        scheduler by now, so this refresh is not the first to ask."""
        self.request()

    @guarded
    def refresh(self) -> None:
        self.request()

    @guarded
    def on_answer(self, *_: Any) -> None:
        """A card was answered. The windowsill shows that now; the strip has its
        moment on the way back to the deck list."""
        if self.session is not None:
            self.session.answers += 1
        if self.sill.web is None or self._answers_due:
            return
        self._answers_due = True
        try:
            # False: also without a profile, or it would stay due for ever.
            self.mw.progress.single_shot(ANSWER_MS, self._water_now, False)
        except Exception:
            self._answers_due = False
            raise

    @guarded
    def _water_now(self) -> None:
        self._answers_due = False
        pages = self.pages()
        pages.pop("strip", None)
        for web in pages.values():
            web.eval(web_pages.TOUCH_JS)
        if pages:
            self.request()

    @guarded
    def on_day_check(self) -> None:
        """The first refresh of a day settles how much that day asks, so it
        should run before anyone studies: right after the day changes.

        This one can be the first to ask Anki's scheduler on the new day. Anki
        then brings back the cards that were buried until today, just as it
        would for its own next screen."""
        self._aim_day_timer()
        session = self.session
        if session and session.day_ends and time.time() >= session.day_ends:
            self.request()

    def _aim_day_timer(self) -> None:
        ends = self.session.day_ends if self.session else None
        self._day_timer.setInterval(upkeep.day_check_ms(time.time(), ends))

    def request(self) -> None:
        session = self.current()
        if session is not None:
            session.refresher.request()

    def _start_refresh(self, session: Session) -> bool:
        """Read the collection on Anki's background thread.

        A plain ``QueryOp`` shows no progress window, adds no undo entry and
        announces no change; it waits its turn behind Anki's own queries.
        """
        col = self.mw.col
        # ``db`` is None during a full sync. Anki disables the main window from
        # the moment it starts to close the collection.
        if (
            session is not self.session
            or col is None
            or col.db is None
            or not self.mw.isEnabled()
        ):
            return False
        animate, hour = self.settings.animate, self.settings.hour
        answers = session.answers

        def read(current_col: Any) -> float:
            if current_col is not col:  # another profile was opened meanwhile
                raise RuntimeError("the collection was closed")
            session.service.refresh(col, animate, hour)
            return float(col.sched.day_cutoff)

        def finish(show: Callable[[], None]) -> None:
            try:
                if session is self.session:
                    show()
            except Exception as exc:
                session.errors.error("showing a refresh", exc)
            try:
                session.refresher.finished()
            except Exception as exc:
                session.errors.error("starting the next refresh", exc)

        def done(day_ends: float) -> None:
            def show() -> None:
                session.day_ends, session.counted = day_ends, answers
                self._aim_day_timer()
                self.show_known()
                self._tell_if_not_saved(session)

            finish(show)

        def failed(exc: Exception) -> None:
            def show() -> None:
                session.day_ends = None  # do not try again every minute
                session.errors.error("refresh", exc)

            finish(show)

        QueryOp(parent=self.mw, op=read, success=done).failure(
            failed
        ).run_in_background()
        return True

    def _tell_if_not_saved(self, session: Session) -> None:
        """The garden goes on in memory when its folder cannot be written, and
        is lost when Anki closes. Say so, once for each folder until then."""
        error = session.service.file_error
        folder = str(session.errors.path.parent)
        if error is None or folder in self._not_saved:
            return
        self._not_saved.add(folder)
        session.errors.error("saving the garden", error)  # if that works
        text = NOT_SAVED.format(folder=html.escape(folder))
        tooltip(text, period=NOT_SAVED_MS, parent=self.mw)

    # -- what the pages say -------------------------------------------------

    def on_js_message(
        self, handled: Tuple[bool, Any], message: str, context: Any
    ) -> Tuple[bool, Any]:
        # Only our own page may speak for the garden. Cards are pages too, and
        # a downloaded deck can hold any script.
        if not isinstance(message, str) or not message.startswith("garden:"):
            return handled
        if not isinstance(context, DeckBrowser):
            return handled
        self._act_on(message)
        return (True, None)

    @guarded
    def _act_on(self, text: str) -> None:
        message = messages.parse_message(text)
        session = self.current()
        if message is None or session is None:
            return
        if message.kind == "open":
            # Not inside the page's own call.
            self.mw.progress.single_shot(0, self.control.open_shop)
        elif message.kind == "beat":
            session.service.beat_started(*message.values)

    # -- the windowsill, while cards are answered ----------------------------

    @guarded
    def on_screen_change(self, new: str, _old: str) -> None:
        """The windowsill comes with the first card. After the last one Anki
        goes to the deck's own page, and there it stays: the last pots still
        get their water, and a finished day turns gold."""
        if new == "review" and self.settings.grow == "session":
            self.request()  # it may be another deck
        if new == "overview" and self.sill.web is not None and self.settings.show_sill:
            return
        if new != "review" or not self.settings.show_sill:
            self.sill.remove()
        elif self.sill.web is None and self.mw.height() >= web_pages.ROOM_FOR_SILL:
            self.sill.add()


def tell_of_two_copies(running: str, other: str) -> None:
    """Say it once per start, when there is a profile to show it on."""

    told = []

    def tell() -> None:
        if told:  # not removed from the hook: Anki would skip the one after it
            return
        told.append(True)
        try:
            # Does not wait for an answer, so nothing else waits either.
            show_info(upkeep.two_copies(running, other), title="Glasshouse Garden")
        except Exception:
            pass  # Anki would show a traceback instead

    gui_hooks.profile_did_open.append(tell)


def setup(mw: aqt.AnkiQt) -> GardenUI:
    ui = GardenUI(mw)
    try:
        upkeep.ignore_broken_pipes()
    except Exception as exc:  # the garden works without it
        ui.log("ignoring broken pipes", exc)
    ui.install()
    return ui
