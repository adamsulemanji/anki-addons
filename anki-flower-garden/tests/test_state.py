"""The pure engine: every formula and rule of overview §2, §3, §4."""

from datetime import date, timedelta

import pytest

from anki_garden import state as ag

EPOCH = date(2026, 7, 1)


def day(due=30, done=30, **kw):
    kw.setdefault("overdue", 0)
    return ag.DayInput(due=due, done=done, **kw)


def run(*days, **kw):
    engine = ag.DailyEngine(EPOCH, **kw)
    return [engine.step(d) for d in days]


class TestCare:
    def test_nothing_done_is_zero(self):
        assert ag.daily_care(50, 0, 50) == 0.0

    def test_nothing_due_and_nothing_done_is_zero(self):
        assert ag.daily_care(0, 0) == 0.0

    def test_nothing_due_but_studied_is_full(self):
        assert ag.daily_care(0, 3) == 1.0

    def test_partial_day_counts_partially(self):
        assert ag.daily_care(100, 50, 100) == 0.5

    def test_cramming_caps_at_one(self):
        assert ag.daily_care(500, 900) == 1.0

    def test_the_work_can_be_limited(self):
        assert ag.daily_care(1000, 299, 300) < 1.0
        assert ag.daily_care(1000, 300, 300) == 1.0
        assert ag.daily_care(100, 99, 300) == 0.99

    def test_a_small_day_needs_only_what_was_due(self):
        assert ag.daily_care(5, 4) == 0.8
        assert ag.daily_care(5, 5) == 1.0


class TestMercy:
    HISTORY = [200] * 28

    def care(self, done, overdue, prior=HISTORY, **kw):
        today = day(due=1000, done=done, overdue=overdue, **kw)
        return run(today, prior_done=prior)[0].care

    def test_only_when_the_day_opens_a_usual_day_behind(self):
        assert (ag.MERCY_FROM_K, ag.MERCY) == (1.0, 1.5)
        assert self.care(300, 200) == 1.0
        assert self.care(299, 200) < 1.0
        assert self.care(300, 199) == 0.3  # a heavy day: finish it
        assert self.care(999, 199) < 1.0
        assert self.care(1000, 199) == 1.0

    def test_is_decided_once_a_day(self):
        assert self.care(300, 0, mercy=True) == 1.0  # the backlog is cleared
        assert self.care(300, 900, mercy=False) == 0.3  # unsuspended at noon

    def test_not_without_a_usual_day(self):
        assert self.care(30, 900, prior=[200] * 4) == 0.03
        assert self.care(300, 900, prior=[200] * 5) == 1.0

    def test_less_work_than_the_mercy_is_just_that_work(self):
        s = run(day(due=250, done=249, overdue=240), prior_done=self.HISTORY)[0]
        assert s.mercy and s.care == 249 / 250

    def test_an_unobserved_day_has_none(self):
        s = run(ag.DayInput(due=None, done=100), prior_done=self.HISTORY)[0]
        assert not s.mercy and s.care == 0.5


class TestUsualDay:
    @pytest.mark.parametrize(
        "before,usual",
        [
            ([], 20),
            ([3] * 10, 20),
            ([400] * 28, 400),  # no upper limit
            ([100] * 4, 20),  # too few study days to tell
            ([100] * 5, 100),
            ([100, 0, 0, 100, 0, 100, 0, 100, 0, 0, 100], 100),  # idle days do not count
            ([500] * 28 + [100] * 28, 100),  # only the latest 28 study days
            ([200] * 28 + [0] * 92, 200),  # a long break is not forgetting
            ([200] * 28 + [0] * 116, 20),  # four of them within 120 days
            ([200] * 28 + [0] * 115, 200),  # five of them
        ],
    )
    def test_median_of_recent_study_days(self, before, usual):
        assert ag.usual_day(before) == usual

    def test_days_before_the_epoch_size_it_but_grow_nothing(self):
        (without,) = run(day(due=300, done=30))
        (with_history,) = run(day(due=300, done=30), prior_done=[200] * 27)
        assert (without.usual, with_history.usual) == (20, 200)
        assert with_history.care == pytest.approx(30 / 300)
        assert with_history.growth == with_history.care

    def test_today_does_not_move_its_own_target(self):
        for done in (0, 1, 250, 900):
            (s,) = run(day(due=900, done=done), prior_done=[200] * 6)
            assert s.usual == 200

    def test_the_engine_forgets_after_120_days(self):
        states = run(*[day(due=0, done=0)] * 121, prior_done=[200] * 5)
        assert states[115].usual == 200 and states[116].usual == 20

    def test_back_after_a_month_away(self):
        idle = [day(due=1000, done=0)] * 30
        at = lambda done: run(
            *idle, day(due=1000, done=done, overdue=1000 - done), prior_done=[200] * 28
        )[-1]
        assert at(0).k == 5 and at(0).rain
        assert at(150).care == 0.5 and not at(150).rain
        assert at(299).care < 1.0 and at(300).care == 1.0


