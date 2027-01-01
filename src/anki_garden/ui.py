"""Anki Flower Garden: everything that touches Anki's interface.

The strip on the deck screen, the garden window, what the two pages say back,
the background refresh, the Tools menu and the settings. The decisions that need
no Anki are in ``shell.py``; the garden itself is ``service.py``.

RULES
- Nothing here may break Anki. Anki removes a hook that raises and shows the
  traceback to the user, so every entry point is ``guarded``: the error goes to
  ``garden/garden.log`` in the profile folder and the garden shows less, or
  nothing.
- Pages are drawn from the last known state. The collection is read only on
  Anki's background thread, by ``refresh``.
- The collection is never written to, and nothing uses the network.

Anki hooks and calls were checked against aqt 23.10 and 26.08.1.
"""

from __future__ import annotations

import functools
import html
import math
import time
from typing import Any, Callable, Optional, Tuple

import aqt
from aqt import gui_hooks
from aqt.deckbrowser import DeckBrowser
from aqt.operations import QueryOp
from aqt.qt import (
    QAction,
    QColor,
    QDialog,
    QEvent,
    QObject,
    Qt,
    QVBoxLayout,
    qconnect,
)
from aqt.utils import (
    ask_user_dialog,
    disable_help_button,
    restoreGeom,
    saveGeom,
    setWindowIcon,
    show_info,
    tooltip,
)
from aqt.webview import AnkiWebView

from . import shell
from .service import GardenService

WINDOW = "AnkiGarden"  # the window's name in Anki's dialog manager and geometry
PUSH_TRIES = 8
PUSH_RETRY_MS = 300
ANSWER_MS = 1500  # with the garden window open, answers water it this often at most
AWAKE_MS = 100  # a burst of focus changes within this is one change

NEW_GARDEN = (
    "Reset your progress and start again from today? "
    "The garden you have now is archived, not deleted."
)
NEW_GARDEN_FAILED = "The garden could not be put away."
BRING_BACK = (
    "Bring back the garden from before your last reset? "
    "The garden you have now is archived, not deleted."
)
BRING_BACK_FAILED = "The garden could not be brought back."
SETTINGS_FAILED = "The settings could not be saved."
NO_SHOP = "The flower shop could not be opened."
NO_SETTINGS = "The settings could not be opened. Try Tools > Add-ons > Config."
NOT_SAVED = (
    "Your garden cannot save its progress.<br>"
    "Anki Flower Garden is not able to use this folder:<br>{folder}"
)
NOT_SAVED_MS = 10_000  # there is a path to read


def _settings_module() -> Any:
    """Not imported at the top: a widget that some Anki does not have costs the
    dialog, not the garden."""
    from . import settings

    return settings


def guarded(method: Callable) -> Callable:
    """For methods Anki or Qt calls: log what goes wrong and return None."""

    @functools.wraps(method)
    def wrapper(self: "GardenUI", *args: Any) -> Any:
        try:
            return method(self, *args)
        except Exception as exc:
            self.log(method.__name__, exc)
            return None

    return wrapper


class Session:
    """One open profile: its garden, its error log and its refreshes."""

    def __init__(self, ui: "GardenUI", folder: str) -> None:
        self.folder = folder
        self.service = GardenService(folder)
        self.service.configure(ui.settings.start, ui.settings.end)
        self.service.grow_by(ui.settings.earn, ui.settings.wilt)
        self.errors = shell.ErrorLog(folder)
        self.answers = self.counted = 0  # cards answered, and how many a refresh has seen
        self.refresher = shell.Coalescer(lambda: ui._start_refresh(self))
        self.day_ends: Optional[float] = None  # known once a refresh has run


