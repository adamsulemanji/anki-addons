"""Anki Flower Garden: persona simulator (overview §9).

Persona scripts drive the real engine through a toy scheduler (a card pool with
growing intervals), one day at a time. The garden week is the calendar's, the
same for everybody; what differs is the condition of the garden: how many days
are gold, how many rain, how long the streaks are. This shows whether those rules
are kind and honest, and it is the fixture for the engine tests.

    uv run --python 3.12 python tools/simulate.py                 the table
    uv run --python 3.12 python tools/simulate.py spotty --days 138   one persona
"""

from __future__ import annotations

import argparse
import copy
import random
import sys
from dataclasses import dataclass, field
from datetime import date as _date
from pathlib import Path
from statistics import mean
from typing import Callable, Dict, List, Optional, Sequence

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from anki_garden import state as ag  # noqa: E402
from anki_garden.term import STANDARD_DAYS  # noqa: E402

EPOCH = _date(2026, 1, 1)
PASS_RATE = 0.9
EASE = 2.5
ALL_DUE = 10_000


# ---------------------------------------------------------------------------
# Personas
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class DayPlan:
    study: bool
    capacity: int = ALL_DUE  # the most due cards that get done
    new_cards: int = 0


Plan = Callable[[int, random.Random], DayPlan]


def persona_consistent(day: int, rng: random.Random) -> DayPlan:
    """Clears everything nearly every day; misses about one day a month."""
    return DayPlan(rng.random() >= 0.04, ALL_DUE, 12)


def persona_human(day: int, rng: random.Random) -> DayPlan:
    """The spec's "faithful, human semester": good weekdays, some of them cut
    short, and a weekend day now and then."""
    if day % 7 >= 5:
        return DayPlan(rng.random() < 0.35, 60, 0)
    cap = 40 if rng.random() < 0.15 else ALL_DUE
    return DayPlan(rng.random() >= 0.06, cap, 15)


def persona_spotty(day: int, rng: random.Random) -> DayPlan:
    """Studies a bit over half the days; clears the queue on each of them."""
    return DayPlan(rng.random() < 0.55, ALL_DUE, 8)


def persona_backlogged(day: int, rng: random.Random) -> DayPlan:
    """Five strong weeks, a three-week collapse, an honest dig-out, steady."""
    if day < 35:
        return DayPlan(rng.random() >= 0.05, ALL_DUE, 20)
    if day < 56:
        return DayPlan(rng.random() < 0.08, 30, 0)
    if day < 84:
        return DayPlan(rng.random() >= 0.1, 120, 0)
    return DayPlan(rng.random() >= 0.05, ALL_DUE, 10)


def persona_high_volume(day: int, rng: random.Random) -> DayPlan:
    """Heavy new-card load, long days, some of which run out of road."""
    cap = ALL_DUE if rng.random() >= 0.15 else 100
    return DayPlan(rng.random() >= 0.02, cap, 35)


def persona_very_high_volume(day: int, rng: random.Random) -> DayPlan:
    """Three to six hundred cards a day once it gets going, six days a week."""
    cap = ALL_DUE if rng.random() >= 0.1 else 250
    return DayPlan(day % 7 != 6 and rng.random() >= 0.03, cap, 70)


def persona_night_owl(day: int, rng: random.Random) -> DayPlan:
    """Faithful but irregular. The late hours themselves change nothing: the
    engine only sees Anki days."""
    return DayPlan(rng.random() >= 0.08, ALL_DUE, 10)


PERSONAS: Dict[str, Plan] = {
    "consistent": persona_consistent,
    "human": persona_human,
    "spotty": persona_spotty,
    "backlogged": persona_backlogged,
    "high-volume": persona_high_volume,
    "very-high-volume": persona_very_high_volume,
    "night-owl": persona_night_owl,
}


# ---------------------------------------------------------------------------
# Toy scheduler
# ---------------------------------------------------------------------------


class CardPool:
    def __init__(self, rng: random.Random) -> None:
        self.rng = rng
        self.interval: List[int] = []
        self.due_day: List[int] = []
        self.pending: List[int] = []  # cards due today or earlier
        self._later: Dict[int, List[int]] = {}

    def _schedule(self, card: int, day: int) -> None:
        self.due_day[card] = day
        self._later.setdefault(day, []).append(card)

    def start_day(self, today: int) -> None:
        self.pending.extend(self._later.pop(today, ()))

    def add_new(self, n: int, today: int) -> int:
        for _ in range(n):
            self.interval.append(1)
            self.due_day.append(0)
            self._schedule(len(self.interval) - 1, today + 1)
        return n

    def overdue(self, today: int) -> int:
        return sum(1 for card in self.pending if self.due_day[card] < today)

    def review(self, capacity: int, today: int) -> int:
        batch, self.pending = self.pending[:capacity], self.pending[capacity:]
        for card in batch:
            passed = self.rng.random() < PASS_RATE
            self.interval[card] = (
                max(1, round(self.interval[card] * EASE)) if passed else 1
            )
            self._schedule(card, today + self.interval[card])
        return len(batch)


