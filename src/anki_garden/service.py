"""Anki Flower Garden: the service the UI talks to (docs/overview.md §7.1, §7.4).

No aqt imports. ``refresh`` runs on a background thread that has the collection;
everything else is quick, uses only the garden file, and may be called from the
main thread at any time, including while a refresh is running.

THE RETURN BEAT. ``shown`` is the level the strip last showed today; it starts
each day at 0.

1. ``refresh`` finds ``watered`` above ``shown``: a beat is owed. The event
   becomes ``{from: shown, to: watered, since: None}``. Until the page reports,
   later refreshes only move ``to``.
2. The page starts it (or, if the rise is too small to animate, just shows the
   new level) and calls ``beat_started``. The event now carries ``since`` and
   ``shown`` becomes its ``to``.
3. ``cached_state`` and ``refresh`` return that event unchanged, so a page
   rebuilt in the middle can resume it, until a new rise replaces it or the day
   changes.

THE TERM. The garden week comes from the calendar and the garden's two dates, or,
if ``grow_by`` says so, from study, and then the dates set the pace. The dates are resolved when a garden is made and kept in its
file. So is what somebody chose for it (``choose``): every profile has its own
garden, and Anki's add-on settings are shared by all of them. ``configure`` says
what those shared settings hold, which counts until dates were chosen for this
garden. Every state follows both at once, and the next refresh writes the dates
down. None leaves a date as it is.

WHEN THE FILES CANNOT BE READ OR WRITTEN (a read-only folder, a full disk),
nothing is raised except by ``new_garden``, ``bring_back``, ``choose``,
``chosen`` and ``dates``.
``file_error`` holds the error until a later write succeeds. Meanwhile the garden
is kept in memory and shown from there, and every refresh tries to write it
again; it is lost when Anki closes.
"""

from __future__ import annotations

import threading
import time
from dataclasses import replace
from datetime import date as _date, timedelta
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Sequence, Tuple, Union

from .collect import DAY_SECS, SESSION_BREAK_SECS, StudySession, build_snapshot, day_date, study_session
from .state import (
    DayState, Snapshot, compute, day_earns, is_overcast, is_raining, quickened, so_far,
)
from .store import GardenFile, GardenStore, iso_date, number
from .term import GARDEN_WEEKS, Term, follow, resolve, standard, usable_end

CONTRACT_VERSION = 1
BARE = -1.0  # the week of a garden in which nothing was earned yet: no plants at all
_EPS = 1e-6  # levels closer than this are the same level

DAYS_AHEAD = 40  # how far the page can look for what comes next


