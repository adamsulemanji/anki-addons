"""shell.py: messages, settings, page HTML, refresh coalescing, the error log."""

import json
from pathlib import Path
import re
from random import Random
import signal
from datetime import date, timedelta

import pytest

from anki_garden import shell
from anki_garden.term import Term, follow

PACKAGE = Path(shell.__file__).parent
STATE = {
    "v": 1,
    "day": "2026-12-24",
    "week": 6,
    "watered": 0.5,
    "rain": False,
    "overcast": False,
    "event": None,
    "seen": {"watered": 0, "week": 6},
    "animate": True,
    "hour": None,
}


# -- messages ---------------------------------------------------------------


def test_real_messages_get_through():
    assert shell.parse_message("garden:open")[:2] == ("open", ())
    beat = 'garden:beat:{"from":0.25,"to":0.5,"since":517000}'
    assert shell.parse_message(beat)[:2] == ("beat", (0.25, 0.5, 517000))
    seen = 'garden:seen:{"watered":1,"week":16}'
    assert shell.parse_message(seen)[:2] == ("seen", (1, 16))


def test_the_line_under_the_strip_has_its_room_from_the_start():
    room = shell.room_for_next
    assert room({"week": -1}) == room({"week": 3.0, "ahead": [3.1]}) > 0
    assert room({"week": 16.0, "ahead": [16.0]}) == room({"week": 3.0, "ahead": []}) == 0
    assert room({}) == 0
    assert room({"week": 16.0, "ahead": [], "thirst": 4.0, "watered": 0.5}) == 24
    assert room({"week": 16.0, "ahead": [], "thirst": 4.0, "watered": 0.8}) == 0


@pytest.mark.parametrize(
    "text",
    [
        None,
        7,
        b"garden:open",
        "",
        "garden:",
        "garden:open ",
        "garden:open:{}",
        "garden:other:{}",
        "garden:beat:",
        "garden:beat:nonsense",
        "garden:beat:null",
        "garden:beat:[]",
        "garden:beat:{}",
        'garden:beat:{"from":0,"to":1}',
        'garden:beat:{"from":"0","to":1,"since":5}',
        'garden:beat:{"from":true,"to":1,"since":5}',
        'garden:beat:{"from":0.6,"to":0.5,"since":5}',
        'garden:beat:{"from":-0.1,"to":0.5,"since":5}',
        'garden:beat:{"from":0,"to":1.01,"since":5}',
        'garden:beat:{"from":0,"to":1,"since":-1}',
        'garden:beat:{"from":0,"to":1,"since":1e99}',
        'garden:beat:{"from":0,"to":NaN,"since":5}',
        'garden:beat:{"from":0,"to":Infinity,"since":5}',
        'garden:beat:{"from":0,"to":1,"since":' + "9" * 5000 + "}",
        "garden:beat:" + "[" * 280,
        'garden:seen:{"watered":0.5}',
        'garden:seen:{"watered":0.5,"week":17}',
        'garden:seen:{"watered":0.5,"week":[1]}',
        'garden:seen:{"watered":2,"week":1}',
    ],
)
def test_anything_else_is_ignored(text):
    assert shell.parse_message(text) is None


# -- settings ---------------------------------------------------------------


@pytest.mark.parametrize(
    "config, expected",
    [
        (None, (True, True, None)),
        ([], (True, True, None)),
        ({}, (True, True, None)),
        ({"animate": False, "show_strip": False, "hour": 20}, (False, False, 20)),
        ({"animate": 0, "show_strip": "no", "hour": "20"}, (True, True, None)),
        ({"hour": True}, (True, True, None)),
        ({"hour": -1}, (True, True, None)),
        ({"hour": 24.5}, (True, True, None)),
        ({"hour": float("nan")}, (True, True, None)),
        ({"hour": 0}, (True, True, 0)),
        ({"hour": 24}, (True, True, 24)),
        ({"hour": 6.5, "other": 1}, (True, True, 6.5)),
    ],
)
def test_settings_survive_whatever_was_typed(config, expected):
    assert tuple(shell.read_settings(config)[0]) == (*expected, None, None, True, True, "auto", True, False, (), (), "session", False, (), "green", (), False)