class GardenUI:
    def __init__(self, mw: aqt.AnkiQt) -> None:
        self.mw = mw
        self.package = mw.addonManager.addonFromModule(__name__)
        self.settings = shell.Settings()
        self.session: Optional[Session] = None
        self.window: Optional[GardenWindow] = None
        self.sill: Any = None  # the windowsill's web view, once there was a review
        self.settings_dialog: Any = None  # while it is open
        self.shop: Optional[ShopWindow] = None
        self._settings_ui: Any = None  # its module
        self._sends: dict = {}  # how often each page was sent each thing
        self._told: dict = {}  # whether each page was last told to be awake
        self._awake_due = False
        self._answers_due = False
        self._unlogged: list = []  # errors from before a profile was open
        self._not_saved: set = set()  # the folders this was said about

    def install(self) -> None:
        """Connect to Anki. Called once, while Anki loads its add-ons."""
        manager = self.mw.addonManager
        manager.setWebExports(__name__, shell.WEB_EXPORTS)
        manager.setConfigAction(__name__, self.open_settings)
        manager.setConfigUpdatedAction(__name__, self.on_config_updated)
        self._read_settings()

        gui_hooks.profile_will_close.append(self.on_profile_will_close)
        gui_hooks.webview_will_set_content.append(self.on_page_content)
        gui_hooks.webview_did_receive_js_message.append(self.on_js_message)
        gui_hooks.deck_browser_did_render.append(self.on_deck_screen)
        gui_hooks.sync_did_finish.append(self.refresh)
        gui_hooks.state_did_change.append(self.on_screen_change)
        gui_hooks.reviewer_did_answer_card.append(self.on_answer)
        gui_hooks.theme_did_change.append(self.show_known)

        try:
            # Now, not when it is first opened. An update replaces the files
            # while the old add-on still runs, and until the restart the new
            # dialog would not fit it: Anki's plain editor opened instead.
            self._settings_ui = _settings_module()
        except Exception as exc:
            self.log("loading the settings", exc)

        aqt.dialogs.register_dialog(WINDOW, GardenWindow)
        qconnect(self.mw.app.applicationStateChanged, self.on_awake_change)
        self._watch = WindowWatch(self.mw, self.on_awake_change)
        self.mw.installEventFilter(self._watch)
        self._add_menu_item("Garden", self.open_window)
        self._add_menu_item("Flower shop\u2026", self.open_shop)
        self._add_menu_item("Garden settings\u2026", self._settings_from_menu)

        # JUDGMENT: our own check. Anki has no day hook before 26.x, and there
        # it stays silent when the day changes during a review.
        self._day_timer = self.mw.progress.timer(
            shell.DAY_CHECK_MS, self.on_day_check, True, False, parent=self.mw
        )

    def _read_settings(self) -> None:
        """Never raises: a bad setting must not keep the garden from starting."""
        try:
            config = self.mw.addonManager.getConfig(__name__)
        except Exception as exc:  # Anki could not make sense of its own file
            self.log("reading the settings", exc)
            config = {}
        self.settings, bad = shell.read_settings(config)
        if bad:
            why = f"not usable, so the default is used: {', '.join(bad)}"
            self.log("reading the settings", ValueError(why))
        if self.session is not None:
            self.session.service.configure(self.settings.start, self.settings.end)
            self.session.service.grow_by(self.settings.earn, self.settings.wilt)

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
        # Anki's dialog manager closes the garden window. If the person cancels
        # closing (an unsaved note), the next draw makes a new session.
        self.session = None
        self._remove_sill()
        if self.shop is not None:
            self.shop.reject()
        if self.settings_dialog is not None:
            self.settings_dialog.reject()

    def log(self, where: str, exc: BaseException) -> None:
        if self.session is not None:
            self.session.errors.error(where, exc)
        elif len(self._unlogged) < 20:
            self._unlogged.append((where, exc))

    # -- drawing from the last known state ----------------------------------

    def _known_state(self) -> Optional[dict]:
        session = self.current()
        if session is None:
            return None
        state = session.service.cached_state(self.settings.animate, self.settings.hour)
        return shell.dressed(state, self.settings)

    def _strip_state(self, state: dict) -> dict:
        """What the strip may show. Answers that no refresh has counted yet would
        give it a second moment right after its first, so until they are counted
        it keeps the level from before."""
        session, owed = self.session, state["event"]
        if session is None or session.counted == session.answers:
            return state
        if not owed or owed["since"] is not None:
            return state
        return {**state, "watered": owed["from"], "event": None}

    @guarded
    def on_page_content(self, content: Any, context: Any) -> None:
        if not isinstance(context, DeckBrowser) or not self.settings.show_strip:
            return
        state = self._known_state()
        if state is not None:
            awake = self._told["strip"] = self._is_awake(self.mw)
            head = shell.strip_head(self.package, self._strip_state(state), awake)
            body = shell.with_strip(content.body)
            content.head, content.body = content.head + head, body

    def _pages(self) -> dict:
        """The pages that show the garden now, by name."""
        pages = {}
        if self.mw.state == "deckBrowser" and self.settings.show_strip:
            pages["strip"] = self.mw.web
        if self.mw.state in ("review", "overview") and self.sill is not None:
            pages["sill"] = self.sill
        if self.window is not None:
            pages["window"] = self.window.web
        return pages

    def _push(self, state: dict) -> None:
        """Show a state on whatever is open."""
        for name in self._pages():
            self._send_state(name, state, PUSH_TRIES)

    def _send_state(self, name: str, state: dict, tries: int) -> None:
        if name == "strip":
            state = self._strip_state(state)
        self._send(name, "state", shell.push_js(state), tries)

    def _send(self, name: str, what: str, js: str, tries: int) -> None:
        """Hand a state, or "awake", to one page, and see that it arrives.

        Anki holds JavaScript back until a page has loaded, but the "loaded" of
        the page before can come late and let it go too early, into a page that
        is about to disappear. So the page answers, and without an answer it is
        sent the newest one again.
        """
        web = self._pages().get(name)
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
        if name not in self._pages():
            return  # it closed meanwhile
        if what == "awake":
            self._send(name, what, shell.awake_js(self._page_awake(name)), tries)
            return
        state = self._known_state()
        if state is not None:
            self._send_state(name, state, tries)

    @guarded
    def show_known(self) -> None:
        """Draw again: a refresh is done, or the theme or a setting changed.

        Always from the garden file, never from what a refresh returned: a new
        garden or a beat's start may have been written since.
        """
        state = self._known_state()
        if state is not None:
            self._push(state)

    # -- awake or asleep ----------------------------------------------------

    def _app_active(self) -> bool:
        """Is Anki the program in front?"""
        return self.mw.app.applicationState() == Qt.ApplicationState.ApplicationActive

    def _is_awake(self, window: Any) -> bool:
        """The garden moves only while someone can be looking: Anki is in front
        and the picture's window is not minimised. If Qt cannot say, it moves."""
        try:
            return bool(self._app_active() and not window.isMinimized())
        except Exception as exc:
            self.log("asking whether Anki is in front", exc)
            return True

    def _page_awake(self, name: str) -> bool:
        return self._is_awake(self.window if name == "window" else self.mw)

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
        for name in self._pages():
            awake = self._page_awake(name)
            if awake != self._told.get(name):
                self._told[name] = awake
                self._send(name, "awake", shell.awake_js(awake), PUSH_TRIES)
                woke = woke or awake
        if woke:
            self.on_day_check()  # the day may have ended meanwhile

    # -- refreshing ---------------------------------------------------------

    @guarded
    def on_deck_screen(self, _deck_browser: Any) -> None:
        """The deck list has just been drawn: at start, back from study, after
        an undo or a new limit, and every ten minutes. Anki has asked its
        scheduler by now, so this refresh is not the first to ask."""
        self._request()

    @guarded
    def refresh(self) -> None:
        self._request()

    @guarded
    def on_answer(self, *_: Any) -> None:
        """A card was answered. The windowsill shows that now, and the garden
        window if it is open; the strip has its moment on the way back to the
        deck list."""
        if self.session is not None:
            self.session.answers += 1
        if (self.sill is None and self.window is None) or self._answers_due:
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
        pages = self._pages()
        pages.pop("strip", None)
        for web in pages.values():
            web.eval(shell.TOUCH_JS)
        if pages:
            self._request()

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
            self._request()

    def _aim_day_timer(self) -> None:
        ends = self.session.day_ends if self.session else None
        self._day_timer.setInterval(shell.day_check_ms(time.time(), ends))

    def _request(self) -> None:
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
        # Only our two pages may speak for the garden. Cards are pages too, and
        # a downloaded deck can hold any script.
        if not isinstance(message, str) or not message.startswith("garden:"):
            return handled
        if not isinstance(context, (DeckBrowser, GardenWindow)):
            return handled
        self._act_on(message)
        return (True, None)

    @guarded
    def _act_on(self, text: str) -> None:
        message = shell.parse_message(text)
        session = self.current()
        if message is None or session is None:
            return
        if message.kind == "open":
            # Not inside the page's own call.
            self.mw.progress.single_shot(0, self.open_window)
        elif message.kind == "beat":
            session.service.beat_started(*message.values)
        elif message.kind == "seen":
            session.service.window_seen(*message.values)

    # -- the windowsill, while cards are answered ----------------------------

    @guarded
    def on_screen_change(self, new: str, _old: str) -> None:
        """The windowsill comes with the first card. After the last one Anki
        goes to the deck's own page, and there it stays: the last pots still
        get their water, and a finished day turns gold."""
        if new == "overview" and self.sill is not None and self.settings.show_sill:
            return
        if new != "review" or not self.settings.show_sill:
            self._remove_sill()
        elif self.sill is None and self.mw.height() >= shell.ROOM_FOR_SILL:
            self._add_sill()

    def _add_sill(self) -> None:
        """A page of its own between the card and the answer buttons. Not a part
        of the card's page: there the card's style and scripts would reach the
        garden, and the garden would reach the card."""
        state = self._known_state()
        if state is None:
            return
        layout = self.mw.mainLayout
        web = AnkiWebView(self.mw)
        try:
            # As garden.js sizes it: whole screen pixels, so at 150% a little more.
            ratio = self.mw.devicePixelRatioF() or 1.0
            web.setFixedHeight(math.ceil(shell.SILL_H * max(1, round(ratio)) / ratio))
            # It is only looked at. Keys and clicks belong to the reviewer.
            web.setFocusPolicy(Qt.FocusPolicy.NoFocus)
            web.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents)
            web.disable_zoom()
            web.set_bridge_command(lambda _message: None, self)
            awake = self._told["sill"] = self._is_awake(self.mw)
            web.stdHtml(
                shell.sill_html(self.package), js=[], head=shell.sill_head(state, awake),
                context=self,
            )
            layout.insertWidget(layout.indexOf(self.mw.bottomWeb), web)
        except Exception:
            self._discard(web)
            raise
        self.sill = web

    def _remove_sill(self) -> None:
        web, self.sill = self.sill, None
        if web is not None:
            self.mw.mainLayout.removeWidget(web)
            self._discard(web)

    @staticmethod
    def _discard(web: Any) -> None:
        web.hide()
        web.cleanup()
        web.deleteLater()

    # -- the garden window --------------------------------------------------

    @guarded
    def open_window(self) -> None:
        if self.current() is None:
            return
        aqt.dialogs.open(WINDOW, self)  # raises it if it is already open
        self._request()

    # -- reset progress: a new garden ---------------------------------------

    @guarded
    def ask_new_garden(self, dialog: Any = None) -> None:
        """From the settings ``dialog``."""
        self._ask(NEW_GARDEN, "Reset progress", self._start_new_garden, dialog)

    @guarded
    def ask_bring_back(self, dialog: Any = None) -> None:
        """From the settings ``dialog``: the way back from a reset."""
        self._ask(BRING_BACK, "Bring back the last garden", self._bring_back, dialog)

    def _ask(self, text: str, title: str, action: Callable, dialog: Any) -> None:
        session = self.current()
        if session is None:
            return

        def answered(button: int, *_: Any) -> None:
            if button == 0 and session is self.session:
                action(dialog)

        # Yes and No, with No as the default.
        ask_user_dialog(text, answered, parent=dialog or self.mw, title=title)

    @guarded
    def _start_new_garden(self, dialog: Any = None) -> None:
        self._change_garden("new_garden", NEW_GARDEN_FAILED, dialog)

    @guarded
    def _bring_back(self, dialog: Any = None) -> None:
        self._change_garden("bring_back", BRING_BACK_FAILED, dialog)

    def _change_garden(self, how: str, sorry: str, dialog: Any) -> None:
        session = self.current()
        if session is None:
            return
        try:
            state = getattr(session.service, how)(
                self.settings.animate, self.settings.hour
            )
        except Exception:
            tooltip(sorry, parent=self.mw)  # it was asked for: say so
            raise
        if state is None:  # the archive has gone since the button was drawn
            tooltip(sorry, parent=self.mw)
        else:
            self._push(shell.dressed(state, self.settings))
            self._request()
        if dialog is not None and dialog is self.settings_dialog:
            dialog.load_dates(self._garden_settings(session))

    # -- the flower shop ----------------------------------------------------

    @guarded
    def open_shop(self, dialog: Any = None) -> None:
        """From the Tools menu, or in front of the settings ``dialog``."""
        if self.current() is None:
            return
        if self.shop is not None:
            self.shop.activateWindow()
            return
        try:
            self.shop = ShopWindow(self, dialog or self.mw)
        except Exception:
            tooltip(NO_SHOP, parent=self.mw)
            raise

    @guarded
    def on_shop_message(self, message: Any) -> None:
        """Something was planted or taken out. It shows at once."""
        plants = shell.parse_plants(message)
        if plants is None or plants == self.settings.plants:
            return
        manager = self.mw.addonManager
        config = manager.getConfig(__name__)
        try:
            manager.writeConfig(
                __name__, shell.new_config(config, self.settings._replace(plants=plants))
            )
        except Exception:
            tooltip(SETTINGS_FAILED, parent=self.shop or self.mw)
            raise
        self._read_settings()
        self.show_known()

    # -- settings -----------------------------------------------------------

    def _garden_settings(self, session: Session) -> shell.Settings:
        """The settings, with the dates that were chosen for this garden."""
        start, end = session.service.chosen()
        return self.settings._replace(start=start, end=end)

    def open_settings(self) -> Optional[bool]:
        """The settings dialog, from the Tools menu or from Anki's own list of
        add-ons. After False, Anki opens its plain editor there instead."""
        try:
            session = self.current()
            if session is None:
                return False
            if self.settings_dialog is not None:
                self.settings_dialog.activateWindow()
                return None
            dialog = (self._settings_ui or _settings_module()).SettingsDialog(
                self.mw.app.activeWindow() or self.mw,
                self._garden_settings(session),
                session.service.dates,
                lambda dialog: self._save_settings(session, dialog),
                self.ask_new_garden,
                self.ask_bring_back,
                session.service.can_bring_back,
                self.package,
                self.log,
                session.service.grown,
                self.open_shop,
            )
            self.mw.garbage_collect_on_dialog_finish(dialog)
            qconnect(dialog.finished, self._settings_closed)
            self.settings_dialog = dialog
            dialog.show()
        except Exception as exc:
            self.settings_dialog = None
            self.log("opening the settings", exc)
            return False
        return None

    @guarded
    def _settings_from_menu(self) -> None:
        if self.open_settings() is False:
            tooltip(NO_SETTINGS, parent=self.mw)

    def _settings_closed(self, *_: Any) -> None:
        self.settings_dialog = None

    @guarded
    def _save_settings(self, session: Session, dialog: Any) -> None:
        """OK was pressed."""
        if session is not self.session:  # the profile is closing
            return
        manager, old = self.mw.addonManager, self.settings
        config, new = manager.getConfig(__name__), dialog.settings()
        # The dates belong to this garden. In Anki's settings, which all the
        # profiles share, they would move the garden of every other one too.
        # The flowers are as the shop left them, which may have been open meanwhile.
        shared = new._replace(start=old.start, end=old.end, plants=old.plants)
        try:
            manager.writeConfig(__name__, shell.new_config(config, shared))
            self._read_settings()
            if (new.start, new.end) != session.service.chosen():
                session.service.choose(new.start, new.end)
        except Exception:
            tooltip(SETTINGS_FAILED, parent=dialog)
            if self.settings != old:
                manager.writeConfig(__name__, config)
                self._read_settings()
            raise
        dialog.accept()
        self._apply_settings(old)

    @guarded
    def on_config_updated(self, _config: Any) -> None:
        """Somebody saved the settings in Anki's plain editor."""
        old, session = self.settings, self.current()
        chosen = session.service.chosen() if session else (None, None)
        self._read_settings()
        if session is not None:
            # A date typed there is meant for the garden that is open.
            dates = shell.changed_dates(chosen, old, self.settings)
            if dates != chosen:
                session.service.choose(*dates)
            self._apply_settings(old)

    def _apply_settings(self, old: shell.Settings) -> None:
        if old.show_strip != self.settings.show_strip:
            if self.mw.state == "deckBrowser":
                self.mw.deckBrowser.refresh()
        if old.show_sill != self.settings.show_sill:
            self.on_screen_change(self.mw.state, self.mw.state)
        self.show_known()
        self._request()


