"""Anki Flower Garden: the hand-drawn parts of the settings dialog.

Qt draws its own controls differently on every system. These are drawn here, in
square pixels and in the garden's colours, so they look like the picture above
them everywhere. What they show is decided elsewhere; nothing here knows Anki.
"""

from __future__ import annotations

from typing import Any, Dict, NamedTuple, Sequence

from aqt.qt import (
    QCheckBox,
    QColor,
    QComboBox,
    QDateEdit,
    QFont,
    QFontMetrics,
    QIcon,
    QPainter,
    QPoint,
    QRect,
    QSize,
    QSizePolicy,
    QSlider,
    Qt,
    QTextCharFormat,
    QToolButton,
    QWidget,
)

from .catalog import SUN
from .seasons import lights

PX = 2  # one art pixel, in points


class Look(NamedTuple):
    """The colours of the dialog around the picture."""

    back: str
    card: str
    line: str
    ink: str
    muted: str
    accent: str
    on_accent: str
    field: str
    soil: str  # what waits: an empty bed, a switch that is off
    leaf: str


DAY = Look("#edf2ef", "#ffffff", "#d3ddd7", "#1b2925", "#586a64",
           "#5b2c62", "#ffffff", "#f7faf8", "#b7c6bf", "#518f5e")
NIGHT = Look("#141d1a", "#1e2a26", "#30403a", "#e7efea", "#a0b2aa",
             "#b9a9ee", "#1b1526", "#16201c", "#48594f", "#518f5e")

# From GH.C in web/gh-base.js.
INK = {
    "s": "#96434a", "g": "#518f5e", "G": "#2f6a5b", "l": "#86b46c",
    "p": "#d66299", "P": "#f097b6", "v": "#7768b8", "V": "#a595dc",
    "o": "#d68a3a", "y": "#f3c552", "r": "#e6563f",
}
# The colour of each light on the hour's slider. Late afternoon is peach, for
# cream and gold mean "caught up" and nothing else.
LIGHT_INK = {
    "night": "#5b2c62", "early morning": "#f097b6", "day": "#93c0b6",
    "late afternoon": "#df9268", "evening": "#7768b8",
}

# A bed of the season: 9 by 12 art pixels, standing on its last row.
SEED = ("", "", "", "", "", "", "", "", "", "", "....s....", "...sss...")
SPROUT = ("", "", "", "", "", "", "", "..l...l..", "..gl.lg..", "...glg...", "....g....", "...sss...")
BUD = ("", "", "", "", "....1....", "...121...", "...121...", "....g....", "..l.g.l..", "..glglg..",
       "....g....", "...sss...")
TULIP = ("", "", "..1.1.1..", "..12121..", "..12121..", "...111...", "....g....", "l...g...l",
         "gl..g..lg", ".gl.g.lg.", "..glglg..", "...sss...")
DAISY = ("", "....1....", "..1.1.1..", "...121...", ".1122211.", "...121...", "..1.1.1..", "....g....",
         "..l.g.l..", "..glglg..", "....g....", "...sss...")
SPIKE = ("....2....", "...12....", "...121...", "....21...", "...121...", "...12....", "....21...",
         "....g....", ".l..g..l.", "..glglg..", "....g....", "...sss...")
FLOWERS = ((TULIP, "p", "P"), (SPIKE, "v", "V"), (DAISY, "r", "o"), (TULIP, "v", "V"),
           (DAISY, "p", "o"), (SPIKE, "p", "P"), (TULIP, "r", "o"))
CALENDAR = ("..1....1..", "1111111111", "1111111111", "1........1", "1.11.11..1", "1........1",
            "1.11.11..1", "1........1", "1111111111")


def pixels(
    painter: QPainter, x: int, y: int, art: Sequence[str], ink: Dict[str, str], size: int = PX
) -> None:
    for row, line in enumerate(art):
        for col, key in enumerate(line):
            if key in ink:
                painter.fillRect(x + col * size, y + row * size, size, size, QColor(ink[key]))


def slab(painter: QPainter, r: QRect, colour: str, cut: int = PX) -> None:
    """A filled box with its corners cut by one art pixel."""
    painter.fillRect(r.adjusted(cut, 0, -cut, 0), QColor(colour))
    painter.fillRect(r.adjusted(0, cut, 0, -cut), QColor(colour))


def framed(painter: QPainter, r: QRect, line: str, fill: str) -> None:
    slab(painter, r, line)
    slab(painter, r.adjusted(PX, PX, -PX, -PX), fill)


