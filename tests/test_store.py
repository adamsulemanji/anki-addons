"""The garden file: round trip, reinstall, one line a day, archive, damage."""

import json
import os
import shutil
import subprocess
import sys
from datetime import date

import pytest

from anki_garden.store import GardenFile, GardenStore, iso_date, number


def record(day, **over):
    return {
        "date": day, "due": 40, "done": 20, "c": 0.5, "G": 5.0, "week": 1.0,
        "K": 0.2, "rain": False, "overcast": False, "streak": 3, "mercy": False,
        **over,
    }


def garden():
    return GardenFile(
        epoch="2026-07-01", term_start="2026-07-13", term_end="2026-11-24", day="2026-07-09", day_ends=1.5e9, shown=0.3,
        event={"from": 0.1, "to": 0.3, "since": 99}, seen_watered=0.2, seen_week=1.4,
    )


@pytest.fixture
def store(tmp_path):
    return GardenStore(tmp_path)


def names(store):
    return sorted(p.name for p in store.garden_dir.iterdir())


class TestState:
    def test_missing_is_fresh_and_creates_nothing(self, store):
        assert store.load() == GardenFile()
        assert not store.garden_dir.exists()

    def test_round_trip_leaves_no_temp_files(self, store):
        for _ in range(3):
            store.save(garden())
        assert store.load() == garden()
        assert names(store) == ["state.json"]

    def test_meadow_file_keeps_its_epoch(self, store):
        store.garden_dir.mkdir()
        store.state_path.write_text(json.dumps({
            "version": 1, "epoch_day": 5000, "epoch_date": "2026-07-01",
            "planted": {"0": {"species": "foxglove", "day": 5000}},
            "milestones": {}, "memory": {"last_day": 3, "v_disp": 1, "k_disp": 0},
            "first_weed_pulled_day": None,
        }), "utf-8")
        assert store.load() == GardenFile(epoch="2026-07-01")

    @pytest.mark.parametrize("field,bad", [
        ("epoch", 7), ("epoch", "soon"), ("day", None), ("shown", "x"),
        ("shown", float("nan")), ("event", [1]), ("event", {"from": 1}),
        ("seen_week", {}), ("term_start", "13 July"), ("term_end", 20261124),
    ])
    def test_a_bad_field_falls_back_alone(self, store, field, bad):
        store.save(garden())
        data = json.loads(store.state_path.read_text("utf-8"))
        data[field] = bad
        store.state_path.write_text(json.dumps(data), "utf-8")
        loaded = store.load()
        assert getattr(loaded, field) == getattr(GardenFile(), field)
        assert loaded.seen_watered == 0.2

    @pytest.mark.parametrize("raw", [b"", b"{\"epoch\": \"2026", b"[]", b"\xff\xfe\x00"])
    def test_unreadable_file_is_kept_aside(self, store, raw):
        store.garden_dir.mkdir()
        store.state_path.write_bytes(raw)
        assert store.load(keep_bad=False) == GardenFile()
        assert names(store) == ["state.json"]
        assert store.load() == GardenFile()
        (aside,) = store.garden_dir.iterdir()
        assert aside.name.startswith("state.json.bad-") and aside.read_bytes() == raw
        store.save(garden())
        assert store.load() == garden()


class TestBusyFile:
    """Windows: a scanner or a backup has the file open for a moment."""

    def busy(self, monkeypatch, times):
        real, calls = os.replace, []

        def replace(source, target):
            calls.append(target)
            if len(calls) <= times:
                raise PermissionError("in use")
            real(source, target)

        monkeypatch.setattr(os, "replace", replace)

    def test_is_tried_again(self, store, monkeypatch):
        self.busy(monkeypatch, 3)
        store.save(garden())
        assert store.load() == garden() and names(store) == ["state.json"]

    def test_that_stays_busy_keeps_the_old_file(self, store, monkeypatch):
        store.save(garden())
        self.busy(monkeypatch, 99)
        with pytest.raises(PermissionError):
            store.save(GardenFile())
        assert store.load() == garden() and names(store) == ["state.json"]


