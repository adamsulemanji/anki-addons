"""GardenService without Anki: the event lifecycle, new days, new gardens.

``build_snapshot`` is replaced by a hand-made one; test_collection.py covers the
real thing."""

import json
import os
import threading
from datetime import date, datetime, timedelta

import pytest

from anki_garden import service as service_module, store
from anki_garden.service import GardenService
from anki_garden.state import DayInput, Snapshot
from anki_garden.term import Term, standard

EPOCH = date(2026, 7, 1)
NOON = datetime(2026, 7, 1, 12).timestamp()
FOUR_AM = datetime(2026, 7, 2, 4).timestamp()
DAY = 86400


def d(days, month=7):
    return date(2026, month, days)


def week(days, term=standard(EPOCH)):
    """The garden week so many days after 1 July."""
    return term.week(EPOCH + timedelta(days=days))


class World:
    """A clock, and the days a fake collection would report."""

    def __init__(self, folder):
        self.folder = folder
        self.now = NOON
        self.days = [DayInput(due=20, overdue=0)]
        self.during_collect = lambda: None
        self.session = service_module.StudySession()
        self.service = GardenService(folder, clock=lambda: self.now)

    def build(self, col, epoch, journal):
        self.during_collect()
        today = EPOCH + timedelta(days=len(self.days) - 1)
        epoch = min(epoch or today, today)
        seen = {r["date"]: r for r in journal}
        days = []
        for i in range((epoch - EPOCH).days, len(self.days)):
            r = seen.get((EPOCH + timedelta(days=i)).isoformat(), {})
            days.append(DayInput(**{
                **self.days[i].__dict__,
                "seen_care": r.get("c", 0.0), "seen_growth": r.get("G", 0.0),
            }))
        return Snapshot(epoch, days, day_ends=FOUR_AM + (len(self.days) - 1) * DAY)

    def do(self, done, **kw):
        self.days[-1] = DayInput(due=20, done=done, overdue=0, **kw)
        return self.service.refresh(None)

    def next_day(self, due=20):
        self.now += DAY
        self.days.append(DayInput(due=due, overdue=0))

    def rebuilt(self):
        """What a rebuilt page gets: a new service on the same folder."""
        return self.again().cached_state()

    def again(self):
        """Anki was closed and opened."""
        return GardenService(self.folder, clock=lambda: self.now)

    @property
    def file(self):
        return json.loads((self.folder / "garden" / "state.json").read_text("utf-8"))

    @property
    def lines(self):
        text = (self.folder / "garden" / "journal.jsonl").read_text("utf-8")
        return [json.loads(line) for line in text.splitlines()]


@pytest.fixture
def world(tmp_path, monkeypatch):
    w = World(tmp_path)
    monkeypatch.setattr(service_module, "build_snapshot", w.build)
    monkeypatch.setattr(service_module, "study_session", lambda col, now, pulled: w.session)
    return w


def test_day_one_with_no_file(world):
    assert world.service.cached_state() == {
        "v": 1, "day": "2026-07-01", "week": 0.0, "ahead": [], "session": None,
        "watered": 0.0, "rain": False,
        "overcast": False, "thirst": 0.0, "event": None,
        "seen": {"watered": 0.0, "week": 0.0}, "animate": True, "hour": None,
    }
    assert list(world.folder.iterdir()) == []


def test_animate_and_hour_are_passed_through(world):
    for s in (world.service.cached_state(False, 20.5),
              world.service.refresh(None, animate=False, hour=20.5),
              world.service.new_garden(False, 20.5)):
        assert (s["animate"], s["hour"]) == (False, 20.5)


def test_cached_state_equals_the_last_refresh(world):
    assert world.do(7) == world.service.cached_state() == world.rebuilt()