class WindowWatch(QObject):
    """Says when Anki's main window is minimised or brought back."""

    def __init__(self, window: Any, changed: Callable[[], None]) -> None:
        super().__init__(window)
        self._changed = changed

    def eventFilter(self, _window: Any, event: Any) -> bool:
        if event.type() == QEvent.Type.WindowStateChange:
            self._changed()
        return False  # Anki handles every event as before


class GardenWindow(QDialog):
    """The inside of the glasshouse. Made and kept by Anki's dialog manager, so
    there is one, and it closes with the profile."""

    silentlyClose = True  # the dialog manager may close it without asking

    def __init__(self, ui: GardenUI) -> None:
        # No parent, like Anki's Add and Browse windows. Windows keeps a window
        # that has one in front of it always, and hides the two together.
        super().__init__(None, Qt.WindowType.Window)
        self.ui = ui
        self._closed = False
        ui.mw.garbage_collect_on_dialog_finish(self)
        disable_help_button(self)
        setWindowIcon(self)  # there is no parent to take it from
        self.setWindowTitle("Garden")
        self.setMinimumSize(shell.GARDEN_W, shell.GARDEN_H)

        layout = QVBoxLayout(self)
        layout.setContentsMargins(0, 0, 0, 0)
        self.web = AnkiWebView(self)
        layout.addWidget(self.web)
        self.web.disable_zoom()
        self.web.set_bridge_command(lambda _message: None, self)
        page = self.web.page()
        if page is not None:  # no flash before the first picture
            page.setBackgroundColor(QColor(shell.GARDEN_BACKDROP))

        screen = ui.mw.screen()
        room = screen.availableGeometry() if screen is not None else None
        size, ratio = (640, 360), 1.0
        if room is not None:
            ratio = screen.devicePixelRatio()
            size = shell.window_size(room.width(), room.height(), ratio)
        restoreGeom(self, WINDOW, default_size=size)

        try:
            state = ui._known_state()
            if state is None:
                raise RuntimeError("no profile is open")
            awake = ui._told["window"] = ui._is_awake(self)
            self.web.stdHtml(
                shell.window_html(ui.package),
                js=[],
                head=shell.window_head(state, awake),
                context=self,
            )
        except Exception:
            self.web.cleanup()
            self.deleteLater()
            raise
        ui.window = self
        asked = (self.width(), self.height())
        self.show()
        # macOS can cut a wide window while it opens. The picture would then have
        # bands around it. A size the user chose is left as the system made it.
        if asked == size:
            fits = shell.refit(self.width(), self.height(), size, ratio)
            if fits != (self.width(), self.height()):
                self.resize(*fits)
        self.activateWindow()
        self.web.setFocus()

    def changeEvent(self, event: Any) -> None:
        super().changeEvent(event)
        # Qt can call this before __init__ has got as far as ``ui``.
        if "ui" in self.__dict__ and event.type() == QEvent.Type.WindowStateChange:
            self.ui.on_awake_change()

    def reject(self) -> None:
        """Every way of closing ends here: Escape, the close button, Anki."""
        if self._closed:
            return
        self._closed = True
        self.ui.window = None
        aqt.dialogs.markClosed(WINDOW)
        try:
            saveGeom(self, WINDOW)
            self.web.cleanup()
        except Exception as exc:
            self.ui.log("closing the garden window", exc)
        super().reject()