class TestJournal:
    def test_empty(self, store):
        assert store.read_journal() == [] and store.last_record() is None

    def test_one_line_per_day_replaced_or_added(self, store):
        store.record_days([record("2026-07-01")])
        store.record_days([record("2026-07-02", done=1)])
        store.record_days([record("2026-07-02", done=2)])
        assert store.read_journal() == [
            record("2026-07-01"), record("2026-07-02", done=2)
        ]
        assert len(store.journal_path.read_text("utf-8").splitlines()) == 2
        assert store.last_record() == record("2026-07-02", done=2)

    def test_days_stay_in_order(self, store):
        for d in ("2026-07-03", "2026-07-01", "2026-07-02"):
            store.record_days([record(d)])
        assert [r["date"] for r in store.read_journal()] == [
            "2026-07-01", "2026-07-02", "2026-07-03"
        ]

    def test_unchanged_record_is_not_rewritten(self, store):
        store.record_days([record("2026-07-01")])
        before = store.journal_path.stat().st_ino
        store.record_days([record("2026-07-01")])
        assert store.journal_path.stat().st_ino == before

    def test_floats_survive_exactly(self, store):
        store.record_days([record("2026-07-01", c=2 / 3)])
        assert store.last_record()["c"] == 2 / 3

    def test_missing_keys_rejected(self, store):
        with pytest.raises(ValueError, match="streak"):
            store.record_days([{"date": "2026-07-01"}])

    def test_last_record_of_a_long_journal(self, store):
        lines = [record(f"{y}-{m:02d}-{d:02d}") for y in (2026, 2027)
                 for m in range(1, 13) for d in range(1, 29)]
        store.garden_dir.mkdir()
        store.journal_path.write_text("".join(json.dumps(r) + "\n" for r in lines), "utf-8")
        assert store.last_record() == lines[-1]
        with open(store.journal_path, "a", encoding="utf-8") as f:
            f.write("x" * 5000)  # damage longer than the tail that is read
        assert store.last_record() == lines[-1]

    def test_newest_record_up_to_a_day(self, store):
        for d in ("2026-07-02", "2026-07-03", "2026-07-05"):
            store.record_days([record(d)])
        dates = [store.last_record(d)["date"][-1] for d in
                 ("2026-07-03", "2026-07-04", "2026-07-09", "2026-07-01")]
        assert dates == ["3", "3", "5", "5"]  # none that early: the newest

    def test_torn_line_is_skipped_and_the_damaged_file_kept(self, store):
        store.record_days([record("2026-07-01")])
        good = store.journal_path.read_bytes()
        store.journal_path.write_bytes(good + b'{"date": "2026-07-02", "du')
        assert store.last_record() == record("2026-07-01")
        store.record_days([record("2026-07-02")])
        assert [r["date"] for r in store.read_journal()] == ["2026-07-01", "2026-07-02"]
        (aside,) = store.garden_dir.glob("journal.jsonl.bad-*")
        assert aside.read_bytes().startswith(good)

    def test_meadow_lines_are_readable(self, store):
        old = {"date": "2026-07-01", "c": 1.0, "G": 5.0, "slots": 5, "V": 0.9,
               "K": 0.2, "weather": "golden", "events": []}
        store.garden_dir.mkdir()
        store.journal_path.write_text(json.dumps(old) + "\n", "utf-8")
        assert store.last_record() == old


