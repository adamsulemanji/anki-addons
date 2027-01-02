"""ui.py against a fake Anki: which hooks it uses, what it does in each, and
that nothing it does can raise into Anki. The real thing is tools/anki_run."""

import html
import importlib
import json
import os
import shutil
import sys
import time
import types
from datetime import date, timedelta
from pathlib import Path

import pytest

from anki_garden import options, term_form, web_pages
from anki_garden.term import Term, standard


class Hook(list):
    """Like Anki's: a hook that raises is a failure the user sees."""

    def __call__(self, *args):
        for fn in self:  # not a copy, so a hook that removes itself hides the next
            fn(*args)


class Filter(list):
    def __call__(self, first, *args):
        for fn in list(self):
            first = fn(first, *args)
        return first


class Web:
    def __init__(self, *_):
        self.sent = []
        self.cleaned = 0
        self.lost = 0  # how many scripts to lose, as Anki sometimes does

    def evalWithCallback(self, js, answer):
        if self.lost:
            self.lost -= 1
            answer(False)
        else:
            self.sent.append(js)
            answer(True)

    def cleanup(self):
        self.cleaned += 1

    def page(self):
        return None

    def stdHtml(self, body, css=None, js=None, head="", context=None):
        self.html = head + body

    def __getattr__(self, name):
        if name.startswith("_"):
            raise AttributeError(name)
        return lambda *a, **k: None


class Dialogs:
    def __init__(self):
        self.creators, self.open_ones = {}, {}

    def register_dialog(self, name, creator):
        self.creators[name] = creator

    def open(self, name, *args):
        if name not in self.open_ones:
            self.open_ones[name] = self.creators[name](*args)
        return self.open_ones[name]

    def markClosed(self, name):
        self.open_ones.pop(name, None)


class QDialog:
    size, room = (640, 360), None  # room: what the system lets a new window have

    def __init__(self, *_):
        self.shown = self.rejected = 0

    def width(self):
        return self.size[0]

    def height(self):
        return self.size[1]

    def resize(self, *size):
        self.size = size

    def show(self):
        self.shown += 1
        if self.room:
            self.size = tuple(map(min, self.size, self.room))

    def reject(self):
        self.rejected += 1

    def isMinimized(self):
        return False

    def changeEvent(self, _event):
        pass

    def __getattr__(self, name):
        if name.startswith("_") or name in ("web", "ui"):
            raise AttributeError(name)
        return lambda *a, **k: None


class SettingsDialog(QDialog):
    """In place of settings.py, which is only widgets: what ui.py uses of it."""

    def __init__(self, parent, settings, dates, saved, new_garden, bring_back,
                 can_bring_back, package, log, grown=None, revive=None, playing=None, ask_version=None):
        super().__init__()
        self.revive, self.show_garden = lambda: revive(self), lambda: setattr(self, "drawn", True)
        self.dates, self.ok = dates, lambda: saved(self)
        self.new_garden = lambda: new_garden(self)
        self.bring_back, self.can_bring_back = lambda: bring_back(self), can_bring_back
        self.flowers = {key: getattr(settings, key) for key in options.PLACED}
        self.page, self.ask_version = 0, ask_version
        self.animate, self.finished, self.accepted = settings.animate, Hook(), 0
        self.load_dates(settings)

    def turn_to(self, number):
        self.page = number

    def load_dates(self, settings):
        self.form = term_form.TermForm(*self.dates(), settings.start, settings.end)
        self.before = settings
        self.start = types.SimpleNamespace(text=lambda: str(self.form.start))

    def settings(self):
        return self.before._replace(
            animate=self.animate,
            **self.flowers,
            start=self.form.chosen_start,
            end=self.form.chosen_end,
        )

    def accept(self):
        self.accepted += 1
        self.finished(1)

    def reject(self):
        super().reject()
        self.finished(0)


class Action:
    def __init__(self, label, _parent):
        self.label = label
        self.triggered = Hook()


class Layout(list):
    """Anki's main window, from top to bottom."""

    def __init__(self, *parts):
        super().__init__(parts)

    def indexOf(self, part):
        return self.index(part)

    insertWidget, removeWidget = list.insert, list.remove