# ---------------------------------------------------------------------------
# Running
# ---------------------------------------------------------------------------


@dataclass
class SimResult:
    persona: str
    states: List[ag.DayState] = field(default_factory=list)
    inputs: List[ag.DayInput] = field(default_factory=list)
    rain_at_open: int = 0  # days that open with rain, before any study
    rain_at_close: int = 0  # days still raining when the study ends
    overcast_at_open: int = 0
    overcast_at_close: int = 0
    # Days whose target was less than all of the work, so that gold came before
    # the last card, whether or not the rest was done: with a usual day or more
    # overdue in the morning, and without.
    early_gold_backlog: int = 0
    early_gold_ordinary: int = 0

    @property
    def gold(self) -> int:
        """Days on which everything asked for was done."""
        return sum(s.care >= 1 for s in self.states)

    @property
    def longest_streak(self) -> int:
        return max(s.streak for s in self.states)


def run_persona(
    name: str, days: int = STANDARD_DAYS, seed: int = 0, plan: Optional[Plan] = None
) -> SimResult:
    plan = plan or PERSONAS[name]
    rng = random.Random(f"anki-garden:{name}:{seed}")
    pool = CardPool(random.Random(f"anki-garden:sched:{name}:{seed}"))
    engine = ag.DailyEngine(EPOCH)
    result = SimResult(name)
    for day in range(days):
        pool.start_day(day)
        due = len(pool.pending)
        morning = copy.copy(engine).step(ag.DayInput(due=due, overdue=pool.overdue(day)))
        result.rain_at_open += morning.rain
        result.overcast_at_open += morning.overcast

        today = plan(day, rng)
        reviewed = pool.review(today.capacity, day) if today.study else 0
        new = pool.add_new(today.new_cards, day) if today.study else 0
        inp = ag.DayInput(
            due=due,
            done=reviewed + new,
            extra=new,
            overdue=pool.overdue(day),
            mercy=morning.mercy,
        )
        state = engine.step(inp)
        result.inputs.append(inp)
        result.states.append(state)
        result.rain_at_close += state.rain
        result.overcast_at_close += state.overcast
        target = ag.MERCY * state.usual if state.mercy else due + new
        if state.care >= 1 and due + new > target:
            if morning.k >= 1:
                result.early_gold_backlog += 1
            else:
                result.early_gold_ordinary += 1
    return result


def table(days: int = STANDARD_DAYS, seeds: int = 20) -> str:
    """Averages over ``seeds`` runs of a term of ``days`` days."""
    lines = [
        f"A term of {days} days, mean of {seeds} runs",
        "",
        "persona           care/wk  gold  longest   overcast days          rain days"
        "       gold before last card",
        "                           days   streak   at open  at close   at open  at close"
        "   backlog  ordinary",
    ]
    for name in PERSONAS:
        runs = [run_persona(name, days, seed) for seed in range(seeds)]
        lines.append(
            f"{name:<16}  {mean(r.states[-1].growth for r in runs) * 7 / days:7.2f}"
            f"{mean(r.gold for r in runs):6.1f}"
            f"{mean(r.longest_streak for r in runs):9.1f}"
            f"{mean(r.overcast_at_open for r in runs):10.1f}"
            f"{mean(r.overcast_at_close for r in runs):10.1f}"
            f"{mean(r.rain_at_open for r in runs):10.1f}"
            f"{mean(r.rain_at_close for r in runs):10.1f}"
            f"{mean(r.early_gold_backlog for r in runs):10.1f}"
            f"{mean(r.early_gold_ordinary for r in runs):10.1f}"
        )
    return "\n".join(lines)


def describe(result: SimResult) -> str:
    lines = [f"persona: {result.persona}   days: {len(result.states)}", ""]
    lines.append("week  care  gold days  rain days  streak  due/day  done/day")
    for start in range(0, len(result.states), 7):
        week = result.states[start : start + 7]
        lines.append(
            f"{start // 7 + 1:4d}  {sum(s.care for s in week):4.1f}"
            f"  {sum(s.care >= 1 for s in week):9d}  {sum(s.rain for s in week):9d}"
            f"  {week[-1].streak:6d}"
            f"  {mean(s.due for s in week):7.0f}  {mean(s.done for s in week):8.0f}"
        )
    lines.append("")
    lines.append(
        f"gold: {result.gold} days   longest streak: {result.longest_streak} days"
    )
    lines.append(
        f"overcast at open: {result.overcast_at_open} days   "
        f"still at close: {result.overcast_at_close} days"
    )
    lines.append(
        f"rain at open: {result.rain_at_open} days   "
        f"still at close: {result.rain_at_close} days"
    )
    return "\n".join(lines)


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("persona", nargs="?", choices=sorted(PERSONAS))
    parser.add_argument(
        "--days", type=int, default=STANDARD_DAYS, help="length of the term"
    )
    parser.add_argument("--seed", type=int, default=0)
    args = parser.parse_args(argv)
    if args.persona:
        print(describe(run_persona(args.persona, args.days, args.seed)))
    else:
        print(table(args.days))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
