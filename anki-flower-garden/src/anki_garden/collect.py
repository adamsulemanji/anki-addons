"""Anki Flower Garden: read a live collection into a ``Snapshot`` (overview §2, §8).

THE RULE: WHAT COUNTS AS DUE AND DONE

The unit is a card, never an answer: a card answered three times today is one
card. Three facts describe today:

- **answered**: distinct cards with a real answer in today's revlog. Phone
  reviews count as soon as they are synced, because only the revlog is asked.
- **asked now**: the review and learning totals of Anki's own deck list (the
  green and red numbers). Daily limits, buried and suspended cards and filtered
  decks are therefore treated exactly as Anki treats them. New cards (blue) are
  an offer, not a duty, and are left out.
- **returning**: answered cards that are also still asked now, such as a failed
  card waiting for its ten-minute step.

    asked today = answered + (asked now - returning)
    watered     = (answered - returning / 2) / asked today

So one answer always waters something, an answered card counts in full once
Anki stops asking for it, and the ratio is exactly 1 when Anki has nothing left
to ask. One exception: if the day opened with a usual day (F) or more overdue,
a day and a half of work is enough, and "asked today" is at most 1.5 F. That is
decided at the day's first refresh and kept in the journal (``mercy``).

# JUDGMENT: a returning card counts half. Counted whole, the last card would
# turn the house gold while it is still in learning; counted not at all, a
# failed first answer of the day would water nothing.

# JUDGMENT: a new card (or one crammed ahead of time) joins both sides once
# it is answered. Answering only new cards waters something, but cannot reach 1
# while reviews wait; and a new card in learning is work until it is learned.

# JUDGMENT: "still asked" is Anki's word for it. A step due beyond the
# learn-ahead window (20 minutes by default) is not in Anki's totals, so the
# student is caught up when Anki says so. If the card comes back later, the gold
# holds.

# JUDGMENT: asked today may fall as well as rise. Burying a sibling, suspending
# a card or lowering a limit takes work away, and a ``due`` that could only rise
# would leave the house one pot short for ever. What never falls is ``watered``:
# the engine holds each day at the highest care its journal line has shown.
# That also covers undo and new cards taken on after finishing.

The journal's ``due`` leaves out new and crammed cards (overview §2). For a past
day, ``due`` is what the journal last saw and the rest is recounted from the
revlog, so answers synced late still count. A day with no journal line has
``due = None``, which the engine reads as F.

# JUDGMENT: a day is settled once the journal has a line for it that is
# ``RECOUNT_DAYS`` old. The recount starts after the newest such line and trusts
# its growth, so a refresh costs the same however old the garden is. What that
# gives up: answers that reach this computer more than ``RECOUNT_DAYS`` after
# they were given, if Anki was opened here in between, add no growth. They still
# count for F. If Anki was not opened here, nothing is settled and all count.

# JUDGMENT: two things look like study and cannot be told from it, so they
# count. (1) Answers imported with "import any learning progress": the author's
# rows are the same as the student's own. (2) Browser > "Grade Now": it writes
# ordinary answers with the button that was chosen, for cards due or not. On the
# desktop only they have ``time = 0``, but nothing promises that a phone app or
# another add-on never writes 0 for a real answer, and dropping real study is the
# worse mistake.

Overdue (for K) is the true number of cards whose due day has passed, whatever
the limits are: K is about the real backlog.

NEVER WRITES. Every statement here must start with the word ``select``: Anki
treats any other first word, even ``with``, as a write and clears the user's
undo history. ``_select`` enforces it.

One thing to know: the first time anyone asks Anki's scheduler anything on a new
day, even ``sched.today``, Anki itself unburies yesterday's buried cards and
notes the day in its config. The deck screen asks the same question, so this
happens with or without the garden, and neither ``col.mod`` nor undo changes.

No aqt imports, and nothing here needs the main thread.
"""

from __future__ import annotations

import time
from datetime import date as _date, datetime, timedelta
from typing import Any, Dict, List, NamedTuple, Optional, Sequence, Tuple

from .state import USUAL_LOOKBACK_DAYS, DayInput, Snapshot
from .store import iso_date, number

SESSION_BREAK_SECS = 10 * 60  # a break this long ends a study session
SESSION_LOOKBACK_SECS = 12 * 3600

DAY_SECS = 86400
RECOUNT_DAYS = 30
CLOCK_DAYS = 30  # how far around today to look for a wrong clock...
CLOCK_NEEDS_DAYS = 3  # ...and the study days that show today's is right
LEARN_AHEAD_SECS = 1200  # Anki's default for the ``collapseTime`` setting