class Desk:
    """The fake Anki, with the add-on installed in it."""

    def __init__(self, tmp_path, monkeypatch):
        self.monkeypatch = monkeypatch
        self.ops = []  # background operations waiting to run
        self.config = {"animate": True, "show_strip": True, "hour": None}
        self.asked, self.tips, self.actions, self.infos = [], [], [], []
        desk = self

        class QueryOp:
            def __init__(self, *, parent, op, success):
                self.op, self.success = op, success

            def failure(self, fn):
                self.fail = fn
                return self

            def run_in_background(self):
                desk.ops.append(self)

        hooks = types.SimpleNamespace(
            webview_will_set_content=Hook(),
            webview_did_receive_js_message=Filter(),
            deck_browser_did_render=Hook(),
            sync_did_finish=Hook(),
            theme_did_change=Hook(),
            reviewer_did_answer_card=Hook(),
            state_did_change=Hook(),
            profile_will_close=Hook(),
            profile_did_open=Hook(),
        )
        self.hooks = hooks
        self.DeckBrowser = type("DeckBrowser", (), {"refresh": lambda s: desk.draw()})
        self.dialogs = Dialogs()

        aqt = types.ModuleType("aqt")
        aqt.gui_hooks, aqt.dialogs, aqt.AnkiQt = hooks, self.dialogs, object
        qt = types.ModuleType("aqt.qt")
        qt.QAction, qt.QDialog = Action, QDialog
        qt.QObject = type("QObject", (), {"__init__": lambda s, parent: None})
        qt.QEvent = types.SimpleNamespace(
            Type=types.SimpleNamespace(WindowStateChange=105, Resize=14)
        )
        qt.QColor = lambda *_: None
        qt.QWidget = type("QWidget", (QDialog,), {})
        qt.Qt = types.SimpleNamespace(
            WindowType=types.SimpleNamespace(Window=1),
            FocusPolicy=types.SimpleNamespace(NoFocus=0),
            WidgetAttribute=types.SimpleNamespace(WA_TransparentForMouseEvents=51, WA_NoSystemBackground=9),
            MouseButton=types.SimpleNamespace(LeftButton=1, RightButton=2),
            ApplicationState=types.SimpleNamespace(ApplicationActive=4),
        )
        qt.QVBoxLayout = lambda *_: Web()
        qt.qconnect = lambda signal, fn: signal.append(fn)
        parts = {
            "aqt": aqt,
            "aqt.qt": qt,
            "aqt.deckbrowser": types.SimpleNamespace(DeckBrowser=self.DeckBrowser),
            "aqt.operations": types.SimpleNamespace(QueryOp=QueryOp),
            "aqt.webview": types.SimpleNamespace(AnkiWebView=Web),
            "aqt.utils": types.SimpleNamespace(
                ask_user_dialog=lambda text, cb, **k: self.asked.append((text, cb)),
                disable_help_button=lambda *_: None,
                restoreGeom=lambda window, _name, default_size: window.resize(
                    *(self.left_at or default_size)
                ),
                saveGeom=lambda *_: None,
                setWindowIcon=lambda *_: None,
                show_info=lambda text, **k: self.infos.append(text),
                tooltip=lambda text, **k: self.tips.append(text),
            ),
        }
        parts["anki_garden.settings"] = types.SimpleNamespace(
            SettingsDialog=SettingsDialog
        )
        for name, module in parts.items():
            monkeypatch.setitem(sys.modules, name, module)

        self.timer = types.SimpleNamespace(setInterval=lambda ms: None)
        self.app_state, self.minimised, self.later = 4, False, None
        self.filters, self.left_at, self.high = [], None, 700
        self.mw = types.SimpleNamespace(
            app=types.SimpleNamespace(
                applicationStateChanged=Hook(),
                applicationState=lambda: self.app_state,
                activeWindow=lambda: None,
            ),
            installEventFilter=self.filters.append,
            isMinimized=lambda: self.minimised,
            col=self.collection(),
            state="deckBrowser",
            web=Web(),
            deckBrowser=self.DeckBrowser(),
            bottomWeb="bottom",
            mainLayout=Layout("toolbar", "card", "bottom"),
            height=lambda: self.high,
            devicePixelRatioF=lambda: 2.0,
            pm=types.SimpleNamespace(profileFolder=lambda: str(self.folder)),
            form=types.SimpleNamespace(
                menuTools=types.SimpleNamespace(addAction=self.actions.append)
            ),
            progress=types.SimpleNamespace(
                timer=lambda *a, **k: self.timer,
                # at once, or kept in ``later`` when a test wants to see that
                single_shot=lambda ms, fn, *a: (
                    fn() if self.later is None else self.later.append(fn)
                ),
            ),
            addonManager=types.SimpleNamespace(
                addonFromModule=lambda name: name.split(".")[0],
                setWebExports=lambda *a: None,
                setConfigAction=lambda name, fn: setattr(self, "config_button", fn),
                setConfigUpdatedAction=lambda name, fn: setattr(self, "saved", fn),
                getConfig=lambda name: self.config,
                writeConfig=self.write_config,
            ),
            isEnabled=lambda: self.enabled,
            garbage_collect_on_dialog_finish=lambda *_: None,
            screen=lambda: None,
        )
        self.enabled = True
        self.root = tmp_path
        self.folder = tmp_path / "A"
        self.folder.mkdir()
        for name in ("ui", "page_link", "windowsill", "settings_control"):  # what imports aqt
            monkeypatch.delitem(sys.modules, f"anki_garden.{name}", raising=False)
        self.module = importlib.import_module("anki_garden.ui")
        self.ui = self.module.setup(self.mw)
        self.refreshed = []
        self.fail_with = None
        monkeypatch.setattr(self.module.GardenService, "refresh", self.refresh)

    def write_config(self, _name, config):
        json.dumps(config)  # Anki stores it as JSON
        self.config = config

    def collection(self):
        return types.SimpleNamespace(
            db=object(), sched=types.SimpleNamespace(day_cutoff=time.time() + 3600)
        )

    def refresh(self, col, animate, hour):
        self.refreshed.append(col)
        if self.fail_with:
            raise self.fail_with

    def app(self, *states):
        """Anki comes to the front (4) or goes behind (2)."""
        for state in states:
            self.app_state = state
            self.mw.app.applicationStateChanged(state)

    def draw(self):
        """The deck screen draws, as Anki does it."""
        content = types.SimpleNamespace(head="", body="<table>", css=[], js=[])
        self.hooks.webview_will_set_content(content, self.mw.deckBrowser)
        self.hooks.deck_browser_did_render(self.mw.deckBrowser)
        return content

    def go(self, state):
        old, self.mw.state = self.mw.state, state
        self.hooks.state_did_change(state, old)

    def run_op(self):
        op = self.ops.pop(0)
        try:
            result = op.op(self.mw.col)
        except Exception as exc:
            op.fail(exc)
        else:
            op.success(result)

    def say(self, message, context=None, handled=(False, None)):
        return self.hooks.webview_did_receive_js_message(
            handled, message, context or self.mw.deckBrowser
        )

    def menu(self, label):
        next(a for a in self.actions if a.label.startswith(label)).triggered(False)

    @property
    def log(self):
        path = self.folder / "garden" / "garden.log"
        return path.read_text(encoding="utf-8") if path.exists() else ""


@pytest.fixture
def desk(tmp_path, monkeypatch):
    desk = Desk(tmp_path, monkeypatch)
    yield desk
    sys.modules.pop("anki_garden.ui", None)


# -- the strip --------------------------------------------------------------


