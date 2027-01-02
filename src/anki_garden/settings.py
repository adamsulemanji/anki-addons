"""Anki Flower Garden: the settings dialog.

Widgets only. What the dates mean is ``term_form.py``; what OK does is up to
``ui.py``, which gets this dialog from ``saved``. The parts that are drawn by
hand are in ``widgets.py``.

At the top is the glasshouse at its best, a full one in the early morning, drawn
by the same scripts as on the deck screen. It is a picture, not this garden: only
the motion switch and the hour's slider change it. What it says goes nowhere, and
without it the dialog still works.

There are two pages: the settings, and the flower shop, which is a web page
(``web/shop.js``) made when it is first looked at. OK saves both.
"""

from __future__ import annotations

from datetime import date as _date, datetime
from typing import Any, Callable, Tuple

from aqt import gui_hooks
from aqt.qt import (
    QColor,
    QDate,
    QDialog,
    QDialogButtonBox,
    QFontMetrics,
    QFrame,
    QHBoxLayout,
    QLabel,
    QLocale,
    QPushButton,
    QStackedWidget,
    Qt,
    QTime,
    QVBoxLayout,
    QWidget,
    qconnect,
)
from aqt.theme import theme_manager
from aqt.utils import disable_help_button
from aqt.webview import AnkiWebView

from . import display, messages, options, seasons, web_pages
from .options import Settings
from .term import Term
from .term_form import SPANS, TermForm
from .widgets import DAY, NIGHT, Choice, DateField, HourSlider, SeasonBar, Switch, sheet, smaller

MARGIN = 20
# With less of the screen than this, the picture would push OK off it.
ROOM_FOR_PICTURE = 680
# The two cards stand side by side, so that a laptop's screen is high enough. Wide ones, where
# there is room, leave the shop its picture and four plants beside it.
CARD_W, CARD_WIDE = 410, 496


def _to_qt(day: _date) -> QDate:
    return QDate(day.year, day.month, day.day)


SHOP_H = 520  # of the page where flowers are arranged


def _now() -> float:
    now = datetime.now()
    return now.hour + now.minute / 60


def _from_qt(day: QDate) -> _date:
    return _date(day.year(), day.month(), day.day())


FOR = "For Zahra from Adam <3"  # in the corner of the guide

# The guide behind "How it works": two cards, and the steps in each.
GUIDE = (
    ("Study and it grows", (
        ("1. Open a deck", "The pots under your cards start as seedlings. Every card you finish helps them grow."),
        ("2. Follow the snail", "It walks along the shelf as you go, and is at the watering can when the deck is done. "
                                "You can click it, and the pots too."),
        ("3. Finish the deck", "The pots are in full bloom. Finish every deck and the glasshouse turns gold, "
                               "but you don\u2019t have to."),
        ("Another deck, or a break", "The pots show the deck you opened last. After ten minutes without a card "
                                     "they start again."),
    )),
    ("Make it yours", (
        ("Arrange flowers", "Click the glasshouse. Choose a flower, pot, tree or decoration, then click where it goes. "
                            "\u201cSaved gardens\u201d keeps the ones you like."),
        ("Choose how it grows", "With each deck you study, or as one garden over the weeks, where plants wilt when you miss "
                                "days."),
        ("Less on the screen", "The switches in the settings hide the glasshouse, the row of pots or all movement."),
    )),
)


