"""What needs no Anki: messages, settings, page HTML, refresh coalescing, the error log."""

import json
from pathlib import Path
import re
from random import Random
import signal
from datetime import date, datetime, timedelta

import pytest

from anki_garden import catalog, display, messages, options, seasons, term_form, upkeep, web_pages
from anki_garden.term import Term, follow

PACKAGE = Path(catalog.__file__).parent
STATE = {
    "v": 1,
    "day": "2026-12-24",
    "week": 6,
    "watered": 0.5,
    "rain": False,
    "overcast": False,
    "event": None,
    "animate": True,
    "hour": None,
}


# -- messages ---------------------------------------------------------------


def test_real_messages_get_through():
    assert messages.parse_message("garden:open")[:2] == ("open", ())
    beat = 'garden:beat:{"from":0.25,"to":0.5,"since":517000}'
    assert messages.parse_message(beat)[:2] == ("beat", (0.25, 0.5, 517000))


def test_the_line_under_the_strip_has_its_room_from_the_start():
    room = web_pages.room_for_next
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
    ],
)
def test_anything_else_is_ignored(text):
    assert messages.parse_message(text) is None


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
    assert tuple(options.read_settings(config)[0]) == (*expected, None, None, True, True, "auto", True, (), (), "session", (), "green", False, (), True)


JUNK = [
    None, True, False, 0, -1, 24.5, 10**400, -(10**400), 10**5000, 1e308,
    float("nan"), float("inf"), "", "20", "x" * 10_000, "\ud800", [], [1], {}, {"a": 1}, object(),
]


@pytest.mark.parametrize("key", options.Settings._fields)
@pytest.mark.parametrize("junk", JUNK, ids=lambda j: type(j).__name__)
def test_a_bad_setting_spoils_only_itself_and_is_named(key, junk):
    typed = {"animate": False, "show_strip": False, "hour": 6}
    settings, bad = options.read_settings({**typed, key: junk})
    fine = {
        "animate": isinstance(junk, bool), "show_strip": isinstance(junk, bool),
        "show_sill": isinstance(junk, bool), "house_in_bloom": isinstance(junk, bool), "wilt": isinstance(junk, bool), "earn": isinstance(junk, bool),
        "garland": isinstance(junk, bool),
        "spots": junk == {}, "pots": junk == {}, "decor": junk == {},
        "paint": False, "saved": junk == [], "season": False, "hour": junk is None or junk is JUNK[3], "grow": False,
    }.get(key, junk is None)
    assert bad == ([] if fine else [key])
    for other in set(typed) - {key}:
        assert getattr(settings, other) == typed[other]
    wanted = junk if fine and key not in (*options.PLACED, "saved") else getattr(options.Settings(), key)
    assert getattr(settings, key) == wanted


@pytest.mark.parametrize("typed, day", [
    ("2026-08-17", date(2026, 8, 17)), ("2026-8-17", None), ("2026-02-30", None),
    ("17.08.2026", None), (20260817, None), ("1999-12-31", None),
])
def test_dates_are_read_or_refused(typed, day):
    settings, bad = options.read_settings({"start": typed, "end": typed})
    assert (settings.start, settings.end) == (day, day)
    assert bad == ([] if day else ["start", "end"])


def test_a_config_is_written_as_it_is_read():
    settings = options.Settings(False, True, 6.5, date(2026, 8, 17), None)
    config = options.new_config({"hour": 3, "other": 1}, settings)
    assert config == {"animate": False, "show_strip": True, "hour": 6.5,
                      "start": "2026-08-17", "end": None, "show_sill": True, "wilt": True,
                      "season": "auto", "earn": True, "spots": {}, "pots": {}, "decor": {}, "house_in_bloom": True, "paint": "green", "garland": False, "saved": [], 
                      "grow": "session", "other": 1}
    assert options.read_settings(json.loads(json.dumps(config))) == (settings, [])
    assert options.new_config(None, options.Settings())["start"] is None


class TestTermForm:
    GARDEN = Term(date(2026, 8, 3), date(2026, 11, 24))
    TODAY = date(2026, 9, 1)

    def form(self, start=None, end=None, today=TODAY, garden=GARDEN):
        return term_form.TermForm(garden, today, start, end)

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
            assert options.read_settings(junk) == (options.Settings(), ["everything"])