def test_the_strip_goes_above_the_deck_list_with_its_state(desk):
    content = desk.draw()
    assert content.body.index('data-garden="strip"') < content.body.index("<table>")
    assert "window.GARDEN_STATE=" in content.head
    assert "/_addons/anki_garden/web/garden.js" in content.head
    assert desk.log == ""


def test_other_pages_and_a_hidden_strip_are_left_alone(desk):
    page = types.SimpleNamespace(head="", body="x")
    desk.hooks.webview_will_set_content(page, object())
    assert (page.head, page.body) == ("", "x")
    desk.config["show_strip"] = False
    desk.saved(desk.config)
    page = desk.draw()
    assert (page.head, page.body) == ("", "<table>")
    assert desk.ops  # the garden still keeps its journal


def test_no_profile_no_strip(desk):
    desk.mw.col = None
    page = desk.draw()
    assert page.body == "<table>" and not desk.ops


# -- refreshing -------------------------------------------------------------


def test_every_deck_screen_refreshes_and_the_result_is_pushed(desk):
    desk.draw()
    assert not desk.mw.web.sent  # not before the background has read
    desk.run_op()
    assert len(desk.refreshed) == 1
    assert desk.mw.web.sent[-1].startswith("window.Garden?(window.Garden.setState(")


def test_a_state_lost_on_the_way_is_sent_again(desk):
    desk.draw()
    desk.mw.web.lost = 2
    desk.run_op()
    assert len(desk.mw.web.sent) == 1
    desk.mw.web.lost = 1000  # a page that never has a garden
    desk.ui.show_known()
    assert len(desk.mw.web.sent) == 1
    assert desk.mw.web.lost == 1000 - sys.modules["anki_garden.page_link"].PUSH_TRIES
    assert desk.log == ""


# -- awake or asleep --------------------------------------------------------

SLEEP = "window.Garden?(window.Garden.setAwake(false),true):false"
WAKE = "window.Garden?(window.Garden.setAwake(true),true):false"


def test_a_page_is_told_when_it_is_built_whether_anki_is_in_front(desk):
    assert "window.GARDEN_AWAKE=true;" in desk.draw().head
    desk.app(2)
    assert "window.GARDEN_AWAKE=false;" in desk.draw().head
    desk.app(4)
    desk.minimised = True
    assert "window.GARDEN_AWAKE=false;" in desk.draw().head


def test_the_pages_sleep_and_wake_with_anki(desk):
    desk.draw()
    desk.mw.web.sent.clear()
    desk.app(2, 1, 0, 2)
    assert desk.mw.web.sent == [SLEEP]
    desk.app(4, 4)
    assert desk.mw.web.sent == [SLEEP, WAKE]
    assert desk.log == ""


def test_a_burst_of_focus_changes_is_one_message_or_none(desk):
    desk.draw()
    desk.later = []
    desk.app(2, 4, 2, 4, 2)
    assert len(desk.later) == 1 and desk.mw.web.sent == []
    desk.later.pop()()
    assert desk.mw.web.sent == [SLEEP]
    desk.later.clear()  # the check that it arrived
    desk.app(4, 2)
    desk.later.pop()()
    assert desk.mw.web.sent == [SLEEP]  # nothing changed in the end


def test_minimising_anki_stops_the_strip(desk):
    desk.draw()
    desk.mw.web.sent.clear()
    (watch,) = desk.filters
    desk.minimised = True
    assert watch.eventFilter(desk.mw, types.SimpleNamespace(type=lambda: 12)) is False
    assert desk.mw.web.sent == []
    assert watch.eventFilter(desk.mw, types.SimpleNamespace(type=lambda: 105)) is False
    assert desk.mw.web.sent == [SLEEP]


def test_a_lost_wake_is_sent_again_with_the_newest_value(desk):
    desk.draw()
    desk.app(2)
    desk.mw.web.sent.clear()
    desk.mw.web.lost = 2
    desk.app(4)
    assert desk.mw.web.sent == [WAKE]


def test_waking_after_the_day_ended_refreshes(desk):
    desk.draw()
    desk.run_op()
    desk.app(2)
    desk.app(4)
    assert not desk.ops
    desk.app(2)
    desk.ui.session.day_ends = time.time() - 1
    assert not desk.ops
    desk.app(4)
    assert len(desk.ops) == 1


def test_focus_changes_without_a_profile_or_a_working_qt_do_no_harm(desk):
    desk.mw.col, desk.mw.state = None, "profileManager"
    desk.app(2, 4)
    desk.mw.col, desk.mw.state = desk.collection(), "deckBrowser"
    desk.draw()
    desk.mw.app.applicationState = lambda: 1 / 0
    assert "window.GARDEN_AWAKE=true;" in desk.draw().head
    desk.app(2)
    assert SLEEP not in desk.mw.web.sent and "ZeroDivisionError" in desk.log
    desk.mw.progress.single_shot = lambda *_: 1 / 0
    desk.app(2, 4)  # neither raises nor stays "due"
    assert desk.ui.link._awake_due is False


def test_nothing_is_pushed_into_the_reviewer(desk):
    desk.draw()
    desk.mw.state = "review"
    desk.run_op()
    assert not desk.mw.web.sent


def test_many_triggers_during_a_refresh_run_one_more(desk):
    desk.draw()
    desk.draw()
    desk.hooks.sync_did_finish()
    assert len(desk.ops) == 1
    desk.run_op()
    assert len(desk.ops) == 1
    desk.run_op()
    assert not desk.ops


def test_no_refresh_while_the_collection_is_closing_or_syncing(desk):
    desk.enabled = False
    desk.draw()
    assert not desk.ops
    desk.enabled = True
    desk.mw.col.db = None
    desk.draw()
    assert not desk.ops
    desk.mw.col.db = object()
    desk.draw()
    assert desk.ops  # and it recovers


