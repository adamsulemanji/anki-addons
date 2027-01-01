"""Fill a throwaway Anki base: profiles, the add-on, a believable collection.

Runs outside Anki, with the Python packages inside the installed Anki, so the
preferences, the collection and the installed add-on are made by Anki's own
code. Called by run.py: seed.py profile|install|collection '<json arguments>'
"""

from __future__ import annotations

import json
import random
import sys
import time
from datetime import date, timedelta
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, "/Applications/Anki.app/Contents/Resources/app_packages")

DAY = 86400
DECKS = ("French", "German", "Italian", "Japanese", "Spanish")
PARENT = "Languages"
CARDS = 320
USUAL = 45  # cards on a usual day


def checked(base: str) -> Path:
    folder = Path(base).resolve()
    if not str(folder).startswith("/private/tmp/"):
        sys.exit(f"refusing base {folder}")
    return folder


def profile(base: str, names: list, ui_scale: float = 1) -> None:
    """Profiles that open without questions, sync or update checks."""
    from aqt.profiles import ProfileManager

    pm = ProfileManager(checked(base))
    pm.setupMeta()
    pm.setLang("en_US")
    for name in names:
        pm.create(name)
        pm.load(name)
        pm.save()
    pm.setUiScale(ui_scale)
    pm.set_update_check(False)
    pm.set_check_for_addon_updates(False)
    pm.meta["firstRun"] = False
    pm.save()


def install(base: str, addon: str, config: dict, package: str) -> None:
    """Install the .ankiaddon file with Anki's own installer. From AnkiWeb the
    folder is not named by the file but by the add-on's number: ``package``."""
    from aqt.addons import AddonManager, InstallOk

    folder = checked(base) / "addons21"
    folder.mkdir(exist_ok=True)
    manager = AddonManager.__new__(AddonManager)  # its __init__ wants a window
    manager.mw = SimpleNamespace(pm=SimpleNamespace(addonFolder=lambda: str(folder)))
    result = manager.install(addon, manifest={"package": package})
    if not isinstance(result, InstallOk) or not result.compatible:
        sys.exit(f"Anki did not accept the add-on: {result}")
    if config:
        defaults = manager.addonConfigDefaults(package) or {}
        manager.writeConfig(package, {**defaults, **config})


class History:
    """A collection whose past is made by letting days go by."""

    def __init__(self, folder: Path, medical: bool = False) -> None:
        from anki.collection import Collection

        sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "src"))
        from anki_garden.service import GardenService

        folder.mkdir(exist_ok=True)
        self.make = lambda: Collection(str(folder / "collection.anki2"))
        self.col = self.make()
        self.service = GardenService(folder)
        self.garden = folder / "garden"
        self.random = random.Random(7)
        self.day_number = 0
        self.travel(200)
        self.resting: set = set()
        if medical:
            import med

            self.med = med.Decks(self.col, self.random)
            self.cards, self.resting = self.med.seen, self.med.resting
            self.mature()
            return
        self.decks = [
            self.col.decks.id(f"{PARENT}::{name}") for name in DECKS
        ]
        parent = self.col.decks.get(self.col.decks.id(PARENT))
        parent["collapsed"] = False  # show the decks inside it
        self.col.decks.save(parent)
        self.cards = [self.add(i) for i in range(CARDS)]
        self.mature()

    def mature(self) -> None:
        self.col.db.executemany(
            "update cards set type=2, queue=2, due=?, ivl=20, factor=2500, reps=4 where id=?",
            [(self.later(), c) for c in self.cards],
        )

    def add(self, i: int) -> int:
        note = self.col.new_note(self.col.models.by_name("Basic"))
        deck = i % len(DECKS)
        note["Front"], note["Back"] = f"{DECKS[deck]}, question {i + 1}", "The answer"
        self.col.add_note(note, self.decks[deck])
        return note.cards()[0].id

    def later(self) -> int:
        return self.col.sched.today + self.random.randint(70, 160)

    def ask(self, n: int) -> list:
        """n review cards due today, and no others."""
        self.random.shuffle(self.cards)
        self.cards.sort(key=self.resting.__contains__)  # those at rest last
        today = self.col.sched.today
        self.col.db.executemany(
            "update cards set due=? where id=?",
            [(today if i < n else self.later(), c) for i, c in enumerate(self.cards)],
        )
        return self.cards[:n]

    def answer(self, cards: list) -> None:
        """Review rows spread over today so far, as a phone's sync leaves them."""
        self.day_number += 1
        start = self.col.sched.day_cutoff - DAY
        step = min(9000, int((time.time() - start) * 1000 / (len(cards) + 1)))
        self.col.db.executemany(
            "insert into revlog (id,cid,usn,ease,ivl,lastIvl,factor,time,type)"
            " values (?,?,-1,3,20,8,2500,6000,1)",
            [
                (int(start * 1000) + self.day_number + i * step, c)
                for i, c in enumerate(cards)
            ],
        )
        self.col.db.executemany(
            "update cards set due=? where id=?", [(self.later(), c) for c in cards]
        )

    def travel(self, days: int) -> None:
        """Let days pass, by moving everything recorded into the past."""
        db = self.col.db
        db.execute("update col set crt = crt - ?", days * DAY)
        db.execute("update revlog set id = id - ?", days * DAY * 1000)
        self.col.close()
        self.col = self.make()

        def back(day: str) -> str:
            return (date.fromisoformat(day) - timedelta(days=days)).isoformat()

        state, journal = self.garden / "state.json", self.garden / "journal.jsonl"
        if state.exists():
            garden = json.loads(state.read_text(encoding="utf-8"))
            for key in ("epoch", "term_start", "term_end", "day"):
                garden[key] = back(garden[key])
            garden["day_ends"] -= days * DAY
            state.write_text(json.dumps(garden), encoding="utf-8")
        if journal.exists():
            lines = [json.loads(line) for line in journal.read_text(encoding="utf-8").splitlines()]
            journal.write_text(
                "".join(
                    json.dumps({**r, "date": back(r["date"]), "term": [*map(back, r["term"])]}) + "\n" for r in lines
                ),
                encoding="utf-8",
            )