def test_a_study_session_counts_until_a_break(world):
    world.session = service_module.StudySession(world.now - 60, 5, 20, 0.25, 77, 15)
    assert world.do(5)["session"] is None  # nobody asked for it
    world.service.grow_by(True, True, True)
    now = {"done": 5, "cards": 20, "progress": 0.25, "seed": 77, "left": 15, "deck": 0}
    assert world.do(5)["session"] == now and world.service.session_left() == 540
    world.now += 539
    assert world.service.cached_state()["session"] == now
    world.now += 2
    after = {"done": 0, "cards": 0, "progress": 0.0, "seed": round((world.now - 601) * 1000), "left": 15, "deck": 0}
    assert world.service.cached_state()["session"] == after  # the next one has another garden
    again = world.again()
    again.grow_by(True, True, True)
    assert again.cached_state()["session"] == after  # also when Anki has just been opened
    assert world.service.session_left() == 0


class TestReturnBeat:
    def test_lifecycle_across_a_page_rebuild(self, world):
        s = world.do(5)
        assert s["event"] == {"from": 0.0, "to": 0.25, "since": None}
        world.service.beat_started(0.0, 0.25, 1234)
        started = {"from": 0.0, "to": 0.25, "since": 1234}
        assert world.rebuilt()["event"] == started
        assert world.service.refresh(None)["event"] == started  # no new rise
        s = world.do(10)
        assert s["event"] == {"from": 0.25, "to": 0.5, "since": None}

    def test_an_owed_beat_grows_until_it_starts(self, world):
        world.do(5)
        assert world.do(10)["event"] == {"from": 0.0, "to": 0.5, "since": None}

    def test_a_rise_during_an_older_beat_is_still_owed(self, world):
        world.do(5)
        world.do(10)
        world.service.beat_started(0.0, 0.25, 50)  # the page had not heard yet
        assert world.rebuilt()["event"] == {"from": 0.25, "to": 0.5, "since": None}

    def test_no_event_without_a_rise(self, world):
        assert world.do(0)["event"] is None

    def test_a_new_day_clears_it(self, world):
        world.do(10)
        world.service.beat_started(0.0, 0.5, 9)
        world.next_day()
        assert world.rebuilt()["event"] is None
        assert world.service.refresh(None)["event"] is None
        assert world.do(5)["event"] == {"from": 0.0, "to": 0.25, "since": None}

    @pytest.mark.parametrize("to,since", [
        (0.9, 5), (-1, 5), (float("nan"), 5), ("x", 5), (0.25, None),
    ])
    def test_impossible_reports_are_ignored(self, world, to, since):
        before = world.do(5)
        world.service.beat_started(0.0, to, since)
        assert world.service.cached_state() == before

    def test_a_page_left_open_overnight_cannot_touch_the_new_day(self, world):
        world.do(10)
        world.next_day()
        world.service.beat_started(0.0, 0.5, 9)
        world.service.window_seen(0.5, 0.1)
        s = world.do(5)
        assert s["event"] == {"from": 0.0, "to": 0.25, "since": None}
        assert s["seen"]["watered"] == 0.0


class TestSeen:
    def test_watered_resets_daily_and_week_persists(self, world):
        world.service.configure(d(1, 6), None)
        world.do(10)
        world.service.window_seen(0.5, 0.1)
        assert world.rebuilt()["seen"] == {"watered": 0.5, "week": 0.1}
        world.service.window_seen(0.2, 0.05)  # never backwards
        assert world.rebuilt()["seen"] == {"watered": 0.5, "week": 0.1}
        world.next_day()
        assert world.rebuilt()["seen"] == {"watered": 0.0, "week": 0.1}
        assert world.service.refresh(None)["seen"] == {"watered": 0.0, "week": 0.1}

    def test_before_the_first_refresh_nothing_is_written(self, world):
        world.service.window_seen(0.5, 1)
        world.service.beat_started(0, 0.5, 1)
        assert list(world.folder.iterdir()) == []