def test_a_failed_refresh_is_logged_and_the_next_one_runs(desk):
    desk.fail_with = OSError("disk")
    desk.draw()
    desk.run_op()
    assert "OSError: disk" in desk.log and not desk.mw.web.sent
    desk.fail_with = None
    desk.draw()
    desk.run_op()
    assert desk.mw.web.sent


def test_the_day_changing_while_anki_is_open(desk):
    desk.draw()
    desk.run_op()
    desk.ui.on_day_check()
    assert not desk.ops
    desk.ui.session.day_ends = time.time() - 1
    desk.ui.on_day_check()
    assert desk.ops
    desk.fail_with = OSError("disk")
    desk.run_op()
    desk.ui.on_day_check()
    assert not desk.ops  # not again every minute


def test_switching_profiles(desk):
    desk.draw()
    first = desk.mw.col
    desk.hooks.profile_will_close()
    desk.folder = desk.root / "B"
    desk.folder.mkdir()
    desk.mw.col = desk.collection()
    # The first profile's refresh was still waiting. It must not read B.
    desk.run_op()
    assert desk.refreshed == [] and not desk.mw.web.sent
    desk.draw()
    desk.run_op()
    assert desk.refreshed == [desk.mw.col] and desk.mw.col is not first
    assert desk.ui.session.folder.endswith("B")


def test_closing_a_profile_and_changing_your_mind(desk):
    desk.draw()
    desk.run_op()
    desk.hooks.profile_will_close()
    page = desk.draw()
    assert "data-garden" in page.body and desk.ops


# -- messages ---------------------------------------------------------------


def test_messages_reach_the_service(desk):
    calls = []
    service = desk.module.GardenService
    desk.monkeypatch.setattr(service, "beat_started", lambda s, *a: calls.append(a))
    beat = 'garden:beat:{"from":0,"to":0.5,"since":9}'
    assert desk.say(beat) == (True, None)
    assert desk.say("garden:beat:rubbish") == (True, None)
    assert calls == [(0, 0.5, 9)]


def test_a_card_cannot_speak_for_the_garden(desk):
    reviewer = object()
    handled = (False, "kept")
    assert desk.say("garden:open", reviewer, handled) is handled
    assert desk.ui.control.dialog is None


def test_messages_for_others_pass_untouched(desk):
    for message in ("open:123", "", None, 5):
        handled = (False, None)
        assert desk.say(message, handled=handled) is handled


# -- a garden for each study session ----------------------------------------


def test_the_seedlings_come_back_by_themselves_after_a_break(desk):
    left = [300.0]
    desk.monkeypatch.setattr(desk.module.GardenService, "session_left", lambda _s: left[0])
    desk.draw()
    desk.later = []
    desk.ui.settings = desk.ui.settings._replace(grow="weeks")
    desk.ui.show_known()
    checks = len(desk.later)  # a garden that grows over the weeks waits for nothing
    desk.ui.settings = desk.ui.settings._replace(grow="session")
    desk.later.clear()
    desk.ui.show_known()
    desk.ui.show_known()
    assert len(desk.later) == 2 * checks + 1 and desk.ui._rest_due  # one wait, however many answers
    wait = desk.ui._rested
    desk.later.clear()
    wait()  # somebody has gone on studying
    assert desk.ui._rest_due and len(desk.later) == 1
    left[0] = 0.0
    desk.mw.web.sent.clear()
    desk.later.clear()
    wait()
    assert desk.mw.web.sent and not desk.ui._rest_due and desk.log == ""


# -- a click on the glasshouse ----------------------------------------------


def test_a_click_on_the_glasshouse_opens_the_flower_shop(desk):
    desk.draw()
    desk.say("garden:open")
    dialog = desk.ui.control.dialog
    assert dialog.page == 1
    desk.say("garden:open")  # it is open already
    assert desk.ui.control.dialog is dialog and desk.log == ""
    dialog.reject()
    desk.menu("Garden settings\u2026")
    assert desk.ui.control.dialog.page == 0


def test_the_strip_waits_until_every_answer_is_counted(desk):
    """A refresh in the middle of studying must not cost the strip its one moment."""
    desk.draw()
    desk.run_op()
    session, owed = desk.ui.session, {"from": 0.25, "to": 0.5, "since": None}
    # a deck that is done gets its petals once; the next one, and the next session, get their own
    study = {"done": 4, "cards": 4, "progress": 1.0, "seed": 7, "left": 0, "deck": 1}
    at = lambda **more: desk.ui.strip_state({"event": None, "session": {**study, **more}}).get("finish")
    assert at(progress=0.9) is None and at(cards=0) is None
    first = at()
    desk.ui._deck_done = (desk.ui._deck_done[0], 5)
    assert first and at() == {"since": 5} and at(deck=2) != {"since": 5}
    desk.ui._deck_done = (desk.ui._deck_done[0], 5)
    assert at(deck=2, seed=8) != {"since": 5}
    state = {"day": "2026-07-01", "week": 3.0, "watered": 0.5, "event": owed}
    assert desk.ui.strip_state(state) is state
    desk.hooks.reviewer_did_answer_card(object(), object(), 3)
    held = desk.ui.strip_state(state)
    assert (held["watered"], held["event"]) == (0.25, None)
    playing = {**state, "event": {**owed, "since": 12}}
    assert desk.ui.strip_state(playing) is playing  # one that began goes on
    desk.ui.refresh()
    desk.hooks.reviewer_did_answer_card(object(), object(), 3)  # while it reads
    desk.run_op()
    assert desk.ui.strip_state(state) is not state
    desk.ui.refresh()
    desk.run_op()
    assert desk.ui.strip_state(state) is state and session.counted == 2


