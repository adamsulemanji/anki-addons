"""Anki Flower Garden: the pure Glasshouse engine (docs/overview.md §2, §3, §4).

Deterministic, and importable with neither anki nor aqt. One ``DayInput`` per
Anki day goes in; care, growth, the weather and the streak come out. The garden
week is not among them: it follows the calendar (term.py).
Where a day's numbers come from is ``collect.py``'s business; how the garden
looks is the renderer's.

Judgment calls where the spec is silent are marked ``# JUDGMENT:``.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, replace
from datetime import date as _date, timedelta
from statistics import median
from typing import List, Mapping, Optional, Sequence, Tuple

from .term import GARDEN_WEEKS, MIN_DAYS_APART, Term

# ---------------------------------------------------------------------------
# Constants (tune on tools/simulate.py)
# ---------------------------------------------------------------------------

# F, the student's usual study day: the median of the latest study days.
USUAL_MIN = 20  # never less than this many cards
USUAL_STUDY_DAYS = 28  # study days that count...
USUAL_LOOKBACK_DAYS = 120  # ...if they are no longer ago than this
USUAL_NEEDS_DAYS = 5  # with fewer study days than this, F is the minimum

# On a day that opens this many usual days behind, so many usual days of work
# are a full day. On any other day a full day is everything Anki asks for.
MERCY_FROM_K = 1.0
MERCY = 1.5

RAIN_K = 3.0  # overdue cards worth this many usual days bring rain
RAIN_IDLE_DAYS = 3  # so do this many idle days in a row that had work
RAIN_STOPS_AT = 0.5  # ...until this much of today is watered

OVERCAST_BELOW = 0.5  # less care than this yesterday makes today overcast
OVERCAST_CLEARS_AT = 0.5  # ...until this much of today is watered

# Thirst is counted in missed days. Gh-art.js turns it into wilted plants.
THIRST_MOST = 10.0  # as bad as it gets
THIRST_QUENCH = 3.0  # a full day of study makes up for this many missed ones
LOST_A_DAY = 1.0  # garden weeks that a missed day costs once everything has withered
# An earned garden is full on its end date after this share of full days: six in seven.
FULL_SHARE = 0.85

FIRST_FLOWER_DAYS = 4  # full days of study until the first flower of a new garden
FIRST_FLOWER_WEEK = 2.0 + 1e-6  # the garden week in which it opens (web/gh-growth.js, STAGE_AGES)

RETURNING_CREDIT = 0.5  # an answered card that Anki is still asking for


# ---------------------------------------------------------------------------
# Formulas
# ---------------------------------------------------------------------------


def _study_days(done_before: Sequence[float]) -> List[float]:
    recent = done_before[-USUAL_LOOKBACK_DAYS:]
    return [n for n in recent if n > 0][-USUAL_STUDY_DAYS:]


def has_usual_day(done_before: Sequence[float]) -> bool:
    """Whether there is enough history to say what a usual day is."""
    return len(_study_days(done_before)) >= USUAL_NEEDS_DAYS


def usual_day(done_before: Sequence[float]) -> float:
    """F, the student's usual study day, from the cards answered on each
    earlier day (oldest first, idle days as zeros).

    Idle days do not count, so after a long break F is still what it was before
    it. JUDGMENT: neither does the day itself: a target that moved with every
    answer would be no target, and half a day is not a usual day.
    """
    if not has_usual_day(done_before):
        return float(USUAL_MIN)
    return float(max(USUAL_MIN, median(_study_days(done_before))))


def daily_care(due: float, done: float, most: Optional[float] = None) -> float:
    """c_d: the share of the day's work that was done, capped at 1. The work is
    everything due, but never more than ``most`` if that is given."""
    if done <= 0:
        return 0.0
    if due <= 0:
        return 1.0  # nothing was due, and there was study all the same
    return min(1.0, done / (due if most is None else min(due, most)))


def kemptness(overdue: int, usual: float) -> float:
    """K = overdue cards / F, i.e. how many usual days behind."""
    return overdue / usual if usual > 0 else 0.0


def is_raining(k: float, watered: float, idle_days: int, install_day: bool) -> bool:
    """Behind, and not yet making it up (overview §4).

    ``idle_days``: how many days in a row, up to yesterday, had work and saw
    none of it done. A day or two off is not "behind".
    """
    if install_day or watered >= RAIN_STOPS_AT:
        return False
    return k >= RAIN_K or idle_days >= RAIN_IDLE_DAYS


def is_overcast(missed: Optional[float], watered: float, raining: bool) -> bool:
    """The step between a clear day and rain (overview §4).

    ``missed``: yesterday's care, or None if yesterday asked for nothing or is
    before the garden began.
    """
    if raining or watered >= OVERCAST_CLEARS_AT:
        return False
    return missed is not None and missed < OVERCAST_BELOW


def day_earns(term: Term, epoch: _date) -> float:
    """Garden weeks for a full day of study, so that the end date can be met."""
    days = max(MIN_DAYS_APART, (term.end - max(term.start, epoch)).days)
    return GARDEN_WEEKS / (days * FULL_SHARE)


def quickened(grown: float, step: float) -> float:
    """The garden week that is shown, from the one that study has earned.

    A new garden starts fast and then slows down: the first flower opens after
    ``FIRST_FLOWER_DAYS`` full days, however long the term, and the garden is
    full when it always was. ``step``: what a full day earns.
    """
    if grown <= 0 or step <= 0:
        return max(0.0, grown)
    start = min(1.0, FIRST_FLOWER_DAYS * step / GARDEN_WEEKS)
    bend = 1.0
    if start < FIRST_FLOWER_WEEK / GARDEN_WEEKS:
        bend = math.log(FIRST_FLOWER_WEEK / GARDEN_WEEKS) / math.log(start)
    return min(float(GARDEN_WEEKS), GARDEN_WEEKS * (grown / GARDEN_WEEKS) ** bend)


def next_thirst(thirst: float, care: float, had_work: bool) -> float:
    """Thirst after a day, from what it was before it.

    Half a day or more is study, and makes up for missed days; less than that
    lets the garden dry out further. A day that asked for nothing changes nothing.
    """
    if care >= OVERCAST_BELOW:
        return max(0.0, thirst - THIRST_QUENCH * care)
    return min(THIRST_MOST, thirst + 1.0 - care) if had_work else thirst


def so_far(
    lines: Mapping[_date, Tuple[float, float, int]],
    today: _date,
    epoch: _date,
    left_some: bool = False,
    step: float = 0.0,
    wilts: bool = True,
    revived: Optional[_date] = None,
) -> Tuple[float, float]:
    """How thirsty the garden is as ``today`` begins, and what it has earned.

    ``lines``: for each day that was seen, what was due, the care, and how many
    days the oldest card had been waiting. JUDGMENT: a day that was never seen
    was missed if a card was waiting since then when Anki was next opened. For
    days that no later line can speak for, ``left_some`` does.

    ``step``: the garden weeks that a full day of study earns. A garden that has
    withered altogether loses some again with each further day that is missed.

    ``revived``: the day somebody had all plants revived. What was missed before it
    is forgiven: nothing is thirsty that morning, and nothing was lost.
    """
    known = [d for d in lines if epoch <= d < today]
    if not known:  # nothing is known from before the first line
        return 0.0, 0.0
    first = min(known)
    days = [first + timedelta(days=i) for i in range((today - first).days)]
    missed, later, seen = {}, lines.get(today), today
    for day in reversed(days):
        if day in lines:
            seen, later = day, lines[day]
        elif later is None:
            missed[day] = left_some
        else:
            missed[day] = later[2] >= (seen - day).days
    thirst = grown = 0.0
    if revived is not None and revived > today:
        revived = None  # from a clock that was ahead
    for day in days:
        forgiven = revived is not None and day < revived
        if day == revived:
            thirst = 0.0
        due, care, _waited = lines.get(day, (float(missed.get(day, False)), 0.0, 0))
        if wilts and not forgiven and thirst >= THIRST_MOST and due > 0 and care < OVERCAST_BELOW:
            grown -= LOST_A_DAY
        grown = min(float(GARDEN_WEEKS), max(0.0, grown) + step * care)
        thirst = next_thirst(thirst, care, due > 0)
    return (0.0 if revived == today else thirst), grown


def thirst_before(
    lines: Mapping[_date, Tuple[float, float, int]],
    today: _date,
    epoch: _date,
    left_some: bool = False,
) -> float:
    return so_far(lines, today, epoch, left_some)[0]


# ---------------------------------------------------------------------------
# Engine
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class DayInput:
    """One Anki day. All counts are distinct cards, never answers."""

    # Due at day start, new cards excluded. None: the day was never observed.
    due: Optional[int]
    # Cards answered that day, whatever they were.
    done: int = 0
    # Of ``done``, the cards that were not due: new cards taken on, or
    # cards crammed ahead of time. They join the day's work once answered.
    extra: int = 0
    # Of ``done``, the cards Anki is still asking for.
    returning: int = 0
    # Overdue cards right now. None while replaying a past day.
    overdue: Optional[int] = None
    # How many days ago the longest-waiting of those cards was due.
    waiting_days: int = 0
    # Whether the day opened under a backlog, as first observed. None: this is
    # the first observation.
    mercy: Optional[bool] = None
    # What the journal already showed for this day; care and growth never
    # fall below it.
    seen_care: float = 0.0
    seen_growth: float = 0.0
    seen_rain: bool = False
    seen_overcast: bool = False


@dataclass(frozen=True)
class DayState:
    """Everything derived for one day."""

    date: _date
    due: int
    done: int
    care: float
    growth: float
    k: float
    rain: bool
    overcast: bool
    streak: int
    usual: float  # F
    mercy: bool  # the day opened under a backlog

    @property
    def watered(self) -> float:
        """Today's watering is today's care."""
        return self.care

    def journal_record(self) -> dict:
        """The journal line of overview §8, without the garden week, which is
        the calendar's. Floats are stored in full: a rounded value read back
        could look like a rise."""
        return {
            "date": self.date.isoformat(),
            "due": self.due,
            "done": self.done,
            "c": self.care,
            "G": self.growth,
            "K": self.k,
            "rain": self.rain,
            "overcast": self.overcast,
            "streak": self.streak,
            "mercy": self.mercy,
        }


class DailyEngine:
    """Day-by-day state machine. The simulator steps it once per synthetic
    day; ``compute()`` replays a whole snapshot through it."""

    def __init__(
        self,
        epoch: _date = _date(2026, 1, 1),
        prior_done: Sequence[int] = (),
        day_offset: int = 0,
        growth: float = 0.0,
        streak: int = 0,
    ) -> None:
        self.epoch = epoch
        self.day_offset = day_offset  # the next day to process; 0 is install day
        self.growth = growth
        self.streak = streak
        # JUDGMENT: the days before the epoch size F and nothing else. With an
        # empty window a 300-a-day student would have no usual day, and so no
        # mercy, in the first week.
        self._done: List[float] = list(prior_done)[-USUAL_LOOKBACK_DAYS:]
        self._idle: List[DayInput] = []  # the days since the last study
        self._yesterday: Optional[Tuple[DayInput, float]] = None  # and its care

    def step(self, day: DayInput) -> DayState:
        install_day = self.day_offset == 0
        usual = usual_day(self._done)

        # JUDGMENT (overview §8): a day never observed gets due = F, so a
        # usual day's work earns a full day.
        due = int(round(usual)) if day.due is None else day.due
        asked = usual if day.due is None else day.due + day.extra
        credit = day.done - (1 - RETURNING_CREDIT) * day.returning
        k = 0.0 if day.overdue is None else kemptness(day.overdue, usual)
        # Decided once: using the mercy must not take it away. JUDGMENT: the
        # first look can come after some reviews on the phone; what those
        # cleared is not counted as backlog.
        mercy = day.mercy
        if mercy is None:
            mercy = k >= MERCY_FROM_K and has_usual_day(self._done)
        care = daily_care(asked, credit, MERCY * usual if mercy else None)
        care = max(care, day.seen_care)

        self.growth = max(self.growth + care, day.seen_growth)
        self.streak = self.streak + 1 if day.done > 0 else 0

        # A past day has no weather.
        rain = day.overdue is not None and is_raining(
            k, care, self._idle_days(day), install_day
        )
        overcast = day.overdue is not None and is_overcast(
            self._missed(day), care, rain
        )

        state = DayState(
            date=self.epoch + timedelta(days=self.day_offset),
            due=due,
            done=day.done,
            care=care,
            growth=self.growth,
            k=k,
            rain=rain,
            overcast=overcast,
            streak=self.streak,
            usual=usual,
            mercy=mercy,
        )
        self._done = self._done[1 - USUAL_LOOKBACK_DAYS :] + [day.done]
        self._idle = [] if day.done > 0 else self._idle + [day]
        self._yesterday = (day, care)
        self.day_offset += 1
        return state

    def _idle_days(self, today: DayInput) -> int:
        """Idle days in a row, up to yesterday, that had work.

        JUDGMENT: a day with nothing due ends the run, and days before install
        are not counted. An idle day that was never observed had work if a card
        that was already due then is still waiting. Once answering starts, those
        cards go first and the evidence with them, so rain seen earlier today
        also counts as evidence: it stays until the day is half done.
        """
        run = 0
        for day in reversed(self._idle):
            if day.due is None:
                had_work = today.waiting_days > run or today.seen_rain
            else:
                had_work = day.due > 0
            if not had_work:
                break
            run += 1
        return run

    def _missed(self, today: DayInput) -> Optional[float]:
        """Yesterday's care, or None if it had no work.

        JUDGMENT: as for idle days, a yesterday that was never observed had work
        if a card due by then is still waiting, or was when the sky was first
        seen today. So the journal keeps ``overcast``, or it would clear as soon
        as the waiting cards were answered and not at half watered.
        """
        if self._yesterday is None:
            return None
        day, care = self._yesterday
        if day.due is None:
            waited = today.waiting_days > 0
            had_work = waited or today.seen_rain or today.seen_overcast
        else:
            had_work = day.due > 0
        return care if had_work else None


@dataclass(frozen=True)
class Snapshot:
    """Plain-data view of the collection and journal at refresh time."""

    epoch: _date
    days: Sequence[DayInput]  # up to today, never empty; all, or the latest
    prior_done: Sequence[int] = ()  # cards answered on each day before those
    growth_floor: float = 0.0  # growth the journal shows after today
    day_ends: float = 0.0  # epoch seconds at which this Anki day ends
    # The days from install day that are not in ``days``, and what they came to.
    settled_days: int = 0
    settled_growth: float = 0.0
    settled_streak: int = 0
    # Install day was in the future, and it was that clock that was wrong.
    clock_was_ahead: bool = False

    @property
    def today(self) -> _date:
        return self.epoch + timedelta(days=self.settled_days + len(self.days) - 1)


def compute(snapshot: Snapshot) -> List[DayState]:
    """Replay the snapshot: one state for each of its days, today's last."""
    if not snapshot.days:
        raise ValueError("a snapshot needs at least one day")
    engine = DailyEngine(
        snapshot.epoch,
        snapshot.prior_done,
        snapshot.settled_days,
        snapshot.settled_growth,
        snapshot.settled_streak,
    )
    *past, today = snapshot.days
    floor = max(today.seen_growth, snapshot.growth_floor)
    return [engine.step(d) for d in [*past, replace(today, seen_growth=floor)]]