def test_messages_with_any_number_in_them_are_read_or_refused(monkeypatch):
    # The limit on length keeps out numbers too long for a float; the reading
    # must not depend on that.
    monkeypatch.setattr(messages, "MAX_MESSAGE", 100_000)
    random = Random(5)
    values = ["1" * 400, "-" + "9" * 400, "1" * 5000, "1e999", "NaN", "-Infinity", "null", "[]", '"1"', "0", "1", "0.5"]
    for _ in range(2000):
        kind, keys = "beat", ("from", "to", "since")
        body = ",".join(f'"{k}":{random.choice(values)}' for k in keys)
        got = messages.parse_message(f"garden:{kind}:{{{body}}}")
        assert got is None or all(0 <= v <= messages.TICKS_PER_DAY for v in got.values)


# -- two copies --------------------------------------------------------------


@pytest.mark.parametrize("running, other, extra", [
    ("1234567890", "anki_garden", "anki_garden"),
    ("anki_garden", "1234567890", "anki_garden"),
    ("anki_garden", "anki_garden_old", "anki_garden_old"),
    ("111", "222", "222"),
])
def test_the_copy_to_remove_is_the_one_ankiweb_does_not_update(running, other, extra):
    text = upkeep.two_copies(running, other)
    assert f"\u201c{extra}\u201d" in text and text.count("\u201c") == 1
    assert ({running, other} - {extra}).pop() not in text.replace(extra, "")


# -- pages ------------------------------------------------------------------


def test_state_is_valid_json_and_cannot_end_the_script():
    nasty = dict(STATE, day="</script><script>alert(1)</script>&\u2028<!--")
    head = web_pages.state_head(nasty)
    assert head.count("<script>") == 1 and head.count("</script>") == 1
    assert "<!--" not in head and "\u2028" not in head
    body = re.fullmatch(r"<script>window\.GARDEN_STATE=(.*);window\.GARDEN_AWAKE=true;</script>", head)
    assert json.loads(body.group(1)) == nasty
    assert "</script>" not in web_pages.push_js(nasty)


def test_a_state_that_is_not_json_is_refused_not_printed():
    with pytest.raises(ValueError):
        web_pages.to_js(dict(STATE, watered=float("nan")))


def test_push_says_whether_the_page_has_a_garden():
    js = web_pages.push_js(STATE)
    assert js.startswith("window.Garden?(window.Garden.setState({")
    assert js.endswith("}),true):false")


def test_the_strip_has_its_size_before_it_is_drawn():
    html = web_pages.with_strip("<table>")
    assert html.index("<canvas") < html.index("<table>") < html.index("<script>")
    # The scrollbar has its room from the start, for as long as the strip is there.
    assert html.index("<div") < html.index("scrollbar-gutter:stable") < html.index("<canvas")
    assert "scrollbar-gutter" not in web_pages.strip_head("anki_garden", STATE)
    assert 'width="264" height="88"' in html
    assert "width:calc(264*var(--garden-px,2px));height:calc(88*var(--garden-px,2px))" in html
    head = web_pages.strip_head("anki_garden", STATE)
    assert head.index("--garden-px") < head.index("src=")
    assert 'data-garden="strip"' in html
    assert "src=" not in html  # nothing between the strip and the deck list loads


def test_scripts_load_in_order_after_the_state():
    head = web_pages.strip_head("pkg", STATE)
    assert head.index("GARDEN_STATE") < head.index("src=")
    order = re.findall(r"/web/([a-z-]+\.js)", head)
    assert order == ["catalog.js", "px.js", "gh-base.js", "gh-growth.js", "gh-light.js", "gh-pots.js", "gh-flowers.js", "gh-climbers.js",
                     "gh-flora.js", "gh-life.js", "gh-items.js", "gh-house.js", "gh-planted.js",
                     "gh-can.js", "gh-strip.js", "gh-moments.js", "gh-plants.js", "garden.js", "next.js"]


# -- refreshing -------------------------------------------------------------


def test_requests_during_a_run_make_exactly_one_more():
    runs = []
    job = upkeep.Coalescer(lambda: runs.append(1) or True)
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
    job = upkeep.Coalescer(lambda: answers.pop(0))
    job.request()
    assert not job.running
    job.request()
    assert job.running


