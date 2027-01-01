"""The dates between which the garden fills: every rule of overview §2, on fixed
days, so nothing here depends on when it runs."""

from datetime import date, timedelta

import pytest

from anki_garden import term as t
from anki_garden.term import Term


def d(text):
    return date.fromisoformat(text)


@pytest.mark.parametrize("today, end", [
    ("2026-01-04", "2026-04-25"), ("2026-07-01", "2026-10-20"),
    ("2026-12-28", "2027-04-18"),  # over the end of the year
    ("2028-01-01", "2028-04-21"),  # and over a leap day
])
def test_nothing_chosen_is_sixteen_weeks_from_today(today, end):
    term = t.resolve(None, None, d(today))
    assert term == (d(today), d(end)) == t.standard(d(today))
    assert term.days == 112


def test_the_end_that_goes_with_a_chosen_start():
    today = d("2026-09-01")
    for start in ("2026-08-03", "2026-03-02", "2027-01-04"):  # past or future
        assert t.resolve(d(start), None, today) == t.standard(d(start))


def test_a_chosen_end_needs_fourteen_days():
    start, today = d("2026-08-03"), d("2026-09-01")
    for end, used in [
        ("2026-08-17", "2026-08-17"), ("2026-08-16", "2026-11-22"),
        ("2020-01-01", "2026-11-22"), ("2029-01-01", "2029-01-01"),
    ]:
        assert t.resolve(start, d(end), today) == (start, d(used))


def test_settings_change_a_garden_that_has_dates():
    known = Term(d("2026-08-03"), d("2026-12-01"))
    start, end = d("2026-09-07"), d("2026-10-01")
    assert t.follow(known, None, None) == known
    assert t.follow(known, start, None) == (start, known.end)
    assert t.follow(known, None, end) == (known.start, end)
    assert t.follow(known, start, end) == (start, end)
    assert t.follow(known, end, start)== t.standard(end)  # no use: resolved
    late = d("2027-01-04")
    assert t.follow(known, late, None) == t.standard(late)  # overtaken


@pytest.mark.parametrize("days", [15, 28, 112, 138, 400])
def test_the_week_is_the_calendar(days):
    term = Term(d("2026-01-04"), d("2026-01-04") + timedelta(days=days - 1))
    assert term.days == days
    at = lambda n: term.week(term.start + timedelta(days=n))
    assert at(-400) == at(-1) == at(0) == 0
    assert at(days - 1) == at(days) == at(days + 400) == 16
    assert at(days - 2) < 16
    steps = [at(n + 1) - at(n) for n in range(days - 1)]
    assert min(steps) == pytest.approx(max(steps))  # as much every day
