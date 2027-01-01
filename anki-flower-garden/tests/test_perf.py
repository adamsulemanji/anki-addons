"""The budget of overview §8: one whole refresh (collect, compute, write) under
150 ms, on 40,000 cards with a semester of reviews, and at 1,500 reviews a day
however old the garden is."""

import json
import random
import time

import pytest

from anki_garden import collect

BUDGET_MS = 150.0
CARDS, DAYS, PER_DAY = 40_000, 112, 400


@pytest.fixture
def big(desk):
    rng = random.Random(1)
    col, today = desk.col, desk.col.sched.today
    decks = [col.decks.id(f"Languages::Block {i // 6}::Lecture {i}") for i in range(60)]
    rows = []
    for i in range(CARDS):
        new = i % 4 == 0
        due = i if new else today + rng.randint(-3, 90)
        rows.append((i + 1, i + 1, decks[i % 60], 0 if new else 2, 0 if new else 2, due))
    col.db.executemany(
        "insert into cards (id,nid,did,ord,mod,usn,type,queue,due,ivl,factor,reps,"
        "lapses,left,odue,odid,flags,data)"
        " values (?,?,?,0,0,-1,?,?,?,20,2500,5,0,0,0,0,0,'{\"s\":21.3,\"d\":5.1}')",
        rows,
    )
    for ago in range(1, DAYS + 120):
        desk.log([rng.randint(1, CARDS) for _ in range(PER_DAY)], days_ago=ago)
    today_date = collect.anki_day(col).date
    desk.refresh()
    garden = desk.service._store.load()
    garden.epoch = (today_date - collect.timedelta(days=DAYS - 1)).isoformat()
    desk.service._store.save(garden)
    return desk


def best_ms(f, runs=7):
    times = []
    for _ in range(runs):
        t0 = time.perf_counter()
        f()
        times.append((time.perf_counter() - t0) * 1000)
    return min(times), max(times)


def test_refresh_within_budget(big, monkeypatch, capsys):
    assert big.col.db.scalar("select count() from cards") == CARDS
    assert big.col.db.scalar("select count() from revlog") > 50_000

    def refresh():
        # as after a study session: the day's journal line has to be written
        big.service._store.journal_path.unlink()
        big.refresh()

    with_tree = best_ms(refresh)
    tree = best_ms(big.col.sched.deck_due_tree)
    monkeypatch.setattr(collect, "_asked_now", lambda col, due: due)
    without_tree = best_ms(refresh)
    cached = best_ms(big.service.cached_state)
    with capsys.disabled():
        print(
            f"\n40k cards, {DAYS} days: refresh {with_tree[0]:.0f} ms"
            f" (worst {with_tree[1]:.0f}), without the deck tree"
            f" {without_tree[0]:.0f} ms (worst {without_tree[1]:.0f}),"
            f" the tree alone {tree[0]:.0f} ms, cached_state {cached[0]:.2f} ms"
        )
    assert with_tree[0] < BUDGET_MS


def test_the_age_of_the_garden_costs_nothing(big, capsys):
    for age in (112, 365, 1100):
        best, worst, reviews = refresh_ms_at(big, age)
        with capsys.disabled():
            print(f"\n1,500 a day, {age} days old, {reviews:,} reviews:"
                  f" refresh {best:.0f} ms (worst {worst:.0f})")
        assert best < BUDGET_MS


def refresh_ms_at(big, age):
    """1,500 reviews a day, kept up every day since ``age`` days ago."""
    per_day = 1500
    col, store = big.col, big.service._store
    now = (col.sched.day_cutoff - collect.DAY_SECS) * 1000
    rows = per_day * (age + 120)
    col.db.execute("delete from revlog")
    col.db.execute(
        f"with recursive n(x) as (select 1 union all select x + 1 from n where x < {rows})"
        f" insert into revlog select {now} - x * {86_400_000 // per_day},"
        f" 1 + (x * 7919) % {CARDS}, -1, 3, 10, 5, 2500, 4000, 1 from n"
    )
    today = collect.anki_day(col).date
    line = store.last_record()
    lines = [
        {**line, "date": (today - collect.timedelta(days=ago)).isoformat(),
         "due": per_day, "done": per_day, "c": 1.0, "G": age - ago + 1.0}
        for ago in range(age, 0, -1)
    ]
    text = "".join(json.dumps(r) + "\n" for r in lines)
    garden = store.load()
    garden.epoch = lines[0]["date"]
    store.save(garden)

    def refresh():
        store.journal_path.write_text(text, "utf-8")
        big.refresh()

    best, worst = best_ms(refresh)
    assert store.last_record()["G"] == age
    return best, worst, rows