class TestArchive:
    def test_nothing_to_archive(self, store):
        assert store.archive(date(2026, 7, 9)) is None

    def test_moves_both_files_and_never_overwrites(self, store):
        for n in (1, 2):
            store.save(garden())
            store.record_days([record("2026-07-01", done=n)])
            store.archive(date(2026, 7, 9))
            assert store.load() == GardenFile() and store.read_journal() == []
        assert names(store) == ["archive-2026-07-09", "archive-2026-07-09-2"]
        for folder, n in (("archive-2026-07-09", 1), ("archive-2026-07-09-2", 2)):
            line = (store.garden_dir / folder / "journal.jsonl").read_text("utf-8")
            assert json.loads(line)["done"] == n
            assert (store.garden_dir / folder / "state.json").exists()


    def test_a_newer_archive_never_gets_an_older_number(self, store):
        """Bringing one back frees its number."""
        for n in (1, 2):
            store.record_days([record("2026-07-01", done=n)])
            store.archive(date(2026, 7, 9))
        (store.garden_dir / "archive-2026-07-09" / "journal.jsonl").unlink()
        (store.garden_dir / "archive-2026-07-09").rmdir()
        store.record_days([record("2026-07-01", done=3)])
        assert store.archive(date(2026, 7, 9)).name == "archive-2026-07-09-3"
        store.record_days([record("2026-07-01", done=4)])
        store.bring_back(date(2026, 7, 9))
        assert store.read_journal()[0]["done"] == 3

    def test_numbers_are_numbers_and_other_folders_are_left_alone(self, store):
        for name in ("archive-2026-07-09-2", "archive-2026-07-09-10", "archive-old"):
            (store.garden_dir / name).mkdir(parents=True)
            (store.garden_dir / name / "journal.jsonl").write_text("", "utf-8")
        (store.garden_dir / "archive-2026-07-10").mkdir()  # empty
        assert store.last_archive().name == "archive-2026-07-09-10"

    @pytest.mark.parametrize("stuck", ["state.json", "journal.jsonl"])
    @pytest.mark.parametrize("way_back", ["free", "stuck"])
    def test_a_failed_move_changes_nothing(self, store, monkeypatch, stuck, way_back):
        store.save(garden())
        store.record_days([record("2026-07-01"), record("2026-07-02")])
        before = store.load(), store.read_journal(), names(store)
        real = os.replace

        def replace(source, target):
            going = "archive-" in str(target)
            if (going and str(source).endswith(stuck)) or (not going and way_back == "stuck"):
                raise PermissionError("in use")
            real(source, target)

        monkeypatch.setattr(os, "replace", replace)
        with pytest.raises(PermissionError):
            store.archive(date(2026, 7, 9))
        assert (store.load(), store.read_journal()) == before[:2]
        if way_back == "free":
            assert names(store) == before[2]

    def test_no_folder_to_move_to(self, store, monkeypatch):
        store.save(garden())
        store.record_days([record("2026-07-01")])

        def mkdir(self, *args, **kw):
            raise PermissionError("read-only")

        monkeypatch.setattr(type(store.garden_dir), "mkdir", mkdir)
        with pytest.raises(PermissionError):
            store.archive(date(2026, 7, 9))
        assert store.load() == garden() and len(store.read_journal()) == 1


@pytest.mark.parametrize("text", [
    None, 5, [], "", "yesterday", "20260701", "2026-W27-3", "0001-01-01",
    "9999-12-31", "1970-01-01", "2026-07-01T00:00", 10**400,
])
def test_not_a_date(text):
    assert iso_date(text) is None


@pytest.mark.parametrize("value", [10**400, -(10**400), 1e999, float("nan"), True, "1", None])
def test_not_a_number(value):
    assert number(value, 7.0) == 7.0


def test_the_garden_survives_a_reinstall(tmp_path):
    addon = tmp_path / "addons21" / "anki_garden"
    addon.mkdir(parents=True)
    store = GardenStore(tmp_path / "profile")
    store.save(garden())
    store.record_days([record("2026-07-01")])
    shutil.rmtree(addon)
    addon.mkdir(parents=True)
    again = GardenStore(tmp_path / "profile")
    assert again.load() == garden()
    assert again.read_journal() == [record("2026-07-01")]


@pytest.mark.skipif(sys.platform != "win32", reason="Windows permissions")
def test_a_folder_windows_protects_is_an_error_at_once(store):
    """tempfile.mkstemp went on trying names there, and Anki waited with it."""
    store.save(garden())
    folder, everyone = str(store.garden_dir), "*S-1-1-0"
    subprocess.run(["icacls", folder, "/deny", f"{everyone}:(WD,AD)"], check=True)
    try:
        with pytest.raises(PermissionError):
            store.save(GardenFile())
    finally:
        subprocess.run(["icacls", folder, "/remove:d", everyone], check=True)
    assert store.load() == garden() and names(store) == ["state.json"]