class TestGrowth:
    def test_adds_up_and_never_goes_down(self):
        states = run(*[day(done=d) for d in (30, 0, 0, 12, 30, 0, 1)])
        growth = [s.growth for s in states]
        assert growth == sorted(growth)
        assert growth[-1] == pytest.approx(sum(s.care for s in states))

    def test_journal_growth_is_a_lower_bound(self):
        (s,) = run(day(done=0, seen_growth=7.5))
        assert s.growth == 7.5


class TestDay:
    def test_a_returning_card_counts_half(self):
        (s,) = run(day(due=1, done=1, returning=1))
        assert s.watered == 0.5
        (s,) = run(day(due=1, done=1))
        assert s.watered == 1.0

    def test_extra_cards_join_both_sides(self):
        (s,) = run(day(due=10, done=10, extra=10))  # only new cards so far
        assert s.watered == 0.5
        (s,) = run(day(due=10, done=20, extra=10))
        assert s.watered == 1.0

    def test_unobserved_day_is_measured_against_the_floor(self):
        prior = [60] * 27
        (s,) = run(ag.DayInput(due=None, done=30), prior_done=prior)
        assert s.due == 60 and s.care == 0.5
        (s,) = run(ag.DayInput(due=None, done=60), prior_done=prior)
        assert s.care == 1.0

    def test_unobserved_day_ignores_extra(self):
        (s,) = run(ag.DayInput(due=None, done=60, extra=50), prior_done=[60] * 27)
        assert s.care == 1.0

    def test_a_day_never_falls_below_what_was_shown(self):
        (s,) = run(day(due=30, done=3, seen_care=0.8))
        assert s.watered == 0.8 and s.growth == 0.8

    def test_streak(self):
        assert [s.streak for s in run(day(), day(), day(done=0), day())] == [1, 2, 0, 1]

    def test_journal_record(self):
        s = run(day(done=0), day(due=30, done=15, overdue=40))[-1]
        assert s.journal_record() == {
            "date": "2026-07-02",
            "due": 30,
            "done": 15,
            "c": 0.5,  # K is over 1, but there is no usual day yet
            "G": 0.5,
            "K": 2.0,
            "rain": False,
            "overcast": False,
            "streak": 1,
            "mercy": False,
        }


