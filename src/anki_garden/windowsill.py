"""Anki Flower Garden: the windowsill, the line of pots under the cards."""

from __future__ import annotations

import math
from typing import Any

from aqt.qt import QEvent, Qt, QWidget
from aqt.webview import AnkiWebView

from . import web_pages
from .upkeep import guarded

FIT_MS = 300  # after the window has another size, until the windowsill follows


class Glass(QWidget):
    """Lies over the windowsill and tells its page where the pointer is. The page cannot
    be given the pointer itself: a click on a web view takes the keyboard from the card."""

    STEP = 6  # pixels to go before the page hears of it again

    def __init__(self, web: Any, log: Any) -> None:
        super().__init__(web.parentWidget())
        self.web, self.log, self._at = web, log, None
        self.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self.setAttribute(Qt.WidgetAttribute.WA_NoSystemBackground)
        self.setMouseTracking(True)
        web.installEventFilter(self)
        self._cover()

    def _cover(self) -> None:
        self.setGeometry(self.web.geometry())
        self.raise_()
        self.show()

    def eventFilter(self, _web: Any, event: Any) -> bool:
        if event.type() in (QEvent.Type.Resize, QEvent.Type.Move, QEvent.Type.Show):
            self._cover()
        return False

    @guarded
    def _tell(self, event: Any, down: bool) -> None:
        x, y = event.pos().x(), event.pos().y()
        if not down and self._at and abs(x - self._at[0]) < self.STEP and abs(y - self._at[1]) < self.STEP:
            return
        self._at = (x, y)
        self.web.eval(web_pages.point_js(x, y, down))

    def mouseMoveEvent(self, event: Any) -> None:
        self._tell(event, False)

    def mousePressEvent(self, event: Any) -> None:
        if event.button() == Qt.MouseButton.LeftButton:
            self._tell(event, True)

    mouseDoubleClickEvent = mousePressEvent

    @guarded
    def leaveEvent(self, _event: Any) -> None:
        self._at = None
        self.web.eval(web_pages.point_js())

    def remove(self) -> None:
        self.web.removeEventFilter(self)
        self.hide()
        self.deleteLater()


class Windowsill:
    def __init__(self, ui: Any) -> None:
        self.ui, self.mw, self.log = ui, ui.mw, ui.log
        self.web: Any = None  # its web view, while there is one
        self.glass: Any = None  # what lies over it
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
            # Keys and clicks belong to the reviewer. What may be touched, ``Glass`` says.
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
        self._lay_glass()

    @guarded
    def _lay_glass(self) -> None:
        """Without it the windowsill is only looked at."""
        self.glass = Glass(self.web, self.log)

    def remove(self) -> None:
        glass, self.glass = self.glass, None
        if glass is not None:
            glass.remove()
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
