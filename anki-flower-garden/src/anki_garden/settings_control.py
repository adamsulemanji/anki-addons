"""Anki Flower Garden: the settings dialog and what it can do to the garden.

Opening it, saving what was chosen, starting again, going back, reviving the plants.
The dialog itself is ``settings.py``.
"""

from __future__ import annotations

from typing import Any, Callable, Optional

from aqt.qt import qconnect
from aqt.utils import ask_user_dialog, tooltip

from . import display, options, updates
from .upkeep import guarded

NEW_GARDEN = (
    "Reset your progress and start again from today? "
    "The garden you have now is archived, not deleted."
)
NEW_GARDEN_FAILED = "The garden could not be put away."
BRING_BACK = (
    "Bring back the garden from before your last reset? "
    "The garden you have now is archived, not deleted."
)
REVIVED = "All your plants are well again."
BRING_BACK_FAILED = "The garden could not be brought back."
SETTINGS_FAILED = "The settings could not be saved."
NO_SETTINGS = "The settings could not be opened. Try Tools > Add-ons > Config."


def _settings_module() -> Any:
    """Not imported at the top: a widget that some Anki does not have costs the
    dialog, not the garden."""
    from . import settings

    return settings


class SettingsControl:
    def __init__(self, ui: Any) -> None:
        self.ui, self.mw, self.log = ui, ui.mw, ui.log
        self.dialog: Any = None  # while it is open
        self._module: Any = None

    def load(self) -> None:
        """Now, not when it is first opened. An update replaces the files while the
        old add-on still runs, and until the restart the new dialog would not fit it:
        Anki's plain editor opened instead."""
        try:
            self._module = _settings_module()
        except Exception as exc:
            self.log("loading the settings", exc)

    def close(self) -> None:
        if self.dialog is not None:
            self.dialog.reject()

    @guarded
    def ask_new_garden(self, dialog: Any = None) -> None:
        """From the settings ``dialog``."""
        self._ask(NEW_GARDEN, "Reset progress", self._start_new_garden, dialog)

    @guarded
    def ask_bring_back(self, dialog: Any = None) -> None:
        """From the settings ``dialog``: the way back from a reset."""
        self._ask(BRING_BACK, "Bring back the last garden", self._bring_back, dialog)

    def _ask(self, text: str, title: str, action: Callable, dialog: Any) -> None:
        session = self.ui.current()
        if session is None:
            return

        def answered(button: int, *_: Any) -> None:
            if button == 0 and session is self.ui.session:
                action(dialog)

        # Yes and No, with No as the default.
        ask_user_dialog(text, answered, parent=dialog or self.mw, title=title)

    @guarded
    def _start_new_garden(self, dialog: Any = None) -> None:
        self._change_garden("new_garden", NEW_GARDEN_FAILED, dialog)

    @guarded
    def _bring_back(self, dialog: Any = None) -> None:
        self._change_garden("bring_back", BRING_BACK_FAILED, dialog)

    @guarded
    def _revive(self, dialog: Any = None) -> None:
        """From the settings ``dialog``: every plant is well again, at once."""
        session = self.ui.current()
        if session is None:
            return
        session.service.revive()
        self.ui.show_known()
        self.ui.request()
        if dialog is not None and dialog is self.dialog:
            dialog.show_garden()
        tooltip(REVIVED, parent=dialog or self.mw)

    def _change_garden(self, how: str, sorry: str, dialog: Any) -> None:
        session = self.ui.current()
        if session is None:
            return
        try:
            state = getattr(session.service, how)(
                self.ui.settings.animate, self.ui.settings.hour
            )
        except Exception:
            tooltip(sorry, parent=self.mw)  # it was asked for: say so
            raise
        if state is None:  # the archive has gone since the button was drawn
            tooltip(sorry, parent=self.mw)
        else:
            self.ui.link.push(display.dressed(state, self.ui.settings))
            self.ui.request()
        if dialog is not None and dialog is self.dialog:
            dialog.load_dates(self._garden_settings(session))

    def _garden_settings(self, session: Any) -> options.Settings:
        """The settings, with the dates that were chosen for this garden."""
        start, end = session.service.chosen()
        return self.ui.settings._replace(start=start, end=end)

    def open_settings(self) -> Optional[bool]:
        """The settings dialog, from the Tools menu or from Anki's own list of
        add-ons. After False, Anki opens its plain editor there instead."""
        try:
            session = self.ui.current()
            if session is None:
                return False
            if self.dialog is not None:
                self.dialog.activateWindow()
                return None
            dialog = (self._module or _settings_module()).SettingsDialog(
                self.mw.app.activeWindow() or self.mw,
                self._garden_settings(session),
                session.service.dates,
                lambda dialog: self._save_settings(session, dialog),
                self.ask_new_garden,
                self.ask_bring_back,
                session.service.can_bring_back,
                self.ui.package,
                self.log,
                session.service.grown,
                self._revive,
                display.playing(self.ui.known_state(), self.ui.settings),
                # Anki updates a copy from AnkiWeb, whose folder is a number.
                None if self.ui.package.isdigit() else self._ask_version,
            )
            self.mw.garbage_collect_on_dialog_finish(dialog)
            qconnect(dialog.finished, self._settings_closed)
            self.dialog = dialog
            dialog.show()
        except Exception as exc:
            self.dialog = None
            self.log("opening the settings", exc)
            return False
        return None

    def _ask_version(self, done: Callable[[Optional[str]], None]) -> None:
        """Look for a newer version on a thread of its own. Being offline is
        nothing to report. A dialog that was closed meanwhile does not listen."""

        def answered(future: Any) -> None:
            try:
                version = future.result()
            except Exception:
                version = None
            done(version)

        self.mw.taskman.run_in_background(updates.newer, answered, uses_collection=False)

    @guarded
    def open_shop(self) -> None:
        """A click on the glasshouse: what grows in it can be changed there."""
        if self.open_settings() is False:
            tooltip(NO_SETTINGS, parent=self.mw)
        elif self.dialog is not None:
            self.dialog.turn_to(1)

    @guarded
    def open_from_menu(self) -> None:
        if self.open_settings() is False:
            tooltip(NO_SETTINGS, parent=self.mw)

    def _settings_closed(self, *_: Any) -> None:
        self.dialog = None

    @guarded
    def _save_settings(self, session: Any, dialog: Any) -> None:
        """OK was pressed."""
        if session is not self.ui.session:  # the profile is closing
            return
        manager, old = self.mw.addonManager, self.ui.settings
        config, new = manager.getConfig(__name__), dialog.settings()
        # The dates belong to this garden. In Anki's settings, which all the
        # profiles share, they would move the garden of every other one too.
        shared = new._replace(start=old.start, end=old.end)
        try:
            manager.writeConfig(__name__, options.new_config(config, shared))
            self.ui.read_settings()
            if (new.start, new.end) != session.service.chosen():
                session.service.choose(new.start, new.end)
        except Exception:
            tooltip(SETTINGS_FAILED, parent=dialog)
            if self.ui.settings != old:
                manager.writeConfig(__name__, config)
                self.ui.read_settings()
            raise
        dialog.accept()
        self._apply_settings(old)

    @guarded
    def on_config_updated(self, _config: Any) -> None:
        """Somebody saved the settings in Anki's plain editor."""
        old, session = self.ui.settings, self.ui.current()
        chosen = session.service.chosen() if session else (None, None)
        self.ui.read_settings()
        if session is not None:
            # A date typed there is meant for the garden that is open.
            dates = options.changed_dates(chosen, old, self.ui.settings)
            if dates != chosen:
                session.service.choose(*dates)
            self._apply_settings(old)

    def _apply_settings(self, old: options.Settings) -> None:
        if old.show_strip != self.ui.settings.show_strip:
            if self.mw.state == "deckBrowser":
                self.mw.deckBrowser.refresh()
        if old.show_sill != self.ui.settings.show_sill:
            self.ui.on_screen_change(self.mw.state, self.mw.state)
        self.ui.show_known()
        self.ui.request()