class TestOvercast:
    MISSED = dict(due=20, done=9)  # 0.45 of a day

    def sky(self, *plan):
        last = run(*plan)[-1]
        return last.overcast, last.rain

    def test_rule(self):
        assert ag.is_overcast(0.49, 0.49, False)
        assert not ag.is_overcast(0.5, 0.0, False)
        assert not ag.is_overcast(0.0, 0.5, False)
        assert not ag.is_overcast(0.0, 0.0, True)
        assert not ag.is_overcast(None, 0.0, False)

    def test_never_on_install_day(self):
        assert self.sky(day(due=900, done=0)) == (False, False)

    def test_after_a_day_less_than_half_done(self):
        assert self.sky(day(**self.MISSED), day(done=0)) == (True, False)
        assert self.sky(day(due=20, done=10), day(done=0)) == (False, False)
        assert self.sky(day(due=0, done=0), day(done=0)) == (False, False)

    def test_only_yesterday_counts(self):
        assert self.sky(day(done=0), day(), day(done=0)) == (False, False)

    def test_it_clears_at_half_watered(self):
        assert self.sky(day(done=0), day(due=20, done=9)) == (True, False)
        assert self.sky(day(done=0), day(due=20, done=10)) == (False, False)

    def test_rain_wins(self):
        assert self.sky(day(), *[day(done=0)] * 3, day(done=0)) == (False, True)
        assert self.sky(day(done=0), day(done=0, overdue=60)) == (False, True)
        assert self.sky(day(done=0), day(done=0, overdue=59)) == (True, False)

    def test_a_yesterday_without_anki_needs_a_card_that_waited(self):
        quiet = ag.DayInput(due=None)
        assert self.sky(day(), quiet, day(done=0)) == (False, False)
        waiting = day(done=0, overdue=5, waiting_days=1)
        assert self.sky(day(), quiet, waiting) == (True, False)
        done = ag.DayInput(due=None, done=20)  # on the phone
        assert self.sky(day(), done, waiting) == (False, False)

    @pytest.mark.parametrize("seen", ["seen_overcast", "seen_rain"])
    def test_it_stays_while_those_cards_are_cleared(self, seen):
        quiet = ag.DayInput(due=None)
        later = lambda done: self.sky(day(), quiet, day(due=20, done=done, **{seen: True}))
        assert later(5) == (True, False)
        assert later(10) == (False, False)

    def test_a_past_day_has_no_weather(self):
        past = ag.DayInput(due=20)
        assert not run(day(done=0), past, day())[1].overcast


class TestRain:
    def test_rule(self):
        assert ag.is_raining(3.0, 0.0, 0, False)
        assert not ag.is_raining(2.99, 0.0, 2, False)
        assert ag.is_raining(0.0, 0.0, 3, False)
        assert ag.is_raining(9.0, 0.49, 9, False)
        assert not ag.is_raining(9.0, 0.5, 9, False)
        assert not ag.is_raining(9.0, 0.0, 9, True)

    def test_never_on_install_day(self):
        assert not run(day(due=900, done=0, overdue=900))[0].rain

    def test_a_day_or_two_off_is_not_behind(self):
        idle = day(done=0)
        assert not run(day(), idle, day(done=0))[-1].rain
        assert not run(day(), idle, idle, day(done=0))[-1].rain
        assert run(day(), idle, idle, idle, day(done=0))[-1].rain

    def test_until_half_watered(self):
        idle = [day(done=0)] * 3
        assert run(*idle, day(due=20, done=9))[-1].rain
        assert not run(*idle, day(due=20, done=10))[-1].rain

    def test_any_study_starts_the_count_again(self):
        idle = day(done=0)
        assert not run(idle, idle, day(done=1), idle, idle, day(done=0))[-1].rain

    def test_a_day_with_nothing_due_ends_the_run(self):
        idle, free = day(done=0), day(due=0, done=0)
        assert not run(free, free, free, day(done=0))[-1].rain
        assert not run(idle, free, idle, idle, day(done=0))[-1].rain

    def test_backlog_rains_at_three_usual_days(self):
        assert not run(day(), day(done=0, overdue=59))[-1].rain
        assert run(day(), day(done=0, overdue=60))[-1].rain  # F is 20

    def test_unobserved_idle_days_need_a_card_that_waited_that_long(self):
        quiet = [ag.DayInput(due=None)] * 5
        now = lambda **kw: run(day(), *quiet, day(done=0, **kw))[-1].rain
        assert not now()
        assert not now(overdue=5, waiting_days=2)
        assert now(overdue=5, waiting_days=3)

    def test_rain_stays_while_the_oldest_cards_are_cleared(self):
        quiet = [ag.DayInput(due=None)] * 5
        later = lambda done: run(
            day(), *quiet, day(due=20, done=done, seen_rain=True)
        )[-1].rain
        assert later(1) and later(9) and not later(10)

    def test_earlier_rain_alone_does_not_make_rain(self):
        assert not run(day(), day(done=0, seen_rain=True))[-1].rain

    def test_a_past_day_has_no_weather(self):
        s = run(*[day(done=0)] * 4, day(done=0, overdue=None))[-1]
        assert s.rain is False and s.k == 0


