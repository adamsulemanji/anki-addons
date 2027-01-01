"""Anki Flower Garden: the two dates in the settings dialog, without the dialog."""

from __future__ import annotations

import math
from datetime import date as _date, timedelta
from typing import Callable, Optional, Tuple

from .term import GARDEN_WEEKS, MAX_DAYS_APART, MIN_DAYS_APART, Term, months_on, resolve_end, standard, usable_end

# The lengths that the settings dialog offers at one click.
SPANS: Tuple[Tuple[str, Callable[[_date], _date]], ...] = (
    ("16 weeks", lambda start: standard(start).end),
    ("6 months", lambda start: months_on(start, 6)),
    ("1 year", lambda start: months_on(start, 12)),
)


class TermForm:
    """The two dates in the settings dialog: what the fields show, and what the
    settings will hold.

    A date that was never chosen shows the garden's own, and stays "choose for
    me" in the settings unless somebody changes it.
    """

    def __init__(
        self,
        garden: Term,  # what the garden has now
        today: _date,
        start: Optional[_date] = None,  # what the settings hold
        end: Optional[_date] = None,
        grown: Optional[float] = None,
    ) -> None:
        self.grown = grown  # the step that study has earned; None: the calendar decides
        self.garden, self.today = garden, today
        self.start, self.end = garden
        # JUDGMENT: a setting the garden could not follow (an end too soon)
        # counts as not chosen, and is gone after OK.
        self.chosen_start = start if start == garden.start else None
        self.chosen_end = end if end == garden.end else None

    @property
    def term(self) -> Term:
        return Term(self.start, self.end)

    @property
    def earliest_end(self) -> _date:
        return self.start + timedelta(days=MIN_DAYS_APART)

    @property
    def latest_end(self) -> _date:
        """A year, or the garden's own end if it already was later."""
        return max(self.start + timedelta(days=MAX_DAYS_APART), self.end)

    @property
    def span(self) -> Optional[str]:
        """Which of ``SPANS`` the dates are, if any."""
        return next((name for name, end in SPANS if end(self.start) == self.end), None)

    def pick_span(self, name: str) -> None:
        self.end = self.chosen_end = dict(SPANS)[name](self.start)

    def pick_start(self, day: _date) -> None:
        """The end stays, unless the start has overtaken it or left it more than
        a year behind."""
        self.start = self.chosen_start = day
        if not usable_end(self.end, day):
            self.chosen_end = None
            self.end = resolve_end(day)
        elif (self.end - day).days > MAX_DAYS_APART:
            self.end = self.chosen_end = day + timedelta(days=MAX_DAYS_APART)

    def pick_end(self, day: _date) -> None:
        self.end = self.chosen_end = min(max(day, self.earliest_end), self.latest_end)

    @property
    def week(self) -> float:
        return self.term.week(self.today) if self.grown is None else self.grown

    def status(self) -> str:
        """How far the garden is, in words."""
        wait = (self.start - self.today).days
        if wait > 0:
            return "Starts tomorrow" if wait == 1 else f"Starts in {wait} days"
        if self.week >= GARDEN_WEEKS:
            return "Your garden is in full bloom"
        if self.week < 0:
            return "Bare for now. Study to earn your first plants"
        # Down, not to the nearest: the last step is a full glasshouse.
        return f"{math.floor(self.week + 1e-6)} of {GARDEN_WEEKS} steps grown"

    def pace(self) -> str:
        """When the garden is full."""
        full = f"{self.end.day} {self.end:%b %Y}"
        if self.grown is None:
            return f"Full on {full}, by the calendar"
        return f"Full by {full} if you study six days a week"
