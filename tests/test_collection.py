"""Real temporary Anki collections: what counts as due and done, end to end.

Answers go through Anki's scheduler. SQL writes only set up what would need time
travel. Skipped when the ``anki`` package is not installed."""

import inspect
import json
import random
import shutil
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta

import pytest

from anki_garden import collect
from anki_garden.collect import AnkiDay, build_snapshot
from anki_garden.state import compute

DAY = 86400


def approx(x):
    return pytest.approx(x, abs=1e-9)


class TestToday:
    def test_waters_card_by_card_and_reaches_one_with_the_last(self, desk):
        desk.review_cards(4)
        levels = [desk.refresh()["watered"]]
        for _ in range(4):
            desk.answer()
            levels.append(desk.refresh()["watered"])
        assert levels == [0, 0.25, 0.5, 0.75, 1.0]
        assert desk.last()["due"] == 4 and desk.last()["done"] == 4

    def test_nothing_due_nothing_done(self, desk):
        desk.new_cards(5)
        s = desk.refresh()
        assert (s["watered"], s["rain"], desk.last()["due"]) == (0, False, 0)

    def test_a_failed_card_counts_half_until_it_is_relearned(self, desk):
        desk.review_cards(1)
        desk.answer(ease=1)
        assert desk.asked() == 1
        assert desk.refresh()["watered"] == 0.5  # above 0, below 1
        desk.answer(ease=1)  # three answers, still one card
        assert desk.refresh()["watered"] == 0.5
        desk.answer()
        assert desk.asked() == 0
        assert desk.refresh()["watered"] == 1.0
        assert (desk.last()["due"], desk.last()["done"]) == (1, 1)

    def test_step_beyond_learn_ahead_is_caught_up_and_gold_holds(self, desk):
        (card, _) = desk.review_cards(2)
        desk.answer(ease=1)
        desk.col.db.execute("update cards set due = due + 3600 where queue = 1")
        desk.answer()
        assert desk.asked() == 0
        assert desk.refresh()["watered"] == 1.0
        desk.col.db.execute("update cards set due = due - 3600 where queue = 1")
        assert desk.asked() == 1  # it came back
        assert desk.refresh()["watered"] == 1.0

    def test_learn_ahead_follows_the_users_setting(self, desk):
        desk.review_cards(1)
        desk.answer(ease=1)
        desk.col.set_config("collapseTime", 60)  # the step is ten minutes
        assert desk.asked() == 0
        assert desk.refresh()["watered"] == 1.0

    def test_new_cards_are_not_due_but_taking_them_on_is_work(self, desk):
        desk.review_cards(5)
        new = desk.new_cards(5)
        desk.refresh()
        assert desk.last()["due"] == 5
        # the new ones come first, every step of them
        desk.col.sched.suspend_cards(
            desk.col.db.list("select id from cards where queue = 2")
        )
        while desk.answer():
            pass
        desk.col.sched.unsuspend_cards(
            desk.col.db.list("select id from cards where queue = -1")
        )
        assert desk.col.db.scalar("select count() from cards where reps > 0 and type != 0") == 10
        assert desk.refresh()["watered"] == 0.5
        assert (desk.last()["due"], desk.last()["done"]) == (5, 5)
        assert new and desk.answer(5) == 5
        assert desk.refresh()["watered"] == 1.0

    def test_new_cards_after_finishing_do_not_take_the_gold_away(self, desk):
        desk.review_cards(3)
        desk.answer(3)
        assert desk.refresh()["watered"] == 1.0
        desk.new_cards(4)
        desk.answer(2, ease=1)
        assert desk.asked() > 0
        assert desk.refresh()["watered"] == 1.0

    def test_only_new_cards_on_day_one(self, desk):
        desk.new_cards(1)
        desk.answer()
        assert desk.refresh()["watered"] == 0.5  # still in learning
        desk.answer()
        assert desk.refresh()["watered"] == 1.0

    def test_undo_does_not_drain_the_garden(self, desk):
        desk.review_cards(2)
        desk.answer()
        assert desk.refresh()["watered"] == 0.5
        desk.col.undo()
        assert desk.refresh()["watered"] == 0.5


class TestWorkTakenAway:
    def test_sibling_burying(self, desk):
        desk.review_cards(3, notetype="Basic (and reversed card)")
        conf = desk.col.decks.config_dict_for_deck_id(1)
        conf["rev"]["bury"] = True
        desk.col.decks.update_config(conf)
        desk.refresh()
        assert desk.last()["due"] == 6
        seen = []
        while desk.answer():
            seen.append(desk.refresh()["watered"])
        assert len(seen) == 3 and seen[-1] == 1.0 and seen == sorted(seen)

    def test_suspending_and_burying_the_rest(self, desk):
        cards = desk.review_cards(6)
        desk.answer(2)
        assert desk.refresh()["watered"] == approx(2 / 6)
        left = desk.col.db.list(
            "select id from cards where queue = 2 and due <= ?", desk.col.sched.today
        )
        desk.col.sched.suspend_cards(left[:2])
        desk.col.sched.bury_cards(left[2:])
        assert len(cards) == 6 and desk.asked() == 0
        assert desk.refresh()["watered"] == 1.0

    def test_suspending_everything_without_an_answer_waters_nothing(self, desk):
        desk.col.sched.suspend_cards(desk.review_cards(3))
        assert desk.refresh()["watered"] == 0.0

    def test_suspended_and_buried_cards_are_neither_due_nor_overdue(self, desk):
        a = desk.review_cards(3, due_in=-5)
        b = desk.review_cards(3, due_in=-5)
        desk.review_cards(1)
        desk.col.sched.suspend_cards(a)
        desk.col.sched.bury_cards(b)
        desk.refresh()
        assert desk.last()["due"] == 1 and desk.last()["K"] == 0

    def test_manual_changes_are_not_answers(self, desk):
        a, b, _ = desk.review_cards(3)
        desk.col.sched.set_due_date([a], "0")
        desk.col.sched.schedule_cards_as_new([b])
        assert desk.col.db.scalar("select count() from revlog") == 2
        assert desk.refresh()["watered"] == 0.0
        assert desk.last()["done"] == 0