JUNK = [
    None, True, False, 0, -1, 24.5, 10**400, -(10**400), 10**5000, 1e308,
    float("nan"), float("inf"), "", "20", "x" * 10_000, "\ud800", [], [1], {}, {"a": 1}, object(),
]


@pytest.mark.parametrize("key", shell.Settings._fields)
@pytest.mark.parametrize("junk", JUNK, ids=lambda j: type(j).__name__)
def test_a_bad_setting_spoils_only_itself_and_is_named(key, junk):
    typed = {"animate": False, "show_strip": False, "hour": 6}
    settings, bad = shell.read_settings({**typed, key: junk})
    fine = {
        "animate": isinstance(junk, bool), "show_strip": isinstance(junk, bool),
        "show_sill": isinstance(junk, bool), "surprise": isinstance(junk, bool), "wilt": isinstance(junk, bool), "earn": isinstance(junk, bool),
        "bloom": isinstance(junk, bool), "updates": isinstance(junk, bool),
        "spots": junk == {}, "pots": junk == {}, "decor": junk == {},
        "paint": False, "saved": junk == [], "season": False, "hour": junk is None or junk is JUNK[3], "grow": False,
    }.get(key, junk is None)
    assert bad == ([] if fine else [key])
    for other in set(typed) - {key}:
        assert getattr(settings, other) == typed[other]
    wanted = junk if fine and key not in (*shell.PLACED, "saved") else getattr(shell.Settings(), key)
    assert getattr(settings, key) == wanted


@pytest.mark.parametrize("typed, day", [
    ("2026-08-17", date(2026, 8, 17)), ("2026-8-17", None), ("2026-02-30", None),
    ("17.08.2026", None), (20260817, None), ("1999-12-31", None),
])
def test_dates_are_read_or_refused(typed, day):
    settings, bad = shell.read_settings({"start": typed, "end": typed})
    assert (settings.start, settings.end) == (day, day)
    assert bad == ([] if day else ["start", "end"])


def test_a_config_is_written_as_it_is_read():
    settings = shell.Settings(False, True, 6.5, date(2026, 8, 17), None)
    config = shell.new_config({"hour": 3, "other": 1}, settings)
    assert config == {"animate": False, "show_strip": True, "hour": 6.5,
                      "start": "2026-08-17", "end": None, "show_sill": True, "wilt": True,
                      "season": "auto", "earn": True, "bloom": False, "spots": {}, "pots": {}, "decor": {}, "surprise": False, "paint": "green", "saved": [], "updates": False,
                      "grow": "session", "other": 1}
    assert shell.read_settings(json.loads(json.dumps(config))) == (settings, [])
    assert shell.new_config(None, shell.Settings())["start"] is None