class TestNewDay:
    def test_cached_state_knows_the_day_is_over(self, world):
        world.do(20)
        world.now = FOUR_AM - 1  # 3:59 a.m. is still yesterday
        s = world.service.cached_state()
        assert (s["day"], s["watered"]) == ("2026-07-01", 1.0)
        world.now = FOUR_AM
        s = world.service.cached_state()
        assert (s["day"], s["watered"], s["week"]) == ("2026-07-02", 0.0, week(1))
        world.now += 3 * DAY
        assert world.service.cached_state()["day"] == "2026-07-05"

    def test_rain_is_foreseen_after_three_idle_days(self, world):
        for _ in range(3):
            assert world.do(0)["rain"] is False
            world.next_day()
        assert world.service.cached_state()["rain"] is True
        assert world.service.refresh(None)["rain"] is True
        assert world.do(10)["rain"] is False

    def test_not_after_two(self, world):
        world.do(3)
        world.next_day()
        for _ in range(2):
            world.do(0)
            world.next_day()
        assert world.service.cached_state()["rain"] is False
        assert world.service.refresh(None)["rain"] is False

    @pytest.mark.parametrize("done,days,rain", [
        (5, 3, False), (5, 4, True), (20, 9, False),
    ])
    def test_days_without_anki(self, world, done, days, rain):
        """Work left behind is still there; after a finished day, the refresh
        has to find out."""
        world.do(done)
        world.now += days * DAY
        assert world.service.cached_state()["rain"] is rain

    @pytest.mark.parametrize("done,days,overcast", [
        (9, 1, True), (10, 1, False), (20, 1, False),
        (10, 2, True), (20, 2, False), (10, 3, True),  # then it rains
        (10, 4, False),
    ])
    def test_an_overcast_day_is_foreseen(self, world, done, days, overcast):
        world.do(5)
        world.next_day()
        world.do(done)
        world.now += days * DAY
        assert world.service.cached_state()["overcast"] is overcast

    def test_overcast_until_half_done(self, world):
        world.do(5)
        world.next_day()
        assert world.service.cached_state()["overcast"] is True
        assert world.do(9)["overcast"] is True and world.rebuilt()["overcast"] is True
        assert world.do(10)["overcast"] is False and world.rebuilt()["overcast"] is False

    def test_lines_from_before_there_was_overcast_are_still_corrected(self, world):
        world.do(5)
        path = world.folder / "garden" / "journal.jsonl"
        line = {k: v for k, v in world.lines[0].items() if k != "overcast"}
        path.write_text(json.dumps(line) + "\n", "utf-8")
        world.days[0] = DayInput(due=20, done=20)  # a phone synced
        world.next_day()
        assert world.service.refresh(None)["overcast"] is False
        assert [r["c"] for r in world.lines] == [1, 0]

    def test_a_backlog_is_foreseen(self, world):
        world.days[-1] = DayInput(due=20, done=20, overdue=60)
        world.service.refresh(None)
        world.now += DAY
        assert world.service.cached_state()["rain"] is True

    def test_no_rain_after_a_worked_day(self, world):
        world.do(3)
        world.next_day()
        assert world.service.cached_state()["rain"] is False
        assert world.service.refresh(None)["rain"] is False


class TestWateredNeverFalls:
    def test_undo_and_new_work_keep_the_level(self, world):
        world.do(20)
        assert world.do(15)["watered"] == 1.0
        assert world.do(25, extra=5, returning=5)["watered"] == 1.0
        assert world.lines[-1]["G"] == 1


class TestNewGarden:
    def test_archives_and_starts_at_week_zero_today(self, world):
        world.do(20)
        world.next_day()
        world.do(20)
        world.service.window_seen(1.0, 0.4)
        s = world.service.new_garden()
        assert s["day"] == "2026-07-02"
        assert (s["week"], s["watered"], s["event"]) == (0.0, 0.0, None)
        assert s["seen"] == {"watered": 0.0, "week": 0.0}
        assert world.rebuilt() == s
        archive = world.folder / "garden" / "archive-2026-07-02"
        assert len((archive / "journal.jsonl").read_text("utf-8").splitlines()) == 2
        # today is install day again: its own care counts, yesterday's does not
        assert world.service.refresh(None)["week"] == 0
        assert [r["G"] for r in world.lines] == [1]
        state = json.loads((world.folder / "garden" / "state.json").read_text("utf-8"))
        assert state["epoch"] == "2026-07-02"

    def test_with_no_garden_yet(self, world):
        assert world.service.new_garden() == world.service.cached_state()
        assert world.do(20)["watered"] == 1

    def test_during_a_refresh_the_old_garden_does_not_come_back(self, world):
        world.do(20)
        world.next_day()
        calls = []

        def once():
            if not calls:
                calls.append(1)
                world.service.new_garden()

        world.during_collect = once
        assert world.do(10)["week"] == 0
        lines = (world.folder / "garden" / "journal.jsonl").read_text("utf-8").splitlines()
        assert [json.loads(line)["G"] for line in lines] == [0.5]  # today only


