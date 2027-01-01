"""The simulator, and the pacing the spec promises."""

import pytest

import simulate
from anki_garden import state as ag


def test_same_seed_same_garden():
    a = simulate.run_persona("spotty", days=120, seed=3)
    b = simulate.run_persona("spotty", days=120, seed=3)
    assert [s.journal_record() for s in a.states] == [
        s.journal_record() for s in b.states
    ]


def test_replaying_the_inputs_rebuilds_the_garden():
    sim = simulate.run_persona("backlogged", days=120)
    state = ag.compute(ag.Snapshot(simulate.EPOCH, sim.inputs))[-1]
    assert state == sim.states[-1]


@pytest.mark.parametrize("name", simulate.PERSONAS)
def test_care_is_capped_and_growth_never_falls(name):
    states = simulate.run_persona(name, days=200).states
    assert all(0 <= s.care <= 1 for s in states)
    growth = [s.growth for s in states]
    assert growth == sorted(growth)


def test_gold_days_and_streaks_tell_the_personas_apart():
    """The week does not depend on study, so these have to."""
    runs = {
        name: [simulate.run_persona(name, seed=s) for s in range(10)]
        for name in simulate.PERSONAS
    }
    gold = {name: sum(r.gold for r in rs) / 10 for name, rs in runs.items()}
    streak = {name: sum(r.longest_streak for r in rs) / 10 for name, rs in runs.items()}
    assert gold["consistent"] > gold["human"] > gold["spotty"] > 40
    assert streak["consistent"] > 2 * streak["spotty"]


@pytest.mark.parametrize("name", simulate.PERSONAS)
def test_gold_means_caught_up_except_under_a_backlog(name):
    for seed in range(5):
        assert simulate.run_persona(name, 112, seed).early_gold_ordinary == 0


def test_a_faithful_student_almost_never_opens_to_rain():
    for name in ("consistent", "human", "high-volume", "very-high-volume", "night-owl"):
        for seed in range(10):
            assert simulate.run_persona(name, 112, seed).rain_at_open <= 6
    assert simulate.run_persona("backlogged", 112).rain_at_open > 10


def test_overcast_is_for_missed_days():
    for name, few in (("consistent", True), ("night-owl", True), ("spotty", False)):
        days = sum(simulate.run_persona(name, seed=s).overcast_at_open for s in range(10)) / 10
        assert (days < 12) is few, (name, days)


def test_backlog_brings_rain_and_the_digout_ends_it():
    states = simulate.run_persona("backlogged", days=120).states
    assert any(s.rain for s in states[35:56])
    assert not any(s.rain for s in states[84:])


def test_cli(capsys):
    assert simulate.main(["human", "--days", "28"]) == 0
    assert "longest streak" in capsys.readouterr().out
    assert "high-volume" in simulate.table(days=112, seeds=1)
