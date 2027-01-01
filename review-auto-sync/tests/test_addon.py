"""When it syncs, and the log: the add-on with a stand-in for Anki's window and clock."""

import ast
import importlib
import json
import sys
from pathlib import Path
from types import SimpleNamespace as NS
from unittest.mock import MagicMock

import pytest

FOLDER = Path(__file__).parent.parent
PACKAGE = FOLDER / "reviewautosync"
HOOKS = ("profile_did_open", "profile_will_close", "state_did_change", "reviewer_did_answer_card",
         "operation_did_execute", "sync_will_start", "sync_did_finish", "top_toolbar_did_init_links",
         "reviewer_will_answer_card")


class Timer:
    clock = None  # the test's

    def __init__(self, *_):
        self.timeout, self.due = NS(), None

    def setSingleShot(self, _on):
        pass

    def start(self, ms):
        self.due = Timer.clock.now + ms / 1000

    def stop(self):
        self.due = None


@pytest.fixture
def anki(tmp_path, monkeypatch):
    for name in [n for n in sys.modules if n.split(".")[0] in ("aqt", "reviewautosync")]:
        monkeypatch.delitem(sys.modules, name)
    it = NS(now=1000.0, jobs=[], stamps=(1, 1, 0), hooks=NS(**{name: [] for name in HOOKS}))
    Timer.clock = it
    mw = it.mw = MagicMock()
    mw.addonManager.getConfig.return_value = json.loads((PACKAGE / "config.json").read_text())
    mw.pm.collectionPath.return_value = str(tmp_path / "collection.anki2")
    mw.state, mw.safeMode, mw.restoring_backup, mw._background_op_count = "deckBrowser", False, False, 0
    mw.progress.busy.return_value = mw.media_syncer.is_syncing.return_value = False
    mw.col.db.all.side_effect = lambda _sql: [it.stamps]
    mw.col.decks.name_if_exists.side_effect = {1: "Biology", 2: "History"}.get
    mw.reviewer.state = "question"
    qt = MagicMock(QTimer=Timer, QObject=type("QObject", (), {"__init__": lambda self, *_: None}))
    qt.QApplication.activeModalWidget.return_value = None
    qt.QApplication.activeWindow.return_value = mw

    class Op:
        def __init__(self, parent, op, success):
            self.success = success

        def failure(self, call):
            self.failed = call
            return self

        def run_in_background(self):
            it.jobs.append(self)

    monkeypatch.setitem(sys.modules, "aqt", NS(gui_hooks=it.hooks, mw=mw))
    monkeypatch.setitem(sys.modules, "aqt.qt", qt)
    monkeypatch.setitem(sys.modules, "aqt.operations", NS(QueryOp=Op))
    monkeypatch.setitem(sys.modules, "aqt.utils", NS(qconnect=lambda signal, call: None, tooltip=MagicMock()))
    monkeypatch.setattr(sys, "platform", "linux")  # no real sleep notices
    addon = it.addon = importlib.import_module("reviewautosync")
    monkeypatch.setattr(addon, "monotonic", lambda: it.now)
    monkeypatch.setattr(addon.Network, "offline", lambda _self: False)
    it.sync = addon.sync

    def emit(name, *args):
        for call in getattr(it.hooks, name):
            call(*args)

    def state(new):
        old, mw.state = mw.state, new
        emit("state_did_change", new, old)

    def answer(count=1, first=0, deck=1):
        for n in range(first, first + count):
            emit("reviewer_did_answer_card", mw.reviewer, NS(id=n, did=deck, odid=0), 3)

    def wait(seconds):
        """The clock goes on, and the add-on's timer with it."""
        end = it.now + seconds
        while it.sync.timer.due is not None and it.sync.timer.due <= end:
            it.now = max(it.now, it.sync.timer.due)
            it.sync.timer.stop()
            it.sync.try_sync()
        it.now = end

    def done(status="Synced", **more):
        it.jobs[-1].success(addon.Outcome(status, **more))

    it.emit, it.state, it.answer, it.wait, it.done = emit, state, answer, wait, done
    emit("profile_did_open")
    state("review")
    return it