class TestTerm:
    """The calendar and two dates set the week; the settings can change them."""

    def test_the_week_follows_the_calendar_without_any_study(self, world):
        weeks = []
        for _ in range(112):
            weeks.append(world.do(0)["week"])
            world.next_day()
        assert weeks == [week(n) for n in range(112)]
        assert (weeks[0], weeks[-1]) == (0, 16)
        assert world.service.cached_state()["rain"] is True
        assert world.service.refresh(None)["week"] == 16  # and after the end
        assert world.lines[-1]["G"] == 0

    def test_a_garden_starts_on_the_day_it_is_made(self, world):
        assert world.service.dates() == (standard(d(1)), d(1))
        world.do(20)
        assert (world.file["term_start"], world.file["term_end"]) == ("2026-07-01", "2026-10-20")
        world.now += 40 * DAY
        world.days += [DayInput(due=0)] * 40
        assert world.service.refresh(None)["week"] == week(40)
        assert world.file["term_start"] == "2026-07-01"  # resolved once

    def test_a_past_start_opens_at_its_week_and_counts_no_history(self, world):
        term = Term(d(1, 5), d(1, 9))
        world.service.configure(*term)
        assert world.service.cached_state()["week"] == week(0, term) > 7
        assert world.do(20)["week"] == week(0, term)
        assert (world.file["epoch"], world.file["term_start"]) == ("2026-07-01", "2026-05-01")
        assert [r["G"] for r in world.lines] == [1]
        assert world.service.cached_state()["seen"]["week"] == 0  # the window grows there

    def test_before_a_future_start_the_garden_waits(self, world):
        world.service.configure(d(3), None)
        weeks = []
        for _ in range(5):
            weeks.append(world.do(20)["week"])
            world.next_day()
        assert weeks[:3] == [0, 0, 0] and 0 < weeks[3] < weeks[4]
        assert world.file["epoch"] == "2026-07-01" and world.lines[0]["c"] == 1

    def test_a_garden_from_before_there_were_terms(self, world):
        world.do(20)
        old = {k: v for k, v in world.file.items() if not k.startswith("term_")}
        (world.folder / "garden" / "state.json").write_text(json.dumps(old), "utf-8")
        world.service = GardenService(world.folder, clock=lambda: world.now)
        world.next_day()
        assert world.service.cached_state()["week"] == week(1)
        world.service.refresh(None)
        assert (world.file["term_start"], world.file["term_end"]) == ("2026-07-01", "2026-10-20")

    def test_other_dates_move_the_week_and_nothing_else(self, world):
        for _ in range(5):
            world.do(20)
            world.next_day()
        world.do(10)
        before, lines = world.file, world.lines
        for start, end in [
            (None, d(20)), (None, d(30, 12)), (d(1, 3), None), (d(4), d(18)), (d(1, 12), None),
        ]:
            world.service.configure(start, end)
            shown = world.service.cached_state()
            assert shown == world.service.refresh(None) == world.rebuilt()
            term, today = world.service.dates()
            assert start in (None, term.start) and end in (None, term.end)
            assert shown["week"] == term.week(today) and shown["watered"] == 0.5
        assert world.file["epoch"] == before["epoch"]
        care = lambda rows: [{**r, "week": 0, "term": 0} for r in rows]
        assert care(world.lines) == care(lines)
        assert not list((world.folder / "garden").glob("archive-*"))

    def test_none_leaves_the_dates_as_they_are(self, world):
        world.service.configure(d(1, 6), d(1, 9))
        world.do(20)
        world.service.configure(None, None)
        world.do(20)
        assert world.service.dates()[0] == (d(1, 6), d(1, 9))
        assert world.again().dates()[0] == (d(1, 6), d(1, 9))

    def test_an_end_too_soon_after_the_start_is_not_used(self, world):
        world.service.configure(None, d(14))
        world.do(20)
        assert world.service.dates()[0] == standard(EPOCH)
        world.service.configure(None, d(15))
        assert world.service.dates()[0].end == d(15)

    def test_the_window_shows_growth_again_after_the_week_went_back(self, world):
        world.service.configure(d(1, 5), d(1, 9))
        s = world.do(20)
        world.service.window_seen(1, s["week"])
        world.service.configure(d(1), d(1, 9))
        assert world.service.refresh(None)["seen"]["week"] == 0
        world.next_day()
        s = world.do(20)
        assert s["seen"]["week"] == 0 < s["week"]

    def test_a_new_garden_starts_its_term_today(self, world):
        world.service.configure(d(1, 5), d(1, 9))
        world.do(20)
        world.next_day()
        assert world.service.new_garden()["week"] == 0
        assert world.service.refresh(None)["week"] == 0
        assert world.service.dates()[0] == (d(2), d(1, 9))
        assert (world.file["epoch"], world.file["term_start"]) == ("2026-07-02", "2026-07-02")

    def test_a_new_garden_too_close_to_the_chosen_end(self, world):
        world.service.configure(None, d(15))
        world.do(20)
        world.next_day()
        world.service.new_garden()
        assert world.service.dates()[0] == standard(d(2))

    def test_a_term_that_began_on_install_day_moves_with_it(self, world):
        """The rollover hour moved: today is the day before install day."""
        world.next_day()
        world.do(20)
        world.days.pop()
        world.now -= DAY
        world.do(20)
        assert (world.file["epoch"], world.file["term_start"]) == ("2026-07-01", "2026-07-01")
        assert world.file["term_end"] == "2026-10-21"