def test_a_job_that_raises_while_starting_does_not_block_later_ones():
    def start():
        raise OSError("no")

    job = upkeep.Coalescer(start)
    with pytest.raises(OSError):
        job.request()
    assert not job.running


def test_day_check_lands_just_after_the_day_ends():
    minute = upkeep.DAY_CHECK_MS
    assert upkeep.day_check_ms(1000, None) == minute
    assert upkeep.day_check_ms(1000, 9000) == minute
    assert upkeep.day_check_ms(1000, 1010) == 12_000
    assert upkeep.day_check_ms(1000, 900) == minute  # past: asked, now wait


# -- the log ----------------------------------------------------------------


def _error(text="boom"):
    try:
        raise RuntimeError(text)
    except RuntimeError as exc:
        return exc


def test_log_has_the_traceback_and_rotates(tmp_path):
    log = upkeep.ErrorLog(tmp_path)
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
    log = upkeep.ErrorLog(tmp_path)
    log.error("refresh", _error("x" * 120_000))

    def refuse(*_args):
        raise PermissionError("in use")

    monkeypatch.setattr(upkeep.os, "replace", refuse)
    log.error("refresh", _error("the second"))
    assert "the second" in log.path.read_text(encoding="utf-8")


def test_the_log_is_closed_when_it_is_renamed(tmp_path, monkeypatch):
    """...nor one that this program has open."""
    opened, real_open, real_replace = [], open, upkeep.os.replace

    def watched(*args, **kwargs):
        opened.append(real_open(*args, **kwargs))
        return opened[-1]

    def replace(*args):
        assert all(f.closed for f in opened)
        real_replace(*args)

    monkeypatch.setattr(upkeep, "open", watched, raising=False)
    monkeypatch.setattr(upkeep.os, "replace", replace)
    log = upkeep.ErrorLog(tmp_path)
    for _ in range(3):
        log.error("refresh", _error("x" * 120_000))
    assert len(opened) == 3 and (tmp_path / "garden" / "garden.log.1").exists()


def test_a_log_that_cannot_be_written_is_silent(tmp_path, capsys):
    (tmp_path / "garden").write_text("a file where the folder should be", encoding="utf-8")
    upkeep.ErrorLog(tmp_path).error("refresh", _error())
    out = capsys.readouterr()
    assert out.out == "" and out.err == ""


# -- keeping Anki alive -----------------------------------------------------


@pytest.mark.skipif(not hasattr(signal, "SIGPIPE"), reason="Windows has no SIGPIPE")
def test_broken_pipes_are_ignored_unless_someone_chose_otherwise():
    before = signal.getsignal(signal.SIGPIPE)
    try:
        signal.signal(signal.SIGPIPE, signal.SIG_DFL)
        upkeep.ignore_broken_pipes()
        assert signal.getsignal(signal.SIGPIPE) == signal.SIG_IGN
        chosen = lambda *_: None
        signal.signal(signal.SIGPIPE, chosen)
        upkeep.ignore_broken_pipes()
        assert signal.getsignal(signal.SIGPIPE) is chosen
    finally:
        signal.signal(signal.SIGPIPE, before)


# -- the picture in the settings ----------------------------------------------


@pytest.mark.parametrize("hour, light", [
    (0, "night"), (4.5, "night"), (5, "early morning"), (8, "day"), (16.5, "day"),
    (17, "late afternoon"), (19, "evening"), (21, "night"), (24, "night"),
])
def test_the_name_of_the_light(hour, light):
    assert seasons.light_name(hour) == light


def test_the_picture_in_the_settings_is_a_full_house_in_the_early_morning():
    picture = display.preview_state(True)
    assert picture["week"] == 16 and picture["watered"] < 1  # 1 is gold
    assert seasons.light_name(picture["hour"]) == "early morning"
    assert display.preview_state(False, 0) == {**picture, "animate": False, "hour": 0}
    assert "pointer-events:none" in web_pages.preview_head(picture, "#fff", "#000")
    assert web_pages.preview_html("pkg").count("<canvas") == 1


# -- seasons and thirst -----------------------------------------------------


@pytest.mark.parametrize("month, north", [
    (1, "winter"), (2, "winter"), (3, "spring"), (5, "spring"), (6, "summer"),
    (8, "summer"), (9, "autumn"), (11, "autumn"), (12, "winter"),
])
def test_the_calendar_has_a_season(month, north):
    day = date(2026, month, 15)
    assert seasons.season_on(day) == north
    assert seasons.season_on(day, "summer") == "summer"