class TestDailyLimits:
    def test_fifty_a_day_with_three_hundred_due(self, desk):
        """Caught up when Anki's own counts say so; K still sees the whole
        backlog. The usual day is above 50, so it plays no part."""
        cards = desk.review_cards(300, due_in=-2)
        for ago in range(1, 28):
            desk.log(cards[:80], days_ago=ago)
        desk.limit(1, 50)
        s = desk.refresh()
        assert desk.asked() == 50
        assert desk.last()["due"] == 50
        assert desk.last()["K"] == approx(300 / 80)
        assert s["watered"] == 0
        desk.answer(49)
        assert desk.refresh()["watered"] == approx(49 / 50)
        desk.answer()
        assert desk.asked() == 0 and desk.answer() == 0
        assert desk.refresh()["watered"] == 1.0
        assert desk.last()["K"] == approx(250 / 80)

    def test_the_same_without_any_history(self, desk):
        """No usual day yet, so no mercy: the limit has to be finished."""
        desk.review_cards(300, due_in=-2)
        desk.limit(1, 50)
        desk.answer(49)
        assert desk.refresh()["watered"] == approx(49 / 50)
        desk.answer()
        assert desk.refresh()["watered"] == 1.0

    def test_the_target_holds_while_the_backlog_shrinks(self, desk):
        """Usual day 20, 40 overdue: 30 cards, although K falls below 1 on the
        way. The next morning is an ordinary day and must be finished."""
        cards = desk.review_cards(40, due_in=-2)
        for ago in range(1, 11):
            desk.log(cards[:20], days_ago=ago)
        desk.refresh()
        assert (desk.last()["K"], desk.last()["mercy"]) == (2, True)
        desk.answer(25)
        assert desk.refresh()["watered"] == approx(25 / 30)
        assert desk.last()["K"] == 0.75
        desk.answer(5)
        assert desk.refresh()["watered"] == 1.0
        assert desk.asked() == 10
        desk.travel(1)
        desk.review_cards(40)
        desk.refresh()
        assert (desk.last()["K"], desk.last()["mercy"]) == (0.5, False)
        desk.answer(40)
        assert desk.refresh()["watered"] == approx(40 / 50)
        desk.answer(10)
        assert desk.refresh()["watered"] == 1.0
        assert desk.last()["G"] == 2  # yesterday kept its own target

    def test_late_answers_on_a_mercy_day_keep_its_target(self, desk):
        cards = desk.review_cards(60, due_in=-2)
        for ago in range(1, 11):
            desk.log(cards[:20], days_ago=ago)
        desk.answer(6)
        desk.refresh()
        assert desk.last()["c"] == approx(6 / 30)
        desk.travel(1)
        answered = set(desk.col.db.list(
            "select cid from revlog where id > ?",
            (desk.col.sched.day_cutoff - 2 * DAY) * 1000,
        ))
        rest = [c for c in cards if c not in answered]
        desk.log(rest[:9], days_ago=1, at_hours=23.9)
        desk.refresh()
        assert desk.last()["G"] == approx(15 / 30)

    @pytest.mark.parametrize("limit,target", [(9999, 300), (200, 200)])
    def test_back_after_a_month_away(self, desk, limit, target):
        """1,000 overdue, usual day 200: a day and a half of work, or Anki's own
        daily limit if that is less."""
        cards = desk.review_cards(1000, due_in=-20)
        for ago in range(31, 59):
            desk.log(cards[:200], days_ago=ago)
        desk.limit(1, limit)
        s = desk.refresh()
        assert desk.last()["K"] == approx(5)
        assert (s["watered"], s["rain"]) == (0, False)  # install day
        desk.answer(target - 1)
        assert desk.refresh()["watered"] == approx((target - 1) / target)
        desk.answer()
        assert desk.refresh()["watered"] == 1.0
        assert desk.asked() == min(1000, limit) - target

    def test_an_ordinary_heavy_day_must_be_finished(self, desk):
        cards = desk.review_cards(130)
        for ago in range(1, 11):
            desk.log(cards[:100], days_ago=ago)
        desk.answer(129)
        assert desk.refresh()["watered"] == approx(129 / 130)
        desk.answer()
        assert desk.refresh()["watered"] == 1.0

    def test_a_parent_decks_limit(self, desk):
        parent = desk.col.decks.id("Languages")
        desk.review_cards(10, deck=desk.col.decks.id("Languages::A"))
        desk.review_cards(10, deck=desk.col.decks.id("Languages::B"))
        desk.limit(parent, 6)
        desk.col.decks.select(parent)
        desk.refresh()
        assert desk.last()["due"] == 6
        assert desk.answer(20) == 6
        assert desk.refresh()["watered"] == 1.0

    @pytest.mark.parametrize("broken", ["raises", "missing"])
    def test_without_the_deck_tree_the_count_ignores_limits(
        self, desk, monkeypatch, broken
    ):
        desk.review_cards(12)
        desk.limit(1, 5)
        cls = type(desk.col.sched)
        owner = next(c for c in cls.__mro__ if "deck_due_tree" in c.__dict__)
        if broken == "missing":
            monkeypatch.delattr(owner, "deck_due_tree")
        else:
            def fail(self, top_deck_id=None):
                raise RuntimeError("changed")

            monkeypatch.setattr(owner, "deck_due_tree", fail)
        desk.refresh()
        assert desk.last()["due"] == 12
        desk.answer(5)
        assert desk.refresh()["watered"] == approx(5 / 12)

    def test_the_fallback_agrees_with_anki_when_there_is_no_limit(
        self, desk, monkeypatch
    ):
        desk.review_cards(4, due_in=-1)
        desk.review_cards(4)
        desk.review_cards(4, due_in=1)
        desk.new_cards(4)
        desk.answer(3, ease=1)
        seen = []
        monkeypatch.setattr(
            collect, "_asked_now", lambda col, due: seen.append(due) or due
        )
        desk.refresh()
        assert seen == [desk.asked()] and seen[0] > 0


class TestFilteredDecks:
    def build(self, desk, reschedule=True):
        fd = desk.col.sched.get_or_create_filtered_deck(0)
        fd.config.reschedule = reschedule
        fd.config.search_terms[0].search = "is:review"
        fd.config.search_terms[0].limit = 100
        out = desk.col.sched.add_or_update_filtered_deck(fd)
        desk.col.decks.select(out.id)

    def test_studying_ahead_is_work_and_not_a_backlog(self, desk):
        desk.review_cards(3, due_in=5)
        desk.refresh()
        assert desk.last()["due"] == 0
        self.build(desk)
        desk.refresh()
        assert desk.last()["K"] == 0  # their due column is about -100000 now
        assert desk.last()["due"] == 3
        desk.answer(3)
        assert desk.refresh()["watered"] == 1.0
        assert desk.last()["done"] == 3

    def test_overdue_cards_in_a_filtered_deck_stay_overdue(self, desk):
        desk.review_cards(30, due_in=-4)
        self.build(desk)
        desk.refresh()
        assert desk.last()["K"] == approx(30 / 20)

    def test_preview_leaves_the_real_review_asked(self, desk):
        desk.review_cards(2)
        self.build(desk, reschedule=False)
        desk.answer(2)
        if desk.asked() == 0:
            pytest.skip("this Anki keeps previewed cards for later")  # < 23.12
        assert desk.asked() == 2  # back home, still due
        assert desk.refresh()["watered"] == 0.5
        desk.col.decks.select(1)
        desk.answer(2)
        assert desk.refresh()["watered"] == 1.0