def test_the_strip_blooms_and_the_sill_grows(desk):
    state = {"event": None, "week": 4.0, "session": {"done": 1, "cards": 4, "progress": 0.25, "seed": 7, "left": 3, "deck": 1}}
    assert desk.ui.strip_state(state)["week"] == 16 and state["week"] == 4.0
    desk.ui.settings = desk.ui.settings._replace(house_in_bloom=False)
    assert desk.ui.strip_state(state) is state


# -- the windowsill ---------------------------------------------------------


def test_the_sill_is_there_while_cards_are_answered(desk):
    desk.draw()
    desk.run_op()
    bars = list(desk.mw.mainLayout)
    desk.go("overview")
    assert desk.ui.sill.web is None
    desk.go("review")
    sill = desk.ui.sill.web
    assert desk.mw.mainLayout == ["toolbar", "card", sill, "bottom"]
    assert 'data-garden="sill"' in sill.html and "gh-sill.js" in sill.html
    desk.go("review")  # the next deck
    assert desk.ui.sill.web is sill
    desk.mw.web.sent.clear()
    desk.hooks.reviewer_did_answer_card(object(), object(), 3)
    desk.run_op()
    assert sill.sent and not desk.mw.web.sent
    desk.go("overview")  # the last card was answered
    sill.sent.clear()
    desk.ui.show_known()
    assert desk.ui.sill.web is sill and sill.sent
    desk.go("deckBrowser")
    assert desk.mw.mainLayout == bars and sill.cleaned == 1 and desk.ui.sill.web is None
    assert desk.log == ""


def test_the_sill_can_be_off_and_switched_while_reviewing(desk):
    desk.config["show_sill"] = False
    desk.saved(None)
    desk.go("review")
    assert desk.ui.sill.web is None
    desk.config = {**desk.config, "show_sill": True}
    desk.saved(None)
    assert desk.ui.sill.web is not None
    desk.config = {**desk.config, "show_sill": False}
    desk.saved(None)
    assert desk.ui.sill.web is None and len(desk.mw.mainLayout) == 3


def test_a_small_window_keeps_its_room_for_the_card(desk):
    desk.high = web_pages.ROOM_FOR_SILL - 1
    desk.go("review")
    assert desk.ui.sill.web is None and desk.log == ""


def test_the_sill_follows_the_size_of_the_window(desk):
    sizes = types.SimpleNamespace(type=lambda: 14)
    desk.go("review")
    desk.high, desk.later = web_pages.ROOM_FOR_SILL - 1, []
    for _ in range(5):  # somebody drags the edge
        desk.ui._watch.eventFilter(None, sizes)
    assert desk.ui.sill.web is not None and len(desk.later) == 1
    desk.ui.sill._fit_sill()
    assert desk.ui.sill.web is None and len(desk.mw.mainLayout) == 3
    desk.high = web_pages.ROOM_FOR_SILL
    desk.ui._watch.eventFilter(None, sizes)
    desk.ui.sill._fit_sill()
    sill = desk.ui.sill.web
    assert sill is not None
    desk.ui.sill._fit_sill()
    assert desk.ui.sill.web is sill and len(desk.mw.mainLayout) == 4
    desk.go("deckBrowser")
    desk.ui._watch.eventFilter(None, sizes)
    assert desk.ui.sill.web is None and not desk.ui.sill._fit_due and desk.log == ""


def test_the_sill_hears_of_the_pointer_and_never_gets_it(desk):
    desk.hooks.state_did_change("review", "overview")
    sill, glass, told = desk.ui.sill.web, desk.ui.sill.glass, []
    sill.eval = told.append

    def at(x, y, button=0):
        return types.SimpleNamespace(pos=lambda: types.SimpleNamespace(x=lambda: x, y=lambda: y), button=lambda: button)

    glass.mouseMoveEvent(at(100, 20))
    glass.mouseMoveEvent(at(102, 21))  # hardly moved
    glass.mousePressEvent(at(102, 21, 1))
    glass.mousePressEvent(at(102, 21, 2))  # the other button is not for us
    glass.leaveEvent(None)
    assert [js.partition("Garden.point")[2] for js in told] == ["(100,20,false)", "(102,21,true)", "(null,0,false)"]
    sill.eval = lambda _js: 1 / 0
    glass.mousePressEvent(at(5, 5, 1))
    assert "ZeroDivisionError" in desk.log  # and not in Anki
    desk.hooks.state_did_change("deckBrowser", "review")
    assert desk.ui.sill.glass is None and glass.rejected == 0


def test_the_sill_goes_with_the_profile_and_sleeps_with_anki(desk):
    desk.go("review")
    sill = desk.ui.sill.web
    desk.app(2)
    assert sill.sent[-1] == SLEEP
    desk.hooks.profile_will_close()
    assert sill.cleaned == 1 and len(desk.mw.mainLayout) == 3


def test_a_sill_that_cannot_be_made_leaves_the_reviewer_alone(desk):
    desk.mw.mainLayout.insertWidget = lambda *_: 1 / 0
    desk.go("review")
    assert desk.ui.sill.web is None and "ZeroDivisionError" in desk.log


def test_answers_without_a_window_cost_nothing(desk):
    desk.later = []
    desk.hooks.reviewer_did_answer_card(object(), object(), 3)
    assert not desk.later and not desk.ops


# -- a new garden -----------------------------------------------------------


def test_new_garden_asks_first(desk):
    made = []
    desk.monkeypatch.setattr(
        desk.module.GardenService,
        "new_garden",
        lambda s, animate, hour: made.append(1)
        or {"week": 0, "day": "2026-07-01", "watered": 0.0, "event": None},
    )
    desk.ui.control.ask_new_garden()
    text, answer = desk.asked[0]
    assert text == (
        "Reset your progress and start again from today? "
        "The garden you have now is archived, not deleted."
    )
    answer(1)
    assert not made
    answer(0)
    assert made and desk.mw.web.sent and desk.ops
    assert "start" not in desk.config  # nobody chose a date