# cards.queue: 1 learning (due is a timestamp), 2 review, 3 learning across
# days (due is a day number), 4 preview in a filtered deck (timestamp).
# Buried and suspended cards have negative queues; 0 is new.
_ASKED = (
    "((queue in (2, 3) and due <= {today}) or (queue in (1, 4) and due < {soon}))"
)
# A card pulled into a filtered deck keeps its real due day in ``odue``.
_DUE_DAY = "(case when odid != 0 and odue != 0 then odue else due end)"
_OVERDUE = "(queue in (2, 3) and " + _DUE_DAY + " < {today})"


class AnkiDay(NamedTuple):
    """The current Anki day."""

    number: int  # days since the collection was created; cards.due uses it
    date: _date  # the date this day goes by
    ends: int  # epoch seconds


def _select(col: Any, sql: str) -> List[Sequence[Any]]:
    if not sql.startswith("select "):
        raise ValueError("only select statements may touch the collection")
    return col.db.all(sql)


# ---------------------------------------------------------------------------
# Days
# ---------------------------------------------------------------------------


def day_date(ends: float) -> _date:
    """The date an Anki day goes by, from the moment it ends.

    JUDGMENT: the date at the day's middle. With the usual 4 a.m. rollover that
    is the date the student would say. Changing "next day starts at" can move
    today to the date before or after. Growth never falls then, but moving it to
    the date after (noon or later, set in the evening) counts today's work under
    both dates: at most one point, a fifth of a garden week, per change.
    """
    end = datetime.fromtimestamp(ends)
    return end.date() - timedelta(days=1) if end.hour < 12 else end.date()


def anki_day(col: Any) -> AnkiDay:
    """Today, as Anki's scheduler has it (rollover hour and time zone)."""
    ends = col.sched.day_cutoff
    today = col.sched.today
    if col.sched.day_cutoff != ends:  # the day rolled over between the calls
        ends, today = col.sched.day_cutoff, col.sched.today
    return AnkiDay(int(today), day_date(ends), int(ends))


def _day_bounds(first: _date, today: AnkiDay) -> List[Tuple[int, int]]:
    """(start, end) in epoch seconds for each day from ``first`` to today.

    JUDGMENT: past days start at the same local hour as today does, worked out
    per date, so a clock change does not move an hour of reviews to the next
    day. (Anki's own graphs step back in blocks of 86400 seconds.)
    """
    end = datetime.fromtimestamp(today.ends)
    ends_next_date = end.date() > today.date
    count = (today.date - first).days + 1
    starts = []
    for i in range(count):
        d = first + timedelta(days=i if ends_next_date else i - 1)
        starts.append(
            int(time.mktime((d.year, d.month, d.day, end.hour, end.minute, 0, 0, 0, -1)))
        )
    return list(zip(starts, starts[1:] + [today.ends]))


# ---------------------------------------------------------------------------
# Counts
# ---------------------------------------------------------------------------


_PAIR = 1 << 32  # more than the cards of a day


def _answers_by_day(
    col: Any, bounds: Sequence[Tuple[int, int]]
) -> Dict[int, Tuple[int, int]]:
    """{index into bounds: (cards answered, of those not due)}.

    ``ease`` is the button pressed, and 0 on every row nobody answered: set due
    date and forget (type 4), and FSRS rescheduling (type 4, from Anki 24.11 a
    type 5 that ``anki.consts`` does not list). So it is the button that is
    asked for here, not the type. Cramming (type 3) has a button: it is study.

    A card was not due if that day holds its first ever answer (a learning row
    with no previous interval), or only filtered-deck rows (type 3: early or
    preview).
    """
    days = ",".join(
        f"({i},{start * 1000},{end * 1000})" for i, (start, end) in enumerate(bounds)
    )
    # Each day is grouped by itself: many small sorts take half the time of one
    # over all the days. A subquery gives one value, so the two counts share it.
    rows = _select(
        col,
        f"select column1, (select count(*) * {_PAIR} + sum(extra) from ("
        " select max(type = 0 and lastIvl = 0) or min(type) = 3 as extra from revlog"
        "  where id >= column2 and id < column3 and ease > 0 group by cid"
        f")) from (values {days})",
    )
    return {day: divmod(both, _PAIR) for day, both in rows if both}