def fsrs(desk, retention=0.9, reschedule=False, optimise=False):
    """Save the deck options with FSRS on, as the options screen does."""
    backend = desk.col._backend
    accepted = inspect.signature(backend.update_deck_configs).parameters
    if "fsrs" not in accepted:
        pytest.skip("this Anki has no FSRS")
    now = backend.get_deck_configs_for_update(1)
    config = now.all_config[0].config
    config.config.desired_retention = retention
    values = dict(
        target_deck_id=1, configs=[config], removed_config_ids=[],
        mode=2 if optimise else 0, apply_to_children=False,
        card_state_customizer="", limits=now.current_deck.limits,
        new_cards_ignore_review_limit=False, apply_all_parent_limits=False,
        fsrs=True, fsrs_reschedule=reschedule, fsrs_health_check=False,
    )
    if (reschedule and "fsrs_reschedule" not in accepted) or (optimise and "mode" not in accepted):
        pytest.skip("this Anki cannot do that with the deck options")  # < 23.12
    backend.update_deck_configs(**{k: v for k, v in values.items() if k in accepted})


def filtered(desk, search="is:review", reschedule=True):
    deck = desk.col.sched.get_or_create_filtered_deck(0)
    deck.config.reschedule = reschedule
    deck.config.search_terms[0].search = search
    deck.config.search_terms[0].limit = 1000
    return desk.col.sched.add_or_update_filtered_deck(deck).id


def notes_of(desk, cards):
    return [desk.col.get_card(c).nid for c in cards]


class Shape:
    """300 review cards, 30 of them due today, and ten days of 40 cards each."""

    def __init__(self, desk):
        self.desk, self.col, self.sched = desk, desk.col, desk.col.sched
        self.later = desk.review_cards(270, due_in=5)
        self.due = desk.review_cards(30)
        for ago in range(1, 11):
            desk.log(self.later[:40], days_ago=ago)
        desk.limit(1, 9999)
        self.history = [0] * 110 + [40] * 10
        desk.refresh()

    def split(self):
        """(due cards answered today, due cards left)"""
        done = set(self.col.db.list(
            "select cid from revlog where id > ? and ease > 0",
            (self.sched.day_cutoff - DAY) * 1000,
        ))
        return [c for c in self.due if c in done], [c for c in self.due if c not in done]

    def numbers(self):
        """answered, asked, F, watered: the terms of overview §2, measured
        afresh, without what the journal remembers of the day."""
        snapshot = build_snapshot(self.col, None, [])
        state = compute(snapshot)[-1]
        assert list(snapshot.prior_done) == self.history
        today = snapshot.days[-1]
        return today.done, today.due + today.extra, state.usual, state.watered


    def next_day(self, done):
        """Once today is history, it counts for F as it did for today."""
        self.desk.travel(1)
        self.desk.refresh()
        self.col, self.sched = self.desk.col, self.desk.col.sched
        self.history = self.history[1:] + [done]
        assert self.numbers()[0] == 0 and self.numbers()[2] == 40


def _empty_filtered(s, **kw):
    s.sched.empty_filtered_deck(filtered(s.desk, **kw))


# Things people do to a collection that are not study. After ten of the thirty
# due cards: what is asked today, and what that makes of the watering.
CHORES = {
    "nothing": (lambda s: None, 30, 10 / 30),
    "200 cards set due today": (lambda s: s.sched.set_due_date(s.later[:200], "0"), 230, 10 / 230),
    "200 cards postponed": (lambda s: s.sched.set_due_date(s.later[:200], "30-60!"), 30, 10 / 30),
    "200 cards forgotten": (lambda s: s.sched.schedule_cards_as_new(s.later[:200]), 30, 10 / 30),
    "answered cards set due again": (lambda s: s.sched.set_due_date(s.split()[0], "0") if s.split()[0] else None, 30, 5 / 30),
    "answered cards forgotten": (lambda s: s.sched.schedule_cards_as_new(s.split()[0]), 30, 10 / 30),
    "answered cards deleted": (lambda s: s.col.remove_notes(notes_of(s.desk, s.split()[0])), 30, 10 / 30),
    "other cards deleted": (lambda s: s.col.remove_notes(notes_of(s.desk, s.later[100:])), 30, 10 / 30),
    # it pulls in all 300, the ten answered ones too: they are asked for again
    "filtered deck built": (lambda s: filtered(s.desk), 300, 5 / 300),
    "filtered deck built and emptied": (_empty_filtered, 30, 10 / 30),
    "preview deck built and emptied": (lambda s: _empty_filtered(s, reschedule=False), 30, 10 / 30),
    "most of the deck suspended": (lambda s: s.sched.suspend_cards(s.later), 30, 10 / 30),
    "suspended and back": (lambda s: (s.sched.suspend_cards(s.due), s.sched.unsuspend_cards(s.due)), 30, 10 / 30),
    "buried and back": (lambda s: (s.sched.bury_cards(s.due), s.sched.unbury_deck(1)), 30, 10 / 30),
    # With part of the work done, taking the rest away leaves nothing to ask.
    "the rest postponed": (lambda s: s.sched.set_due_date(s.split()[1], "3"), 10, 1),
    "the rest forgotten": (lambda s: s.sched.schedule_cards_as_new(s.split()[1]), 10, 1),
    "the rest suspended": (lambda s: s.sched.suspend_cards(s.split()[1]), 10, 1),
    "the rest buried": (lambda s: s.sched.bury_cards(s.split()[1]), 10, 1),
    "the rest deleted": (lambda s: s.col.remove_notes(notes_of(s.desk, s.split()[1])), 10, 1),
}