@pytest.fixture
def clock_of(monkeypatch):
    """The computer's clock is set to this time zone."""
    import time

    if not hasattr(time, "tzset"):
        pytest.skip("Windows cannot change it for one program")

    def to(zone):
        monkeypatch.setenv("TZ", zone)
        time.tzset()
        return seasons.place_of(zone)

    yield to
    monkeypatch.undo()
    time.tzset()


@pytest.mark.parametrize("zone, day, rise, down", [  # sunrise and sunset from almanacs
    ("America/Chicago", date(2026, 1, 1), 7.30, 16.52), ("America/Chicago", date(2026, 6, 21), 5.27, 20.48),
    ("Europe/London", date(2026, 3, 20), 6.07, 18.23), ("Europe/London", date(2026, 12, 21), 8.07, 15.88),
    ("Australia/Sydney", date(2026, 1, 1), 5.80, 20.15), ("Asia/Kolkata", date(2026, 6, 21), 4.87, 18.38),
])
def test_the_light_follows_the_sun_outside(clock_of, zone, day, rise, down):
    sun = seasons.sun_on(day, "auto", clock_of(zone))
    assert sun[3] == pytest.approx(down, abs=0.15)  # evening begins when the sun is down
    assert sun[0] < rise < sun[1] and sun[0] == pytest.approx(rise - 0.75, abs=0.15)


def test_the_lights_keep_their_order_everywhere_and_all_year():
    for name, place in seasons.PLACES.items():
        zone = datetime.now().astimezone().utcoffset().total_seconds() / 3600
        near = (place[0], round(zone * 15))  # where this computer's clock is about right
        for month in range(1, 13):
            sun = seasons.sun_on(date(2026, month, 21), "auto", near)
            assert 0 <= sun[0] and all(a < b for a, b in zip(sun, sun[1:])) and sun[4] < sun[0] + 24, (name, month, sun)
            for half in range(49):
                seasons.light_name(half / 2, sun)


def test_a_season_that_is_chosen_has_its_own_sun_and_the_south_has_the_other(clock_of):
    here = clock_of("America/Chicago")
    summer, winter = (seasons.sun_on(date(2026, 1, 1), name, here) for name in ("summer", "winter"))
    assert summer[3] > 20 and winter[3] < 17
    south = seasons.place_of("Australia/Sydney")
    assert seasons.season_on(date(2026, 1, 1), "auto", south) == "summer"
    assert seasons.season_on(date(2026, 7, 1), "auto", south) == "winter"
    assert seasons.place_of("Etc/UTC") is None and seasons.place_of("Asia/Calcutta") == seasons.place_of("Asia/Kolkata")
    assert seasons.sun_on(date(2026, 1, 1), "auto", None) == catalog.SUN["winter"]


def test_a_state_is_dressed_as_the_settings_say():
    state = {"day": "2026-12-31", "thirst": 4.0}
    assert display.dressed(state, options.Settings()) == {**state, "season": "winter"}
    off = display.dressed(state, options.Settings(wilt=False, season="spring"))
    assert off == {"day": "2026-12-31", "thirst": 0.0, "season": "spring"}


def test_python_and_the_art_agree_on_thirst():
    from anki_garden import state

    art = (PACKAGE / "web" / "gh-growth.js").read_text(encoding="utf-8")
    assert float(re.search(r"const QUENCH = (\d+)", art).group(1)) == state.THIRST_QUENCH
    assert float(re.search(r"AILING = .*most: (\d+)", art).group(1)) == state.THIRST_MOST


@pytest.mark.parametrize("season", seasons.SEASONS)
def test_every_hour_has_one_light_and_the_picture_is_early(season):
    for half in range(49):
        seasons.light_name(half / 2, catalog.SUN[season])
    assert seasons.light_name(display.preview_state(True, None, season)["hour"], catalog.SUN[season]) == "early morning"


def test_settings_that_are_no_more():
    old = {"bloom": True, "surprise": True, "updates": True, "grow": "weeks", "house_in_bloom": False, "season": "auto-south", "other": 1}
    settings, bad = options.read_settings(old)
    assert settings == options.Settings() and not bad  # who had "Always in bloom" keeps a glasshouse in bloom
    assert options.read_settings({**old, "bloom": False})[0].grow == "weeks"
    config = options.new_config(old, settings)
    assert config["other"] == 1 and not set(options.RETIRED) & set(config)