def test_a_new_garden_that_fails_says_so(desk):
    def fail(*_):
        raise OSError("read-only")

    desk.monkeypatch.setattr(desk.module.GardenService, "new_garden", fail)
    desk.ui.control.ask_new_garden()
    desk.asked[0][1](0)
    assert len(desk.tips) == 1 and "read-only" in desk.log


# -- settings ---------------------------------------------------------------


def test_settings_apply_at_once(desk):
    desk.config.update(animate=False, hour=20)
    desk.saved(desk.config)
    state = desk.mw.web.sent[-1]
    state = json.loads(state[state.index("({") + 1 : state.rindex("}") + 1])
    assert state["animate"] is False and state["hour"] == 20


def test_junk_in_the_settings_is_logged_once_a_profile_is_open(desk):
    desk.config = {"animate": False, "show_strip": True, "hour": 10**400}
    desk.ui.session = None
    desk.saved(None)
    assert desk.ui.settings == options.Settings(animate=False)
    assert desk.log.count("the default is used: hour") == 1


def test_the_garden_starts_with_any_settings(desk):
    """...and what it says about them waits for a profile to write it in."""
    def broken(_name):
        raise TypeError("not a mapping")

    manager = desk.mw.addonManager
    for config in (lambda _: {"hour": 10**400}, lambda _: [1], lambda _: None, broken):
        manager.getConfig = config
        ui = desk.module.GardenUI(desk.mw)
        ui.install()
        assert ui.settings == options.Settings() and len(ui._unlogged) == 1
        assert ui.current() is not None and not ui._unlogged
    assert desk.log.count("reading the settings") == 4