class TestDamage:
    def test_lost_state_file_keeps_the_garden(self, world):
        world.do(20)
        world.next_day()
        world.do(20)
        (world.folder / "garden" / "state.json").write_text("{torn", "utf-8")
        assert world.service.cached_state()["week"] == week(1)
        assert world.service.refresh(None)["week"] == week(1)
        assert (world.file["epoch"], world.lines[-1]["G"]) == ("2026-07-01", 2)
        assert list((world.folder / "garden").glob("state.json.bad-*"))

    @pytest.mark.parametrize("junk", [None, 7, [], ["2026-05-01"], ["2026-05-01", None],
                                      ["2026-09-01", "2026-05-01"], [[], {}]])
    def test_a_lost_state_file_leaves_the_dates_in_the_journal(self, world, junk):
        term = Term(d(1, 5), d(1, 9))
        world.do(20)
        world.service.configure(*term)
        world.do(20)
        (world.folder / "garden" / "state.json").unlink()
        assert world.again().dates()[0] == term
        path = world.folder / "garden" / "journal.jsonl"
        path.write_text(json.dumps({**world.lines[0], "term": junk}) + "\n", "utf-8")
        assert world.again().dates()[0] == standard(EPOCH)

    def test_everything_unreadable_starts_fresh_and_keeps_the_files(self, world):
        world.do(20)
        for name in ("state.json", "journal.jsonl"):
            (world.folder / "garden" / name).write_bytes(b"\xff\x00garbage")
        assert world.service.cached_state()["week"] == 0.0
        assert world.service.refresh(None)["watered"] == 1
        assert len(world.lines) == 1
        kept = {p.name.split(".bad-")[0] for p in
                (world.folder / "garden").glob("*.bad-*")}
        assert kept == {"state.json", "journal.jsonl"}


def test_clock_set_back_before_install_day_keeps_growth_and_history(world):
    for _ in range(3):
        world.do(20)
        world.next_day()
    world.do(20)
    # a garden installed on day three, seen from day one
    path = world.folder / "garden" / "state.json"
    path.write_text(json.dumps({**json.loads(path.read_text("utf-8")), "epoch": "2026-07-03"}), "utf-8")
    journal = (world.folder / "garden" / "journal.jsonl").read_text("utf-8")
    world.days = world.days[:1]
    world.now = NOON
    s = world.service.refresh(None)
    assert s["day"] == "2026-07-01"
    assert (world.folder / "garden" / "journal.jsonl").read_text("utf-8") == journal
    assert json.loads(path.read_text("utf-8"))["epoch"] == "2026-07-03"


