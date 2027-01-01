"""Anki Flower Garden: the windowsill, the line of pots under the cards."""

from __future__ import annotations

import math
from typing import Any

from aqt.qt import Qt
from aqt.webview import AnkiWebView

from . import web_pages
from .upkeep import guarded

FIT_MS = 300  # after the window has another size, until the windowsill follows


class Windowsill:
    def __init__(self, ui: Any) -> None:
        self.ui, self.mw, self.log = ui, ui.mw, ui.log
        self.web: Any = None  # its web view, while there is one
        self._fit_due = False

    def add(self) -> None:
        """A page of its own between the card and the answer buttons. Not a part
        of the card's page: there the card's style and scripts would reach the
        garden, and the garden would reach the card."""
        state = self.ui.known_state()
        if state is None:
            return
        layout = self.mw.mainLayout
        web = AnkiWebView(self.mw)
        try:
            web.setFixedHeight(self._height())
            # It is only looked at. Keys and clicks belong to the reviewer.
            web.setFocusPolicy(Qt.FocusPolicy.NoFocus)
            web.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents)
            web.disable_zoom()
            web.set_bridge_command(lambda _message: None, self)
            awake = self.ui.link.awake("sill")
            web.stdHtml(
                web_pages.sill_html(self.ui.package), js=[], head=web_pages.sill_head(state, awake),
                context=self,
            )
            layout.insertWidget(layout.indexOf(self.mw.bottomWeb), web)
        except Exception:
            self._discard(web)
            raise
        self.web = web

    def remove(self) -> None:
        web, self.web = self.web, None
        if web is not None:
            self.mw.mainLayout.removeWidget(web)
            self._discard(web)

    @staticmethod
    def _discard(web: Any) -> None:
        web.hide()
        web.cleanup()
        web.deleteLater()

    @guarded
    def on_resize(self) -> None:
        """Many of these come while somebody drags the window's edge."""
        if self._fit_due or not self.ui.settings.show_sill or self.mw.state not in ("review", "overview"):
            return
        self._fit_due = True
        try:
            self.mw.progress.single_shot(FIT_MS, self._fit_sill, False)
        except Exception:
            self._fit_due = False
            raise

    @guarded
    def _fit_sill(self) -> None:
        """The card needs a low window for itself, and another screen can have other pixels."""
        self._fit_due = False
        if not self.ui.settings.show_sill or self.mw.state not in ("review", "overview"):
            return
        if self.mw.height() < web_pages.ROOM_FOR_SILL:
            self.remove()
        elif self.web is not None:
            self.web.setFixedHeight(self._height())
        elif self.mw.state == "review":
            self.add()

    def _height(self) -> int:
        """As garden.js sizes it: whole screen pixels, so at 150% a little more."""
        ratio = self.mw.devicePixelRatioF() or 1.0
        return math.ceil(web_pages.SILL_H * max(1, round(ratio)) / ratio)