class TestChoresAreNotStudy:
    @pytest.fixture
    def shape(self, desk):
        return Shape(desk)

    def unanswered_rows(self, s, since):
        """Every row a chore writes says that no button was pressed."""
        rows = s.col.db.all("select type, ease from revlog where id > ?", since)
        assert all(ease == 0 and kind in (4, 5) for kind, ease in rows)
        return len(rows)

    @pytest.mark.parametrize("chore", CHORES)
    def test_before_any_study(self, shape, chore):
        since = shape.col.db.scalar("select max(id) from revlog")
        CHORES[chore][0](shape)
        self.unanswered_rows(shape, since)
        answered, asked, usual, watered = shape.numbers()
        assert (answered, usual, watered) == (0, 40, 0)
        assert asked == shape.desk.asked()
        assert shape.desk.refresh()["watered"] == 0
        shape.next_day(done=0)
        assert shape.desk.last()["G"] == 0

    @pytest.mark.parametrize("chore", CHORES)
    def test_part_way_through_the_day(self, shape, chore):
        do, asked, watered = CHORES[chore]
        shape.desk.answer(10)
        assert shape.desk.refresh()["watered"] == approx(10 / 30)
        since = shape.col.db.scalar("select max(id) from revlog")
        do(shape)
        self.unanswered_rows(shape, since)
        assert shape.numbers() == (10, asked, 40, approx(watered))
        assert shape.desk.refresh()["watered"] == approx(max(10 / 30, watered))
        shape.next_day(done=10)

    @pytest.mark.parametrize("how", ["enable", "reschedule", "optimise"])
    @pytest.mark.parametrize("answers", [0, 10])
    def test_fsrs(self, shape, how, answers):
        fsrs(shape.desk)
        shape.desk.answer(answers)
        shown = shape.desk.refresh()["watered"]
        since = shape.col.db.scalar("select max(id) from revlog")
        if how == "enable":
            fsrs(shape.desk, retention=0.8)
        else:
            fsrs(shape.desk, 0.8, reschedule=True, optimise=how == "optimise")
        rows = self.unanswered_rows(shape, since)
        assert (rows > 30) == (how != "enable")
        answered, asked, usual, watered = shape.numbers()
        assert (answered, usual) == (answers, 40)
        returning = build_snapshot(shape.col, None, []).days[-1].returning
        assert asked == answers + shape.desk.asked() - returning
        assert watered == approx((answers - returning / 2) / asked if answers else 0)
        assert shape.desk.refresh()["watered"] == approx(max(shown, watered))

    def test_undo_takes_the_answer_back(self, shape):
        shape.desk.answer(10)
        shape.desk.refresh()
        shape.col.undo()
        assert shape.numbers() == (9, 30, 40, approx(9 / 30))
        assert shape.desk.refresh()["watered"] == approx(10 / 30)  # never falls
        shape.next_day(done=9)

    def test_one_card_answered_many_times_is_one_card(self, shape):
        shape.sched.suspend_cards(shape.due[1:])
        for _ in range(4):
            shape.desk.answer(ease=1)
        assert shape.col.db.scalar("select count() from revlog where ease = 1") == 4
        assert shape.numbers() == (1, 1, 40, 0.5)
        shape.desk.answer()
        assert shape.numbers() == (1, 1, 40, 1)

    def test_siblings_buried_by_an_answer(self, desk):
        cards = desk.review_cards(10, notetype="Basic (and reversed card)")
        conf = desk.col.decks.config_dict_for_deck_id(1)
        conf["rev"]["bury"] = True
        desk.col.decks.update_config(conf)
        desk.answer(1)
        assert desk.col.db.scalar("select count() from cards where queue = -2") == 1
        snapshot = build_snapshot(desk.col, None, [])
        today, state = snapshot.days[-1], compute(snapshot)[-1]
        assert len(cards) == 20
        assert (today.done, today.due + today.extra, state.usual) == (1, 19, 20)
        assert state.watered == approx(1 / 19)

    @pytest.mark.parametrize("reschedule", [True, False])
    def test_cramming_is_study(self, shape, reschedule):
        """Overview §2: crammed cards join both sides once answered. A button
        was pressed, whether or not the deck reschedules."""
        shape.sched.suspend_cards(shape.due)
        shape.col.decks.select(filtered(shape.desk, "-is:suspended is:review", reschedule))
        shape.desk.answer(5, ease=4)
        kinds = shape.col.db.list(
            "select distinct type from revlog where id > ?",
            (shape.sched.day_cutoff - DAY) * 1000,
        )
        assert kinds == [3]
        assert shape.numbers()[0] == 5
        shape.sched.empty_filtered_deck(shape.col.decks.selected())
        assert shape.numbers() == (5, 5, 40, 1)
        assert build_snapshot(shape.col, None, []).days[-1].due == 0

    def test_a_large_deck_that_is_mostly_suspended(self, desk):
        cards = desk.review_cards(1500, due_in=-30)
        desk.limit(1, 9999)
        desk.col.sched.suspend_cards(cards[10:])
        desk.refresh()
        assert (desk.last()["due"], desk.last()["K"]) == (10, 0.5)
        desk.answer(10)
        assert desk.refresh()["watered"] == 1
        desk.col.sched.unsuspend_cards(cards[10:210])  # the next lecture
        assert desk.refresh()["watered"] == 1
        assert (desk.last()["due"], desk.last()["done"]) == (210, 10)

    @pytest.mark.parametrize("progress,answered", [(False, 0), (True, 7)])
    def test_importing_a_shared_deck(self, desk, tmp_path_factory, progress, answered):
        """Only "import any learning progress" brings answers along. They look
        exactly like the student's own, so they count."""
        collection = pytest.importorskip("anki.collection")
        if not hasattr(collection, "ImportAnkiPackageOptions"):
            pytest.skip("this Anki imports packages another way")
        author = type(desk)(tmp_path_factory.mktemp("author"))
        cards = author.review_cards(7)
        author.log(cards, days_ago=0, at_hours=0.001)
        package = str(author.folder / "shared.apkg")
        author.col.export_anki_package(
            out_path=package,
            options=collection.ExportAnkiPackageOptions(
                with_scheduling=True, with_media=False, legacy=False
            ),
            limit=collection.DeckIdLimit(1),
        )
        author.col.close()
        desk.col.import_anki_package(collection.ImportAnkiPackageRequest(
            package_path=package,
            options=collection.ImportAnkiPackageOptions(with_scheduling=progress),
        ))
        assert desk.col.card_count() == 7
        assert build_snapshot(desk.col, None, []).days[-1].done == answered


    def test_grade_now_counts(self, shape):
        """Browser > Grade Now cannot be told from study (see collect.py)."""
        if not hasattr(shape.col._backend, "grade_now"):
            pytest.skip("this Anki has no Grade Now")
        shape.col._backend.grade_now(card_ids=shape.later[:10], rating=2)
        assert shape.col.db.list("select time from revlog order by id desc limit 10") == [0] * 10
        assert shape.numbers() == (10, 40, 40, approx(10 / 40))