def test_a_garden_of_one_study_session():
    settings = options.Settings(grow="session")
    state = {"day": "2026-12-31", "week": 9.0, "thirst": 4.0, "watered": 0.2, "rain": True, "ahead": [9.5],
             "overcast": True, "event": {"from": 0.1, "to": 0.2, "since": None}, "session": {"done": 0, "cards": 0, "progress": 0.0}}
    start = display.dressed(state, settings)
    assert (start["week"], start["thirst"], start["watered"], start["rain"]) == (0.0, 0.0, 0.99, False)
    assert start["event"] is None and start["ahead"] == [] and web_pages.room_for_next(start) == 24
    half = display.dressed({**state, "session": {"done": 9, "cards": 20, "progress": 0.5}}, settings)
    assert half["week"] == 8.0 and half["session"]["done"] == 9
    event = {"from": 0.2, "to": 1.0, "since": None}
    done = display.dressed({**state, "session": {"done": 20, "cards": 20, "progress": 1.0}, "watered": 1.0, "event": event}, settings)
    assert done["week"] == 16.0 and done["watered"] == 1.0  # gold, and the can comes once
    assert done["event"] == {"from": 0.99, "to": 1.0, "since": None}
    early = {"done": 1, "cards": 10, "progress": 0.1, "left": 9}  # reviews done, new cards left
    early = display.dressed({**state, "session": early, "watered": 1.0, "event": event}, settings)
    assert early["watered"] == 0.99 and early["event"] is None
    assert "session" not in display.dressed(state, options.Settings(grow="weeks"))


def test_the_house_is_in_bloom_while_the_pots_grow():
    state = {"week": 3.0, "watered": 0.2, "day": "2026-07-01", "event": None, "thirst": 5.0,
             "session": {"done": 9, "cards": 20, "progress": 0.5, "seed": 7}}
    mine = options.Settings()
    pots = display.dressed(state, mine)
    house = display.house_in_bloom(pots, mine)
    assert pots["week"] == 8 and house["week"] == 16 and "session" not in house and house["thirst"] == 0
    assert web_pages.room_for_next(house) == 0  # no line about seedlings under it
    assert display.house_in_bloom(pots, mine._replace(house_in_bloom=False)) is pots
    weeks = mine._replace(grow="weeks")
    assert display.house_in_bloom(display.dressed(state, weeks), weeks)["week"] == 3.0


def test_pots_can_be_empty_and_plants_can_stand_on_the_grass():
    garden = {"spots": {"1": "empty-pot", "4": "empty-basket", "5": "empty-box"},
              "pots": {"1": "teal", "21": "starry"}, "decor": {"5": "tulip", "9": "cherry"}}
    read, bad = options.read_settings(garden)
    assert not bad and options.flowers(read) == garden
    assert options.read_settings({"pots": {str(catalog.PLACES + len(catalog.YARD)): "teal"}})[1] == ["pots"]


def test_the_catalogue_makes_sense():
    """tests/web/unit.test.js sees that the pages can draw all of it."""
    assert len(set(catalog.PLANTS)) == len(catalog.PLANTS)
    assert catalog.PLACES == 16 and len(catalog.YARD) == 11  # saved gardens have them by number
    assert seasons.SEASONS == ("spring", "summer", "autumn", "winter")
    assert catalog.PAINTS[0] == "green" and options.Settings().paint == "green"
    for theme in catalog._ALL["themes"]:  # a pick from each list always fits, and is enough for the places that are always filled
        assert all(set(theme[kind]) <= set(catalog.OF_KIND[kind]) for kind in catalog.OF_KIND), theme["name"]
        assert set(theme["yard"]) | set(theme["tree"]) <= set(catalog.DECOR) and set(theme["glazes"]) <= set(catalog.GLAZES)
        assert set(theme["paints"]) <= set(catalog.PAINTS) and len(theme["glazes"]) >= 3
        assert len(theme["yard"]) >= 3 and len(theme["tree"]) >= 2 and len(theme["pot"]) >= 4, theme["name"]