class TestTermForm:
    GARDEN = Term(date(2026, 8, 3), date(2026, 11, 24))
    TODAY = date(2026, 9, 1)

    def form(self, start=None, end=None, today=TODAY, garden=GARDEN):
        return shell.TermForm(garden, today, start, end)

    def test_untouched_it_shows_the_garden_and_chooses_nothing(self):
        form = self.form()
        assert form.term == self.GARDEN
        assert (form.chosen_start, form.chosen_end) == (None, None)

    def test_what_was_chosen_before_stays_chosen(self):
        form = self.form(*self.GARDEN)
        assert (form.chosen_start, form.chosen_end) == self.GARDEN

    def test_an_end_the_garden_did_not_follow_is_dropped(self):
        assert self.form(end=date(2026, 8, 5)).chosen_end is None

    def test_a_start_leaves_the_end_unless_it_overtakes_it(self):
        form = self.form(end=self.GARDEN.end)
        for start in (date(2026, 3, 2), date(2026, 11, 10)):
            form.pick_start(start)
            assert form.term == (start, self.GARDEN.end)
            assert (form.chosen_start, form.chosen_end) == form.term
        form.pick_start(date(2027, 1, 4))
        assert form.term == (date(2027, 1, 4), date(2027, 4, 25))
        assert form.chosen_end is None

    def test_no_end_within_fourteen_days(self):
        form = self.form()
        form.pick_end(self.TODAY - timedelta(days=60))
        assert form.end == form.chosen_end == form.earliest_end == date(2026, 8, 17)

    def test_no_end_after_more_than_a_year(self):
        form = self.form()
        form.pick_end(date(2199, 12, 31))
        assert form.end == form.latest_end == date(2027, 8, 3)
        form.pick_start(date(2026, 1, 1))  # so the end comes along
        assert form.end == form.chosen_end == date(2027, 1, 1)

    def test_a_garden_that_is_longer_than_a_year_keeps_its_dates(self):
        garden = Term(date(2026, 8, 3), date(2029, 8, 3))
        form = self.form(garden=garden)
        assert form.term == garden and form.latest_end == garden.end
        assert (form.chosen_start, form.chosen_end) == (None, None)

    @pytest.mark.parametrize("start, name, end, pace", [
        ("2026-08-03", "16 weeks", "2026-11-22", "22 Nov 2026"),
        ("2026-08-03", "6 months", "2027-02-02", "2 Feb 2027"),
        ("2026-08-31", "6 months", "2027-02-27", "27 Feb 2027"),  # a short month
        ("2026-08-03", "1 year", "2027-08-02", "2 Aug 2027"),
        ("2028-02-29", "1 year", "2029-02-27", "27 Feb 2029"),
    ])
    def test_a_length_at_one_click(self, start, name, end, pace):
        start = date.fromisoformat(start)
        form = self.form(garden=Term(start, start + timedelta(days=30)))
        assert form.span is None
        form.pick_span(name)
        assert form.end == form.chosen_end == date.fromisoformat(end)
        assert form.chosen_start is None and form.end <= form.latest_end
        assert form.span == name and form.pace() == f"Full on {pace}, by the calendar"

    def test_the_garden_gets_what_the_form_shows(self):
        """OK stores the form's dates; the service must read them the same way."""
        for start in (date(2025, 1, 1), date(2026, 11, 20), date(2028, 6, 1)):
            form = self.form()
            form.pick_start(start)
            assert follow(self.GARDEN, form.chosen_start, form.chosen_end) == form.term

    @pytest.mark.parametrize("today, line", [
        ("2026-07-26", "Starts in 8 days"),
        ("2026-08-02", "Starts tomorrow"),
        ("2026-08-03", "0 of 16 steps grown"),
        ("2026-09-01", "4 of 16 steps grown"),
        ("2026-11-23", "15 of 16 steps grown"),
        ("2026-11-24", "Your garden is in full bloom"),
        ("2026-11-25", "Your garden is in full bloom"),
        ("2026-12-04", "Your garden is in full bloom"),
    ])
    def test_the_status_line(self, today, line):
        assert self.form(today=date.fromisoformat(today)).status() == line


def test_settings_that_are_no_settings_at_all():
    for junk in JUNK:
        if not isinstance(junk, dict):
            assert shell.read_settings(junk) == (shell.Settings(), ["everything"])


def test_messages_with_any_number_in_them_are_read_or_refused(monkeypatch):
    # The limit on length keeps out numbers too long for a float; the reading
    # must not depend on that.
    monkeypatch.setattr(shell, "MAX_MESSAGE", 100_000)
    random = Random(5)
    values = ["1" * 400, "-" + "9" * 400, "1" * 5000, "1e999", "NaN", "-Infinity", "null", "[]", '"1"', "0", "1", "0.5"]
    for _ in range(2000):
        kind, keys = random.choice([("beat", ("from", "to", "since")), ("seen", ("watered", "week"))])
        body = ",".join(f'"{k}":{random.choice(values)}' for k in keys)
        got = shell.parse_message(f"garden:{kind}:{{{body}}}")
        assert got is None or all(0 <= v <= shell.TICKS_PER_DAY for v in got.values)


# -- two copies --------------------------------------------------------------