class TestSettledDays:
    def days(self, desk, n):
        """n days: ten of twenty due cards, and five more synced next morning."""
        cards = desk.review_cards(20)
        for _ in range(n):
            desk.log(cards[:10], days_ago=0)
            desk.refresh()
            desk.travel(1)
            desk.log(cards[10:15], days_ago=1, at_hours=7)
        return cards

    def full(self, desk, monkeypatch):
        """Growth by a recount of every day."""
        with monkeypatch.context() as m:
            m.setattr(collect, "RECOUNT_DAYS", 10**5)
            store = desk.service._store
            lines = [{**r, "c": 0, "G": 0} for r in store.read_journal()]
            epoch = collect.iso_date(store.load().epoch)
            return compute(build_snapshot(desk.col, epoch, lines))[-1]

    def test_the_same_as_counting_every_day(self, desk, monkeypatch):
        self.days(desk, collect.RECOUNT_DAYS + 12)
        desk.refresh()
        snapshot = build_snapshot(
            desk.col, collect.iso_date(desk.service._store.load().epoch),
            desk.service._store.read_journal(),
        )
        assert snapshot.settled_days == 13
        assert len(snapshot.days) == collect.RECOUNT_DAYS
        whole, last = self.full(desk, monkeypatch), desk.last()
        assert last["G"] == approx(whole.growth) and last["G"] > 30
        assert (last["streak"], last["K"], last["mercy"]) == (whole.streak, whole.k, whole.mercy)

    @pytest.mark.parametrize("ago,gain", [(1, 0.25), (29, 0.25), (45, 0)])
    def test_how_late_an_answer_can_come(self, desk, ago, gain):
        cards = self.days(desk, 50)
        desk.refresh()
        before = desk.last()["G"]
        desk.log(cards[15:], days_ago=ago, at_hours=8)
        desk.refresh()
        assert desk.last()["G"] == approx(before + gain)

    def test_a_long_time_away_from_this_computer_all_counts(self, desk):
        cards = self.days(desk, 3)
        desk.refresh()
        before = desk.last()["G"]
        desk.travel(80)
        for ago in range(1, 80):
            desk.log(cards, days_ago=ago)
        desk.refresh()
        assert desk.last()["G"] == approx(before + 79)


class TestWrongClock:
    def ahead(self, desk, days):
        """Move the garden, but not the collection, into the future: it was
        installed while the computer's clock was that far ahead."""
        store = desk.service._store
        on = lambda d: (date.fromisoformat(d) + timedelta(days=days)).isoformat()
        g = store.load()
        g.epoch, g.day, g.day_ends = on(g.epoch), on(g.day), g.day_ends + days * DAY
        store.save(g)
        lines = [{**r, "date": on(r["date"])} for r in store.read_journal()]
        store.journal_path.write_text(
            "".join(json.dumps(r) + "\n" for r in lines), "utf-8"
        )
        return g.epoch

    def test_installed_with_the_clock_ahead(self, desk):
        cards = desk.review_cards(20)
        for ago in (2, 5, 9):
            desk.log(cards, days_ago=ago)
        desk.answer(20)
        desk.refresh()
        desk.col.db.execute(  # the answers of that day are in the future too
            "update revlog set id = id + ? where id > ?",
            200 * DAY * 1000, (desk.col.sched.day_cutoff - DAY) * 1000,
        )
        self.ahead(desk, 200)
        points = []
        for _ in range(4):
            desk.review_cards(5)
            desk.answer(5)
            points.append(desk.points())
            desk.travel(1)
        assert points == approx([1, 2, 3, 4])

    def test_a_new_student_waits_three_study_days(self, desk):
        desk.review_cards(5)
        desk.refresh()
        self.ahead(desk, 200)
        for study_days in range(5):
            desk.review_cards(5)
            desk.answer(5)
            desk.refresh()
            left = date.fromisoformat(desk.service._store.load().epoch) - date.today()
            assert (left.days > 100) == (study_days < 3)
            desk.travel(1)

    @pytest.mark.parametrize("study", ["none", "on both sides"])
    def test_a_clock_that_is_behind_now_changes_nothing(self, desk, study):
        cards = desk.review_cards(20)
        desk.refresh()
        epoch = self.ahead(desk, 200)  # as seen from a clock set back 200 days
        lines = desk.service._store.read_journal()
        if study == "on both sides":
            for ago in (-3, -2, -1, 1, 2, 3, 4):
                desk.log(cards, days_ago=ago)
        desk.refresh()
        assert desk.service._store.load().epoch == epoch
        assert desk.service._store.read_journal() == lines

    @pytest.mark.parametrize("zones", [
        ("Pacific/Auckland", "Pacific/Honolulu"),
        ("Asia/Tokyo", "America/Los_Angeles"),
    ])
    def test_flying_west_after_installing_keeps_the_garden(self, desk, local_time, zones):
        """At most one date back: install day moves with it."""
        local_time(zones[0])
        desk.reopen()
        cards = desk.review_cards(20)
        for ago in (2, 3, 4):
            desk.log(cards, days_ago=ago)
        desk.answer(20)
        points = desk.points()
        installed = date.fromisoformat(desk.service._store.load().epoch)
        local_time(zones[1])
        desk.reopen()
        assert desk.points() == points
        moved = installed - date.fromisoformat(desk.service._store.load().epoch)
        assert moved.days in (0, 1)


JUNK = [
    None, True, -1, 10**400, -(10**400), 1e300, float("nan"), float("inf"), "", "x",
    "0001-01-01", "9999-12-31", "1970-01-01", "20260701", [], {}, [[]], {"from": 1},
    {"from": 10**400, "to": "x", "since": 10**400}, "\ud800",
]