def test_what_the_shop_says_with_every_place_filled():
    longest = max(catalog.PLANTS, key=len)
    full = {"spots": {str(n): longest for n in range(catalog.PLACES)},
            "pots": {str(n): "striped" for n in range(catalog.PLACES)},
            "decor": {"0": "gnome", "4": "pine"}}
    got = messages.parse_flowers("garden:flowers:" + json.dumps(full))
    assert got["spots"][-1] == (15, longest) and len(got["pots"]) == catalog.PLACES
    assert got["decor"] == ((0, "gnome"), (4, "pine"))


def test_gardens_are_saved_and_come_back():
    gardens = [{"spots": {str(n): "poppy"}, "pots": {"3": "teal"}, "decor": {"0": "gnome"}, "paint": "rose"} for n in range(options.MAX_SAVED)]
    got = messages.parse_saved("garden:saved:" + json.dumps({"gardens": gardens}))
    assert list(got) == gardens
    config = json.loads(json.dumps(options.new_config({}, options.Settings(saved=got, paint="rose"))))
    read, bad = options.read_settings(config)
    assert not bad and read.saved == got and read.paint == "rose"
    assert display.dressed({"week": 3.0}, read)["paint"] == "rose"
    assert "paint" not in display.dressed({"week": 3.0}, options.Settings())
    # the garland: only if it was hung, also in a saved garden
    hung = options.Settings(garland=True)
    assert "garland" not in display.dressed({"week": 3.0}, options.Settings())
    assert display.dressed({"week": 3.0}, hung)["garland"] is True
    one = {**gardens[0], "garland": True}
    assert options.usable_gardens([one]) == (one,) and options.usable_gardens([{**one, "garland": "yes"}]) is None
    assert options.read_settings({"garland": True})[0].garland is True and options.read_settings({"garland": 3})[1] == ["garland"]
    for junk in ([{}], ["rose"], gardens * 2, {"0": {}}, [{**gardens[0], "paint": ["rose"]}]):
        assert messages.parse_saved("garden:saved:" + json.dumps({"gardens": junk})) is None
        assert options.read_settings({"saved": junk}) == (options.Settings(), ["saved"])
    for text in (None, "garden:saved:", "garden:saved:[]", "garden:flowers:{}"):
        assert messages.parse_saved(text) is None


def test_places_are_used_only_if_all_of_them_are_known():
    def read(value):
        return options.read_settings({"spots": value})

    assert read({"12": "daisy", "3": "none"}) == (
        options.Settings(spots=((3, "none"), (12, "daisy"))), [])
    assert read({})[0].spots == ()
    for junk in ("daisy", ["daisy"], {"1": "weed"}, {"16": "daisy"}, {"-1": "daisy"},
                 {"01": "daisy"}, {"1": ["daisy"]}, {"1": None}, None):
        assert read(junk) == (options.Settings(), ["spots"]), junk
    assert options.read_settings({"pots": {"1": "gold"}})[1] == ["pots"]
    for junk in ({"11": "gnome"}, {"0": "striped"}, {"0": "none"}):
        assert options.read_settings({"decor": junk})[1] == ["decor"], junk


@pytest.mark.parametrize("text", [
    None, "garden:open", "garden:flowers:", "garden:flowers:{", "garden:flowers:3",
    'garden:flowers:{"spots": {}}', 'garden:flowers:{"spots": {}, "pots": {}}',
    'garden:flowers:{"spots": {"1": "rm"}, "pots": {}}',
    "garden:flowers:" + " " * 4000 + '{"spots": {}, "pots": {}}',
])
def test_what_the_shop_says_has_to_make_sense(text):
    assert messages.parse_flowers(text) is None


def test_the_pages_are_told_only_what_differs_from_the_usual_garden():
    assert not {"spots", "pots"} & set(display.dressed({}, options.Settings()))
    shown = display.dressed({}, options.Settings(spots=((3, "none"),)))
    assert shown["spots"] == {"3": "none"} and "pots" not in shown


def test_a_garden_that_has_earned_nothing_says_how_to_begin():
    term = Term(date(2026, 8, 3), date(2026, 11, 24))
    form = term_form.TermForm(term, date(2026, 8, 3), grown=-1.0)
    assert form.status() == "Bare for now. Study to earn your first plants"
    assert form.pace() == "Full by 24 Nov 2026 if you study six days a week"
