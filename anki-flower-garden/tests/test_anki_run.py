"""The runner's decisions that need no Anki."""

import ast
import importlib.util
from datetime import date
from pathlib import Path

import pytest

FILE = Path(__file__).parent.parent / "tools" / "anki_run" / "run.py"


@pytest.fixture(scope="module")
def run():
    spec = importlib.util.spec_from_file_location("garden_anki_run", FILE)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


SUPPORT = "/Users/x/Library/Application Support/AnkiProgramFiles/.venv/bin/"


@pytest.mark.parametrize("program, arguments", [
    ("/Applications/Anki.app/Contents/MacOS/Anki", ""),
    ("/Users/x/My Apps/Anki.app/Contents/MacOS/launcher", "-p A"),
    ("/x/venv/bin/python", "-c import aqt; aqt.run() -b /private/tmp/a/base"),
    (SUPPORT + "python3", "-c import aqt, sys; sys.argv[0] = 'Anki'; aqt.run()"),
    ("/x/Python.app/Contents/MacOS/Python", "-I -m aqt"),
    ("/x/venv/bin/python3.13", SUPPORT + "anki -b y"),
    ("/usr/bin/anki", ""),
])
def test_every_way_to_run_anki_is_seen(run, program, arguments):
    assert run.is_anki(program, f"{program} {arguments}")


@pytest.mark.parametrize("program, arguments", [
    ("/usr/bin/python3", "-B /x/anki-garden/tools/anki_run/run.py all"),
    ("uv", "run --python 3.13 python -B /x/tools/anki_run/run.py play"),
    ("/bin/zsh", "-c /Applications/Anki.app/Contents/MacOS/Anki; python -c import aqt"),
    ("/usr/bin/vim", "/x/bin/anki"),
])
def test_and_nothing_else_is(run, program, arguments):
    assert not run.is_anki(program, f"{program} {arguments}")


@pytest.mark.parametrize("weeks, days, away", [(9, 45, 7), (1, 5, 4), (16, 80, 7), (2.5, 12, 7)])
def test_play_starts_a_day_with_something_to_grow(run, weeks, days, away):
    seed = run.play_seed(weeks, False)
    assert (seed["full_days"], seed["away"]) == (days, away)
    assert seed["left"] == 40 and seed["new"] > 0
    assert not seed.get("done") and not seed.get("settled")


def test_play_on_day_one_is_a_fresh_install(run):
    assert run.play_seed(9, True)["full_days"] == 0


def test_dates_in_the_settings_are_days_from_today(run):
    assert run.term() == {}
    dates = run.term(-60, 51)
    start, end = (date.fromisoformat(dates[key]) for key in ("start", "end"))
    assert (end - start).days == 111 and start < date.today()
    assert list(run.term(**run.TODAY)) == ["start"]


@pytest.mark.parametrize("words", [
    "play --weeks 0", "play --weeks 17", "play --hour 24", "play --day-one --weeks 3",
    "partial --weeks 3", "play partial", "nothing",
])
def test_wrong_arguments_start_nothing(run, monkeypatch, words):
    def never(*_args):
        raise AssertionError("started")

    monkeypatch.setattr(run, "play", never)
    monkeypatch.setattr(run, "run", never)
    monkeypatch.setattr("sys.argv", ["run.py", *words.split()])
    with pytest.raises(SystemExit) as stop:
        run.main()
    assert stop.value.code == 2


def test_every_tool_loads():
    """Anki shows a broken add-on in a window and goes on without it, so a driver that does not
    load would look like a slow run."""
    for path in sorted((Path(__file__).parents[1] / "tools").rglob("*.py")):
        ast.parse(path.read_text(encoding="utf-8"), str(path), feature_version=(3, 9))