def test_no_garbage_in_the_garden_files_raises(desk):
    """Any content is a garden or a fresh one, for every call the UI makes."""
    rng = random.Random(7)
    desk.answer(len(desk.review_cards(5)))
    desk.refresh()
    desk.travel(1)
    desk.refresh()
    store = desk.service._store
    state, journal = store.state_path.read_bytes(), store.journal_path.read_bytes()

    def broken(raw):
        kind = rng.randrange(6)
        if kind == 0:
            return raw[: rng.randrange(len(raw))]
        if kind == 1:
            i = rng.randrange(len(raw))
            return raw[:i] + bytes(rng.randrange(256) for _ in range(9)) + raw[i:]
        if kind == 2:
            return rng.choice([b"", b"\x00" * 50, b"[" * 100_000, b'{"a":' * 100_000,
                               b"null", b"[]", b"7", b"\xff\xfe{", b"1" * 5000])
        lines = []
        for line in raw.splitlines() if raw is journal else [raw]:
            data = json.loads(line)
            for key in rng.sample(sorted(data), rng.randint(1, 4)):
                data[key] = rng.choice(JUNK)
            lines.append(json.dumps(data).encode())
        return b"\n".join(lines) + b"\n"

    for _ in range(400):
        store.garden_dir.mkdir(exist_ok=True)
        store.state_path.write_bytes(broken(state) if rng.random() < 0.7 else state)
        store.journal_path.write_bytes(broken(journal) if rng.random() < 0.7 else journal)
        calls = [
            desk.service.cached_state,
            desk.refresh,
            lambda: desk.service.beat_started(rng.choice(JUNK), 1.0, 3),
            lambda: desk.service.window_seen(1.0, rng.choice(JUNK)),
            desk.service.new_garden,
        ]
        rng.shuffle(calls)
        for call in calls:
            shown = call()
            if shown:
                assert 0 <= shown["watered"] <= 1 and 0 <= shown["week"] <= 16
                json.dumps(shown, allow_nan=False)
        assert desk.service.file_error is None
        shutil.rmtree(store.garden_dir)


class TestPhone:
    def test_reviews_synced_from_earlier_today_count(self, desk):
        cards = desk.review_cards(4)
        desk.refresh()
        desk.log(cards[:2], days_ago=0, at_hours=0.001)
        desk.col.db.executemany(
            "update cards set due = due + 10 where id = ?", [(c,) for c in cards[:2]]
        )
        s = desk.refresh()
        assert s["watered"] == 0.5
        assert s["event"] == {"from": 0.0, "to": 0.5, "since": None}

    def test_the_rest_of_an_observed_day_counts_when_it_syncs(self, desk):
        cards = desk.review_cards(10)
        desk.answer(4)
        assert desk.points() == approx(0.4)
        desk.travel(1)
        answered = set(desk.col.db.list("select cid from revlog"))
        desk.log([c for c in cards if c not in answered], days_ago=1, at_hours=23)
        assert desk.points() == approx(1)

    def test_new_cards_on_the_phone_do_not_stand_in_for_reviews(self, desk):
        desk.review_cards(10)
        new = desk.new_cards(10)
        desk.refresh()  # ten reviews waiting
        desk.travel(1)
        desk.log(new, days_ago=1)
        desk.col.db.execute("update revlog set type = 0, lastIvl = 0")
        assert desk.points() == approx(0.5)

    def test_a_day_never_observed_is_measured_against_a_usual_day(self, desk):
        cards = desk.review_cards(60, due_in=30)
        for ago in range(2, 27):
            desk.log(cards, days_ago=ago)
        desk.refresh()  # install day
        desk.travel(2)
        desk.log(cards[:30], days_ago=1)
        assert desk.points() == approx(0.5)  # 30 of F = 60

    def test_an_unobserved_idle_day_with_nothing_due_brings_no_rain(self, desk):
        desk.review_cards(3, due_in=30)
        desk.refresh()
        desk.travel(2)
        assert desk.refresh()["rain"] is False

    def test_a_day_or_two_away_brings_no_rain(self, desk):
        desk.review_cards(4, due_in=1)
        desk.refresh()
        desk.travel(3)  # two idle days
        assert desk.refresh()["rain"] is False

    def test_three_unobserved_idle_days_with_work_bring_rain(self, desk):
        desk.review_cards(1, due_in=1)
        desk.review_cards(3, due_in=4)
        desk.refresh()
        desk.travel(4)
        assert desk.refresh()["rain"] is True
        desk.col.db.execute("update cards set due = due + 9 where due < ?",
                            desk.col.sched.today)  # the old card goes first
        desk.answer()
        assert desk.refresh()["watered"] < 0.5
        assert desk.last()["rain"] is True
        desk.answer()
        assert desk.refresh()["rain"] is False

    def test_a_long_absence_with_work_only_since_yesterday(self, desk):
        desk.review_cards(4, due_in=8)
        desk.refresh()
        desk.travel(9)
        assert desk.refresh()["rain"] is False

    def test_waiting_time_uses_the_real_due_day_in_a_filtered_deck(self, desk):
        desk.review_cards(2, due_in=-4)
        fd = desk.col.sched.get_or_create_filtered_deck(0)
        fd.config.search_terms[0].search = "is:review"
        desk.col.sched.add_or_update_filtered_deck(fd)
        today = build_snapshot(desk.col, None, []).days[-1]
        assert (today.overdue, today.waiting_days) == (2, 4)