class GardenService:
    def __init__(
        self,
        profile_dir: Union[str, Path],
        clock: Callable[[], float] = time.time,
    ) -> None:
        self._store = GardenStore(profile_dir)
        self._clock = clock
        # The start and end date in Anki's shared settings. Kept here, not passed to
        # ``refresh``: one that was waiting while a new garden was started would
        # bring the old start date back.
        self._asked: Tuple[Optional[_date], Optional[_date]] = (None, None)
        self._earned, self._wilts = False, True
        self._by_session = False
        self._studying = StudySession()
        self._pulled: Dict[int, Dict[int, float]] = {}  # cards seen in filtered decks (collect.py)
        self._lock = threading.RLock()  # guards the garden file; held briefly
        self._refreshing = threading.Lock()  # one refresh at a time
        self._garden_id = 0  # goes up with every new garden
        self.file_error: Optional[OSError] = None  # the garden is not being saved
        self._unsaved: Optional[GardenFile] = None
        self._unsaved_records: Dict[str, dict] = {}

    # -- reading -----------------------------------------------------------

    def cached_state(self, animate: bool = True, hour: Optional[float] = None) -> dict:
        """GardenState from the garden file alone. Never writes, and never
        fails: with no readable garden it is day one."""
        with self._lock:
            try:
                garden = self._load(keep_bad=False)
                record = self._last_record(garden.day)
            except OSError:
                garden, record = GardenFile(), None
            return self._view(garden, record, animate, hour)

    def refresh(
        self, col: Any, animate: bool = True, hour: Optional[float] = None
    ) -> dict:
        """Read the collection, write the journal, return the GardenState.

        Errors from the collection (it was closed) are raised to the caller; the
        garden file stays valid and ``cached_state`` keeps working. Errors from
        the garden's files are in ``file_error``.
        """
        with self._refreshing:
            while True:
                with self._lock:
                    garden_id = self._garden_id
                    try:
                        garden = self._load()
                        journal = self._read_journal()
                    except OSError as exc:
                        # What the garden was is unknown: do not write over it.
                        self.file_error = exc
                        return self.cached_state(animate, hour)
                # JUDGMENT: a lost state.json does not restart the garden while
                # its journal survives; the first line is install day.
                epoch = iso_date(garden.epoch) or (
                    iso_date(journal[0]["date"]) if journal else None
                )
                # The slow part, outside the lock so the main thread never waits.
                snapshot = build_snapshot(col, epoch, journal)
                states = compute(snapshot)
                if self._by_session:
                    self._studying = study_session(col, self._clock(), self._pulled)
                with self._lock:
                    if garden_id == self._garden_id:
                        return self._commit(
                            snapshot, states, epoch, journal, animate, hour
                        )
                # A new garden was started meanwhile: measure again for that one.

    def session_left(self) -> float:
        """Seconds until the study session is over if nothing is answered; 0 if it is."""
        last = self._studying.last
        return max(0.0, last + SESSION_BREAK_SECS - self._clock()) if last else 0.0

    # -- what the page reports ----------------------------------------------

    def beat_started(self, from_: float, to: float, since: float) -> None:
        """The strip's return beat began at page tick ``since``, or the strip
        showed this level without animating it."""
        with self._lock:
            garden = self._load()
            level = self._believable(garden, to)
            if level is None or number(since, -1.0) < 0:
                return
            owed = garden.event
            if owed and owed["since"] is None and owed["to"] > level + _EPS:
                # A refresh raised the level while the page started an older
                # beat: the rest is still owed.
                garden.event = {"from": level, "to": owed["to"], "since": None}
            else:
                garden.event = {
                    "from": min(number(from_), level),
                    "to": level,
                    "since": since,
                }
            garden.shown = max(garden.shown, level)
            self._save(garden)

    def window_seen(self, watered: float, week: float) -> None:
        """The garden window showed this."""
        with self._lock:
            garden = self._load()
            record = self._last_record(garden.day) or {}
            level = self._believable(garden, watered)
            if level is not None:
                garden.seen_watered = max(garden.seen_watered, level)
            today = self._today(garden)
            shown_week = min(number(week), self._week(garden, record, today))
            # An earned garden can shrink, and what comes back is new again.
            garden.seen_week = (
                shown_week if self._earned else max(garden.seen_week, shown_week)
            )
            if garden.epoch is not None:
                self._save(garden)

    def new_garden(self, animate: bool = True, hour: Optional[float] = None) -> dict:
        """Archive the garden and start again at week 0 today. Returns the
        empty garden; follow it with a refresh. An ``OSError`` means that the old
        garden could not be put away; it is then exactly as it was.

        The state's ``day`` is the new start date. A chosen end date stays; a
        chosen start date has done its work and is forgotten.

        JUDGMENT: today becomes install day, so the work already done today
        counts for the new garden, as it does on any install day.
        """
        with self._lock:
            garden = self._load()
            today = self._today(garden)
            self._store.archive(today)
            self._garden_id += 1
            self._unsaved, self._unsaved_records = None, {}
            fresh = GardenFile(day=garden.day, day_ends=garden.day_ends)
            start, end = self._wish(garden)
            fresh.take(resolve(today, end, today), today)
            if start or end:  # the start is today now, whatever was chosen
                fresh.choose(None, end)
            # If never refreshed, only the collection knows which Anki day it
            # is, so the next refresh sets the epoch.
            if garden.day is not None:
                fresh.epoch = today.isoformat()
            self._save(fresh)
            return self._view(fresh, None, animate, hour, today)

    def revive(self) -> None:
        """Every plant is well again as of today, and those that were lost are back.
        Only what study earned comes back. Follow it with a refresh."""
        with self._lock:
            garden = self._load()
            garden.revived = self._today(garden).isoformat()
            self._save(garden)

    def can_bring_back(self) -> bool:
        """Whether an older garden is archived."""
        with self._lock:
            return self._store.last_archive() is not None

    def bring_back(
        self, animate: bool = True, hour: Optional[float] = None
    ) -> Optional[dict]:
        """Undo the last ``new_garden``: the garden archived last comes back with
        its own dates, and the one there is now is archived in its place, so
        doing it twice changes nothing. None if there is no archive; follow
        it with a refresh, which counts the days it was away. An ``OSError``
        means that it could not be done, and everything is as it was.
        """
        with self._lock:
            garden = self._load()
            day, day_ends, today = garden.day, garden.day_ends, self._today(garden)
            if self._store.bring_back(today) is None:
                return None
            self._garden_id += 1
            self._unsaved, self._unsaved_records = None, {}
            old = self._load()
            if not old.chose:
                # Its dates are its own. Those in the shared settings may be
                # from after it was put away.
                old.take(old.term or self._term(old, today), today)
                old.choose(None, None)
                self._save(old)
            if old.day is None:  # only the new one knew when the day ends
                old.day, old.day_ends = day, day_ends
            return self._view(old, self._last_record(old.day), animate, hour, today)

    # -- the term ------------------------------------------------------------

    def configure(self, start: Optional[_date], end: Optional[_date]) -> None:
        """The dates in Anki's shared settings, None for "choose for me"."""
        with self._lock:
            self._asked = (start, end)

    def grow_by(self, earned: bool, wilts: bool, by_session: bool = False) -> None:
        """``earned``: the week comes from study, and not from the calendar.
        ``wilts``: a garden that is left alone wilts, and in the end loses plants.
        ``by_session``: each study session is measured too.
        The next refresh has the last word on all of it."""
        with self._lock:
            self._earned, self._wilts, self._by_session = earned, wilts, by_session

    def grown(self) -> float:
        """The garden week if study is what earns it, 0..16."""
        with self._lock:
            garden = self._load(keep_bad=False)
            return self._condition(
                garden, self._last_record(garden.day) or {}, self._today(garden)
            )[1]

    def choose(self, start: Optional[_date], end: Optional[_date]) -> None:
        """Dates for this garden and no other, None for "choose for me"."""
        with self._lock:
            garden = self._load()
            garden.choose(start, end)
            self._save(garden)

    def chosen(self) -> Tuple[Optional[_date], Optional[_date]]:
        """What was chosen for this garden."""
        with self._lock:
            return self._wish(self._load(keep_bad=False))

    def _wish(self, garden: GardenFile) -> Tuple[Optional[_date], Optional[_date]]:
        return garden.chosen if garden.chose else self._asked

    def dates(self) -> Tuple[Term, _date]:
        """The garden's dates, and today's."""
        with self._lock:
            garden = self._load(keep_bad=False)
            today = self._today(garden)
            return self._term(garden, today), today

    def _term(self, garden: GardenFile, today: _date) -> Term:
        """The garden's dates, with what the settings say about them.

        JUDGMENT: every journal line has the dates too, so that a garden whose
        state.json is lost still opens at the right week.
        """
        known = garden.term
        if known is None:
            try:
                journal = self._read_journal()
            except OSError:
                journal = []
            if not journal:
                return resolve(*self._wish(garden), today)
            known = _line_term(journal[-1]) or standard(
                iso_date(journal[0]["date"]) or today
            )
        return follow(known, *self._wish(garden))

    # -- the garden file, or memory while it cannot be written ---------------

    def _load(self, keep_bad: bool = True) -> GardenFile:
        if self._unsaved is not None:
            return replace(self._unsaved)
        return self._store.load(keep_bad)

    def _read_journal(self) -> List[dict]:
        lines = {r["date"]: r for r in self._store.read_journal()}
        lines.update(self._unsaved_records)
        return [lines[d] for d in sorted(lines)]

    def _last_record(self, day: Optional[str]) -> Optional[dict]:
        return self._unsaved_records.get(day or "") or self._store.last_record(day)

    def _save(self, garden: GardenFile, records: Sequence[dict] = ()) -> None:
        self._unsaved_records.update((r["date"], r) for r in records)
        try:
            if self._unsaved_records:
                self._store.record_days(list(self._unsaved_records.values()))
            self._store.save(garden)
        except OSError as exc:
            self.file_error, self._unsaved = exc, garden
        else:
            self.file_error, self._unsaved, self._unsaved_records = None, None, {}

    # -- internals ----------------------------------------------------------

    def _commit(
        self,
        snapshot: Snapshot,
        states: Sequence[DayState],
        epoch: Optional[_date],
        journal: Sequence[dict],
        animate: bool,
        hour: Optional[float],
    ) -> dict:
        state = states[-1]
        garden = self._load()  # the page may have reported meanwhile
        today = snapshot.today.isoformat()
        if garden.day != today:
            garden.day = today
            garden.shown = 0.0
            garden.event = None
            garden.seen_watered = 0.0
        garden.day_ends = snapshot.day_ends
        if self._by_session:
            garden.session_seed, garden.session_last = self._studying.seed, self._studying.last
            garden.session_left = self._studying.left

        # JUDGMENT: today can be the day before install day if the rollover hour
        # moved right after installing; install day then moves with it. Any
        # earlier and a clock is wrong. If it was the one at install, today is
        # the new install day; growth goes on once it passes what the journal
        # already shows. If it is today's, show the garden, but keep its history
        # as it is.
        before_epoch = (
            epoch is not None
            and bool(journal)
            and (epoch - snapshot.today).days > 1
            and not snapshot.clock_was_ahead
        )
        term = self._term(garden, snapshot.today)
        if epoch is not None and snapshot.epoch < epoch and not before_epoch:
            # Install day has moved to today, and a term that began on it moves
            # along. One from a clock that was far ahead means nothing now.
            if (epoch - snapshot.today).days > 1:
                term = resolve(*self._wish(garden), snapshot.today)
            elif term.start == epoch:
                moved = Term(snapshot.today, term.end)
                term = follow(moved, *self._wish(garden))
        garden.epoch = (epoch if before_epoch else snapshot.epoch).isoformat()
        garden.take(term, snapshot.today)
        record = {
            **state.journal_record(),
            "week": term.week(snapshot.today),
            "term": [garden.term_start, garden.term_end],
        }
        corrected = _corrected(journal, states[:-1])
        old = next((r for r in journal if r["date"] == today), {})
        # Answering takes the oldest cards away, and what they showed with them.
        record["waited"] = max(
            snapshot.days[-1].waiting_days, int(number(old.get("waited")))
        )
        epoch_now = iso_date(garden.epoch) or snapshot.epoch
        step = day_earns(term, epoch_now)
        record["thirst"], grown = so_far(
            {
                **_thirst_lines([*journal, *corrected, record]),
                # Days that only the phone saw have no line, but have answers.
                **{s.date: (s.due, s.care, 0) for s in states[:-1] if s.done > 0},
            },
            snapshot.today,
            epoch_now,
            step=step,
            wilts=self._wilts,
            revived=iso_date(garden.revived),
        )
        if garden.revived == today:
            record["revived"] = True  # the two numbers above know of it
        record["grown"] = min(float(GARDEN_WEEKS), grown + step * state.care)

        if state.watered > garden.shown + _EPS:
            garden.event = {
                "from": garden.shown,
                "to": state.watered,
                "since": None,
            }
        records = []
        if not before_epoch and iso_date(today):  # not a clock at 1970
            records = _unseen(journal, states[:-1], term) + corrected + [record]
        self._save(garden, records)
        return self._view(garden, record, animate, hour, snapshot.today)

    def _day_over(self, garden: GardenFile) -> bool:
        return self._clock() >= garden.day_ends

    def _today(self, garden: GardenFile) -> _date:
        """Today's date without asking Anki: right once a refresh has recorded
        when the day ends, the calendar date before that."""
        now = self._clock()
        day = iso_date(garden.day)
        if day is None or garden.day_ends <= 0:
            return _date.fromtimestamp(now)
        if now < garden.day_ends:
            return day
        days_over = int((now - garden.day_ends) // DAY_SECS) + 1
        return day_date(garden.day_ends + days_over * DAY_SECS)

    def _believable(self, garden: GardenFile, watered: float) -> Optional[float]:
        """A level the page says it showed, or None if it cannot be today's:
        a page left open overnight still shows yesterday."""
        record = self._last_record(garden.day)
        if record is None or self._day_over(garden) or record["date"] != garden.day:
            return None
        level = number(watered, -1.0)
        shown = _care(record)
        return min(level, shown) if 0.0 <= level <= shown + _EPS else None

    def _view(
        self,
        garden: GardenFile,
        record: Optional[dict],
        animate: bool,
        hour: Optional[float],
        today: Optional[_date] = None,
    ) -> dict:
        """GardenState, overview §7.1. ``today`` is given by callers that have
        just asked Anki; otherwise it comes from the clock. A journal line or a
        garden file from another day says nothing about today's watering."""
        record = record or {}
        today = today or self._today(garden)
        measured = record.get("date") == today.isoformat()
        same_day = garden.day == today.isoformat()
        watered = _care(record) if measured else 0.0
        if measured:
            rain, overcast = bool(record.get("rain")), bool(record.get("overcast"))
        else:
            rain, overcast = self._weather_ahead(record, today)
        week, seen_week = self._week(garden, record, today), garden.seen_week
        ahead = self._ahead(garden, record, today) if self._earned else []
        if self._earned and not seen_week:
            seen_week = BARE  # never looked at: the first plants are news too
        studying = self._studying if self.session_left() else StudySession()
        # Which garden this session has. Before the first refresh, and after a break
        # that nobody measured, the garden file knows.
        seed, last = garden.session_seed, garden.session_last
        if last and self._clock() > last + SESSION_BREAK_SECS:
            seed = round(last * 1000)
        return {
            "v": CONTRACT_VERSION,
            "day": today.isoformat(),
            "week": week,
            "ahead": ahead,
            "session": {
                "done": studying.done, "cards": studying.cards, "progress": studying.progress,
                "seed": seed, "left": garden.session_left if same_day else 0,
                "deck": studying.deck,
            } if self._by_session else None,
            "watered": watered,
            "rain": rain,
            "overcast": overcast,
            "thirst": self._condition(garden, record, today)[0],
            "event": garden.event if same_day else None,
            "seen": {
                "watered": garden.seen_watered if same_day else 0.0,
                "week": seen_week,
            },
            "animate": bool(animate),
            "hour": hour,
        }

    def _week(self, garden: GardenFile, record: dict, today: _date) -> float:
        if not self._earned:
            return self._term(garden, today).week(today)
        return self._condition(garden, record, today)[1] or BARE

    def _ahead(self, garden: GardenFile, record: dict, today: _date) -> List[float]:
        """The garden week once today's work is done, and after each full day of
        study that follows. For the page to say what comes next."""
        step = self._step(garden, today)
        care = _care(record) if record.get("date") == today.isoformat() else 0.0
        done = self._earned_so_far(garden, record, today)[1] + step * max(0.0, 1.0 - care)
        return [
            round(quickened(min(float(GARDEN_WEEKS), done + step * n), step), 4)
            for n in range(DAYS_AHEAD)
        ]

    def _step(self, garden: GardenFile, today: _date) -> float:
        return day_earns(self._term(garden, today), iso_date(garden.epoch) or today)

    def _condition(
        self, garden: GardenFile, record: dict, today: _date
    ) -> Tuple[float, float]:
        """Thirst, and the week that the garden shows for what study has earned."""
        thirst, grown = self._earned_so_far(garden, record, today)
        return thirst, quickened(grown, self._step(garden, today))

    def _earned_so_far(
        self, garden: GardenFile, record: dict, today: _date
    ) -> Tuple[float, float]:
        """Thirst, and what study has earned: what a refresh wrote down
        today, or before there was one, what the lines of other days come to."""
        measured = record.get("date") == today.isoformat()
        stale = garden.revived == today.isoformat() and not record.get("revived")
        if measured and "grown" in record and not stale:
            return number(record.get("thirst")), number(record.get("grown"))
        epoch, day = iso_date(garden.epoch), iso_date(record.get("date"))
        if epoch is None or day is None or day > today:
            return 0.0, 0.0
        try:
            lines = _thirst_lines(self._read_journal())
        except OSError:
            return 0.0, 0.0
        left_some = number(record.get("K")) > 0 or _left(record) > 0
        step = day_earns(self._term(garden, today), epoch)
        thirst, grown = so_far(
            lines, today, epoch, left_some, step, self._wilts, iso_date(garden.revived)
        )
        if measured:
            grown = min(float(GARDEN_WEEKS), grown + step * _care(record))
        return thirst, grown

    def _weather_ahead(self, record: dict, today: _date) -> Tuple[bool, bool]:
        """Rain and overcast on a new day nobody has measured yet, from the last
        journal lines. The refresh that follows has the last word.

        Days since the last line are taken as idle; they had work if that line
        left some behind.
        """
        day = iso_date(record.get("date"))
        if day is None or day >= today:
            return False, False
        idle = 0
        left_some = number(record.get("K")) > 0 or _left(record) > 0
        if left_some:
            idle = (today - day).days - 1
        if (today - day).days == 1:
            missed = _care(record) if number(record.get("due")) > 0 else None
        else:
            missed = 0.0 if left_some else None
        if idle == (today - day).days - 1:
            try:
                lines = {r["date"]: r for r in self._read_journal()}
            except OSError:
                lines = {}
            while day.isoformat() in lines:
                line = lines[day.isoformat()]
                if number(line.get("done")) > 0 or number(line.get("due")) <= 0:
                    break
                idle += 1
                day -= timedelta(days=1)
        rain = is_raining(number(record.get("K")), 0.0, idle, False)
        return rain, is_overcast(missed, 0.0, rain)


def _unseen(journal: Sequence[dict], states: Sequence[DayState], term: Term) -> List[dict]:
    """Lines for the days on which Anki was not opened here but cards were answered
    elsewhere, on a phone say. The recount passes over such a day once a later line is
    old enough to start from, and what it had earned was lost then."""
    known = {r["date"] for r in journal}
    dates = [term.start.isoformat(), term.end.isoformat()]
    return [
        {**s.journal_record(), "week": term.week(s.date), "term": dates, "waited": 0}
        for s in states if s.done > 0 and s.date.isoformat() not in known
    ]


def _corrected(journal: Sequence[dict], states: Sequence[DayState]) -> List[dict]:
    """The lines of past days that late answers have raised, brought up to
    date, so that each is right when the recount comes to start from it."""
    lines = {r["date"]: r for r in journal}
    out = []
    for state in states:
        new = state.journal_record()
        old = lines.get(new["date"])
        # Not every line has "overcast": the first gardens knew only rain.
        if old and {*new, "week"} - {"overcast"} <= set(old) and (
            new["c"] > number(old["c"]) + _EPS or new["G"] > number(old["G"]) + _EPS
        ):
            out.append({"overcast": False, **old, **{k: new[k] for k in ("done", "c", "G", "streak")}})
    return out


def _thirst_lines(records: Sequence[dict]) -> Dict[_date, Tuple[float, float, int]]:
    """Journal lines, as ``thirst_before`` reads them."""
    days = ((iso_date(r.get("date")), r) for r in records)
    return {
        day: (number(r.get("due")), _care(r), int(number(r.get("waited"))))
        for day, r in days if day
    }


def _care(record: dict) -> float:
    return min(1.0, max(0.0, number(record.get("c"))))


def _line_term(record: dict) -> Optional[Term]:
    """The dates in a journal line, if it has any."""
    dates = record.get("term")
    if not isinstance(dates, list) or len(dates) != 2:
        return None
    start, end = map(iso_date, dates)
    return Term(start, end) if start and usable_end(end, start) else None


def _left(record: dict) -> float:
    """Due cards that were not answered on that day."""
    return number(record.get("due")) - number(record.get("done"))