class TestCompute:
    def test_replays_every_day(self):
        days = [day(), day(done=0), day(done=15, due=30)]
        states = ag.compute(ag.Snapshot(EPOCH, days))
        assert states == run(*days)
        assert states[-1].date == EPOCH + timedelta(days=2)

    def test_goes_on_from_settled_days(self):
        days = [day(done=n) for n in (30, 25, 0, 40, 30, 30, 12)]
        whole = ag.compute(ag.Snapshot(EPOCH, days))
        snapshot = ag.Snapshot(
            EPOCH, days[4:], prior_done=[30, 25, 0, 40], settled_days=4,
            settled_growth=whole[3].growth, settled_streak=whole[3].streak,
        )
        assert ag.compute(snapshot) == whole[4:]
        assert snapshot.today == whole[-1].date

    def test_growth_floor_applies_today(self):
        state = ag.compute(ag.Snapshot(EPOCH, [day(done=0)], growth_floor=4))[-1]
        assert state.growth == 4

    def test_needs_a_day(self):
        with pytest.raises(ValueError):
            ag.compute(ag.Snapshot(EPOCH, []))


class TestThirst:
    TODAY = EPOCH + timedelta(days=20)

    def before(self, *days, left_some=False, waited=0):
        """days: (due, care) for the latest days up to yesterday; None was never seen."""
        first = self.TODAY - timedelta(days=len(days))
        lines = {first + timedelta(days=i): (*d, 0) for i, d in enumerate(days) if d}
        if waited is not None:
            lines[self.TODAY] = (30, 0.0, waited)
        return ag.thirst_before(lines, self.TODAY, EPOCH, left_some)

    def test_missed_days_add_up_and_study_makes_up_for_three(self):
        assert self.before((30, 1.0), (30, 0.0), (30, 0.0)) == 2.0
        assert self.before(*[(30, 0.0)] * 4, (30, 1.0)) == 1.0
        assert self.before((30, 0.0), (30, 1.0)) == 0.0
        assert self.before(*[(30, 0.0)] * 15) == ag.THIRST_MOST

    def test_less_than_half_a_day_is_not_enough(self):
        assert self.before((30, 0.0), (30, 0.4)) == pytest.approx(1.6)
        assert self.before((30, 0.0), (30, 0.5)) == 0.0

    def test_a_day_that_asked_for_nothing_changes_nothing(self):
        assert self.before((30, 0.0), (0, 0.0), (0, 0.0)) == 1.0

    def test_a_day_nobody_saw_was_missed_only_if_a_card_was_waiting(self):
        assert self.before((30, 1.0), None, None, None, waited=3) == 3.0
        assert self.before((30, 1.0), None, None, None, waited=1) == 1.0
        assert self.before((30, 1.0), None, None, None, waited=0) == 0.0

    def test_without_a_later_line_what_was_left_decides(self):
        assert self.before((30, 1.0), None, None, left_some=True, waited=None) == 2.0
        assert self.before((30, 1.0), None, None, waited=None) == 0.0

    def test_nothing_before_the_garden_counts(self):
        lines = {EPOCH - timedelta(days=i): (30, 0.0, 9) for i in range(1, 9)}
        assert ag.thirst_before(lines, EPOCH, EPOCH) == 0.0


@pytest.mark.parametrize("days", [15, 60, 112, 183, 365])
def test_the_first_flower_is_quick_and_the_last_as_late_as_ever(days):
    step = ag.GARDEN_WEEKS / (days * ag.FULL_SHARE)
    weeks = [ag.quickened(min(16.0, step * n), step) for n in range(days + 1)]
    assert weeks == sorted(weeks) and weeks[0] == 0 and weeks[-1] == 16
    assert weeks[4] >= 2 and (days == 15 or weeks[3] < 2)
    assert ag.quickened(15.9, step) < 16