@pytest.mark.parametrize("running, other, extra", [
    ("1234567890", "anki_garden", "anki_garden"),
    ("anki_garden", "1234567890", "anki_garden"),
    ("anki_garden", "anki_garden_old", "anki_garden_old"),
    ("111", "222", "222"),
])
def test_the_copy_to_remove_is_the_one_ankiweb_does_not_update(running, other, extra):
    text = shell.two_copies(running, other)
    assert f"\u201c{extra}\u201d" in text and text.count("\u201c") == 1
    assert ({running, other} - {extra}).pop() not in text.replace(extra, "")


# -- pages ------------------------------------------------------------------


def test_state_is_valid_json_and_cannot_end_the_script():
    nasty = dict(STATE, day="</script><script>alert(1)</script>&\u2028<!--")
    head = shell.state_head(nasty)
    assert head.count("<script>") == 1 and head.count("</script>") == 1
    assert "<!--" not in head and "\u2028" not in head
    body = re.fullmatch(r"<script>window\.GARDEN_STATE=(.*);window\.GARDEN_AWAKE=true;</script>", head)
    assert json.loads(body.group(1)) == nasty
    assert "</script>" not in shell.push_js(nasty)


def test_a_state_that_is_not_json_is_refused_not_printed():
    with pytest.raises(ValueError):
        shell.to_js(dict(STATE, watered=float("nan")))


def test_push_says_whether_the_page_has_a_garden():
    js = shell.push_js(STATE)
    assert js.startswith("window.Garden?(window.Garden.setState({")
    assert js.endswith("}),true):false")


def test_the_strip_has_its_size_before_it_is_drawn():
    html = shell.with_strip("<table>")
    assert html.index("<canvas") < html.index("<table>") < html.index("<script>")
    # The scrollbar has its room from the start, for as long as the strip is there.
    assert html.index("<div") < html.index("scrollbar-gutter:stable") < html.index("<canvas")
    assert "scrollbar-gutter" not in shell.strip_head("anki_garden", STATE)
    assert 'width="264" height="88"' in html
    assert "width:calc(264*var(--garden-px,2px));height:calc(88*var(--garden-px,2px))" in html
    head = shell.strip_head("anki_garden", STATE)
    assert head.index("--garden-px") < head.index("src=")
    assert 'data-garden="strip"' in html
    assert "src=" not in html  # nothing between the strip and the deck list loads


def test_scripts_load_in_order_after_the_state():
    head = shell.strip_head("pkg", STATE)
    assert head.index("GARDEN_STATE") < head.index("src=")
    order = re.findall(r"/web/([a-z-]+\.js)", head)
    assert order == ["px.js", "gh-art.js", "gh-flora.js", "gh-life.js", "gh-items.js", "gh-strip.js", "gh-moments.js", "gh-plants.js", "garden.js", "next.js"]


# -- refreshing -------------------------------------------------------------


def test_requests_during_a_run_make_exactly_one_more():
    runs = []
    job = shell.Coalescer(lambda: runs.append(1) or True)
    job.request()
    for _ in range(5):
        job.request()
    assert len(runs) == 1
    job.finished()
    assert len(runs) == 2 and job.running
    job.finished()
    assert len(runs) == 2 and not job.running
    job.request()
    assert len(runs) == 3


def test_a_job_that_cannot_start_does_not_block_later_ones():
    answers = [False, True]
    job = shell.Coalescer(lambda: answers.pop(0))
    job.request()
    assert not job.running
    job.request()
    assert job.running


def test_a_job_that_raises_while_starting_does_not_block_later_ones():
    def start():
        raise OSError("no")

    job = shell.Coalescer(start)
    with pytest.raises(OSError):
        job.request()
    assert not job.running


def test_day_check_lands_just_after_the_day_ends():
    minute = shell.DAY_CHECK_MS
    assert shell.day_check_ms(1000, None) == minute
    assert shell.day_check_ms(1000, 9000) == minute
    assert shell.day_check_ms(1000, 1010) == 12_000
    assert shell.day_check_ms(1000, 900) == minute  # past: asked, now wait


# -- the log ----------------------------------------------------------------