def test_the_main_thread_is_not_held_up_by_a_slow_refresh(world):
    collecting, release = threading.Event(), threading.Event()

    def slow():
        collecting.set()
        assert release.wait(5)

    world.do(5)
    world.during_collect = slow
    t = threading.Thread(target=lambda: world.do(10))
    t.start()
    assert collecting.wait(5)
    world.service.beat_started(0.0, 0.25, 7)  # returns while collecting
    assert world.service.cached_state()["event"]["since"] == 7
    release.set()
    t.join(5)
    # the report made meanwhile is kept, and only the rest is owed
    assert world.service.cached_state()["event"] == {
        "from": 0.25, "to": 0.5, "since": None,
    }


def test_many_threads_leave_a_valid_file(world):
    errors = []

    def hammer(f):
        try:
            for i in range(15):
                f(i)
        except Exception as e:  # noqa: BLE001 - reported below
            errors.append(e)

    world.do(10)
    jobs = [
        lambda i: world.service.refresh(None),
        lambda i: world.service.beat_started(0.0, 0.5, i),
        lambda i: world.service.window_seen(0.5, 0.1),
        lambda i: world.service.cached_state(),
    ]
    threads = [threading.Thread(target=hammer, args=(j,)) for j in jobs]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert errors == []
    s = world.rebuilt()
    assert s["watered"] == 0.5 and s["seen"]["watered"] == 0.5


class TestUnwritableFolder:
    """A read-only folder or a full disk: nothing is raised, the garden is shown
    from memory, and the service says so until a write succeeds."""

    @pytest.fixture
    def disk(self, monkeypatch):
        real = store._create

        class Disk:
            full = True

        def create(path):
            if Disk.full:
                raise PermissionError("read-only")
            return real(path)

        monkeypatch.setattr(store, "_create", create)
        return Disk

    def test_it_is_reported_and_the_garden_still_shows(self, world, disk):
        assert world.service.file_error is None
        state = world.do(20)
        assert isinstance(world.service.file_error, PermissionError)
        assert state["watered"] == 1 and state["week"] == 0
        assert world.service.cached_state() == state
        world.service.beat_started(0, 1, 5)
        assert world.service.cached_state()["event"]["since"] == 5
        world.service.window_seen(1, 0)
        assert world.service.cached_state()["seen"] == {"watered": 1, "week": 0}

    def test_it_is_all_saved_once_it_can_be(self, world, disk):
        for _ in range(3):
            last = world.do(20)
            world.next_day()
        assert last["week"] == week(2)
        disk.full = False
        assert world.do(0)["week"] == week(3)
        assert world.service.file_error is None
        assert world.rebuilt()["week"] == week(3)
        lines = (world.folder / "garden" / "journal.jsonl").read_text("utf-8").splitlines()
        assert [json.loads(line)["done"] for line in lines] == [20, 20, 20, 0]

    def test_a_disk_that_fills_up_later(self, world, disk):
        disk.full = False
        world.do(10)
        kept = world.rebuilt()
        disk.full = True
        assert world.do(20)["watered"] == 1
        assert world.service.file_error and world.rebuilt() == kept

    def test_a_file_that_cannot_be_read_is_not_written_over(self, world, monkeypatch):
        world.do(20)
        path = type(world.folder)
        real = path.read_bytes

        def read_bytes(self):
            raise PermissionError("not yours")

        monkeypatch.setattr(path, "read_bytes", read_bytes)
        world.do(20)
        assert isinstance(world.service.file_error, PermissionError)
        monkeypatch.setattr(path, "read_bytes", real)
        assert world.rebuilt()["watered"] == 1
        world.do(20)
        assert world.service.file_error is None


def test_a_new_garden_that_cannot_start_leaves_the_old_one(world, monkeypatch):
    before = world.do(20)
    real = os.replace

    def replace(source, target):
        if "archive-" in str(target) and str(source).endswith("journal.jsonl"):
            raise PermissionError("in use")
        real(source, target)

    monkeypatch.setattr(os, "replace", replace)
    with pytest.raises(PermissionError):
        world.service.new_garden()
    assert world.service.cached_state() == before == world.rebuilt()
    assert world.do(20) == before