def _card_counts(
    col: Any, today: AnkiDay, start: int, now: int
) -> Tuple[int, int, int, int]:
    """(due now ignoring limits, of those answered today, overdue, days since
    the longest-waiting overdue card was due)."""
    soon = now + int(number(col.get_config("collapseTime", None), LEARN_AHEAD_SECS))
    asked = _ASKED.format(today=today.number, soon=soon)
    overdue = _OVERDUE.format(today=today.number)
    answered = f"select cid from revlog where id >= {start * 1000} and ease > 0"
    due, returning, late, oldest = _select(
        col,
        f"select sum({asked}), sum({asked} and id in ({answered})), sum({overdue}),"
        f" min(case when {overdue} then {_DUE_DAY} end) from cards where queue > 0",
    )[0]
    waiting = 0 if oldest is None else today.number - oldest
    return due or 0, returning or 0, late or 0, waiting


class StudySession(NamedTuple):
    """How far this study session has come with the deck that is being studied."""

    last: float = 0.0  # when its last answer was; 0: nobody is studying
    done: int = 0  # cards answered in this deck that will not come again today
    cards: int = 0  # those, and the ones that Anki still has for today
    progress: float = 0.0  # 0 to 1
    # The last answer before this session, in ms: the same from its seedlings to its
    # end, and another one for the next. While nobody studies, for the one to come.
    seed: int = 0
    left: int = 0  # cards the deck still has for today, new ones too, also while nobody studies
    deck: int = 0  # the deck that is being studied


def study_session(
    col: Any, now: float, pulled: Optional[Dict[int, Dict[int, float]]] = None
) -> StudySession:
    """The session that is going on, from the review log and Anki's own counts.

    Answers belong together while less than ``SESSION_BREAK_SECS`` lie between
    them. The deck is the one that was opened last, with those inside it. A
    card that comes back today counts half, so a new card shows at once.

    ``pulled``: for each filtered deck, the cards seen in it and when that was first;
    kept by the caller from one call to the next. An answer sends such a card home, and
    nothing in the collection tells afterwards where it was answered.
    """
    deck = col.decks.get_current_id()
    here, since = "", None
    if col.decks.is_filtered(deck):
        since = {} if pulled is None else pulled.setdefault(deck, {})
    last, answered = 0.0, {}  # each card, and when its last answer was
    for answered_ms, card in _select(
        col,
        f"select id, cid from revlog where id > {int((now - SESSION_LOOKBACK_SECS) * 1000)}"
        f" and id <= {int((now + 60) * 1000)} and ease > 0 order by id desc",
    ):
        if answered and before - answered_ms / 1000 > SESSION_BREAK_SECS:
            break
        before, first = answered_ms / 1000, answered_ms
        last = last or before
        answered.setdefault(card, before)
    going_on = answered and now - last <= SESSION_BREAK_SECS
    until = first if going_on else int((now + 60) * 1000)
    seed = _select(col, f"select max(id) from revlog where id < {until} and ease > 0")[0][0] or 0
    left = _left_in(col.sched.deck_due_tree(), deck)
    if since is not None:
        if not going_on:
            since.clear()  # what was in it for an earlier session
        for (card,) in _select(col, f"select id from cards where did = {int(deck)}"):
            since.setdefault(card, int(now * 1000) / 1000)  # the review log has whole milliseconds
    if not going_on:
        return StudySession(seed=seed, left=left)

    if since is not None:
        answered = {c: at for c, at in answered.items() if at >= since.get(c, at + 1)}
    else:
        ids = ",".join(str(int(d)) for d in col.decks.deck_and_child_ids(deck))
        here = f" and (did in ({ids}) or odid in ({ids}))"
    soon = int(now) + int(number(col.get_config("collapseTime", None), LEARN_AHEAD_SECS))
    asked = _ASKED.format(today=anki_day(col).number, soon=soon)
    cards = ",".join(str(int(c)) for c in answered)
    count, back = _select(
        col, f"select count(), sum({asked}) from cards where id in ({cards}){here}"
    )[0]
    back = back or 0
    left = max(back, left)
    done = count - back
    if not count:
        return StudySession(last, 0, left, 0.0, seed, left, deck)
    return StudySession(last, done, done + left, (done + back / 2) / (done + left), seed, left, deck)


def _left_in(tree: Any, deck: int) -> int:
    """What the deck list shows for a deck: new, learning and review cards."""
    decks = [tree]
    while decks:
        node = decks.pop()
        if node.deck_id == deck:
            return node.new_count + node.learn_count + node.review_count
        decks.extend(node.children)
    return 0