class TestSettingsDialog:
    TODAY = date.fromtimestamp(time.time())

    def open(self, desk):
        assert desk.config_button() is None  # False would open Anki's editor
        return desk.ui.control.dialog

    def garden(self, desk):
        return json.loads((desk.folder / "garden" / "state.json").read_text("utf-8"))

    def archives(self, desk):
        return list((desk.folder / "garden").glob("archive-*"))

    def test_one_dialog_from_the_menu_or_the_list_of_addons(self, desk):
        desk.menu("Garden settings")
        dialog = desk.ui.control.dialog
        assert dialog.shown == 1 and self.open(desk) is dialog
        dialog.reject()
        assert desk.ui.control.dialog is None and desk.log == ""
        assert self.open(desk) is not dialog

    def test_all_plants_are_revived_at_one_click(self, desk):
        dialog = self.open(desk)
        dialog.revive()
        assert self.garden(desk)["revived"] and dialog.drawn and desk.log == ""
        assert not desk.asked  # nothing is lost by it, so nobody has to say yes

    def test_the_menu_still_has_the_garden_first(self, desk):
        assert [a.label for a in desk.actions] == [
            "Garden settings\u2026",
        ]

    def test_ok_applies_at_once_and_keeps_other_keys(self, desk):
        desk.config["other"] = 1
        dialog = self.open(desk)
        dialog.animate = False
        dialog.ok()
        assert dialog.accepted == 1 and not desk.asked
        assert desk.config == {
            "animate": False, "show_strip": True, "show_sill": True, "wilt": True, "season": "auto", "earn": True, "bloom": False, "spots": {}, "pots": {}, "decor": {}, "surprise": False, "house_in_bloom": True, "paint": "green", "garland": False, "saved": [],
            "grow": "session", "hour": None, "updates": False,
            "start": None, "end": None, "other": 1,
        }
        assert not (desk.folder / "garden" / "state.json").exists()  # no dates were chosen
        assert '"animate":false' in desk.mw.web.sent[-1].replace(" ", "")
        assert desk.ops and not self.archives(desk)

    def test_a_copy_from_ankiweb_never_looks_for_a_version_and_being_offline_is_no_error(self, desk, monkeypatch):
        from concurrent.futures import Future

        def now(task, on_done, uses_collection):
            assert uses_collection is False
            future = Future()
            try:
                future.set_result(task())
            except Exception as exc:
                future.set_exception(exc)
            on_done(future)

        def offline():
            raise OSError("offline")

        desk.ui.mw.taskman = types.SimpleNamespace(run_in_background=now)
        updates, heard = sys.modules["anki_garden.updates"], []
        ask = self.open(desk).ask_version
        for answer in (lambda: "9.0.0", lambda: "", offline):
            monkeypatch.setattr(updates, "newer", answer)
            ask(heard.append)
        assert heard == ["9.0.0", "", None] and desk.log == ""
        desk.ui.control.dialog = None
        desk.ui.package = "1234567890"
        assert self.open(desk).ask_version is None

    @pytest.mark.parametrize("days", [-40, 8])
    def test_other_dates_apply_without_a_question(self, desk, days):
        desk.config.update(earn=False, grow="weeks")  # where the dates alone set the week
        desk.ui.read_settings()
        desk.ui.current().service.new_garden()
        before = len(self.archives(desk))
        dialog = self.open(desk)
        start, end = (self.TODAY + timedelta(days=n) for n in (days, 60))
        dialog.form.pick_start(start)
        dialog.form.pick_end(end)
        dialog.ok()
        assert dialog.accepted == 1 and not desk.asked and desk.ops
        assert desk.config["start"] is desk.config["end"] is None  # not for every profile
        assert desk.ui.session.service.chosen() == (start, end)
        assert desk.ui.session.service.dates()[0] == (start, end)
        assert len(self.archives(desk)) == before
        week = Term(start, end).week(self.TODAY)
        assert f'"week": {week},' in desk.mw.web.sent[-1]

    def test_reset_progress_starts_again_from_today(self, desk):
        """With no date in the settings, none is written there."""
        desk.ui.current().service.new_garden()
        path = desk.folder / "garden" / "state.json"
        old = {**self.garden(desk), "term_start": str(self.TODAY - timedelta(days=40))}
        path.write_text(json.dumps(old), "utf-8")
        before = len(self.archives(desk))
        dialog = self.open(desk)
        dialog.new_garden()
        assert dialog.form.start == self.TODAY - timedelta(days=40)  # it asks first
        desk.asked[0][1](0)
        assert dialog.form.term == standard(self.TODAY)
        assert desk.config.get("start") is None
        assert self.garden(desk)["term_start"] == str(self.TODAY)
        assert len(self.archives(desk)) == before + 1

    def test_dates_are_for_the_open_profile_only(self, desk):
        """They were in Anki's settings, which the profiles share, so choosing or
        resetting them in one moved the garden of every other one."""
        desk.ui.current().service.new_garden()
        other = standard(self.TODAY)
        first, start = desk.folder, self.TODAY - timedelta(days=40)
        desk.hooks.profile_will_close()
        desk.folder = desk.root / "B"
        desk.folder.mkdir()
        desk.draw()
        desk.ui.current().service.new_garden()
        dialog = self.open(desk)
        dialog.form.pick_start(start)
        dialog.form.pick_end(self.TODAY + timedelta(days=60))
        dialog.ok()
        assert desk.ui.session.service.dates()[0].start == start
        desk.hooks.profile_will_close()
        desk.folder = first
        desk.draw()
        assert desk.ui.session.service.dates()[0] == other
        assert desk.ui.session.service.chosen() == (None, None)

    def test_dates_typed_into_ankis_editor_still_count(self, desk):
        start, end = (self.TODAY + timedelta(days=n) for n in (-40, 60))
        desk.ui.current().service.choose(start, end)
        desk.config["end"] = str(end + timedelta(days=9))
        desk.saved(None)
        assert desk.ui.session.service.chosen() == (start, end + timedelta(days=9))
        desk.config["animate"] = False
        desk.ui.session.service.choose(None, end)
        desk.saved(None)  # another setting leaves the dates alone
        assert desk.ui.session.service.chosen() == (None, end)

    def test_dates_that_cannot_be_kept_say_so(self, desk):
        def fail(*_):
            raise OSError("read-only")

        dialog = self.open(desk)
        dialog.form.pick_start(self.TODAY - timedelta(days=40))
        desk.monkeypatch.setattr(desk.module.GardenService, "choose", fail)
        dialog.ok()
        assert len(desk.tips) == 1 and "read-only" in desk.log and not dialog.accepted

    def test_the_last_garden_can_be_brought_back(self, desk):
        service = desk.ui.current().service
        service.new_garden()
        start, end = (self.TODAY + timedelta(days=n) for n in (-40, 60))
        service.choose(start, end)
        before = len(self.archives(desk))
        dialog = self.open(desk)
        dialog.new_garden()
        desk.asked.pop()[1](0)
        assert dialog.can_bring_back() and dialog.form.start == self.TODAY
        dialog.bring_back()
        text, answer = desk.asked.pop()
        assert "archived, not deleted" in text
        answer(1)
        assert dialog.form.start == self.TODAY  # No
        answer(0)
        assert dialog.form.term == (start, end) == service.dates()[0]
        assert len(self.archives(desk)) == before + 1 and desk.ops
        assert not desk.tips and desk.log == ""

    def test_a_garden_that_cannot_be_brought_back_says_so(self, desk):
        dialog = self.open(desk)
        assert not dialog.can_bring_back()
        dialog.bring_back()
        desk.asked.pop()[1](0)  # somebody deleted it meanwhile
        assert len(desk.tips) == 1 and "brought back" in desk.tips[0]

    def test_reset_progress_forgets_the_start_date(self, desk):
        start = self.TODAY - timedelta(days=40)
        desk.config["start"] = start.isoformat()
        desk.saved(None)
        dialog = self.open(desk)
        dialog.new_garden()
        desk.asked[0][1](0)
        assert self.garden(desk)["term_start"] == str(self.TODAY)
        assert dialog.form.start == self.TODAY and dialog.form.chosen_start is None
        assert not dialog.accepted
        assert desk.config["start"] == str(start)  # another profile may follow it
        desk.hooks.profile_will_close()
        desk.draw()  # and this one does not, also after a restart
        assert desk.ui.session.service.dates()[0].start == self.TODAY

    def test_what_fails_changes_nothing_and_says_so(self, desk):
        def fail(*_):
            raise OSError("read-only")

        dialog = self.open(desk)
        dialog.form.pick_start(self.TODAY - timedelta(days=40))
        before = dict(desk.config)
        desk.mw.addonManager.writeConfig = fail
        dialog.ok()
        assert len(desk.tips) == 1 and "read-only" in desk.log
        assert not dialog.accepted and desk.config == before
        assert desk.ui.session.service._asked == (None, None)

    def test_the_dialog_is_loaded_at_the_start(self, desk):
        """An update replaces the files while the old add-on runs. A dialog read
        from the new ones did not fit, and Anki's plain editor opened."""
        desk.monkeypatch.setitem(sys.modules, "anki_garden.settings", None)
        assert self.open(desk) is not None and desk.log == ""

    def test_a_dialog_that_cannot_open_leaves_ankis_editor(self, desk):
        desk.monkeypatch.setattr(
            sys.modules["anki_garden.settings"], "SettingsDialog", None
        )
        assert desk.config_button() is False and "opening the settings" in desk.log
        desk.menu("Garden settings")
        assert len(desk.tips) == 1

    def test_without_a_profile_ankis_editor_opens(self, desk):
        desk.mw.col = None
        assert desk.config_button() is False

    def test_it_closes_with_the_profile(self, desk):
        dialog = self.open(desk)
        desk.hooks.profile_will_close()
        assert dialog.rejected and desk.ui.control.dialog is None
        dialog.form.pick_start(self.TODAY - timedelta(days=40))
        dialog.ok()  # too late
        assert not dialog.accepted and "start" not in desk.config