class TestDays:
    def test_rollover_while_anki_is_open(self, desk):
        desk.review_cards(2)
        desk.review_cards(3, due_in=1)
        desk.answer(2)
        s = desk.refresh()
        first = s["day"]
        assert (s["watered"], desk.last()["G"]) == (1.0, 1)
        desk.travel(1)
        s = desk.refresh()
        assert s["day"] == first  # the garden moved back one day with everything
        assert (s["watered"], s["event"], desk.last()["G"]) == (0.0, None, 1)
        assert desk.last()["due"] == 3
        assert len(desk.service._store.read_journal()) == 2
        desk.answer(3)
        assert desk.points() == 2

    def test_one_journal_line_per_day_however_often_it_refreshes(self, desk):
        desk.review_cards(5)
        for _ in range(5):
            desk.answer()
            desk.refresh()
        assert len(desk.service._store.read_journal()) == 1

    def test_the_past_is_never_replayed(self, desk):
        cards = desk.review_cards(50, due_in=20)
        for ago in range(1, 60):
            desk.log(cards, days_ago=ago)
        assert desk.points() == 0

    def test_history_sizes_install_day(self, desk):
        cards = desk.review_cards(100)
        for ago in range(1, 28):
            desk.log(cards, days_ago=ago)
        desk.answer(20)
        assert desk.refresh()["watered"] == approx(0.2)

    def test_a_new_user_has_no_usual_day_yet(self, desk):
        cards = desk.review_cards(300, due_in=-2)
        for ago in (1, 2, 3, 4):
            desk.log(cards[:100], days_ago=ago)
        desk.answer(15)
        # everything Anki asks for: its default limit is 200 reviews a day
        assert desk.refresh()["watered"] == approx(15 / 200)
        desk.log(cards[:100], days_ago=5)  # the fifth day
        desk.service.new_garden()
        assert desk.refresh()["watered"] == approx(15 / 150)

    @pytest.mark.parametrize("hours", [3, 9, -3, -9])
    def test_changing_when_the_next_day_starts(self, desk, hours):
        """Growth never falls; it can gain one point if today's date moves on
        (see ``day_date``), which depends on the time this test runs."""
        desk.review_cards(4)
        desk.answer(4)
        before, points = desk.refresh(), desk.last()["G"]
        hour = (datetime.now().hour + hours) % 24
        prefs = desk.col.get_preferences()
        prefs.scheduling.rollover = hour
        desk.col.set_preferences(prefs)
        cutoff = desk.col.sched.day_cutoff
        assert datetime.fromtimestamp(cutoff).hour == hour
        s = desk.refresh()
        assert s["watered"] == 1.0
        gained = 1 if s["day"] > before["day"] else 0
        assert desk.last()["G"] == approx(points + gained)
        assert desk.service._store.load().day_ends == cutoff
        assert desk.service.cached_state() == s
        assert desk.points() == points + gained  # once, not every time

    def test_rollover_moved_right_after_installing(self, desk):
        """Today becomes the day before install day."""
        desk.review_cards(2)
        desk.answer(2)
        desk.refresh()
        garden = desk.service._store.load()
        tomorrow = (date.fromisoformat(garden.epoch) + timedelta(days=1)).isoformat()
        garden.epoch = garden.day = tomorrow
        desk.service._store.save(garden)
        desk.service._store.record_days([{**desk.last(), "date": tomorrow}])
        s = desk.refresh()
        assert s["watered"] == 1.0
        assert desk.service.cached_state() == s
        assert desk.service._store.load().epoch == s["day"]

    def test_overdue_counts_only_past_due_days(self, desk):
        desk.review_cards(7, due_in=-1)
        desk.review_cards(5, due_in=0)
        desk.review_cards(5, due_in=3)
        desk.refresh()
        assert desk.last()["K"] == approx(7 / 20)
        assert desk.last()["due"] == 12