def _error(text="boom"):
    try:
        raise RuntimeError(text)
    except RuntimeError as exc:
        return exc


def test_log_has_the_traceback_and_rotates(tmp_path):
    log = shell.ErrorLog(tmp_path)
    log.error("refresh", _error("first"))
    text = log.path.read_text(encoding="utf-8")
    assert "refresh" in text and "Traceback" in text and "first" in text
    for _ in range(40):
        log.error("refresh", _error("x" * 10_000))
    files = sorted(p.name for p in (tmp_path / "garden").iterdir())
    assert files == ["garden.log", "garden.log.1"]
    assert sum(p.stat().st_size for p in (tmp_path / "garden").iterdir()) < 250_000


def test_a_log_that_cannot_rotate_still_takes_the_error(tmp_path, monkeypatch):
    """Windows does not rename a file that another program has open."""
    log = shell.ErrorLog(tmp_path)
    log.error("refresh", _error("x" * 120_000))

    def refuse(*_args):
        raise PermissionError("in use")

    monkeypatch.setattr(shell.os, "replace", refuse)
    log.error("refresh", _error("the second"))
    assert "the second" in log.path.read_text(encoding="utf-8")


def test_the_log_is_closed_when_it_is_renamed(tmp_path, monkeypatch):
    """...nor one that this program has open."""
    opened, real_open, real_replace = [], open, shell.os.replace

    def watched(*args, **kwargs):
        opened.append(real_open(*args, **kwargs))
        return opened[-1]

    def replace(*args):
        assert all(f.closed for f in opened)
        real_replace(*args)

    monkeypatch.setattr(shell, "open", watched, raising=False)
    monkeypatch.setattr(shell.os, "replace", replace)
    log = shell.ErrorLog(tmp_path)
    for _ in range(3):
        log.error("refresh", _error("x" * 120_000))
    assert len(opened) == 3 and (tmp_path / "garden" / "garden.log.1").exists()


def test_a_log_that_cannot_be_written_is_silent(tmp_path, capsys):
    (tmp_path / "garden").write_text("a file where the folder should be", encoding="utf-8")
    shell.ErrorLog(tmp_path).error("refresh", _error())
    out = capsys.readouterr()
    assert out.out == "" and out.err == ""


# -- keeping Anki alive -----------------------------------------------------


@pytest.mark.skipif(not hasattr(signal, "SIGPIPE"), reason="Windows has no SIGPIPE")
def test_broken_pipes_are_ignored_unless_someone_chose_otherwise():
    before = signal.getsignal(signal.SIGPIPE)
    try:
        signal.signal(signal.SIGPIPE, signal.SIG_DFL)
        shell.ignore_broken_pipes()
        assert signal.getsignal(signal.SIGPIPE) == signal.SIG_IGN
        chosen = lambda *_: None
        signal.signal(signal.SIGPIPE, chosen)
        shell.ignore_broken_pipes()
        assert signal.getsignal(signal.SIGPIPE) is chosen
    finally:
        signal.signal(signal.SIGPIPE, before)


# -- the picture in the settings ----------------------------------------------


@pytest.mark.parametrize("hour, light", [
    (0, "night"), (4.5, "night"), (5, "early morning"), (8, "day"), (16.5, "day"),
    (17, "late afternoon"), (19, "evening"), (21, "night"), (24, "night"),
])
def test_the_name_of_the_light(hour, light):
    assert shell.light_name(hour) == light


def test_the_picture_in_the_settings_is_a_full_house_in_the_early_morning():
    picture = shell.preview_state(True)
    assert picture["week"] == 16 and picture["watered"] < 1  # 1 is gold
    assert shell.light_name(picture["hour"]) == "early morning"
    assert shell.preview_state(False, 0) == {**picture, "animate": False, "hour": 0}
    assert "pointer-events:none" in shell.preview_head(picture, "#fff", "#000")
    assert shell.preview_html("pkg").count("<canvas") == 1


# -- seasons and thirst -----------------------------------------------------