class TestChosenDates:
    """Dates chosen for one garden. Those in Anki's settings, which every profile
    shares, count only until then."""

    def test_they_win_over_the_shared_ones_and_last(self, world):
        world.do(5)
        world.service.configure(d(1, 6), None)
        assert world.service.chosen() == (d(1, 6), None)
        world.service.choose(None, d(30, 9))
        assert world.service.dates()[0] == (EPOCH, d(30, 9))
        world.do(6)
        again = world.again()
        again.configure(d(1, 6), None)
        assert again.chosen() == (None, d(30, 9))
        assert again.dates()[0] == (EPOCH, d(30, 9))

    def test_a_new_garden_keeps_only_the_end(self, world):
        world.do(5)
        world.service.configure(d(1, 6), None)
        world.service.choose(d(2, 6), d(30, 9))
        world.service.new_garden()
        assert world.service.chosen() == (None, d(30, 9))
        world.do(5)
        assert world.service.dates()[0] == (EPOCH, d(30, 9))

    def test_during_a_refresh(self, world):
        world.do(5)
        world.during_collect = lambda: world.service.choose(d(1, 6), d(30, 9))
        assert world.do(6)["week"] == Term(d(1, 6), d(30, 9)).week(EPOCH)
        assert world.file["term_start"] == "2026-06-01" and world.file["chose"]


class TestBringBack:
    def test_nothing_to_bring_back(self, world):
        world.do(5)
        before = world.file
        assert not world.service.can_bring_back()
        assert world.service.bring_back() is None and world.file == before

    def test_undoes_a_reset_and_counts_the_days_between(self, world):
        world.do(20)
        world.next_day()
        world.do(20)
        world.service.choose(d(1, 6), d(30, 9))
        kept = world.do(20)
        world.service.new_garden()
        world.next_day()
        world.do(10)
        assert world.service.can_bring_back()
        s = world.service.bring_back()
        assert s["day"] == "2026-07-03"
        assert s["week"] == Term(d(1, 6), d(30, 9)).week(d(3)) > kept["week"]
        world.do(10)
        assert [r["G"] for r in world.lines] == [1, 2, 2.5]
        assert world.file["epoch"] == "2026-07-01"

    def test_twice_is_as_before_however_often(self, world):
        world.do(20)
        world.service.choose(None, d(30, 9))
        world.service.new_garden()
        world.service.choose(None, d(30, 10))
        ends = []
        for _ in range(4):
            world.service.bring_back()
            world.do(20)
            ends.append(world.service.dates()[0].end)
        assert ends == [d(30, 9), d(30, 10)] * 2
        assert len(list((world.folder / "garden").glob("archive-*"))) == 1

    def test_an_old_garden_keeps_its_dates_whatever_the_shared_ones_say(self, world):
        world.do(20)
        world.service.new_garden()
        world.do(20)
        world.service.configure(d(1, 5), d(30, 12))
        world.service.bring_back()
        world.do(20)
        assert world.service.dates()[0] == standard(EPOCH)

    def test_what_cannot_be_moved_leaves_everything(self, world, monkeypatch):
        world.do(20)
        world.service.new_garden()
        before = world.do(5)
        real = os.replace

        def replace(source, target):
            if "archive-" in str(source) and str(source).endswith("state.json"):
                raise PermissionError("in use")
            real(source, target)

        monkeypatch.setattr(os, "replace", replace)
        with pytest.raises(PermissionError):
            world.service.bring_back()
        monkeypatch.setattr(os, "replace", real)
        assert world.service.cached_state() == before == world.rebuilt()
        assert world.service.can_bring_back() and world.service.bring_back()["watered"] == 1