def test_a_garden_that_cannot_be_saved_says_so_once(desk):
    name = "A & <b>" if os.name != "nt" else "A & b"  # Windows allows no < in a name
    desk.folder = desk.root / name
    desk.folder.mkdir()
    for n in range(3):
        desk.draw()
        desk.ui.session.service.file_error = PermissionError(13, "read-only")
        desk.run_op()
    assert len(desk.tips) == 1 and "cannot save" in desk.tips[0]
    assert html.escape(name) in desk.tips[0] and "garden" in desk.tips[0]
    assert desk.log.count("saving the garden") == 1
    desk.hooks.profile_will_close()  # the same profile again
    desk.draw()
    desk.ui.session.service.file_error = PermissionError(13, "read-only")
    desk.run_op()
    assert len(desk.tips) == 1
    desk.folder = desk.root / "B"  # another one
    desk.folder.mkdir()
    desk.draw()
    desk.ui.session.service.file_error = PermissionError(13, "read-only")
    desk.run_op()
    assert len(desk.tips) == 2
    assert desk.mw.web.sent  # and the garden is shown all the same


def test_a_garden_that_is_saved_says_nothing(desk):
    desk.draw()
    desk.run_op()
    assert not desk.tips and desk.log == ""


# -- two copies --------------------------------------------------------------


@pytest.fixture
def copies(desk, tmp_path):
    """Loads the add-on from a folder of any name, as Anki does."""
    source = Path(desk.module.__file__).parent
    folder, names = tmp_path / "addons21", []
    sys.modules["aqt"].mw = desk.mw
    desk.monkeypatch.syspath_prepend(str(folder))

    def load(name):
        shutil.copytree(source, folder / name, ignore=shutil.ignore_patterns("__pycache__"))
        names.append(name)
        importlib.invalidate_caches()
        return importlib.import_module(name)

    yield load
    for module in [m for m in sys.modules if m.split(".")[0] in names]:
        del sys.modules[module]


@pytest.mark.parametrize("first, second", [
    ("1234567890", "anki_garden_file"), ("anki_garden_file", "1234567890"),
])
def test_only_the_first_of_two_copies_runs(desk, copies, first, second):
    def connected():
        hooks = {n: len(h) for n, h in vars(desk.hooks).items() if n != "profile_did_open"}
        return hooks, len(desk.actions), dict(desk.dialogs.creators), len(desk.filters)

    one = copies(first)
    assert one.garden is not None
    before = connected()
    two = copies(second)
    assert two.garden is None and connected() == before
    assert not desk.infos  # nothing to show it on yet
    others = []
    desk.hooks.profile_did_open.append(lambda: others.append(1))
    desk.hooks.profile_did_open()
    desk.hooks.profile_did_open()  # another profile
    assert len(others) == 2  # another add-on's function always gets its turn
    assert len(desk.infos) == 1
    assert "Two copies" in desk.infos[0] and "anki_garden_file" in desk.infos[0]


def test_one_copy_reloaded_or_seeing_another_profile_is_still_one(desk, copies):
    one = copies("1234567890")
    garden, actions = one.garden, len(desk.actions)
    desk.hooks.profile_will_close()
    desk.folder = desk.root / "B"
    desk.folder.mkdir()
    desk.hooks.profile_did_open()
    importlib.reload(one)
    desk.hooks.profile_did_open()
    assert one.garden is garden and len(desk.actions) == actions
    assert not desk.infos


# -- nothing raises ---------------------------------------------------------


def test_a_message_that_cannot_even_be_read_does_not_raise(desk):
    def broken(_text):
        raise OverflowError("too large")

    desk.draw()
    desk.monkeypatch.setattr(desk.module.messages, "parse_message", broken)
    assert desk.say("garden:open") == (True, None)
    assert "too large" in desk.log


def test_no_hook_ever_raises(desk):
    def broken(*_, **__):
        raise RuntimeError("everything is broken")

    for name in ("cached_state", "refresh", "beat_started"):
        desk.monkeypatch.setattr(desk.module.GardenService, name, broken)
    page = desk.draw()
    assert (page.head, page.body) == ("", "<table>")
    desk.run_op()
    desk.say('garden:beat:{"from":0,"to":1,"since":0}')
    desk.say("garden:open")
    desk.hooks.theme_did_change()
    desk.hooks.sync_did_finish()
    desk.hooks.reviewer_did_answer_card(None, None, 1)
    desk.saved(None)
    desk.ui.on_day_check()
    desk.hooks.profile_will_close()
    assert desk.log.count("everything is broken") > 5


def test_a_broken_op_start_does_not_raise_or_block(desk):
    def broken(*_, **__):
        raise RuntimeError("no thread")

    desk.monkeypatch.setattr(desk.module, "QueryOp", broken)
    desk.draw()
    assert "no thread" in desk.log
    assert not desk.ui.session.refresher.running


def test_ok_saves_what_was_planted_and_shows_it_at_once(desk):
    desk.config["other"] = 1
    desk.config["surprise"] = False
    desk.ui.read_settings()
    assert desk.config_button() is None
    dialog = desk.ui.control.dialog
    dialog.flowers = {"spots": ((3, "none"), (8, "viola")), "pots": ((8, "teal"),), "decor": ((1, "lantern"),)}
    dialog.ok()
    assert dialog.accepted == 1 and desk.config["other"] == 1
    assert desk.config["spots"] == {"3": "none", "8": "viola"}
    assert desk.config["pots"] == {"8": "teal"} and desk.config["decor"] == {"1": "lantern"}
    assert '"spots": {"3": "none", "8": "viola"}' in desk.mw.web.sent[-1]


def test_cancel_forgets_what_was_planted(desk):
    assert desk.config_button() is None
    dialog = desk.ui.control.dialog
    dialog.flowers = {"spots": ((3, "none"),), "pots": ()}
    dialog.reject()
    assert not desk.config.get("spots") and desk.ui.settings.spots == ()