class Switch(QCheckBox):
    """A setting that is on or off: its name, a line about it, and a switch. The
    whole row can be clicked, and it is a check box to a screen reader."""

    TRACK = QSize(40, 22)

    def __init__(self, text: str, note: str, look: Look) -> None:
        super().__init__(text)
        self.note, self.look = note, look
        self.setAccessibleDescription(note)
        # A Mac gives a check box room around it, which puts the text out of line.
        self.setAttribute(Qt.WidgetAttribute.WA_LayoutUsesWidgetRect)
        self.setCursor(Qt.CursorShape.PointingHandCursor)
        self.setSizePolicy(QSizePolicy.Policy.Expanding, QSizePolicy.Policy.Fixed)

    def wear(self, look: Look) -> None:
        self.look = look
        self.update()

    def _note_font(self) -> QFont:
        return smaller(self.font())

    def sizeHint(self) -> QSize:
        name, note = QFontMetrics(self.font()), QFontMetrics(self._note_font())
        wide = max(name.horizontalAdvance(self.text()), note.horizontalAdvance(self.note))
        return QSize(wide + self.TRACK.width() + 24, max(26, name.height() + 4) + (note.height() if self.note else 0))

    minimumSizeHint = sizeHint

    def hitButton(self, pos: QPoint) -> bool:
        return self.rect().contains(pos)

    def paintEvent(self, _event: Any) -> None:
        painter, look, on = QPainter(self), self.look, self.isChecked()
        name = QFontMetrics(self.font()).height() if self.note else self.height() - 4
        painter.setPen(QColor(look.ink))
        left = Qt.AlignmentFlag.AlignLeft | Qt.AlignmentFlag.AlignVCenter
        painter.drawText(QRect(0, 2, self.width(), name), left, self.text())
        painter.setFont(self._note_font())
        painter.setPen(QColor(look.muted))
        painter.drawText(QRect(0, name + 4, self.width(), self.height() - name - 4), left, self.note)

        track = QRect(QPoint(self.width() - self.TRACK.width() - 4, (self.height() - 22) // 2), self.TRACK)
        if self.hasFocus():
            slab(painter, track.adjusted(-4, -4, 4, 4), look.accent)
            slab(painter, track.adjusted(-2, -2, 2, 2), look.card)
        slab(painter, track, look.leaf if on else look.soil)
        knob = QRect(track.x() + (20 if on else 2), track.y() + 2, 18, 18)
        slab(painter, knob, "#fffaf0")
        if on:  # a leaf pair on the knob, so that it is not told by colour alone
            pixels(painter, knob.x() + 4, knob.y() + 4, ("l...l", "gl.lg", ".glg.", "..g..", "..g.."), INK)


class DateField(QDateEdit):
    """Qt's date field with a calendar, and a small drawn calendar to open it."""

    def __init__(self, look: Look) -> None:
        super().__init__()
        self.setCalendarPopup(True)
        self.setDisplayFormat("d MMM yyyy")
        self.setKeyboardTracking(False)  # a year is typed one digit at a time
        calendar = self.calendarWidget()
        calendar.setVerticalHeaderFormat(calendar.VerticalHeaderFormat.NoVerticalHeader)
        # Room for a line around it, which Qt draws only when asked to.
        calendar.setAttribute(Qt.WidgetAttribute.WA_StyledBackground)
        calendar.layout().setContentsMargins(1, 1, 1, 1)
        calendar.setMinimumSize(300, 230)
        # Qt's own arrows are black, also on a dark calendar.
        for name, arrow in (("prev", "\u2039"), ("next", "\u203a")):
            button = calendar.findChild(QToolButton, f"qt_calendar_{name}month")
            if button is not None:
                button.setIcon(QIcon())
                button.setText(arrow)
        self.wear(look)

    def wear(self, look: Look) -> None:
        self.look = look
        weekend = QTextCharFormat()  # red unless told otherwise
        weekend.setForeground(QColor(look.muted))
        for day in (Qt.DayOfWeek.Saturday, Qt.DayOfWeek.Sunday):
            self.calendarWidget().setWeekdayTextFormat(day, weekend)
        self.update()

    def paintEvent(self, event: Any) -> None:
        super().paintEvent(event)
        painter = QPainter(self)
        pixels(painter, self.width() - 31, (self.height() - 18) // 2, CALENDAR, {"1": self.look.accent})


class Choice(QComboBox):
    """Qt's drop-down list with a drawn arrow. Qt's own goes once the box is styled."""

    def __init__(self, look: Look) -> None:
        super().__init__()
        self.look = look

    def wear(self, look: Look) -> None:
        self.look = look
        self.update()

    def paintEvent(self, event: Any) -> None:
        super().paintEvent(event)
        painter = QPainter(self)
        pixels(painter, self.width() - 26, (self.height() - 3 * PX) // 2,
               ("11.11", ".111.", "..1.."), {"1": self.look.accent})


class SeasonBar(QWidget):
    """The sixteen steps of the season as a row of beds. Those behind us are in flower,
    this one is on its way, and the rest are seeds."""

    def __init__(self, look: Look) -> None:
        super().__init__()
        self.look, self.week = look, 0.0
        self.setFixedHeight(12 * PX + 6)
        self.setSizePolicy(QSizePolicy.Policy.Expanding, QSizePolicy.Policy.Fixed)

    def wear(self, look: Look) -> None:
        self.look = look
        self.update()

    def show_week(self, week: float) -> None:
        self.week = week
        self.update()

    def paintEvent(self, _event: Any) -> None:
        painter, look = QPainter(self), self.look
        ground = 12 * PX
        painter.fillRect(0, ground, self.width(), PX, QColor(look.soil))
        for n in range(16):
            left, right = self.width() * n // 16, self.width() * (n + 1) // 16
            gone = self.week - n
            flower, one, two = FLOWERS[n % len(FLOWERS)]
            art = flower if gone >= 1 else BUD if gone >= 0.5 else SPROUT if gone > 0 else SEED
            ink = {**INK, "1": INK[one], "2": INK[two]}
            if gone <= 0:
                ink["s"] = look.soil
            pixels(painter, (left + right) // 2 - 9, 0, art, ink)
        done = round(self.width() * min(16.0, max(0.0, self.week)) / 16)
        painter.fillRect(0, ground, done, 2 * PX, QColor(look.leaf))


class HourSlider(QSlider):
    """The hours of a day in half hours, on a band in the colours of its lights.
    ``steady``: the hour is held. Otherwise the knob only shows the time."""

    STEPS = 48
    KNOB = 14

    def __init__(self, look: Look) -> None:
        super().__init__(Qt.Orientation.Horizontal)
        self.look, self.steady, self.sun = look, False, SUN["spring"]
        self.setRange(0, self.STEPS)
        self.setPageStep(4)
        self.setFixedHeight(30)
        self.setCursor(Qt.CursorShape.PointingHandCursor)
        self.setAccessibleName("Hour of the light")

    def wear(self, look: Look) -> None:
        self.look = look
        self.update()

    def _x(self, value: float) -> int:
        """Where the middle of the knob is."""
        return round(self.KNOB / 2 + (self.width() - self.KNOB) * value / self.STEPS)

    def _pick(self, event: Any) -> None:
        room = max(1, self.width() - self.KNOB)
        self.setValue(round((event.position().x() - self.KNOB / 2) * self.STEPS / room))
        self.sliderMoved.emit(self.value())  # also when it was there already

    def mousePressEvent(self, event: Any) -> None:
        if event.button() == Qt.MouseButton.LeftButton:
            self._pick(event)

    def mouseMoveEvent(self, event: Any) -> None:
        if event.buttons() & Qt.MouseButton.LeftButton:
            self._pick(event)

    def mouseReleaseEvent(self, _event: Any) -> None:
        pass

    def wheelEvent(self, event: Any) -> None:
        event.ignore()  # scrolling past it must not change the light

    def paintEvent(self, _event: Any) -> None:
        painter, look = QPainter(self), self.look
        band = QRect(0, 10, self.width(), 10)
        slab(painter, band, LIGHT_INK["night"])
        for first, last, name in lights(self.sun):
            if name != "night":
                for ago in (0, 24):  # what goes on after midnight is at the left end
                    left, right = (self._x(min(24, max(0, at - ago)) * 2) for at in (first, last))
                    painter.fillRect(left, band.y(), right - left, band.height(), QColor(LIGHT_INK[name]))
        knob = QRect(self._x(self.value()) - self.KNOB // 2, 2, self.KNOB, 26)
        if self.hasFocus():
            slab(painter, knob.adjusted(-2, -2, 2, 2), look.accent)
        framed(painter, knob, look.accent if self.steady else look.muted,
               look.accent if self.steady else look.card)
        if self.steady:
            painter.fillRect(knob.center().x(), 10, PX, 10, QColor(look.on_accent))


def smaller(font: QFont) -> QFont:
    font = QFont(font)
    if font.pointSizeF() > 0:
        font.setPointSizeF(font.pointSizeF() * 0.9)
    else:
        font.setPixelSize(max(1, round(font.pixelSize() * 0.9)))
    return font


def sheet(look: Look) -> str:
    """The style of everything that Qt draws in the dialog."""
    return f"""
QDialog {{ background: {look.back}; }}
QLabel, QCheckBox {{ color: {look.ink}; background: transparent; }}
QLabel#muted {{ color: {look.muted}; }}
QLabel#title {{ color: {look.accent}; font-weight: 700; }}
QFrame#card {{ background: {look.card}; border: 1px solid {look.line}; border-radius: 6px; }}
QFrame#rule {{ background: {look.line}; border: none; }}
QDateEdit {{ background: {look.field}; color: {look.ink}; border: 1px solid {look.line};
  border-radius: 4px; padding: 6px 34px 6px 10px; min-height: 20px;
  selection-background-color: {look.accent}; selection-color: {look.on_accent}; }}
QDateEdit:hover {{ border-color: {look.muted}; }}
QDateEdit:focus {{ border-color: {look.accent}; }}
QDateEdit::drop-down {{ subcontrol-origin: border; subcontrol-position: center right;
  width: 38px; border: none; background: transparent; }}
QDateEdit::down-arrow {{ image: none; width: 0; height: 0; }}
QPushButton {{ background: {look.card}; color: {look.ink}; border: 1px solid {look.line};
  border-radius: 4px; padding: 7px 18px; min-height: 18px; min-width: 56px; }}
QPushButton:hover, QPushButton:focus {{ border-color: {look.accent}; }}
QPushButton:pressed {{ background: {look.line}; }}
QPushButton#ok {{ background: {look.accent}; color: {look.on_accent};
  border-color: {look.accent}; font-weight: 600; }}
QPushButton#ok:hover {{ border-color: {look.ink}; }}
QPushButton#link {{ background: transparent; border: 1px solid transparent; color: {look.accent};
  padding: 4px 6px; min-width: 0; font-weight: 600; }}
QPushButton#link:hover {{ text-decoration: underline; }}
QPushButton#link:focus {{ border-color: {look.accent}; }}
QPushButton#tab {{ background: transparent; border: none; border-bottom: 3px solid transparent;
  border-radius: 0; padding: 4px 10px; color: {look.muted}; font-weight: 600; }}
QPushButton#tab:hover, QPushButton#tab:focus {{ color: {look.ink}; }}
QPushButton#tab:checked {{ color: {look.accent}; border-bottom-color: {look.accent}; }}
QPushButton#span {{ padding: 2px 9px; min-width: 0; color: {look.muted}; }}
QPushButton#span:checked {{ border-color: {look.accent}; color: {look.accent}; font-weight: 600; }}
QComboBox {{ background: {look.field}; color: {look.ink}; border: 1px solid {look.line};
  border-radius: 4px; padding: 5px 10px; min-height: 20px; }}
QComboBox:hover {{ border-color: {look.muted}; }}
QComboBox:focus {{ border-color: {look.accent}; }}
QComboBox::drop-down {{ border: none; width: 26px; }}
QComboBox QAbstractItemView {{ background: {look.card}; color: {look.ink};
  selection-background-color: {look.accent}; selection-color: {look.on_accent}; }}
QCalendarWidget QWidget {{ background: {look.card}; color: {look.ink};
  alternate-background-color: {look.back}; }}
QCalendarWidget {{ border: 1px solid {look.muted}; }}
QCalendarWidget QToolButton::menu-indicator {{ image: none; }}
QCalendarWidget QToolButton {{ background: transparent; color: {look.ink}; border: none;
  border-radius: 4px; padding: 5px 8px; font-weight: 600; }}
QCalendarWidget QToolButton:hover {{ background: {look.line}; }}
QCalendarWidget QAbstractItemView {{ background: {look.card}; color: {look.ink}; outline: none;
  border: none; selection-background-color: {look.accent}; selection-color: {look.on_accent}; }}
QCalendarWidget QAbstractItemView:disabled {{ color: {look.soil}; }}
"""
