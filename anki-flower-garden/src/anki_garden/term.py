"""Anki Flower Garden: the term, the two dates that set the garden week (overview §2).

Pure date arithmetic: no anki, no aqt, no clock. Whoever calls says what today is.

The garden fills with the calendar: week 0 on the start date, week 16 on the end
date, study or no study. The student can choose either date in the settings. A
date that is not chosen, or of no use, is resolved here, once, when a garden is
made: it starts that day and takes sixteen weeks. After that the dates are the garden's own and live in its file.
"""

from __future__ import annotations

from calendar import monthrange
from datetime import date as _date, timedelta
from typing import NamedTuple, Optional

GARDEN_WEEKS = 16  # a full glasshouse; a "week" is a sixteenth of the term, however long
STANDARD_DAYS = 112  # sixteen weeks: a garden whose end nobody chose
MIN_DAYS_APART = 14  # an end date is no sooner than this after the start
# The settings dialog offers no more than this, a year. A garden that has a later end
# keeps it: nothing here refuses one.
MAX_DAYS_APART = 365


class Term(NamedTuple):
    start: _date
    end: _date  # the last day of it, at least MIN_DAYS_APART after the start

    @property
    def days(self) -> int:
        return (self.end - self.start).days + 1

    def week(self, today: _date) -> float:
        """The garden week, 0..16. Nothing but the calendar moves it."""
        gone = (today - self.start).days / (self.end - self.start).days
        return min(float(GARDEN_WEEKS), max(0.0, GARDEN_WEEKS * gone))


def standard(start: _date) -> Term:
    return Term(start, start + timedelta(days=STANDARD_DAYS - 1))


def months_on(start: _date, months: int) -> _date:
    """The last day of so many whole months from ``start``."""
    year, month = divmod(start.year * 12 + start.month - 1 + months, 12)
    last = monthrange(year, month + 1)[1]
    return _date(year, month + 1, min(start.day, last)) - timedelta(days=1)


def usable_end(end: Optional[_date], start: _date) -> bool:
    return end is not None and (end - start).days >= MIN_DAYS_APART


def resolve_end(start: _date) -> _date:
    """The end that goes with a start when nobody chose one."""
    return standard(start).end


def resolve(
    start: Optional[_date], end: Optional[_date], today: _date
) -> Term:
    """The dates of a garden made today, with what the settings say (or None)."""
    first = start or today
    return Term(first, end if usable_end(end, first) else resolve_end(first))


def follow(known: Term, start: Optional[_date], end: Optional[_date]) -> Term:
    """The dates of a garden that has some, with what the settings say. None
    leaves a date as it is.

    JUDGMENT: except an end that a chosen start has overtaken; and an end that
    was chosen, but too soon after the start, is resolved and not ignored.
    """
    first = start or known.start
    last = end or known.end
    return Term(first, last if usable_end(last, first) else resolve_end(first))