class ShopWindow(QDialog):
    """Where the plants are chosen. The page does the work; ``ui`` hears of each
    change and saves it, so there is nothing to confirm."""

    def __init__(self, ui: GardenUI, parent: Any) -> None:
        super().__init__(parent)
        self.ui = ui
        ui.mw.garbage_collect_on_dialog_finish(self)
        disable_help_button(self)
        self.setWindowTitle("Flower shop")
        layout = QVBoxLayout(self)
        layout.setContentsMargins(0, 0, 0, 0)
        self.web = AnkiWebView(self)
        layout.addWidget(self.web)
        self.web.set_bridge_command(ui.on_shop_message, self)
        screen = ui.mw.screen()
        if screen is not None:
            room = screen.availableGeometry()
            self.resize(min(shell.SHOP_W, int(room.width() * 0.95)),
                        min(shell.SHOP_H, int(room.height() * 0.9)))
        try:
            state = ui._known_state()
            if state is None:
                raise RuntimeError("no profile is open")
            self.web.stdHtml(
                shell.shop_html(ui.package), js=[],
                head=shell.shop_head(ui.settings, state["season"]), context=self,
            )
        except Exception:
            self.web.cleanup()
            self.deleteLater()
            raise
        self.show()
        self.web.setFocus()

    def done(self, result: int) -> None:
        """Every way of closing ends here."""
        if self.ui.shop is self:
            self.ui.shop = None
            try:
                self.web.cleanup()
            except Exception as exc:
                self.ui.log("closing the flower shop", exc)
        super().done(result)


def tell_of_two_copies(running: str, other: str) -> None:
    """Say it once per start, when there is a profile to show it on."""

    told = []

    def tell() -> None:
        if told:  # not removed from the hook: Anki would skip the one after it
            return
        told.append(True)
        try:
            # Does not wait for an answer, so nothing else waits either.
            show_info(shell.two_copies(running, other), title="Anki Flower Garden")
        except Exception:
            pass  # Anki would show a traceback instead

    gui_hooks.profile_did_open.append(tell)


def setup(mw: aqt.AnkiQt) -> GardenUI:
    ui = GardenUI(mw)
    try:
        shell.ignore_broken_pipes()
    except Exception as exc:  # the garden works without it
        ui.log("ignoring broken pipes", exc)
    ui.install()
    return ui