@pytest.mark.parametrize("month, north", [
    (1, "winter"), (2, "winter"), (3, "spring"), (5, "spring"), (6, "summer"),
    (8, "summer"), (9, "autumn"), (11, "autumn"), (12, "winter"),
])
def test_the_calendar_has_a_season_and_the_south_the_other(month, north):
    day, names = date(2026, month, 15), shell.SEASONS
    assert shell.season_on(day) == north
    assert shell.season_on(day, "auto-south") == names[(names.index(north) + 2) % 4]
    assert shell.season_on(day, "summer") == "summer"


def test_a_state_is_dressed_as_the_settings_say():
    state = {"day": "2026-12-31", "thirst": 4.0}
    assert shell.dressed(state, shell.Settings()) == {**state, "season": "winter"}
    off = shell.dressed(state, shell.Settings(wilt=False, season="spring"))
    assert off == {"day": "2026-12-31", "thirst": 0.0, "season": "spring"}


def test_python_and_the_art_agree_on_daylight_and_thirst():
    from anki_garden import state

    art = (Path(shell.__file__).parent / "web" / "gh-art.js").read_text(encoding="utf-8")
    sun = re.search(r"const SUN = \{(.*)\};", art).group(1)
    found = {
        name: tuple(float(n) for n in hours.split(","))
        for name, hours in re.findall(r"(\w+): \[([^\]]*)\]", sun)
    }
    assert found == shell.SUN
    assert float(re.search(r"const QUENCH = (\d+)", art).group(1)) == state.THIRST_QUENCH
    assert float(re.search(r"AILING = .*most: (\d+)", art).group(1)) == state.THIRST_MOST


@pytest.mark.parametrize("season", shell.SEASONS)
def test_every_hour_has_one_light_and_the_picture_is_early(season):
    for half in range(49):
        shell.light_name(half / 2, season)
    assert shell.light_name(shell.preview_state(True, None, season)["hour"], season) == "early morning"


def test_always_in_full_bloom_changes_only_what_is_shown():
    state = {"day": "2026-12-31", "week": -1.0, "watered": 0.4, "thirst": 9.0,
             "seen": {"watered": 0.1, "week": -1.0}}
    before = json.dumps(state)
    shown = shell.dressed(state, shell.Settings(bloom=True))
    assert (shown["week"], shown["thirst"], shown["watered"]) == (16.0, 0.0, 0.4)
    assert shown["seen"] == {"watered": 0.1, "week": 16.0}
    assert json.dumps(state) == before


def test_a_garden_of_one_study_session():
    settings = shell.Settings(grow="session")
    state = {"day": "2026-12-31", "week": 9.0, "thirst": 4.0, "watered": 0.2, "rain": True, "ahead": [9.5],
             "overcast": True, "event": {"from": 0.1, "to": 0.2, "since": None}, "session": {"done": 0, "cards": 0, "progress": 0.0}}
    start = shell.dressed(state, settings)
    assert (start["week"], start["thirst"], start["watered"], start["rain"]) == (0.0, 0.0, 0.99, False)
    assert start["event"] is None and start["ahead"] == [] and shell.room_for_next(start) == 24
    half = shell.dressed({**state, "session": {"done": 9, "cards": 20, "progress": 0.5}}, settings)
    assert half["week"] == 8.0 and half["session"]["done"] == 9
    event = {"from": 0.2, "to": 1.0, "since": None}
    done = shell.dressed({**state, "session": {"done": 20, "cards": 20, "progress": 1.0}, "watered": 1.0, "event": event}, settings)
    assert done["week"] == 16.0 and done["watered"] == 1.0  # gold, and the can comes once
    assert done["event"] == {"from": 0.99, "to": 1.0, "since": None}
    early = {"done": 1, "cards": 10, "progress": 0.1, "left": 9}  # reviews done, new cards left
    early = shell.dressed({**state, "session": early, "watered": 1.0, "event": event}, settings)
    assert early["watered"] == 0.99 and early["event"] is None
    assert "session" not in shell.dressed(state, settings._replace(bloom=True))
    assert "session" not in shell.dressed(state, shell.Settings(grow="weeks"))


