"""Shared fixtures. Every collection is created in pytest's tmp_path; nothing
here ever opens a real Anki profile."""

from __future__ import annotations

import json
import time
from datetime import date, timedelta
from pathlib import Path
from typing import List

import pytest

from anki_garden.service import GardenService

DAY = 86400


class Desk:
    """A temporary Anki profile with one collection and one garden."""

    def __init__(self, folder: Path) -> None:
        self.folder = folder
        self.path = str(folder / "collection.anki2")
        self.service = GardenService(folder)
        self._cards = 0
        self.open()
        # The day turns half a day from now. At 4 AM, a learning step of ten minutes would end
        # tomorrow for whoever runs the tests shortly before.
        self.col.set_config("rollover", (time.localtime().tm_hour + 12) % 24)
        self.travel(100)  # an established collection: day numbers are not 0

    def open(self) -> None:
        from anki.collection import Collection

        self.col = Collection(self.path)
        # These collections are thrown away: no waiting for the disk after each answer, which took minutes on Windows.
        self.col.db.execute("pragma synchronous = off")

    def reopen(self) -> None:
        self.col.close()
        self.open()

    # -- cards ---------------------------------------------------------------

    def new_cards(self, n: int, deck: int = 1, notetype: str = "Basic") -> List[int]:
        ids: List[int] = []
        for _ in range(n):
            self._cards += 1
            note = self.col.new_note(self.col.models.by_name(notetype))
            note["Front"], note["Back"] = f"q{self._cards}", "a"
            self.col.add_note(note, deck)
            ids += [int(c) for c in note.card_ids()]
        return ids

    def review_cards(
        self, n: int, due_in: int = 0, deck: int = 1, notetype: str = "Basic"
    ) -> List[int]:
        """Review cards due ``due_in`` days from today (negative: overdue)."""
        ids = self.new_cards(n, deck, notetype)
        self.col.db.executemany(
            "update cards set type=2, queue=2, due=?, ivl=10, factor=2500, reps=3"
            " where id=?",
            [(self.col.sched.today + due_in, c) for c in ids],
        )
        return ids

    def answer(self, n: int = 1, ease: int = 3) -> int:
        """Answer up to n cards from the current deck; returns how many."""
        for i in range(n):
            card = self.col.sched.getCard()
            if card is None:
                return i
            self.col.sched.answerCard(card, ease)
        return n

    def limit(self, deck: int, per_day: int) -> None:
        conf = self.col.decks.add_config(f"limit {deck} {per_day}")
        conf["rev"]["perDay"] = per_day
        self.col.decks.update_config(conf)
        d = self.col.decks.get(deck)
        d["conf"] = conf["id"]
        self.col.decks.save(d)

    def log(self, cards: List[int], days_ago: int, at_hours: float = 6) -> None:
        """Review rows written directly, as a sync from the phone would: this
        many hours into the Anki day ``days_ago``."""
        start = self.col.sched.day_cutoff - (days_ago + 1) * DAY
        t0 = int((start + at_hours * 3600) * 1000)
        self.col.db.executemany(
            "insert into revlog (id,cid,usn,ease,ivl,lastIvl,factor,time,type)"
            " values (?,?,-1,3,10,5,2500,4000,1)",
            [(t0 + i, c) for i, c in enumerate(cards)],
        )

    # -- time ----------------------------------------------------------------

    def travel(self, days: int) -> None:
        """Let ``days`` days pass, by moving everything recorded into the past."""
        db = self.col.db
        db.execute("update col set crt = crt - ?", days * DAY)
        db.execute("update revlog set id = id - ?", days * DAY * 1000)
        db.execute(
            "update cards set due = due - ? where queue in (1, 4)", days * DAY
        )
        self.reopen()
        store = self.service._store
        back = lambda d: (date.fromisoformat(d) - timedelta(days=days)).isoformat()
        if store.state_path.exists():
            g = json.loads(store.state_path.read_text(encoding="utf-8"))
            for key in ("epoch", "term_start", "term_end", "day"):
                g[key] = g[key] and back(g[key])
            g["day_ends"] -= days * DAY
            store.state_path.write_text(json.dumps(g), encoding="utf-8")
        journal = store.read_journal()
        if journal:
            store.journal_path.write_text(
                "".join(
                    json.dumps({**r, "date": back(r["date"]), "term": [*map(back, r["term"])]}) + "\n" for r in journal
                ),
                encoding="utf-8",
            )

    # -- garden --------------------------------------------------------------

    def refresh(self) -> dict:
        return self.service.refresh(self.col)

    def last(self) -> dict:
        record = self.service._store.last_record()
        assert record is not None
        return record

    def points(self) -> float:
        """Refresh, and the growth that the journal has for today then. After
        a clock that was ahead it also has later lines."""
        record = self.service._store.last_record(self.refresh()["day"])
        # Twice on GitHub a count here was wrong, and never elsewhere. pytest shows this when it happens again.
        print("points", record, time.time(), time.tzname, time.timezone, self.col.sched.today, self.col.sched.day_cutoff,
              self.col.db.all("select id / 3600000, count() from revlog group by 1 order by 1 desc limit 5"))
        assert record is not None
        return record["G"]

    def asked(self) -> int:
        """What Anki's deck list shows as review + learning."""
        tree = self.col.sched.deck_due_tree()
        return sum(d.review_count + d.learn_count for d in tree.children)


@pytest.fixture
def desk(tmp_path):
    pytest.importorskip("anki.collection", reason="needs the anki package")
    d = Desk(tmp_path)
    yield d
    if d.col.db:
        d.col.close()


@pytest.fixture
def local_time(monkeypatch):
    """Set the process time zone; restored afterwards."""
    if not hasattr(time, "tzset"):
        pytest.skip("Windows cannot change the time zone of one process")

    def set_zone(name: str) -> None:
        monkeypatch.setenv("TZ", name)
        time.tzset()
        time.sleep(1.1)  # Anki's backend goes by the zone it last saw for up to a second

    yield set_zone
    monkeypatch.undo()
    time.tzset()
    time.sleep(1.1)  # and the next test starts with the zone that it sees