def _asked_now(col: Any, due_ignoring_limits: int) -> int:
    """Review and learning cards Anki is asking for, as its deck list shows.

    ``deck_due_tree`` is the only way to see daily limits, and the call the
    deck screen itself makes. If it is missing or fails (another Anki version),
    the count without limits stands in: being caught up may then take passing
    a daily limit, or reaching the backlog target.
    """
    try:
        decks = col.sched.deck_due_tree().children
        return sum(d.review_count + d.learn_count for d in decks)
    except Exception:
        return due_ignoring_limits


# ---------------------------------------------------------------------------
# Snapshot
# ---------------------------------------------------------------------------


def build_snapshot(
    col: Any, epoch: Optional[_date], journal: Sequence[dict]
) -> Snapshot:
    """One read-only pass over the collection.

    ``epoch`` is install day; None means today is. If the clock says today is
    before it, the garden is computed as if today were install day, and the
    journal keeps its growth from falling.
    """
    today = anki_day(col)
    seen = {iso_date(r.get("date")): r for r in journal}
    planned = epoch
    if epoch is None or epoch > today.date:
        epoch = today.date

    # Only a line that knows its growth can stand for the days before it.
    settled = [
        d
        for d, r in seen.items()
        if d
        and epoch <= d <= today.date - timedelta(days=RECOUNT_DAYS)
        and number(r.get("G"), -1.0) >= 0
    ]
    start = max(settled) + timedelta(days=1) if settled else epoch

    first = start - timedelta(days=USUAL_LOOKBACK_DAYS)
    bounds = _day_bounds(first, today)
    answers = _answers_by_day(col, bounds)
    today_starts = bounds[-1][0]
    due_all, returning, overdue, waiting = _card_counts(
        col, today, today_starts, int(time.time())
    )
    asked = _asked_now(col, due_all)
    returning = min(returning, asked)

    last = len(bounds) - 1
    days: List[DayInput] = []
    for i in range(USUAL_LOOKBACK_DAYS, len(bounds)):
        done, extra = answers.get(i, (0, 0))
        record = seen.get(first + timedelta(days=i), {})
        mercy = record.get("mercy")
        mercy = None if mercy is None else bool(mercy)
        care = min(1.0, number(record.get("c")))
        growth = number(record.get("G"))
        if i == last:
            days.append(
                DayInput(
                    due=done - extra + asked - returning,
                    done=done,
                    extra=extra,
                    returning=returning,
                    overdue=overdue,
                    waiting_days=waiting,
                    mercy=mercy,
                    seen_care=care,
                    seen_growth=growth,
                    seen_rain=bool(record.get("rain")),
                    seen_overcast=bool(record.get("overcast")),
                )
            )
        else:
            due = record.get("due")
            days.append(
                DayInput(
                    due=None if due is None else max(0, int(number(due))),
                    done=done,
                    extra=extra,
                    mercy=mercy,
                    seen_care=care,
                    seen_growth=growth,
                )
            )

    return Snapshot(
        epoch=epoch,
        days=days,
        prior_done=[answers.get(i, (0, 0))[0] for i in range(USUAL_LOOKBACK_DAYS)],
        growth_floor=max(
            (number(r.get("G")) for d, r in seen.items() if d and d > today.date),
            default=0.0,
        ),
        day_ends=float(today.ends),
        settled_days=(start - epoch).days,
        settled_growth=max((number(seen[d].get("G")) for d in settled), default=0.0),
        settled_streak=int(number(seen[max(settled)].get("streak"))) if settled else 0,
        clock_was_ahead=planned is not None
        and (planned - today.date).days > 1
        and _clock_was_ahead(col, planned, today, answers, last),
    )


def _clock_was_ahead(
    col: Any,
    epoch: _date,
    today: AnkiDay,
    answers: Dict[int, Tuple[int, int]],
    last: int,
) -> bool:
    """Whether an install day in the future came from a clock that was ahead
    then, rather than from one that is behind now.

    JUDGMENT: the student's own answers show which clock is right. Around the
    right date there is study just before today and none just after. A clock set
    back lands where nobody studied (before Anki, or a flat battery's 1970), or
    in the middle of old study, with more of it after "today".
    """
    before = sum(answers.get(last - i, (0, 0))[0] > 0 for i in range(1, CLOCK_DAYS + 1))
    if before < CLOCK_NEEDS_DAYS:
        return False
    days = min((epoch - today.date).days - 1, CLOCK_DAYS)
    after = _select(
        col,
        f"select 1 from revlog where id >= {today.ends * 1000}"
        f" and id < {(today.ends + days * DAY_SECS) * 1000} and ease > 0 limit 1",
    )
    return not after