def collection(
    base: str,
    name: str,
    full_days: int,
    left: int,
    done: int = 0,
    new: int = 0,
    idle_days: int = 0,
    settled: bool = False,
    away: int = 0,
    corrupt: bool = False,
    before: int = 25,
    weeks: float | None = None,
    medical: bool = False,
) -> None:
    """``full_days`` finished days since the garden began, then ``idle_days``
    without study, then today with ``done`` cards answered and ``left`` waiting.
    ``settled``: the strip has already shown today's level. ``away``: the garden
    window was not opened on the last so many full days. ``before``: days of
    study from before the garden. ``weeks``: the garden week that today is in;
    without it, one for every five full days. ``medical``: the decks of med.py,
    with their own new cards, for an Anki to try by hand."""
    h = History(checked(base) / name, medical)
    usual = 140 if medical else USUAL
    age = full_days + (full_days + 4) // 5 + idle_days  # today, in days of the garden
    grown = round(7 * (full_days / 5 if weeks is None else weeks))
    for _ in range(before):
        h.answer(h.ask(usual + h.random.randint(-8, 8)))
        h.travel(1)
    for i in range(full_days):
        cards = h.ask(usual + h.random.randint(-8, 8))
        # a student does not finish every day: now and then a third is left for tomorrow
        h.answer(cards[: len(cards) * h.random.choice((10, 10, 9, 7, 6)) // 10] if medical else cards)
        state = h.service.refresh(h.col)
        if i == 0:  # sixteen weeks to the day, so that a week is seven days
            _, first = h.service.dates()
            start = first + timedelta(days=age - grown)
            h.service.configure(start, start + timedelta(days=112))
            state = h.service.refresh(h.col)
            h.service.configure(None, None)  # the file's dates travel with it
        if i < full_days - away:
            h.service.window_seen(state["watered"], state["week"])
        h.travel(1 if i % 5 else 2)  # and a day off a week
    due = h.ask(left + done)
    if idle_days:
        h.service.refresh(h.col)
        h.travel(idle_days)
    if done:
        h.service.refresh(h.col)  # the day's first look, before studying
        h.answer(due[:done])
    if medical:
        h.med.today(h.col)
    else:
        for i in range(new):
            h.add(CARDS + i)
        h.col.decks.select(h.col.decks.id(PARENT))
    if settled:
        state = h.service.refresh(h.col)
        h.service.beat_started(0, state["watered"], 0)
    summary = h.service.cached_state()
    h.col.close()
    if corrupt:
        (h.garden / "state.json").write_text(
            '{"version": 2, "epoch": "20', encoding="utf-8"
        )
    print("seeded", name, json.dumps(summary))


if __name__ == "__main__":
    {"profile": profile, "install": install, "collection": collection}[sys.argv[1]](
        **json.loads(sys.argv[2])
    )