class TestDayBounds:
    """Pure date arithmetic; needs no collection."""

    @staticmethod
    def ends(*args):
        return int(datetime(*args).timestamp())

    @pytest.mark.parametrize("ends,label", [
        ((2026, 12, 25, 4), date(2026, 12, 24)),
        ((2026, 12, 25, 0), date(2026, 12, 24)),
        ((2026, 12, 25, 11), date(2026, 12, 24)),
        ((2026, 12, 24, 22), date(2026, 12, 24)),
    ])
    def test_a_day_goes_by_the_date_of_its_middle(self, ends, label):
        assert collect.day_date(self.ends(*ends)) == label

    @pytest.mark.parametrize("hour,end_day", [(4, 10), (0, 10), (22, 9)])
    def test_clock_change_keeps_the_local_hour(self, local_time, hour, end_day):
        local_time("America/New_York")  # clocks go forward on 2026-03-08
        today = AnkiDay(500, date(2026, 3, 9), self.ends(2026, 3, end_day, hour))
        bounds = collect._day_bounds(date(2026, 3, 6), today)
        assert len(bounds) == 4
        assert all(datetime.fromtimestamp(s).hour == hour for s, _ in bounds)
        assert [a[1] for a in bounds[:-1]] == [b[0] for b in bounds[1:]]
        assert bounds[-1][1] == today.ends
        assert sorted((e - s) // 3600 for s, e in bounds) == [23, 24, 24, 24]

    def test_only_select_statements(self):
        for sql in ("with x as (select 1) select * from x", "update col set mod = 1",
                    " select 1", "pragma user_version"):
            with pytest.raises(ValueError):
                collect._select(None, sql)


def contents(desk):
    tables = ("col", "cards", "revlog", "notes", "decks", "deck_config",
              "config", "graves")
    return {t: desk.col.db.all(f"select * from {t}") for t in tables}


class TestReadOnly:
    def test_a_refresh_changes_nothing_and_keeps_undo(self, desk):
        cards = desk.review_cards(20, due_in=-1)
        for ago in range(1, 5):
            desk.log(cards, days_ago=ago)
        desk.answer(3)
        before, mod = contents(desk), desk.col.mod
        undo = desk.col.undo_status()
        assert undo.undo  # there is something to lose
        for _ in range(3):
            desk.refresh()
        assert desk.col.mod == mod
        assert desk.col.undo_status() == undo
        assert contents(desk) == before

    def test_the_only_change_on_a_new_day_is_ankis_own_unburying(self, desk):
        """Anki does this on the first scheduler question of a day, whoever asks
        (here ``sched.today`` alone). After that a refresh changes nothing."""
        cards = desk.review_cards(4)
        desk.col.sched.bury_cards(cards[2:])
        desk.refresh()
        desk.travel(1)
        buried = "select count() from cards where queue < 0"
        mod = desk.col.mod
        assert desk.col.db.scalar(buried) == 2
        assert desk.col.sched.today > 0
        assert desk.col.db.scalar(buried) == 0
        before = contents(desk)
        desk.refresh()
        assert contents(desk) == before
        assert desk.col.mod == mod

    def test_nothing_is_written_late_when_the_collection_closes(self, desk):
        desk.review_cards(5)
        desk.reopen()  # old Anki versions commit the test's own SQL here
        mod = desk.col.mod
        for _ in range(3):
            desk.refresh()
        desk.reopen()
        assert desk.col.mod == mod

    def test_an_unguarded_with_query_would_lose_undo(self, desk):
        """Why ``_select`` exists. If Anki ever changes this, relax it."""
        desk.review_cards(1)
        desk.answer()
        assert desk.col.undo_status().undo
        desk.col.db.all("with x as (select 1) select * from x")
        assert not desk.col.undo_status().undo

    def test_refresh_on_a_background_thread(self, desk):
        desk.review_cards(6)
        desk.answer(3)
        with ThreadPoolExecutor(max_workers=1) as anki_collection_thread:
            future = anki_collection_thread.submit(desk.refresh)
            for _ in range(20):
                desk.service.cached_state()
                desk.service.window_seen(0.5, 0.0)
            assert future.result(10)["watered"] == 0.5


def test_snapshot_shape(desk):
    cards = desk.review_cards(3)
    desk.log(cards, days_ago=2)
    desk.answer(1)
    epoch = collect.anki_day(desk.col).date - timedelta(days=1)
    snap = build_snapshot(desk.col, epoch, [])
    assert snap.today == collect.anki_day(desk.col).date
    assert [(d.due, d.done, d.overdue) for d in snap.days] == [(None, 0, None), (3, 1, 0)]
    assert list(snap.prior_done) == [0] * 119 + [3]
    assert snap.day_ends == desk.col.sched.day_cutoff


# -- one study session ------------------------------------------------------


class TestStudySession:
    """How far a garden is that grows with each study session."""

    def now(self, desk, later=0.0):
        from anki_garden.collect import study_session

        return study_session(desk.col, time.time() + later, desk.__dict__.setdefault("pulled", {}))

    def test_it_goes_with_the_cards_of_the_deck(self, desk):
        desk.review_cards(20, due_in=0)
        assert self.now(desk) == (0.0, 0, 0, 0.0, 0, 20, 0)
        desk.answer(5)
        assert self.now(desk)[1:4] == (5, 20, 0.25)
        desk.answer(15)
        assert self.now(desk)[1:4] == (20, 20, 1.0)

    def test_its_garden_stays_from_the_seedlings_to_the_end(self, desk):
        desk.review_cards(20, due_in=0)
        desk.answer(2)
        rested = self.now(desk, later=700).seed  # the garden of the next one, before it begins
        last = desk.col.db.scalar("select max(id) from revlog")
        assert rested == last and self.now(desk).seed == 0
        desk.col.db.execute("update revlog set id = id - 3600000")
        desk.answer(1)
        assert self.now(desk).seed == rested - 3600000
        desk.answer(4)
        assert self.now(desk).seed == rested - 3600000

    def test_a_big_deck_blooms_slower(self, desk):
        desk.review_cards(100, due_in=0)
        desk.answer(5)
        assert self.now(desk).progress == approx(0.05)

    def test_only_what_the_daily_limit_gives_has_to_be_done(self, desk):
        desk.review_cards(300, due_in=-2)
        desk.limit(1, 50)
        desk.answer(25)
        assert self.now(desk)[1:4] == (25, 50, 0.5)

    def test_a_card_that_comes_back_counts_half(self, desk):
        desk.new_cards(10)
        desk.answer(1)
        session = self.now(desk)
        assert (session.done, session.cards) == (0, 10) and session.progress == approx(0.05)

    def test_another_deck_starts_with_seedlings(self, desk):
        other = desk.col.decks.id("Other")
        desk.review_cards(10, due_in=0)
        desk.new_cards(4, deck=other)
        desk.answer(10)
        assert self.now(desk).progress == 1.0
        desk.col.decks.select(other)
        assert self.now(desk)[1:4] == (0, 4, 0.0)

    def test_a_deck_has_those_inside_it(self, desk):
        inside = desk.col.decks.id("Default::Inside")
        desk.review_cards(4, due_in=0)
        desk.new_cards(4, deck=inside)
        desk.col.decks.select(1)
        desk.answer(2)
        assert self.now(desk).cards == 8

    def test_ten_minutes_end_it(self, desk):
        desk.review_cards(10, due_in=0)
        desk.answer(5)
        assert self.now(desk, 590).done == 5
        assert self.now(desk, 610)[:4] == (0.0, 0, 0, 0.0)

    def test_a_filtered_deck_grows_too(self, desk):
        desk.review_cards(10, due_in=0)
        desk.col.decks.select(filtered(desk, "deck:Default"))
        assert self.now(desk).left == 10
        desk.answer(5)
        assert self.now(desk).progress == approx(0.5)
        desk.answer(5)
        assert self.now(desk)[1:4] == (10, 10, 1.0)

    def test_a_filtered_deck_has_only_its_own_answers(self, desk):
        other = desk.col.decks.id("Other")
        desk.review_cards(20, due_in=0)
        desk.review_cards(10, due_in=0, deck=other)
        desk.answer(10)
        assert self.now(desk).progress == approx(0.5)
        desk.col.decks.select(filtered(desk, "deck:Other"))
        assert self.now(desk)[1:4] == (0, 10, 0.0)
        desk.answer(2)
        assert self.now(desk)[1:4] == (2, 10, approx(0.2))

    def test_gold_waits_for_the_new_cards_of_the_deck(self, desk):
        from anki_garden import shell

        desk.service.grow_by(True, True, True)
        desk.new_cards(3)
        gold = lambda: shell.in_session(desk.refresh())["watered"] == 1
        desk.answer(1, ease=4)
        assert desk.refresh()["watered"] == 1 and not gold()
        desk.answer(2, ease=4)
        assert gold()


class TestDaysOnThePhone:
    """Anki is not opened here, and the answers come with a later sync."""

    def test_a_day_stays_once_it_was_counted(self, desk):
        desk.service.grow_by(True, False)
        desk.refresh()
        desk.travel(1)
        desk.log(desk.new_cards(100), days_ago=0)
        desk.travel(1)
        desk.refresh()
        grown = desk.service.grown()
        assert grown > 0
        for days in (18, 11, 1, 1, 40):
            desk.travel(days)
            desk.refresh()
            assert desk.service.grown() == approx(grown)

    @pytest.mark.parametrize("every", [3, 7])
    def test_it_does_not_matter_how_often_anki_is_opened_here(self, desk, every):
        desk.service.grow_by(True, True)
        cards = desk.new_cards(30)
        for day in range(64):
            desk.log(cards, days_ago=0, at_hours=0.001)
            if day % every == 0:
                desk.refresh()
                assert desk.last()["grown"] == approx((day + 1) * desk.service._step(desk.service._load(), desk.service.dates()[1]))
            desk.travel(1)

    def test_answers_that_come_even_later_still_count(self, desk):
        desk.service.grow_by(True, False)
        cards = desk.new_cards(60)
        desk.refresh()
        desk.travel(1)
        desk.log(cards[:5], days_ago=0)
        desk.travel(1)
        desk.refresh()
        before = desk.service.grown()
        desk.log(cards[5:], days_ago=1, at_hours=8)
        desk.refresh()
        assert desk.service.grown() >= before