class SettingsDialog(QDialog):
    """``dates``: asks for the garden's dates as they are now. ``saved``: called
    with this dialog when OK is pressed; it closes the dialog if all went well.
    ``new_garden``: called with this dialog by the button "Reset progress".
    ``bring_back``: the same for "Bring back the last garden", a button that is
    there only while ``can_bring_back`` says that there is one.
    ``log``: is told what went wrong with the picture. ``grown``: asks for the step
    that study has earned. ``revive``: called by "Revive all plants".
    """

    def __init__(
        self,
        parent: Any,
        settings: Settings,
        dates: Callable[[], Tuple[Term, _date]],
        saved: Callable[["SettingsDialog"], None],
        new_garden: Callable[["SettingsDialog"], None],
        bring_back: Callable[["SettingsDialog"], None],
        can_bring_back: Callable[[], bool],
        package: str,
        log: Callable[[str, BaseException], None],
        grown: Callable[[], float],
        revive: Callable[["SettingsDialog"], None],
        zone: str = "",
    ) -> None:
        super().__init__(parent)
        self._before = settings
        self._dates, self._log, self._grown = dates, log, grown
        self._can_bring_back = can_bring_back
        self._try_hour = False  # the slider was moved: the picture shows that hour
        self._showing = False  # the fields are being set, not edited
        self._package = package
        self._flowers = {key: getattr(settings, key) for key in (*options.PLACED, "paint", "garland", "saved")}
        self.web: Any = None
        self.shop: Any = None  # the flower shop's page
        disable_help_button(self)
        self.setWindowTitle("Garden settings")
        self.setWindowModality(Qt.WindowModality.WindowModal)

        look = self._look()
        self.end = DateField(look)
        self.season, self.status, self.pace = SeasonBar(look), QLabel(), QLabel()
        self.spans = {name: QPushButton(name) for name, _end in SPANS}
        for name, button in self.spans.items():
            button.setObjectName("span")
            button.setCheckable(True)
            button.setCursor(Qt.CursorShape.PointingHandCursor)
            button.setAutoDefault(False)  # Enter is OK
            button.setAccessibleName(f"Time to fill your garden: {name}")
        self.other = QPushButton("Pick a date")  # an exam, a trip
        self.other.setObjectName("span")
        self.other.setCheckable(True)
        self.other.setCursor(Qt.CursorShape.PointingHandCursor)
        self.other.setAutoDefault(False)
        self.tabs = [QPushButton("Settings"), QPushButton("Arrange flowers")]
        for tab in self.tabs:
            tab.setObjectName("tab")
            tab.setCheckable(True)
            tab.setCursor(Qt.CursorShape.PointingHandCursor)
            tab.setAutoDefault(False)
        self._own_date = False  # "Pick a date" was clicked
        self._style = "weeks"  # until the settings are read
        self.styles = {name: self._span(label) for name, label in (
            ("session", "Each session"), ("weeks", "Over the weeks"))}
        self.animate = Switch(
            "Animate the garden", "", look
        )
        self.show_strip = Switch(
            "Glasshouse above the deck list", "", look
        )
        self.show_sill = Switch(
            "Row of pots while you review", "", look
        )
        self.in_bloom = Switch(
            "Glasshouse always in bloom", "Off: it grows with the pots", look
        )
        self.in_bloom.setChecked(settings.house_in_bloom)
        self._more, self._zone, self._place = False, zone, seasons.place_of(zone)
        self.wilt = Switch(
            "Plants wilt when you miss days", "",
            look,
        )
        self.outside = Choice(look)
        self.outside.setAccessibleName("Season outside")
        for name, label in seasons.SEASON_CHOICES:
            self.outside.addItem(label, name)
        self._held = False  # the light of one time, and not of the time it is
        self.times = {held: self._span(label) for held, label in (
            (False, "Current time"), (True, "Choose"))}
        self.hour, self.light = HourSlider(look), QLabel()
        self._drawn = (self.end, self.outside, self.season, self.animate, self.show_strip,
                       self.show_sill, self.in_bloom, self.wilt, self.hour)
        self.help = self._link("How it works", "A short guide")
        self.more = self._link("More options", "The light, and starting again")
        self.revive = self._link(
            "Revive all plants", "Wilted plants are well again, and those that were lost come back"
        )
        self.reset = reset = self._link(
            "Reset progress\u2026", "Start again from today. The garden you have now is archived."
        )
        self.back = self._link(
            "Bring back the last garden\u2026",
            "The garden from before your last reset. The one you have now is archived.",
        )
        self.buttons = QDialogButtonBox(
            QDialogButtonBox.StandardButton.Ok | QDialogButtonBox.StandardButton.Cancel
        )
        for button in self.buttons.buttons():
            button.setIcon(type(button.icon())())  # some systems put one on each
            button.setAutoDefault(False)
        ok = self.buttons.button(QDialogButtonBox.StandardButton.Ok)
        ok.setObjectName("ok")
        ok.setDefault(True)

        self.animate.setChecked(settings.animate)
        self.show_strip.setChecked(settings.show_strip)
        self.show_sill.setChecked(settings.show_sill)
        self.wilt.setChecked(settings.wilt)
        self.outside.setCurrentIndex(self.outside.findData(settings.season))
        self._held = settings.hour is not None
        self.hour.setValue(round((_now() if settings.hour is None else settings.hour) * 2))
        self._hour_shown = self.hour.value()

        self._lay_out(reset)
        ok.setFocus()  # not a date, which a stray key would change
        self.setStyleSheet(sheet(look))

        self.load_dates(settings)
        self._add_picture(package)

        qconnect(self.end.dateChanged, self._end_changed)
        for name, button in self.spans.items():
            qconnect(button.clicked, lambda *_, name=name: self._span_picked(name))
        qconnect(self.animate.toggled, lambda *_: self._draw())
        qconnect(self.other.clicked, lambda *_: self._other_picked())
        for number, tab in enumerate(self.tabs):
            qconnect(tab.clicked, lambda *_, number=number: self.turn_to(number))
        for name, button in self.styles.items():
            qconnect(button.clicked, lambda *_, name=name: self._style_picked(name))
        self._style_picked(settings.grow)
        qconnect(self.outside.currentIndexChanged, lambda *_: self._season_picked())
        for held, button in self.times.items():
            qconnect(button.clicked, lambda *_, held=held: self._time_picked(held))
        qconnect(self.hour.valueChanged, lambda *_: self._hour_picked())
        qconnect(self.hour.sliderMoved, lambda *_: self._hour_picked())
        qconnect(self.help.clicked, lambda *_: self.turn_to(2))
        qconnect(self.more.clicked, lambda *_: self._more_options(not self._more))
        # What somebody has chosen there is not hidden.
        self._more_options(settings.hour is not None)
        qconnect(reset.clicked, lambda *_: new_garden(self))
        qconnect(self.revive.clicked, lambda *_: revive(self))
        qconnect(self.back.clicked, lambda *_: bring_back(self))
        qconnect(self.buttons.accepted, lambda: self._ok(saved))
        qconnect(self.buttons.rejected, self.reject)
        gui_hooks.theme_did_change.append(self._theme_changed)

    # -- how it looks -------------------------------------------------------

    @staticmethod
    def _look() -> Any:
        return NIGHT if theme_manager.night_mode else DAY

    @staticmethod
    def _link(text: str, tip: str) -> QPushButton:
        link = QPushButton(text)
        link.setObjectName("link")
        link.setCursor(Qt.CursorShape.PointingHandCursor)
        link.setAutoDefault(False)  # Enter is OK
        link.setToolTip(tip)
        return link

    @staticmethod
    def _span(text: str) -> QPushButton:
        button = QPushButton(text)
        button.setObjectName("span")
        button.setCheckable(True)
        button.setCursor(Qt.CursorShape.PointingHandCursor)
        button.setAutoDefault(False)  # Enter is OK
        return button

    def _lay_out(self, reset: QPushButton) -> None:
        self.layout_ = page = QVBoxLayout(self)
        page.setContentsMargins(MARGIN, MARGIN, MARGIN, 16)
        page.setSpacing(12)
        tabs = QHBoxLayout()
        tabs.setSpacing(6)
        for tab in self.tabs:
            tabs.addWidget(tab)
        tabs.addStretch()
        tabs.addWidget(self.help)
        page.addLayout(tabs)
        self.pages = QStackedWidget()
        page.addWidget(self.pages)
        first, second = QWidget(), QWidget()
        self.first = QVBoxLayout(first)
        self.first.setContentsMargins(0, 0, 0, 0)
        self.first.setSpacing(12)
        self.second = QVBoxLayout(second)
        self.second.setContentsMargins(0, 0, 0, 0)
        second.setMinimumHeight(SHOP_H)  # and with it the window, whatever is shown
        self.pages.addWidget(first)
        self.pages.addWidget(second)
        self.pages.addWidget(self._guide())
        self.tabs[0].setChecked(True)

        styles = QHBoxLayout()
        styles.setSpacing(6)
        bold = smaller(self.font())
        bold.setBold(True)  # as it is when chosen
        for button in self.styles.values():
            button.setFont(smaller(self.font()))
            wide = QFontMetrics(bold).horizontalAdvance(button.text()) + 8
            button.setStyleSheet(f"min-width: {wide}px")  # the dialog's own sheet beats setMinimumWidth
            styles.addWidget(button)
        styles.addStretch()
        lengths = QHBoxLayout()
        lengths.setSpacing(6)
        for button in (*self.spans.values(), self.other):
            button.setFont(smaller(self.font()))
            lengths.addWidget(button)
        lengths.addStretch()
        cards = QHBoxLayout()
        cards.setSpacing(12)
        self.first.addLayout(cards)
        season = self._card(cards, "Your garden")
        season.addLayout(styles)
        # One of them, in the same room, so that the window stays as it is.
        self.ways = QStackedWidget()
        season.addWidget(self.ways)
        session, weeks = self._way(), self._way()
        weeks.addWidget(self._about("One garden that fills up over"))
        weeks.addLayout(lengths)
        self.end.setAccessibleName("In full bloom on")
        weeks.addWidget(self.end)
        weeks.addStretch()
        weeks.addWidget(self.season)
        weeks.addWidget(self.status)
        weeks.addWidget(self._muted(self.pace))
        weeks.addStretch()
        weeks.addWidget(self.wilt)
        session.addWidget(self._about(
            "The pots under your cards grow with every card and bloom when the deck is done."
        ))
        session.addStretch()
        session.addWidget(self.in_bloom)

        view = self._card(cards, "The view")
        for switch in (self.show_strip, self.show_sill, self.animate):
            view.addWidget(switch)
            view.addSpacing(6)
        outside = QHBoxLayout()
        outside.addWidget(QLabel("Season"))
        outside.addStretch()
        outside.addWidget(self.outside)
        view.addLayout(outside)
        more = QHBoxLayout()
        more.addWidget(self.more)
        more.addStretch()
        view.addLayout(more)
        self.extras = QWidget()
        view.addWidget(self.extras)
        view.addStretch()
        view = QVBoxLayout(self.extras)
        view.setContentsMargins(0, 0, 0, 0)
        view.setSpacing(8)
        light = QHBoxLayout()
        light.setSpacing(6)
        light.addWidget(QLabel("Time of day"))
        light.addStretch()
        for button in self.times.values():
            button.setFont(smaller(self.font()))
            wide = QFontMetrics(bold).horizontalAdvance(button.text()) + 8
            button.setStyleSheet(f"min-width: {wide}px")
            light.addWidget(button)
        view.addLayout(light)
        view.addWidget(self.hour)
        view.addWidget(self._muted(self.light))

        foot = QHBoxLayout()
        foot.addWidget(self.revive)
        foot.addWidget(reset)
        foot.addWidget(self.back)
        foot.addStretch()
        foot.addWidget(self.buttons)
        page.addLayout(foot)
        page.setSizeConstraint(QVBoxLayout.SizeConstraint.SetFixedSize)
        self.end.setMinimumWidth(180)
        keeps = self.end.sizePolicy()  # its room is there also while it is not
        keeps.setRetainSizeWhenHidden(True)
        self.end.setSizePolicy(keeps)

    def _guide(self) -> QWidget:
        page = QWidget()
        cards = QHBoxLayout()
        cards.setSpacing(12)
        for name, steps in GUIDE:
            card = self._card(cards, name)
            for n, (title, text) in enumerate(steps):
                if n:
                    card.addWidget(self._rule())
                card.addWidget(QLabel(title))
                card.addWidget(self._about(text))
            card.addStretch()
        around = QVBoxLayout(page)
        around.setContentsMargins(0, 0, 0, 0)
        around.addLayout(cards)
        around.addStretch()
        love = self._muted(QLabel(FOR))
        love.setTextFormat(Qt.TextFormat.PlainText)
        love.setAlignment(Qt.AlignmentFlag.AlignRight)
        around.addWidget(love)
        return page

    def _about(self, text: str) -> QLabel:
        label = self._muted(QLabel(text))
        label.setWordWrap(True)
        return label

    def _way(self) -> QVBoxLayout:
        page = QWidget()
        inside = QVBoxLayout(page)
        inside.setContentsMargins(0, 0, 0, 0)
        inside.setSpacing(8)
        self.ways.addWidget(page)
        return inside

    def _card(self, cards: QHBoxLayout, name: str, beside: Any = None) -> QVBoxLayout:
        card, title = QFrame(), QLabel(name)
        card.setObjectName("card")
        card.setFixedWidth(self._card_width())
        title.setObjectName("title")
        inside = QVBoxLayout(card)
        inside.setContentsMargins(16, 12, 16, 12)
        inside.setSpacing(8)
        top = QHBoxLayout()
        top.addWidget(title)
        top.addStretch()
        if beside is not None:
            top.addLayout(beside)
        inside.addLayout(top)
        cards.addWidget(card)
        return inside

    def _muted(self, label: QLabel) -> QLabel:
        label.setObjectName("muted")
        label.setFont(smaller(self.font()))
        return label

    @staticmethod
    def _rule() -> QFrame:
        rule = QFrame()
        rule.setObjectName("rule")
        rule.setFixedHeight(1)
        return rule

    def _theme_changed(self) -> None:
        look = self._look()
        for widget in self._drawn:
            widget.wear(look)
        self.setStyleSheet(sheet(look))
        for web in (self.web, self.shop):
            if web is not None:
                web.page().setBackgroundColor(QColor(look.back))

    def _card_width(self) -> int:
        screen = self.screen()
        room = screen.availableGeometry().width() if screen is not None else 0
        return CARD_WIDE if room >= 2 * (CARD_WIDE + MARGIN) + 60 else CARD_W

    # -- the two pages ------------------------------------------------------

    def turn_to(self, number: int) -> None:
        """0: the settings. 1: the flower shop. 2: the guide."""
        if number == 1 and self.shop is None:
            self._open_shop()
        for n, tab in enumerate(self.tabs):
            tab.setChecked(n == number)
        self.pages.setCurrentIndex(number)
        self.help.setEnabled(number != 2)
        self._show_links()
        if number == 1 and self.shop is not None:
            self.shop.setFocus()
        elif number == 0:
            self._draw()  # with what was planted

    def _open_shop(self) -> None:
        web = None
        try:
            web = AnkiWebView(self)
            web.disable_zoom()
            web.set_bridge_command(self._planted, self)
            web.page().setBackgroundColor(QColor(self._look().back))
            web.stdHtml(
                web_pages.shop_html(self._package), js=[],
                head=web_pages.shop_head(self.settings(), self._season(), self._sun()), context=self,
            )
            self.second.addWidget(web)
            self.shop = web
        except Exception as exc:
            self._log("opening the flower shop", exc)
            if web is not None:
                web.cleanup()
                web.hide()
                web.deleteLater()
            if not self.second.count():
                self.second.addWidget(QLabel("The flowers could not be opened."))

    def _planted(self, message: Any) -> None:
        """Something changed in the shop. OK saves it."""
        saved = messages.parse_saved(message)
        if saved is not None:
            self._flowers["saved"] = saved
        flowers = messages.parse_flowers(message)
        if flowers is not None:
            self._flowers.update(flowers)

    # -- the picture --------------------------------------------------------

    def _add_picture(self, package: str) -> None:
        screen = self.screen()
        if screen is not None and screen.availableGeometry().height() < ROOM_FOR_PICTURE:
            return
        web = None
        try:
            web = AnkiWebView(self)
            web.setFixedSize(web_pages.STRIP_W * 2, web_pages.STRIP_H * 2)
            web.setFocusPolicy(Qt.FocusPolicy.NoFocus)
            web.disable_zoom()
            web.set_bridge_command(lambda _message: None, self)
            web.page().setBackgroundColor(QColor(self._look().back))
            web.stdHtml(
                web_pages.preview_html(package), js=[],
                head=web_pages.preview_head(self._picture(), DAY.back, NIGHT.back), context=self,
            )
            self.first.insertWidget(0, web, 0, Qt.AlignmentFlag.AlignHCenter)
            self.web = web
        except Exception as exc:
            self._log("drawing the picture in the settings", exc)
            if web is not None:
                web.cleanup()
                web.hide()
                web.deleteLater()

    def _picture(self) -> dict:
        hour = self.hour.value() / 2 if self._try_hour else None
        state = display.preview_state(self.animate.isChecked(), hour, self._season(), self._sun())
        return {**state, **options.flowers(self._before._replace(**self._flowers))}

    def _draw(self) -> None:
        if self.web is None:
            return
        try:
            self.web.eval(web_pages.push_js(self._picture()))
        except Exception as exc:
            self._log("drawing the picture in the settings", exc)

    # -- the dates ----------------------------------------------------------

    def load_dates(self, settings: Settings) -> None:
        """Show the garden's dates, as at the start and after a reset."""
        self.form = TermForm(*self._dates(), settings.start, settings.end)
        self._own_date = False
        self._show_links()
        self._show()

    def show_garden(self) -> None:
        """How far it has grown, again. Dates that were picked and not saved stay."""
        self._show()

    def _show(self) -> None:
        form, self._showing = self.form, True
        form.grown = self._grown() if self._before.earn else None
        try:
            self.end.setDateRange(_to_qt(form.earliest_end), _to_qt(form.latest_end))
            self.end.setDate(_to_qt(form.end))
            self.status.setText(form.status())
            self.season.show_week(form.week)
            self.pace.setText(form.pace())
            other = self._own_date or form.span is None
            for name, button in self.spans.items():
                button.setChecked(name == form.span and not other)
            self.other.setChecked(other)
            self.end.setVisible(other)
        finally:
            self._showing = False
        self._show_light()

    def _end_changed(self, day: QDate) -> None:
        if not self._showing:
            self.form.pick_end(_from_qt(day))
            self._show()

    def _span_picked(self, name: str) -> None:
        self._own_date = False
        self.form.pick_span(name)
        self._show()

    def _other_picked(self) -> None:
        self._own_date = True
        self._show()
        self.end.setFocus()

    # -- the light ----------------------------------------------------------

    def _style_picked(self, name: str) -> None:
        self._style = name
        for other, button in self.styles.items():
            button.setChecked(other == name)
        self.ways.setCurrentIndex(list(self.styles).index(name))
        self._show_links()

    def _show_links(self) -> None:
        """Only a garden that grows over the weeks has progress to put away."""
        weeks = self._style == "weeks" and self.pages.currentIndex() == 0
        self.revive.setVisible(weeks)
        self.reset.setVisible(weeks and self._more)
        self.back.setVisible(weeks and self._more and self._can_bring_back())

    def _more_options(self, shown: bool) -> None:
        self._more = shown
        self.extras.setVisible(shown)
        self.more.setText("Fewer options" if shown else "More options")
        self._show_links()

    def _season(self) -> str:
        """The season that the choice comes to today."""
        return seasons.season_on(self._dates()[1], self.outside.currentData(), self._place)

    def _sun(self) -> seasons.Sun:
        return seasons.sun_on(self._dates()[1], self.outside.currentData(), self._place)

    def _season_picked(self) -> None:
        self._show_light()
        self._draw()

    def _hour_picked(self) -> None:
        """Moving the slider is asking for that hour."""
        if self._showing:
            return
        self._try_hour = True
        self._time_picked(True)

    def _time_picked(self, held: bool) -> None:
        self._held = held
        if held:
            self._try_hour = True
        else:  # the knob goes back to the time it is
            self._try_hour = False
            self._showing = True
            self.hour.setValue(round(_now() * 2))
            self._showing = False
        self._show_light()
        self._draw()

    def _sunset(self) -> str:
        """Where the light goes by, for it is only the best known city of the time zone."""
        if self._place is None or self.outside.currentData() != "auto":
            return ""
        down = round(self.hour.sun[3] * 60) % 1440
        clock = QLocale().toString(QTime(down // 60, down % 60), QLocale.FormatType.ShortFormat)
        city = self._zone.split("/")[-1].replace("_", " ")
        return f". Sunset in {city}: {clock}"

    def _show_light(self) -> None:
        held, half = self._held, self.hour.value()
        for other, button in self.times.items():
            button.setChecked(other == held)
        self.hour.setVisible(held)
        time = QTime(half // 2 % 24, half % 2 * 30)
        clock = QLocale().toString(time, QLocale.FormatType.ShortFormat)
        self.hour.sun = self._sun()
        light = seasons.light_name(half / 2, self.hour.sun)
        self.light.setText(
            f"Always {clock}, {light}" if held else f"Now {light}{self._sunset()}"
        )
        self.hour.steady = held
        self.hour.update()

    # -- the end ------------------------------------------------------------

    def _ok(self, saved: Callable[["SettingsDialog"], None]) -> None:
        # On a Mac a click on a button does not take the focus, so a date that
        # was just typed may not have been read yet.
        if self.end.isVisible():
            self.end.interpretText()
        saved(self)

    def done(self, result: int) -> None:
        """Every way of closing ends here."""
        gui_hooks.theme_did_change.remove(self._theme_changed)
        webs, self.web, self.shop = (self.web, self.shop), None, None
        for web in webs:
            if web is None:
                continue
            try:
                web.cleanup()
            except Exception as exc:
                self._log("closing the settings", exc)
        super().done(result)

    def settings(self) -> Settings:
        """What the fields say."""
        hour = None
        if self._held:
            hour = self.hour.value() / 2
            if self.hour.value() == self._hour_shown and self._before.hour is not None:
                hour = self._before.hour  # it may lie between two half hours
        return Settings(
            animate=self.animate.isChecked(),
            show_strip=self.show_strip.isChecked(),
            show_sill=self.show_sill.isChecked(),
            earn=self._before.earn,  # in the config only
            grow=self._style,
            **self._flowers,
            wilt=self.wilt.isChecked(),
            house_in_bloom=self.in_bloom.isChecked(),
            season=self.outside.currentData(),
            hour=hour,
            start=self.form.chosen_start,
            end=self.form.chosen_end,
        )