def test_after_every_20_cards(anki):
    anki.answer(19)
    anki.wait(5)
    assert not anki.jobs
    anki.answer(1, first=19)
    anki.wait(1)
    assert len(anki.jobs) == 1
    anki.done()
    row = anki.sync.history.rows[0]
    assert (row["cards"], row["decks"], row["status"]) == (20, [["Biology", 20, 20]], "Synced")


def test_after_a_pause_and_not_twice(anki):
    anki.answer(2)
    anki.wait(29)
    assert not anki.jobs
    anki.wait(2)
    assert len(anki.jobs) == 1
    anki.done()
    anki.wait(60)
    assert len(anki.jobs) == 1


def test_when_a_deck_is_left(anki):
    anki.answer(1)
    anki.state("deckBrowser")
    anki.wait(2)
    assert len(anki.jobs) == 1


def test_a_key_stops_it_and_the_cards_are_sent_later(anki):
    anki.answer(3)
    anki.wait(31)
    anki.sync.activity()
    anki.mw.col.abort_sync.assert_called()
    anki.done("Postponed")
    assert anki.sync.answers == 3
    anki.wait(40)
    assert len(anki.jobs) == 2


def test_it_stops_and_says_so_when_anki_has_to_ask(anki):
    anki.answer(1)
    anki.wait(31)
    anki.done("Manual sync needed")
    assert anki.sync.status() == "Sync needs attention"
    anki.answer(30, first=5)
    anki.wait(3600)
    assert len(anki.jobs) == 1


def test_offline_it_waits_longer_each_time_and_keeps_the_cards(anki):
    anki.answer(1)
    anki.wait(31)
    for tries, pause in ((1, 60), (2, 120), (3, 300)):
        assert len(anki.jobs) == tries
        anki.done("No connection")
        anki.wait(pause - 2)
        assert len(anki.jobs) == tries
        anki.wait(4)
    assert anki.sync.answers == 0 and anki.sync.history.inflight[2] == 1  # on their way again
    anki.done()
    assert anki.sync.status().startswith("Synced")


def test_switched_off_it_does_nothing(anki):
    anki.sync.config.update({key: 0 if type(value) is int else False for key, value in anki.sync.config.items()})
    anki.answer(50)
    anki.state("deckBrowser")
    anki.wait(7200)
    assert not anki.jobs


def test_signed_out_it_asks_to_sign_in(anki):
    anki.mw.pm.sync_auth.return_value = None
    anki.answer(1)
    anki.wait(31)
    assert not anki.jobs and "Sign in" in anki.sync.history.notice


def test_an_error_of_its_own_stops_it_and_not_anki(anki):
    anki.mw.col.decks.name_if_exists.side_effect = RuntimeError("broken")
    anki.answer(1)
    assert anki.sync.active is False and "Restart Anki" in anki.sync.history.notice


def test_the_log_is_kept_without_card_numbers_and_survives_a_broken_file(anki):
    anki.answer(1, first=987654)
    anki.wait(31)
    anki.done()
    path = anki.sync.history.path
    assert "987654" not in path.read_text(encoding="utf-8")
    assert anki.addon.History(path.parent).rows == anki.sync.history.rows
    path.write_text("not a log", encoding="utf-8")
    broken = anki.addon.History(path.parent)
    assert broken.rows == [] and broken.warning and not broken.writable


def test_what_ships():
    manifest = json.loads((PACKAGE / "manifest.json").read_text())
    assert manifest["package"] == "reviewautosync" and manifest["human_version"].count(".") == 2
    for path in PACKAGE.glob("*.py"):
        ast.parse(path.read_text(encoding="utf-8"), str(path), feature_version=(3, 9))