def test_each_session_has_a_garden_of_its_own():
    gardens = [shell.surprise(1_800_000_000_000 + n * 977) for n in range(60)]
    assert len({json.dumps(g) for g in gardens}) == 60 and gardens[3] == shell.surprise(1_800_000_000_000 + 3 * 977)
    for g in gardens:
        read, bad = shell.read_settings(g)
        assert not bad and shell.flowers(read) == g and len(g["spots"]) == shell.PLACES
        assert {"0", "1", "2", "3", "4"} <= set(g["decor"]) and "empty" not in json.dumps(g)  # the later places now and then
        assert len(set(g["decor"].values())) == len(g["decor"]) and len(set(g["pots"].values())) <= 3
    state = {"week": 3.0, "watered": 0.2, "session": {"done": 0, "cards": 0, "progress": 0.0, "seed": 7}}
    mine = shell.Settings(spots=((3, "none"),))
    assert shell.dressed(state, mine)["spots"] == {"3": "none"} and shell.playing(state, mine) is None
    mine = mine._replace(surprise=True)
    assert shell.dressed(state, mine)["spots"] == shell.surprise(7)["spots"]
    assert shell.playing(state, mine) == shell.surprise(7) and shell.playing(None, mine) is None
    for other in (mine._replace(grow="weeks"), mine._replace(bloom=True)):
        assert shell.dressed(state, other)["spots"] == {"3": "none"}


def test_pots_can_be_empty_and_plants_can_stand_on_the_grass():
    garden = {"spots": {"1": "empty-pot", "4": "empty-basket", "5": "empty-box"},
              "pots": {"1": "teal", "21": "starry"}, "decor": {"5": "tulip", "9": "cherry"}}
    read, bad = shell.read_settings(garden)
    assert not bad and shell.flowers(read) == garden
    assert shell.read_settings({"pots": {str(shell.PLACES + len(shell.YARD)): "teal"}})[1] == ["pots"]


def test_the_plants_and_pots_are_the_ones_the_pages_know():
    art = (PACKAGE / "web" / "gh-plants.js").read_text("utf-8")
    art += (PACKAGE / "web" / "gh-flora.js").read_text("utf-8")
    assert tuple(re.findall(r"\{ id: '([a-z-]+)'", art)) == shell.PLANTS
    items = (PACKAGE / "web" / "gh-items.js").read_text("utf-8")
    assert tuple(re.findall(r"\{ id: '(\w+)', name: '[^']+', kind: '(\w+)' \}", items)) == shell.ITEMS
    assert tuple(re.findall(r"\{ kind: '(\w+)', x:", items)) == shell.YARD
    themes = re.search(r"const THEMES = (\[.*?\n  \]);", items, re.S).group(1)
    assert json.loads(themes) == json.loads(json.dumps(shell.THEMES))
    for theme in shell.THEMES:  # a pick from each list always fits, and is enough for the places that are always filled
        assert all(set(theme[kind]) <= set(shell.OF_KIND[kind]) for kind in shell.OF_KIND), theme["name"]
        assert set(theme["yard"]) | set(theme["tree"]) <= set(shell.DECOR) and set(theme["glazes"]) <= set(shell.GLAZES)
        assert set(theme["paints"]) <= set(shell.PAINTS) and len(theme["glazes"]) >= 3
        assert len(theme["yard"]) >= 3 and len(theme["tree"]) >= 2 and len(theme["pot"]) >= 4, theme["name"]
    kinds = dict(re.findall(r"\{ id: '([a-z-]+)', name: '[^']+', kind: '(\w+)'", art))
    assert all(kinds[p] == kind for kind, some in shell.OF_KIND.items() for p in some)
    strip = (PACKAGE / "web" / "gh-strip.js").read_text("utf-8")
    grown = re.findall(r"^    \[-?\d+, [^,]+, '(\w+)', [\d.]+, '(\w+)'", strip, re.M)
    hung = {"trail": "hang", "fuchsia": "hang", "trough": "box"}
    assert (*(hung.get(name, "pot") for name, _ in grown), "climb") == shell.KINDS
    glazes = re.search(r"GLAZES = \[(.*?)\]", art).group(1)  # and the special ones after them
    assert tuple(re.findall(r"'(\w+)'", glazes)) == shell.GLAZES[:4]
    paints = re.search(r"const PAINTS = \{(.*?)\};", strip).group(1)
    assert tuple(re.findall(r"(\w+): \[", paints)) == shell.PAINTS
    longest = max(shell.PLANTS, key=len)
    full = {"spots": {str(n): longest for n in range(shell.PLACES)},
            "pots": {str(n): "striped" for n in range(shell.PLACES)},
            "decor": {"0": "gnome", "4": "pine"}}
    got = shell.parse_flowers("garden:flowers:" + json.dumps(full))
    assert got["spots"][-1] == (15, longest) and len(got["pots"]) == shell.PLACES
    assert got["decor"] == ((0, "gnome"), (4, "pine"))