class TestThirst:
    def test_missed_days_are_foreseen_and_then_measured(self, world):
        world.do(20)
        world.next_day()
        world.do(0)
        for _ in range(3):
            world.next_day()
        assert world.service.cached_state()["thirst"] == 3.0  # nobody has looked yet
        assert world.do(0, waiting_days=3)["thirst"] == 3.0
        assert world.rebuilt()["thirst"] == world.lines[-1]["thirst"] == 3.0
        assert world.do(5, waiting_days=0)["thirst"] == 3.0  # the old cards went first

    def test_study_quenches_it_for_the_next_day_and_growth_stays(self, world):
        world.do(20)
        for _ in range(2):
            world.next_day()
            world.do(0)
        world.next_day()
        before = world.do(0)
        assert before["thirst"] == 2.0
        after = world.do(20)
        assert after["thirst"] == 2.0 and after["watered"] == 1.0  # the page does the sum
        assert after["week"] == before["week"]
        world.next_day()
        assert world.do(0)["thirst"] == 0.0

    def test_a_new_garden_is_not_thirsty(self, world):
        world.do(20)
        for _ in range(4):
            world.next_day()
            world.do(0)
        assert world.service.new_garden()["thirst"] == 0.0
        assert world.do(0)["thirst"] == 0.0


class TestEarned:
    @pytest.fixture(autouse=True)
    def earned(self, world):
        world.service.grow_by(True, True)

    def test_bare_until_somebody_studies(self, world):
        assert world.do(0)["week"] == world.service.cached_state()["week"] == -1
        world.next_day()
        assert world.do(0)["week"] == -1  # the calendar alone brings nothing
        half = world.do(10)["week"]
        assert 0 < half < world.do(20)["week"] < 2 * half  # the first of it grows the fastest

    def test_six_days_a_week_fill_it_by_the_end(self, world):
        for n in range(112):
            last = world.do(0 if n % 7 == 6 else 20)["week"]
            world.next_day()
        assert last > 15.5

    def test_missed_days_cost_nothing_until_all_has_withered(self, world):
        for _ in range(30):
            world.do(20)
            world.next_day()
        weeks = []
        for _ in range(18):
            weeks.append(world.do(0)["week"])
            world.next_day()
        assert len(set(weeks[:11])) == 1
        assert all(a > b for a, b in zip(weeks[10:15], weeks[11:])) and weeks[-1] == -1
        assert world.do(20)["week"] > 0  # and it can be earned again

    def test_reviving_brings_back_all_that_was_earned_and_no_more(self, world):
        for _ in range(30):
            world.do(20)
            world.next_day()
        best = world.do(0)["week"]
        for _ in range(18):
            world.next_day()
            gone = world.do(0)
        assert gone["week"] == -1 and gone["thirst"] == 10
        world.service.revive()
        at_once = world.service.cached_state()  # before anything is measured again
        assert at_once["week"] == pytest.approx(best) and at_once["thirst"] == 0
        assert world.do(0)["week"] == pytest.approx(best) and world.rebuilt()["thirst"] == 0
        for n in range(1, 4):  # from then on missed days count as they always do
            world.next_day()
            assert world.do(0)["thirst"] == n
        assert world.service.cached_state()["week"] == pytest.approx(best)

    def test_without_wilting_nothing_is_lost(self, world):
        world.service.grow_by(True, False)
        for _ in range(10):
            world.do(20)
            world.next_day()
        before = world.do(0)["week"]
        for _ in range(20):
            world.next_day()
            world.do(0)
        assert world.service.cached_state()["week"] == before

    def test_the_window_sees_the_first_plants_as_new(self, world):
        s = world.do(20)
        assert s["seen"]["week"] == -1 < s["week"]
        world.service.window_seen(1, s["week"])
        assert world.service.cached_state()["seen"]["week"] == s["week"]

    def test_the_page_knows_what_the_next_days_bring(self, world):
        before = world.do(10)
        tomorrow = before["ahead"][1]
        done = world.do(20)
        assert before["week"] < before["ahead"][0] == pytest.approx(done["week"], abs=1e-3)
        assert done["ahead"][0] == pytest.approx(done["week"], abs=1e-3)
        world.next_day()
        assert world.service.cached_state()["ahead"][0] == pytest.approx(tomorrow, abs=1e-3)
        assert world.do(20)["week"] == pytest.approx(tomorrow, abs=1e-3)

    def test_the_calendar_has_no_such_list(self, world):
        world.service.grow_by(False, True)
        assert world.do(20)["ahead"] == []

    def test_switching_back_to_the_calendar(self, world):
        world.do(0)
        for _ in range(10):
            world.next_day()
        world.service.grow_by(False, True)
        assert world.do(0)["week"] == week(10)