def test_gardens_are_saved_and_come_back():
    gardens = [shell.surprise(n) for n in range(shell.MAX_SAVED)]
    got = shell.parse_saved("garden:saved:" + json.dumps({"gardens": gardens}))
    assert list(got) == gardens
    config = json.loads(json.dumps(shell.new_config({}, shell.Settings(saved=got, paint="rose"))))
    read, bad = shell.read_settings(config)
    assert not bad and read.saved == got and read.paint == "rose"
    assert shell.dressed({"week": 3.0}, read)["paint"] == "rose"
    assert "paint" not in shell.dressed({"week": 3.0}, shell.Settings())
    for junk in ([{}], ["rose"], gardens * 2, {"0": {}}, [{**gardens[0], "paint": ["rose"]}]):
        assert shell.parse_saved("garden:saved:" + json.dumps({"gardens": junk})) is None
        assert shell.read_settings({"saved": junk}) == (shell.Settings(), ["saved"])
    for text in (None, "garden:saved:", "garden:saved:[]", "garden:flowers:{}"):
        assert shell.parse_saved(text) is None


def test_places_are_used_only_if_all_of_them_are_known():
    def read(value):
        return shell.read_settings({"spots": value})

    assert read({"12": "daisy", "3": "none"}) == (
        shell.Settings(spots=((3, "none"), (12, "daisy"))), [])
    assert read({})[0].spots == ()
    for junk in ("daisy", ["daisy"], {"1": "weed"}, {"16": "daisy"}, {"-1": "daisy"},
                 {"01": "daisy"}, {"1": ["daisy"]}, {"1": None}, None):
        assert read(junk) == (shell.Settings(), ["spots"]), junk
    assert shell.read_settings({"pots": {"1": "gold"}})[1] == ["pots"]
    for junk in ({"11": "gnome"}, {"0": "striped"}, {"0": "none"}):
        assert shell.read_settings({"decor": junk})[1] == ["decor"], junk


@pytest.mark.parametrize("text", [
    None, "garden:open", "garden:flowers:", "garden:flowers:{", "garden:flowers:3",
    'garden:flowers:{"spots": {}}', 'garden:flowers:{"spots": {}, "pots": {}}',
    'garden:flowers:{"spots": {"1": "rm"}, "pots": {}}',
    "garden:flowers:" + " " * 4000 + '{"spots": {}, "pots": {}}',
])
def test_what_the_shop_says_has_to_make_sense(text):
    assert shell.parse_flowers(text) is None


def test_the_pages_are_told_only_what_differs_from_the_usual_garden():
    assert not {"spots", "pots"} & set(shell.dressed({}, shell.Settings()))
    shown = shell.dressed({}, shell.Settings(spots=((3, "none"),)))
    assert shown["spots"] == {"3": "none"} and "pots" not in shown


def test_a_garden_that_has_earned_nothing_says_how_to_begin():
    term = Term(date(2026, 8, 3), date(2026, 11, 24))
    form = shell.TermForm(term, date(2026, 8, 3), grown=-1.0)
    assert form.status() == "Bare for now. Study to earn your first plants"
    assert form.pace() == "Full by 24 Nov 2026 if you study six days a week"
